from __future__ import annotations

from contextlib import asynccontextmanager
from datetime import date

from fastapi import Depends, FastAPI, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import guard
from .db import Base, make_engine, make_session_factory
from .legal import pending_future_version, search, version_as_of
from .models import Jurisdiction, LegalRecord, LegalRecordVersion, SourceAuthority
from .registry import seed_registries

DISCLAIMER = (
    "Reference information only. Not legal advice and not a determination of enforcement authority. "
    "Verify against the official source and your agency's policy."
)


def create_app(database_url: str | None = None) -> FastAPI:
    guard.assert_not_original_mcpd()
    if database_url:
        marker = guard.find_forbidden_marker(database_url)
        if marker:
            raise guard.OriginalMCPDAccessError(f"database_url references original MCPD ('{marker}')")
    engine = make_engine(database_url)
    SessionLocal = make_session_factory(engine)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        Base.metadata.create_all(engine)  # Alembic migrations replace this in Phase 1b
        with SessionLocal.begin() as s:
            seed_registries(s)
        yield

    app = FastAPI(title="PatrolAssist AI API", version="0.1.0", lifespan=lifespan)
    app.state.session_factory = SessionLocal

    def get_session():
        with SessionLocal() as s:
            yield s

    @app.get("/v1/health")
    def health():
        return {"status": "ok"}

    @app.get("/v1/jurisdictions")
    def list_jurisdictions(kind: str | None = None, s: Session = Depends(get_session)):
        stmt = select(Jurisdiction).order_by(Jurisdiction.kind, Jurisdiction.name)
        if kind:
            stmt = stmt.where(Jurisdiction.kind == kind)
        return [{"code": j.code, "name": j.name, "kind": j.kind, "coverage_status": j.coverage_status}
                for j in s.scalars(stmt)]

    @app.get("/v1/coverage")
    def coverage(s: Session = Depends(get_session)):
        """Honest coverage dashboard: counts only, no invented percentages."""
        out = []
        for j in s.scalars(select(Jurisdiction).order_by(Jurisdiction.code)):
            indexed = s.scalar(select(func.count(LegalRecord.id)).where(LegalRecord.jurisdiction_code == j.code))
            verified = s.scalar(
                select(func.count(func.distinct(LegalRecordVersion.record_id)))
                .join(LegalRecord).where(LegalRecord.jurisdiction_code == j.code,
                                         LegalRecordVersion.verification_status == "verified"))
            sources = s.scalar(select(func.count(SourceAuthority.id)).where(SourceAuthority.jurisdiction_code == j.code))
            out.append({"code": j.code, "name": j.name, "coverage_status": j.coverage_status,
                        "categories": j.coverage_categories, "registered_sources": sources,
                        "indexed_records": indexed, "verified_records": verified,
                        "last_successful_sync": j.last_successful_sync})
        return {"jurisdictions": out,
                "note": "Coverage percentages are not shown until each jurisdiction's expected source inventory is known."}

    @app.get("/v1/sources")
    def sources(jurisdiction: str | None = None, s: Session = Depends(get_session)):
        stmt = select(SourceAuthority).order_by(SourceAuthority.id)
        if jurisdiction:
            stmt = stmt.where(SourceAuthority.jurisdiction_code == jurisdiction)
        return [{"id": x.id, "name": x.name, "url": x.url, "jurisdiction": x.jurisdiction_code,
                 "status": x.status, "access_methods": x.access_methods} for x in s.scalars(stmt)]

    @app.get("/v1/legal/search")
    def legal_search(q: str = Query(min_length=2), jurisdiction: list[str] = Query(...),
                     as_of: date | None = None, s: Session = Depends(get_session)):
        try:
            hits = search(s, q, jurisdiction, as_of)
        except ValueError as e:
            raise HTTPException(400, str(e))
        results = []
        for score, rec, ver in hits:
            upcoming = pending_future_version(rec, as_of)
            results.append({
                "citation": rec.citation, "title": rec.title, "jurisdiction": rec.jurisdiction_code,
                "version": ver.version_number, "legal_status": ver.legal_status,
                "effective_date": ver.effective_date, "official_source_url": ver.official_source_url,
                "last_verified": ver.verified_at, "score": score,
                "summary": ver.plain_language_summary if ver.summary_review_status == "approved" else None,
                "summary_notice": None if ver.summary_review_status == "approved" else "Interpretation pending review",
                "upcoming_change_effective": upcoming.effective_date if upcoming else None,
            })
        return {"query": q, "as_of": as_of or date.today(), "results": results, "disclaimer": DISCLAIMER}

    return app
# Run with:  uvicorn app.main:create_app --factory --reload
