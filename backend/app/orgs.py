"""Department Edition API: organizations, invite codes, roles, department packs, policy library.

Officers' reports never go to the server; a department only shares its own
policies and wording pack with its members.
"""
from __future__ import annotations

import hashlib
import secrets
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import AuditLog, Membership, PushOutbox, Organization, Policy, PolicyVersion, User

ROLES = ("member", "supervisor", "org_admin")
PACK_KEYS = {"label", "terms", "reportSections", "incidentTypes", "suggestedJurisdictions", "notes", "requiredItems"}


def _code_hash(code: str) -> str:
    return hashlib.sha256(code.strip().upper().encode()).hexdigest()


def _new_code() -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O/1/I confusion
    return "-".join("".join(secrets.choice(alphabet) for _ in range(4)) for _ in range(3))


class OrgCreate(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    agency_type: str = Field(default="", max_length=60)


class JoinReq(BaseModel):
    code: str = Field(min_length=6, max_length=40)


class RoleReq(BaseModel):
    email: str
    role: str


class PolicyReq(BaseModel):
    number: str = Field(min_length=1, max_length=40)
    title: str = Field(min_length=1, max_length=300)
    category: str = Field(default="General", max_length=60)
    text: str = Field(min_length=1, max_length=200_000)
    effective_date: date | None = None
    change_note: str = Field(default="", max_length=2000)


def build_router(get_session, current_user) -> APIRouter:
    r = APIRouter(prefix="/v1/orgs")

    def membership(s: Session, user: User, org_id: int, need: str = "member") -> Membership:
        m = s.scalar(select(Membership).where(Membership.user_id == user.id, Membership.org_id == org_id))
        if not m or ROLES.index(m.role) < ROLES.index(need):
            raise HTTPException(403, "Not allowed for your role in this department")
        return m

    @r.post("")
    def create(req: OrgCreate, user: User = Depends(current_user), s: Session = Depends(get_session)):
        code = _new_code()
        org = Organization(name=req.name.strip(), agency_type=req.agency_type, invite_code_hash=_code_hash(code), pack={})
        s.add(org)
        s.flush()
        s.add(Membership(user_id=user.id, org_id=org.id, role="org_admin"))
        if user.tier == "free":
            user.tier = "department"
        s.add(AuditLog(actor=user.email, action="org.created", subject=org.name, detail={"org_id": org.id}))
        s.commit()
        return {"id": org.id, "name": org.name, "invite_code": code, "note": "Share this code with your officers. It is shown only once; rotate it to get a new one."}

    @r.post("/{org_id}/rotate-code")
    def rotate(org_id: int, user: User = Depends(current_user), s: Session = Depends(get_session)):
        membership(s, user, org_id, "org_admin")
        code = _new_code()
        s.get(Organization, org_id).invite_code_hash = _code_hash(code)
        s.commit()
        return {"invite_code": code}

    @r.post("/join")
    def join(req: JoinReq, user: User = Depends(current_user), s: Session = Depends(get_session)):
        org = s.scalar(select(Organization).where(Organization.invite_code_hash == _code_hash(req.code)))
        if not org:
            raise HTTPException(404, "That department code isn't valid")
        if not s.scalar(select(Membership).where(Membership.user_id == user.id, Membership.org_id == org.id)):
            s.add(Membership(user_id=user.id, org_id=org.id, role="member"))
            if user.tier == "free":
                user.tier = "department"
            s.commit()
        return {"id": org.id, "name": org.name}

    @r.get("/mine")
    def mine(user: User = Depends(current_user), s: Session = Depends(get_session)):
        rows = s.execute(select(Organization, Membership.role).join(Membership, Membership.org_id == Organization.id).where(Membership.user_id == user.id)).all()
        return {"orgs": [{"id": o.id, "name": o.name, "agency_type": o.agency_type, "role": role, "pack": o.pack} for o, role in rows]}

    @r.post("/{org_id}/leave")
    def leave(org_id: int, user: User = Depends(current_user), s: Session = Depends(get_session)):
        m = membership(s, user, org_id)
        s.delete(m)
        s.commit()
        return {"left": True}

    @r.put("/{org_id}/pack")
    def set_pack(org_id: int, pack: dict, user: User = Depends(current_user), s: Session = Depends(get_session)):
        membership(s, user, org_id, "org_admin")
        unknown = set(pack) - PACK_KEYS
        if unknown:
            raise HTTPException(400, f"Unknown pack fields: {', '.join(sorted(unknown))}")
        s.get(Organization, org_id).pack = pack
        s.add(AuditLog(actor=user.email, action="org.pack_updated", subject=str(org_id), detail={}))
        s.commit()
        return {"ok": True}

    @r.put("/{org_id}/roles")
    def set_role(org_id: int, req: RoleReq, user: User = Depends(current_user), s: Session = Depends(get_session)):
        membership(s, user, org_id, "org_admin")
        if req.role not in ROLES:
            raise HTTPException(400, "Role must be member, supervisor or org_admin")
        target = s.scalar(select(User).where(User.email == req.email.strip().lower()))
        m = target and s.scalar(select(Membership).where(Membership.user_id == target.id, Membership.org_id == org_id))
        if not m:
            raise HTTPException(404, "That person isn't a member of this department")
        m.role = req.role
        s.commit()
        return {"ok": True}

    @r.post("/{org_id}/policies/import")
    async def import_policies(org_id: int, file: UploadFile = File(...), user: User = Depends(current_user), s: Session = Depends(get_session)):
        """Split an uploaded policy manual into draft policies. Publishes nothing; the supervisor reviews first."""
        from . import policy_import as pi
        membership(s, user, org_id, "supervisor")
        data = await file.read(pi.MAX_BYTES + 1)
        try:
            text = pi.extract_text(file.filename or "", data)
            drafts = pi.split_policies(text, (file.filename or "Imported policy").rsplit(".", 1)[0])
        except pi.ImportError_ as e:
            raise HTTPException(400, str(e))
        except Exception as e:  # unreadable or damaged file
            raise HTTPException(400, f"Couldn't read that file ({type(e).__name__}). Try exporting it again as PDF or Word.")
        s.add(AuditLog(actor=user.email, action="policy.import_previewed", subject=f"org {org_id}", detail={"file": file.filename, "drafts": len(drafts)}))
        s.commit()
        return {"drafts": drafts}

    @r.post("/{org_id}/policies")
    def publish_policy(org_id: int, req: PolicyReq, user: User = Depends(current_user), s: Session = Depends(get_session)):
        membership(s, user, org_id, "supervisor")
        p = s.scalar(select(Policy).where(Policy.org_id == org_id, Policy.number == req.number.strip()))
        if p is None:
            p = Policy(org_id=org_id, number=req.number.strip(), title=req.title, category=req.category)
            s.add(p)
            s.flush()
        else:
            p.title, p.category = req.title, req.category
        v = PolicyVersion(policy_id=p.id, version=(p.versions[-1].version + 1) if p.versions else 1, text=req.text,
                          effective_date=req.effective_date, change_note=req.change_note, published_by=user.email)
        s.add(v)
        s.add(PushOutbox(org_id=org_id, kind="policy", text=f"{p.number} {p.title} v{v.version}"))
        s.add(AuditLog(actor=user.email, action="policy.published", subject=f"org {org_id} {p.number}", detail={"version": v.version}))
        s.commit()
        return {"policy_id": p.id, "version": v.version}

    @r.post("/{org_id}/policies/{number}/rescind")
    def rescind(org_id: int, number: str, user: User = Depends(current_user), s: Session = Depends(get_session)):
        membership(s, user, org_id, "supervisor")
        p = s.scalar(select(Policy).where(Policy.org_id == org_id, Policy.number == number))
        if not p or not p.versions:
            raise HTTPException(404)
        p.versions[-1].status = "rescinded"
        s.commit()
        return {"ok": True}

    @r.get("/{org_id}/policies")
    def list_policies(org_id: int, since: datetime | None = None, user: User = Depends(current_user), s: Session = Depends(get_session)):
        membership(s, user, org_id)
        out = []
        for p in s.scalars(select(Policy).where(Policy.org_id == org_id).order_by(Policy.number)):
            if not p.versions:
                continue
            cur = p.versions[-1]
            pub = cur.published_at if cur.published_at.tzinfo else cur.published_at.replace(tzinfo=timezone.utc)
            out.append({"number": p.number, "title": p.title, "category": p.category, "version": cur.version, "text": cur.text,
                        "effective_date": cur.effective_date.isoformat() if cur.effective_date else None, "change_note": cur.change_note,
                        "published_at": pub.isoformat(), "status": cur.status,
                        "changed_since": bool(since and pub > (since if since.tzinfo else since.replace(tzinfo=timezone.utc))),
                        "history": [{"version": v.version, "published_at": v.published_at.isoformat(), "change_note": v.change_note, "status": v.status} for v in p.versions]})
        return {"server_time": datetime.now(timezone.utc).isoformat(), "policies": out}

    return r
