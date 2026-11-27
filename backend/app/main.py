from __future__ import annotations

import json
from contextlib import asynccontextmanager
from datetime import date, datetime, timezone
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import ai, guard
from .admin import router as admin_router
from .db import Base, make_engine, make_session_factory
from .legal import pending_future_version, search, version_as_of
from .models import TIERS, AIUsage, Feedback, Jurisdiction, LegalRecord, LegalRecordVersion, SessionToken, SourceAuthority, UpdateItem, User
from .registry import seed_registries
from .security import RateLimiter, hash_password, new_token, token_hash, verify_password

DISCLAIMER = (
    "Reference information only. Not legal advice and not a determination of enforcement authority. "
    "Verify against the official source and your agency's policy."
)
PACKS_DIR = Path(__file__).parent / "data" / "packs"


class Credentials(BaseModel):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=10, max_length=200)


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


class FeedbackReq(BaseModel):
    category: str = Field(max_length=60)
    message: str = Field(min_length=1, max_length=4000)


def create_app(database_url: str | None = None) -> FastAPI:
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
        return app.state.ai_provider or ai.get_provider()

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

    @app.post("/v1/auth/login")
    def login(c: Credentials, request: Request, s: Session = Depends(get_session)):
        if not login_limit.allow(request.client.host if request.client else "?"):
            raise HTTPException(429, "Too many attempts — wait a few minutes")
        u = s.scalar(select(User).where(User.email == c.email.strip().lower()))
        if not u or not verify_password(c.password, u.password_hash):
            raise HTTPException(401, "Wrong email or password")
        t, h, exp = new_token()
        s.add(SessionToken(token_hash=h, user_id=u.id, expires_at=exp))
        s.commit()
        return {"token": t}

    @app.get("/v1/me")
    def me(user: User = Depends(current_user), s: Session = Depends(get_session)):
        used = s.scalar(select(AIUsage.count).where(AIUsage.user_id == user.id, AIUsage.day == date.today())) or 0
        return {"email": user.email, "tier": user.tier, "ai_limit_per_day": TIERS.get(user.tier), "ai_used_today": used}

    @app.delete("/v1/me")
    def delete_me(user: User = Depends(current_user), s: Session = Depends(get_session)):
        for t in s.scalars(select(SessionToken).where(SessionToken.user_id == user.id)):
            s.delete(t)
        for a in s.scalars(select(AIUsage).where(AIUsage.user_id == user.id)):
            s.delete(a)
        for f in s.scalars(select(Feedback).where(Feedback.user_id == user.id)):
            f.user_id = None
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

    # ---------------- feedback / content ----------------
    @app.post("/v1/feedback")
    def feedback(req: FeedbackReq, user: User | None = Depends(optional_user), s: Session = Depends(get_session)):
        f = Feedback(user_id=user.id if user else None, category=req.category, message=req.message)
        s.add(f)
        s.commit()
        return {"id": f.id}

    @app.get("/v1/content/packs")
    def packs():
        """Department/agency packs and content updates served without an app release."""
        out = []
        if PACKS_DIR.exists():
            for p in sorted(PACKS_DIR.glob("*.json")):
                out.append(json.loads(p.read_text(encoding="utf-8")))
        return {"packs": out}

    return app
# Run with:  uvicorn app.main:create_app --factory --reload
