from __future__ import annotations

import json
from contextlib import asynccontextmanager
from datetime import date, datetime, timezone
from pathlib import Path

from fastapi import Depends, FastAPI, File, Header, HTTPException, Query, Request, UploadFile
from fastapi.responses import HTMLResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

import hmac
import os

from . import ai, guard, totp
from .admin import router as admin_router
from .orgs import build_router as build_org_router
from .db import Base, make_engine, make_session_factory
from .legal import pending_future_version, search, version_as_of
from .models import TIERS, AISpend, AIUsage, DiagnosticIncident, Feedback, Membership, PushToken, Jurisdiction, LegalRecord, LegalRecordVersion, SessionToken, SourceAuthority, UpdateItem, User
from .registry import seed_registries
from .security import RateLimiter, hash_password, new_token, token_hash, verify_password

DISCLAIMER = (
    "Reference information only. Not legal advice and not a determination of enforcement authority. "
    "Verify against the official source and your agency's policy."
)
PACKS_DIR = Path(__file__).parent / "data" / "packs"


class DeviceCredentials(BaseModel):
    device_id: str = Field(min_length=16, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    secret: str = Field(min_length=32, max_length=128)


class Credentials(BaseModel):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=10, max_length=200)
    code: str | None = None  # authenticator code when two-step sign-in is on


class CodeReq(BaseModel):
    code: str


class PushReq(BaseModel):
    token: str = Field(min_length=10, max_length=200)
    jurisdictions: list[str] = Field(default=[], max_length=20)


class ReportReq(BaseModel):
    facts: str = Field(max_length=20000)
    draft: str = Field(max_length=20000)
    person: str = "first"
    terms: dict[str, str] = {}


class ChatMsg(BaseModel):
    role: str
    content: str = Field(max_length=4000)


class AssistantReq(BaseModel):
    messages: list[ChatMsg] = Field(max_length=20)
    jurisdictions: list[str] = Field(max_length=10)
    agency: str = ""


class AgentReq(BaseModel):
    messages: list[dict] = Field(max_length=60)
    jurisdictions: list[str] = Field(default_factory=list, max_length=12)
    agency: str = ""
    today: str = ""


class CaseLawReq(BaseModel):
    query: str = Field(min_length=2, max_length=300)
    jurisdictions: list[str] = Field(default_factory=list, max_length=12)


class InterpretReq(BaseModel):
    query: str = Field(max_length=500)
    jurisdictions: list[str] = Field(default_factory=list, max_length=12)


class SpeakReq(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    voice: str = Field(default="onyx", max_length=24)


class PasswordChangeReq(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=10, max_length=128)


class FeedbackReq(BaseModel):
    category: str = Field(max_length=60)
    message: str = Field(min_length=1, max_length=4000)


class IncidentReq(BaseModel):
    subsystem: str = Field(min_length=2, max_length=40)
    action: str = Field(min_length=2, max_length=80)
    code: str = Field(default="", max_length=120)
    severity: str = Field(default="P2", pattern=r"^P[0-3]$")
    recovery_action: str = Field(default="", max_length=120)
    app_version: str = Field(default="", max_length=24)


def create_app(database_url: str | None = None, *, enable_leave_catalog: bool = False) -> FastAPI:
    guard.assert_not_original_mcpd()
    if database_url:
        marker = guard.find_forbidden_marker(database_url)
        if marker:
            raise guard.OriginalMCPDAccessError(f"database_url references original MCPD ('{marker}')")
    engine = make_engine(database_url)
    SessionLocal = make_session_factory(engine)
    login_limit = RateLimiter(10, 300)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        Base.metadata.create_all(engine)
        with SessionLocal.begin() as s:
            seed_registries(s)
        yield

    app = FastAPI(title="PatrolAssist AI API", version="0.2.0", lifespan=lifespan)
    app.state.session_factory = SessionLocal
    app.state.ai_provider = None  # tests inject a fake provider here
    app.state.ai_raw_provider = None  # tests inject a fake chat provider here
    app.state.ai_transcribe = None
    app.state.ai_speak = None
    app.include_router(admin_router)

    def get_session():
        with SessionLocal() as s:
            yield s

    def current_user(authorization: str | None = Header(default=None), s: Session = Depends(get_session)) -> User:
        if not authorization or not authorization.startswith("Bearer "):
            raise HTTPException(401, "Sign in required")
        tok = s.get(SessionToken, token_hash(authorization[7:]))
        if not tok or tok.expires_at.replace(tzinfo=tok.expires_at.tzinfo or timezone.utc) < datetime.now(timezone.utc):
            raise HTTPException(401, "Session expired — sign in again")
        user = s.get(User, tok.user_id)
        if not user:
            raise HTTPException(401, "Account not found")
        return user

    def optional_user(authorization: str | None = Header(default=None), s: Session = Depends(get_session)) -> User | None:
        try:
            return current_user(authorization, s)
        except HTTPException:
            return None

    def charge_ai(s: Session, user: User) -> None:
        today = date.today()
        row = s.scalar(select(AIUsage).where(AIUsage.user_id == user.id, AIUsage.day == today))
        if row is None:
            row = AIUsage(user_id=user.id, day=today, count=0)
            s.add(row)
        if row.count >= TIERS.get(user.tier, TIERS["free"]):
            raise HTTPException(429, f"Daily AI limit for your plan ({TIERS.get(user.tier)}) reached")
        row.count += 1
        s.commit()

    def provider():
        check_budget()
        return app.state.ai_provider or ai.get_provider()

    def spent_today(s: Session) -> float:
        rows = s.scalars(select(AISpend).where(AISpend.day == date.today())).all()
        return sum(ai.estimate_usd(r.input_tokens, r.output_tokens) for r in rows)

    def check_budget():
        with app.state.session_factory() as s:
            if spent_today(s) >= ai.daily_budget_usd():
                raise HTTPException(503, "AI is paused for today: the owner's daily AI budget has been reached. Everything else in the app still works.")

    def record_spend(s: Session, usage: dict | None) -> None:
        if not usage:
            return
        model = (usage.get("model") or os.environ.get("PATROLASSIST_OPENAI_MODEL", "unknown"))[:80]
        row = s.scalar(select(AISpend).where(AISpend.day == date.today(), AISpend.model == model))
        if row is None:
            row = AISpend(day=date.today(), model=model, requests=0, input_tokens=0, output_tokens=0)
            s.add(row)
        row.requests += 1
        row.input_tokens += int(usage.get("input_tokens") or 0)
        row.output_tokens += int(usage.get("output_tokens") or 0)
        s.commit()

    app.include_router(build_org_router(get_session, current_user))
    # Explicit pilot opt-in only; never automatically activate enterprise personnel workflows.
    if enable_leave_catalog is True:
        from .leave_catalog_api import build_leave_router
        app.include_router(build_leave_router(get_session, current_user))

    # ---------------- health / auth ----------------
    @app.get("/v1/health")
    def health():
        return {"status": "ok"}

    @app.post("/v1/auth/register")
    def register(c: Credentials, s: Session = Depends(get_session)):
        email = c.email.strip().lower()
        if s.scalar(select(User).where(User.email == email)):
            raise HTTPException(409, "An account with that email already exists")
        u = User(email=email, password_hash=hash_password(c.password))
        s.add(u)
        s.flush()
        t, h, exp = new_token()
        s.add(SessionToken(token_hash=h, user_id=u.id, expires_at=exp))
        s.commit()
        return {"token": t}

    @app.post("/v1/auth/logout")
    def logout(authorization: str | None = Header(default=None), user: User = Depends(current_user), s: Session = Depends(get_session)):
        if authorization and authorization.startswith("Bearer "):
            tok = s.get(SessionToken, token_hash(authorization[7:]))
            if tok and tok.user_id == user.id:
                s.delete(tok)
                s.commit()
        return {"logged_out": True}

    @app.post("/v1/auth/password")
    def change_password(req: PasswordChangeReq, user: User = Depends(current_user), s: Session = Depends(get_session)):
        u = s.get(User, user.id)
        if not u or not verify_password(req.current_password, u.password_hash):
            raise HTTPException(401, "Current password is wrong")
        if len(req.new_password.encode()) > 72:
            raise HTTPException(400, "Password must be at most 72 bytes")
        u.password_hash = hash_password(req.new_password)
        s.commit()
        return {"updated": True}

    device_limit = RateLimiter(5, 3600)

    @app.post("/v1/auth/device")
    def device_signin(c: DeviceCredentials, request: Request, s: Session = Depends(get_session)):
        """Quiet sign-in for a phone that hasn't created an account: the app makes a random device id and secret,
        keeps them in the phone's secure storage, and gets a free-tier session. An officer can create a real account later."""
        email = f"device-{c.device_id.lower()}@devices.patrolassist.invalid"
        u = s.scalar(select(User).where(User.email == email))
        if u is None:
            # New device accounts are rate limited per network address so the AI quota can't be farmed.
            if not device_limit.allow(request.client.host if request.client else "?"):
                raise HTTPException(429, "Too many new devices from this network — try again later")
            u = User(email=email, password_hash=hash_password(c.secret))
            s.add(u)
            s.flush()
        elif not verify_password(c.secret, u.password_hash):
            raise HTTPException(401, "Device not recognized")
        t, h, exp = new_token()
        s.add(SessionToken(token_hash=h, user_id=u.id, expires_at=exp))
        s.commit()
        return {"token": t}

    @app.post("/v1/auth/logout")
    def logout(authorization: str | None = Header(default=None), user: User = Depends(current_user), s: Session = Depends(get_session)):
        if authorization and authorization.startswith("Bearer "):
            tok = s.get(SessionToken, token_hash(authorization[7:]))
            if tok and tok.user_id == user.id:
                s.delete(tok)
                s.commit()
        return {"logged_out": True}

    @app.post("/v1/auth/password")
    def change_password(req: PasswordChangeReq, user: User = Depends(current_user), s: Session = Depends(get_session)):
        u = s.get(User, user.id)
        if not u or not verify_password(req.current_password, u.password_hash):
            raise HTTPException(401, "Current password is wrong")
        if len(req.new_password.encode()) > 72:
            raise HTTPException(400, "Password must be at most 72 bytes")
        u.password_hash = hash_password(req.new_password)
        s.commit()
        return {"updated": True}

    @app.post("/v1/auth/login")
    def login(c: Credentials, request: Request, s: Session = Depends(get_session)):
        if not login_limit.allow(request.client.host if request.client else "?"):
            raise HTTPException(429, "Too many attempts — wait a few minutes")
        u = s.scalar(select(User).where(User.email == c.email.strip().lower()))
        if not u or not verify_password(c.password, u.password_hash):
            raise HTTPException(401, "Wrong email or password")
        if u.mfa_enabled and not totp.verify(u.totp_secret, c.code or ""):
            raise HTTPException(401, "mfa_required" if not c.code else "Wrong authenticator code")
        t, h, exp = new_token()
        s.add(SessionToken(token_hash=h, user_id=u.id, expires_at=exp))
        s.commit()
        return {"token": t}

    @app.post("/v1/auth/logout")
    def logout(authorization: str | None = Header(default=None), user: User = Depends(current_user), s: Session = Depends(get_session)):
        if authorization and authorization.startswith("Bearer "):
            tok = s.get(SessionToken, token_hash(authorization[7:]))
            if tok and tok.user_id == user.id:
                s.delete(tok)
                s.commit()
        return {"logged_out": True}

    @app.post("/v1/auth/password")
    def change_password(req: PasswordChangeReq, user: User = Depends(current_user), s: Session = Depends(get_session)):
        u = s.get(User, user.id)
        if not u or not verify_password(req.current_password, u.password_hash):
            raise HTTPException(401, "Current password is wrong")
        if len(req.new_password.encode()) > 72:
            raise HTTPException(400, "Password must be at most 72 bytes")
        u.password_hash = hash_password(req.new_password)
        s.commit()
        return {"updated": True}

    TIER_FEATURES = {
        "free": {"ai_assistant": True, "ai_report_polish": True, "caselaw_search": True, "offline_law_packs": True, "department_policies": False},
        "officer_pro": {"ai_assistant": True, "ai_report_polish": True, "caselaw_search": True, "offline_law_packs": True, "department_policies": False},
        "professional": {"ai_assistant": True, "ai_report_polish": True, "caselaw_search": True, "offline_law_packs": True, "department_policies": False},
        "department": {"ai_assistant": True, "ai_report_polish": True, "caselaw_search": True, "offline_law_packs": True, "department_policies": True},
    }

    @app.get("/v1/me")
    def me(user: User = Depends(current_user), s: Session = Depends(get_session)):
        used = s.scalar(select(AIUsage.count).where(AIUsage.user_id == user.id, AIUsage.day == date.today())) or 0
        return {"id": user.id, "email": user.email, "tier": user.tier, "tier_source": user.tier_source, "mfa_enabled": user.mfa_enabled,
                "ai_limit_per_day": TIERS.get(user.tier), "ai_used_today": used, "features": TIER_FEATURES.get(user.tier, TIER_FEATURES["free"])}

    # ---------------- two-step sign-in (TOTP) ----------------
    @app.post("/v1/auth/mfa/setup")
    def mfa_setup(user: User = Depends(current_user), s: Session = Depends(get_session)):
        if user.mfa_enabled:
            raise HTTPException(400, "Two-step sign-in is already on")
        u = s.get(User, user.id)
        u.totp_secret = totp.new_secret()
        s.commit()
        return {"secret": u.totp_secret, "otpauth_uri": totp.uri(u.totp_secret, u.email)}

    @app.post("/v1/auth/mfa/enable")
    def mfa_enable(req: CodeReq, user: User = Depends(current_user), s: Session = Depends(get_session)):
        u = s.get(User, user.id)
        if not totp.verify(u.totp_secret, req.code):
            raise HTTPException(400, "That code didn't match — check the time on your phone and try the newest code")
        u.mfa_enabled = True
        s.commit()
        return {"mfa_enabled": True}

    @app.post("/v1/auth/mfa/disable")
    def mfa_disable(req: CodeReq, user: User = Depends(current_user), s: Session = Depends(get_session)):
        u = s.get(User, user.id)
        if not totp.verify(u.totp_secret, req.code):
            raise HTTPException(400, "Wrong authenticator code")
        u.mfa_enabled, u.totp_secret = False, ""
        s.commit()
        return {"mfa_enabled": False}

    # ---------------- push ----------------
    @app.post("/v1/push/register")
    def push_register(req: PushReq, user: User = Depends(current_user), s: Session = Depends(get_session)):
        t = s.get(PushToken, req.token)
        if t is None:
            t = PushToken(token=req.token, user_id=user.id)
            s.add(t)
        t.user_id, t.jurisdictions, t.updated_at = user.id, req.jurisdictions, datetime.now(timezone.utc)
        s.commit()
        return {"ok": True}

    # ---------------- billing (RevenueCat webhook) ----------------
    PRODUCT_TIERS = {"officer_pro": "officer_pro", "professional": "professional"}

    @app.post("/v1/billing/revenuecat")
    def revenuecat(event: dict, authorization: str | None = Header(default=None), s: Session = Depends(get_session)):
        secret = os.environ.get("PATROLASSIST_REVENUECAT_WEBHOOK_SECRET", "")
        if not secret or not authorization or not hmac.compare_digest(authorization, f"Bearer {secret}"):
            raise HTTPException(401, "Bad webhook authorization")
        ev = event.get("event", {})
        try:
            user = s.get(User, int(ev.get("app_user_id", "")))
        except ValueError:
            user = None
        if user is None:
            return {"ignored": "unknown user"}
        kind = ev.get("type", "")
        ents = ev.get("entitlement_ids") or []
        if kind in ("INITIAL_PURCHASE", "RENEWAL", "PRODUCT_CHANGE", "UNCANCELLATION", "SUBSCRIPTION_EXTENDED"):
            best = "professional" if "professional" in ents else ("officer_pro" if "officer_pro" in ents else None)
            if best:
                user.tier, user.tier_source = PRODUCT_TIERS[best], "appstore" if ev.get("store") == "APP_STORE" else "playstore"
        elif kind in ("EXPIRATION", "REVOCATION"):
            in_dept = s.scalar(select(Membership).where(Membership.user_id == user.id))
            user.tier, user.tier_source = ("department", "department") if in_dept else ("free", "")
        elif kind in ("CANCELLATION", "BILLING_ISSUE", "SUBSCRIPTION_PAUSED"):
            # Cancelled subscriptions remain active until expiration; billing issues keep grace-period access until EXPIRATION/REVOCATION.
            pass
        s.commit()
        return {"tier": user.tier, "event": kind}

    @app.post("/v1/billing/restore")
    def restore_billing(user: User = Depends(current_user)):
        """Return server-verified subscription entitlements. Never trusts client-claimed receipts."""
        return {"tier": user.tier, "tier_source": user.tier_source, "ai_limit_per_day": TIERS.get(user.tier),
                "features": TIER_FEATURES.get(user.tier, TIER_FEATURES["free"])}

    @app.delete("/v1/me")
    def delete_me(user: User = Depends(current_user), s: Session = Depends(get_session)):
        for t in s.scalars(select(SessionToken).where(SessionToken.user_id == user.id)):
            s.delete(t)
        for a in s.scalars(select(AIUsage).where(AIUsage.user_id == user.id)):
            s.delete(a)
        for f in s.scalars(select(Feedback).where(Feedback.user_id == user.id)):
            f.user_id = None
        # Everything else that points at the user goes too, or the database refuses the delete.
        for m in s.scalars(select(Membership).where(Membership.user_id == user.id)):
            s.delete(m)
        for p in s.scalars(select(PushToken).where(PushToken.user_id == user.id)):
            s.delete(p)
        s.flush()
        s.delete(s.get(User, user.id))
        s.commit()
        return {"deleted": True}

    # ---------------- registry / coverage ----------------
    @app.get("/v1/jurisdictions")
    def list_jurisdictions(kind: str | None = None, s: Session = Depends(get_session)):
        stmt = select(Jurisdiction).order_by(Jurisdiction.kind, Jurisdiction.name)
        if kind:
            stmt = stmt.where(Jurisdiction.kind == kind)
        return [{"code": j.code, "name": j.name, "kind": j.kind, "coverage_status": j.coverage_status} for j in s.scalars(stmt)]

    @app.get("/v1/coverage")
    def coverage(s: Session = Depends(get_session)):
        out = []
        for j in s.scalars(select(Jurisdiction).order_by(Jurisdiction.code)):
            indexed = s.scalar(select(func.count(LegalRecord.id)).where(LegalRecord.jurisdiction_code == j.code))
            verified = s.scalar(select(func.count(func.distinct(LegalRecordVersion.record_id))).join(LegalRecord)
                                .where(LegalRecord.jurisdiction_code == j.code, LegalRecordVersion.verification_status == "verified"))
            sources = s.scalar(select(func.count(SourceAuthority.id)).where(SourceAuthority.jurisdiction_code == j.code))
            out.append({"code": j.code, "name": j.name, "coverage_status": j.coverage_status, "categories": j.coverage_categories,
                        "registered_sources": sources, "indexed_records": indexed, "verified_records": verified, "last_successful_sync": j.last_successful_sync})
        return {"jurisdictions": out, "note": "Coverage percentages are not shown until each jurisdiction's expected source inventory is known."}

    @app.get("/v1/sources")
    def sources(jurisdiction: str | None = None, s: Session = Depends(get_session)):
        stmt = select(SourceAuthority).order_by(SourceAuthority.id)
        if jurisdiction:
            stmt = stmt.where(SourceAuthority.jurisdiction_code == jurisdiction)
        return [{"id": x.id, "name": x.name, "url": x.url, "jurisdiction": x.jurisdiction_code, "status": x.status, "access_methods": x.access_methods} for x in s.scalars(stmt)]

    # ---------------- law ----------------
    @app.get("/v1/legal/search")
    def legal_search(q: str = Query(min_length=2), jurisdiction: list[str] = Query(...), as_of: date | None = None, s: Session = Depends(get_session)):
        try:
            hits = search(s, q, jurisdiction, as_of)
        except ValueError as e:
            raise HTTPException(400, str(e))
        results = []
        for score, rec, ver in hits:
            upcoming = pending_future_version(rec, as_of)
            results.append({
                "citation": rec.citation, "title": rec.title, "jurisdiction": rec.jurisdiction_code, "version": ver.version_number,
                "legal_status": ver.legal_status, "effective_date": ver.effective_date, "official_source_url": ver.official_source_url,
                "last_verified": ver.verified_at, "score": score,
                "summary": ver.plain_language_summary if ver.summary_review_status == "approved" else None,
                "summary_notice": None if ver.summary_review_status == "approved" else "Interpretation pending review",
                "upcoming_change_effective": upcoming.effective_date if upcoming else None,
            })
        return {"query": q, "as_of": as_of or date.today(), "results": results, "disclaimer": DISCLAIMER}

    @app.get("/v1/legal/changes")
    def legal_changes(jurisdiction: list[str] = Query(...), since: datetime | None = None, limit: int = Query(5000, le=20000), s: Session = Depends(get_session)):
        """Verified versions published after `since` — what phones download to stay current."""
        stmt = (select(LegalRecordVersion, LegalRecord).join(LegalRecord)
                .where(LegalRecord.jurisdiction_code.in_(jurisdiction), LegalRecordVersion.verification_status == "verified"))
        if since:
            stmt = stmt.where(LegalRecordVersion.verified_at > (since if since.tzinfo else since.replace(tzinfo=timezone.utc)))
        rows = s.execute(stmt.order_by(LegalRecordVersion.verified_at).limit(limit)).all()
        return {"server_time": datetime.now(timezone.utc).isoformat(), "versions": [{
            "citation": r.citation, "jurisdiction": r.jurisdiction_code, "title": r.title, "version": v.version_number,
            "official_text": v.official_text, "legal_status": v.legal_status, "effective_date": v.effective_date.isoformat() if v.effective_date else None,
            "official_source_url": v.official_source_url, "verified_at": v.verified_at.isoformat() if v.verified_at else None,
            "summary": v.plain_language_summary if v.summary_review_status == "approved" else None,
        } for v, r in rows]}

    @app.get("/v1/updates")
    def updates(jurisdiction: list[str] = Query(default=[]), limit: int = Query(100, le=500), s: Session = Depends(get_session)):
        stmt = select(UpdateItem).order_by(UpdateItem.published_at.desc()).limit(limit)
        if jurisdiction:
            stmt = stmt.where(UpdateItem.jurisdiction_code.in_([*jurisdiction, "US-ALL"]))
        return {"updates": [{"id": u.id, "headline": u.headline, "category": u.category, "jurisdiction": u.jurisdiction_code,
                             "published_at": u.published_at.isoformat(), "effective_date": u.effective_date.isoformat() if u.effective_date else None,
                             "summary": u.summary, "source_url": u.source_url, "verification": u.verification} for u in s.scalars(stmt)]}

    # ---------------- AI ----------------
    @app.post("/v1/ai/report")
    def ai_report(req: ReportReq, user: User = Depends(current_user), s: Session = Depends(get_session)):
        charge_ai(s, user)
        try:
            return ai.improve_report(req.facts, req.draft, req.person, req.terms, provider())
        except ai.AIUnavailable as e:
            raise HTTPException(503, str(e))

    @app.post("/v1/ai/assistant")
    def ai_assistant(req: AssistantReq, user: User = Depends(current_user), s: Session = Depends(get_session)):
        if not req.messages or req.messages[-1].role != "user":
            raise HTTPException(400, "Last message must be from the user")
        charge_ai(s, user)
        sources = []
        if req.jurisdictions:
            for _, rec, ver in search(s, req.messages[-1].content, req.jurisdictions)[:5]:
                sources.append({"citation": rec.citation, "jurisdiction": rec.jurisdiction_code, "text": ver.official_text, "url": ver.official_source_url,
                                "effective_date": ver.effective_date.isoformat() if ver.effective_date else None,
                                "verified_at": ver.verified_at.isoformat() if ver.verified_at else None})
        try:
            return ai.answer([m.model_dump() for m in req.messages if m.role in ("user", "assistant")], sources, req.agency, provider())
        except ai.AIUnavailable as e:
            raise HTTPException(503, str(e))

    def raw_provider():
        check_budget()
        return app.state.ai_raw_provider or ai.get_raw_provider()

    @app.post("/v1/ai/agent")
    def ai_agent(req: AgentReq, user: User = Depends(current_user), s: Session = Depends(get_session)):
        """One step of a conversation. The phone runs any tool calls and posts the results back."""
        if not req.messages or req.messages[-1].get("role") not in ("user", "tool"):
            raise HTTPException(400, "Last message must be from the user or a tool result")
        try:
            prov = raw_provider()
        except ai.AIUnavailable as e:
            raise HTTPException(503, str(e))
        # A question and the tool steps that answer it count as one use; a server that can't answer charges nothing.
        if req.messages[-1].get("role") == "user":
            charge_ai(s, user)
        try:
            out = ai.agent_turn(req.messages, req.jurisdictions, req.agency, req.today or date.today().isoformat(), prov)
        except Exception as e:  # pragma: no cover - network
            raise HTTPException(502, f"The AI service didn't answer: {type(e).__name__}")
        record_spend(s, out.pop("_usage", None))
        return out

    @app.post("/v1/ai/transcribe")
    async def ai_transcribe(file: UploadFile = File(...), user: User = Depends(current_user)):
        check_budget()
        raw = await file.read()
        if not raw:
            raise HTTPException(400, "No audio recorded")
        if len(raw) > 25 * 1024 * 1024:
            raise HTTPException(413, "Audio file too large")
        fn = app.state.ai_transcribe or ai.transcribe_audio
        try:
            text = fn(raw, file.filename or "speech.m4a", file.content_type or "audio/m4a")
        except ai.AIUnavailable as e:
            raise HTTPException(503, str(e))
        except Exception as e:  # pragma: no cover - network
            raise HTTPException(502, f"Voice transcription failed: {type(e).__name__}")
        return {"text": text}

    @app.post("/v1/ai/speak")
    def ai_speak(req: SpeakReq, user: User = Depends(current_user)):
        check_budget()
        fn = app.state.ai_speak or ai.synthesize_speech
        try:
            audio = fn(req.text, req.voice)
        except ai.AIUnavailable as e:
            raise HTTPException(503, str(e))
        except Exception as e:  # pragma: no cover - network
            raise HTTPException(502, f"Voice synthesis failed: {type(e).__name__}")
        return Response(content=audio, media_type="audio/mpeg")

    @app.post("/v1/ai/interpret")
    def ai_interpret(req: InterpretReq, user: User = Depends(current_user), s: Session = Depends(get_session)):
        """Turn an officer's description into search phrases. Never returns citations; the phone searches its own law text."""
        try:
            prov = raw_provider()
        except ai.AIUnavailable as e:
            raise HTTPException(503, str(e))
        charge_ai(s, user)
        try:
            out = ai.interpret(req.query, req.jurisdictions, prov)
        except Exception as e:  # pragma: no cover - network
            raise HTTPException(502, f"The AI service didn't answer: {type(e).__name__}")
        record_spend(s, out.pop("_usage", None))
        return out

    @app.post("/v1/ai/transcribe")
    async def ai_transcribe(file: UploadFile = File(...), user: User = Depends(current_user)):
        check_budget()
        raw = await file.read()
        if not raw:
            raise HTTPException(400, "No audio recorded")
        if len(raw) > 25 * 1024 * 1024:
            raise HTTPException(413, "Audio file too large")
        fn = app.state.ai_transcribe or ai.transcribe_audio
        try:
            text = fn(raw, file.filename or "speech.m4a", file.content_type or "audio/m4a")
        except ai.AIUnavailable as e:
            raise HTTPException(503, str(e))
        except Exception as e:  # pragma: no cover - network
            raise HTTPException(502, f"Voice transcription failed: {type(e).__name__}")
        return {"text": text}

    @app.post("/v1/ai/speak")
    def ai_speak(req: SpeakReq, user: User = Depends(current_user)):
        check_budget()
        fn = app.state.ai_speak or ai.synthesize_speech
        try:
            audio = fn(req.text, req.voice)
        except ai.AIUnavailable as e:
            raise HTTPException(503, str(e))
        except Exception as e:  # pragma: no cover - network
            raise HTTPException(502, f"Voice synthesis failed: {type(e).__name__}")
        return Response(content=audio, media_type="audio/mpeg")

    caselaw_limit = RateLimiter(120, 3600)

    @app.post("/v1/caselaw/search")
    def caselaw_search(req: CaseLawReq, user: User = Depends(current_user)):
        """Published court decisions on a topic, from CourtListener, limited to courts that matter for the officer."""
        from . import caselaw
        if not caselaw_limit.allow(f"u{user.id}"):
            raise HTTPException(429, "Too many case law searches. Try again later.")
        try:
            return caselaw.search(req.query, req.jurisdictions)
        except Exception as e:  # pragma: no cover - network
            raise HTTPException(502, f"The case law service didn't answer: {type(e).__name__}")

    # ---------------- feedback / content ----------------
    @app.post("/v1/feedback")
    def feedback(req: FeedbackReq, user: User | None = Depends(optional_user), s: Session = Depends(get_session)):
        f = Feedback(user_id=user.id if user else None, category=req.category, message=req.message)
        s.add(f)
        s.commit()
        return {"id": f.id}

    incident_limit = RateLimiter(60, 3600)

    @app.post("/v1/diagnostics/incidents")
    def report_incident(req: IncidentReq, user: User = Depends(current_user), s: Session = Depends(get_session)):
        """Deduplicated, privacy-minimized incident register with automatic recurrence reopening."""
        if not incident_limit.allow(f"inc:{user.id}"):
            raise HTTPException(429, "Too many diagnostic reports")
        fp = f"{req.subsystem}:{req.action}:{req.code}"[:120]
        now = datetime.now(timezone.utc)
        inc = s.scalar(select(DiagnosticIncident).where(DiagnosticIncident.fingerprint == fp))
        reopened = False
        if inc is None:
            inc = DiagnosticIncident(
                fingerprint=fp, subsystem=req.subsystem, action=req.action, code=req.code,
                severity=req.severity, status="contained" if req.recovery_action else "detected",
                occurrences=1, recovery_action=req.recovery_action, app_version=req.app_version,
                first_seen_at=now, last_seen_at=now,
            )
            s.add(inc)
        else:
            inc.occurrences += 1
            inc.last_seen_at = now
            if req.recovery_action:
                inc.recovery_action = req.recovery_action
            if inc.status == "resolved":
                inc.status = "detected"
                reopened = True
        s.commit()
        return {"id": inc.id, "status": inc.status, "occurrences": inc.occurrences, "reopened": reopened}

    @app.get("/v1/content/packs")
    def packs():
        """Department/agency packs and content updates served without an app release."""
        out = []
        if PACKS_DIR.exists():
            for p in sorted(PACKS_DIR.glob("*.json")):
                out.append(json.loads(p.read_text(encoding="utf-8")))
        return {"packs": out}

    _DOC_STYLE = "body{font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;max-width:740px;margin:40px auto;padding:0 20px;line-height:1.6;color:#111827}h1,h2{color:#0f172a}small{color:#475569}"

    @app.get("/privacy", response_class=HTMLResponse)
    def privacy_page():
        return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PatrolAssist AI — Privacy Policy</title><style>{_DOC_STYLE}</style></head><body>
<h1>PatrolAssist AI — Privacy Policy</h1><p><small>Last updated: December 19, 2026</small></p>
<p>PatrolAssist AI is an independent legal reference and productivity application for law enforcement officers. Reports, notes, statements, diagrams, scans, forms, and training progress are stored locally on your device. Statements are never sent to an AI service.</p>
<h2>No Ads or Tracking</h2><p>PatrolAssist AI does not use advertising IDs, third-party analytics, or cross-app tracking, and never sells your data.</p>
<h2>Online Features</h2><p>When you use the AI Assistant, optional AI Law Lookup analysis, AI narrative polish, Case Law search, law-pack update checks, or Feedback, the app connects to the PatrolAssist server (or your agency server if configured). To enforce daily AI limits without requiring sign-in, the app registers a random device identifier stored in your device Keychain. Text sent to the Assistant, optional AI Law Lookup analysis, or narrative polish is forwarded to OpenAI; case law queries are sent to CourtListener. Do not enter NCIC/CJIS records, criminal histories, or real PII into the AI Assistant or Feedback.</p>
<h2>Optional Accounts</h2><p>If you create an account, your email, hashed password, department membership, and push notification token are stored on the server.</p>
<h2>Deleting Your Data</h2><p>You can delete all local data in Settings → Your data, and delete any server account in Settings → Agency server → Delete my account. Deleting an account does not automatically cancel an Apple App Store subscription.</p>
<h2>Contact</h2><p>Report privacy questions or issues in Settings → Feedback or at <a href="https://github.com/robertrichards45/PatrolAssist-AI/issues">github.com/robertrichards45/PatrolAssist-AI/issues</a>.</p>
</body></html>"""

    @app.get("/terms", response_class=HTMLResponse)
    def terms_page():
        return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PatrolAssist AI — Terms &amp; Disclaimers</title><style>{_DOC_STYLE}</style></head><body>
<h1>PatrolAssist AI — Terms &amp; Disclaimers</h1><p><small>Last updated: December 19, 2026</small></p>
<p>PatrolAssist AI is an independent reference and productivity tool. It is not affiliated with, endorsed by, or an official publication of any government agency.</p>
<h2>No Legal Advice or Enforcement Authority</h2><p>Statutes, summaries, elements checklists, case law excerpts, and AI responses are for general educational reference only. They do not constitute legal advice, establish probable cause or reasonable suspicion, or determine enforcement authority. Always verify against official publications, agency policy, supervisors, and legal counsel.</p>
<h2>AI Limitations</h2><p>AI-generated explanations and draft narrative polish may contain errors. You are responsible for reviewing and verifying all reports, citations, and decisions before official use.</p>
<h2>Restricted Data</h2><p>PatrolAssist AI is not a CJIS-certified or agency-authorized records management system. Do not submit NCIC/CJIS records, classified data, or real personal identifying information to the AI Assistant or Feedback.</p>
<h2>Officer Safety</h2><p>Do not interact with PatrolAssist AI while driving or when device use would compromise safety.</p>
</body></html>"""

    return app
# Run with:  uvicorn app.main:create_app --factory --reload
