"""Versioned legal-record operations: ingest, verify, as-of-date lookup, search.

Every change is additive. Ingesting text identical to the latest version is a
no-op; different text creates a new unverified version that must be verified
before it is served.
"""
from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from datetime import date, datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import AuditLog, LegalRecord, LegalRecordVersion


def checksum(text: str) -> str:
    normalized = re.sub(r"\s+", " ", text).strip()
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


@dataclass
class IngestResult:
    record: LegalRecord
    version: LegalRecordVersion
    created_new_version: bool


def ingest_official_text(
    session: Session,
    *,
    jurisdiction_code: str,
    citation: str,
    title: str,
    official_text: str,
    source_id: str,
    official_source_url: str,
    effective_date: date | None = None,
    legal_status: str = "in_effect",
    category: str = "",
    actor: str = "ingestion",
) -> IngestResult:
    if not official_text.strip():
        raise ValueError("official_text is required; summaries are never stored as law")
    record = session.scalar(
        select(LegalRecord).where(LegalRecord.jurisdiction_code == jurisdiction_code, LegalRecord.citation == citation)
    )
    if record is None:
        record = LegalRecord(jurisdiction_code=jurisdiction_code, citation=citation, title=title,
                             category=category, source_id=source_id)
        session.add(record)
        session.flush()
    digest = checksum(official_text)
    latest = record.versions[-1] if record.versions else None
    if latest is not None and latest.content_checksum == digest and latest.effective_date == effective_date \
            and latest.legal_status == legal_status:
        return IngestResult(record, latest, False)
    version = LegalRecordVersion(
        record=record,
        version_number=(latest.version_number + 1) if latest else 1,
        official_text=official_text,
        legal_status=legal_status,
        effective_date=effective_date,
        official_source_url=official_source_url,
        content_checksum=digest,
        verification_status="unverified",
    )
    session.add(version)
    session.add(AuditLog(actor=actor, action="legal.version_created", subject=f"{jurisdiction_code} {citation}",
                         detail={"version": version.version_number, "checksum": digest,
                                 "previous_checksum": latest.content_checksum if latest else None}))
    session.flush()
    return IngestResult(record, version, True)


def mark_verified(session: Session, version: LegalRecordVersion, actor: str) -> None:
    version.verification_status = "verified"
    version.verified_at = datetime.now(timezone.utc)
    session.add(AuditLog(actor=actor, action="legal.version_verified",
                         subject=f"{version.record.jurisdiction_code} {version.record.citation}",
                         detail={"version": version.version_number}))


SERVABLE_STATUSES = {"in_effect", "future_effective", "suspended", "enjoined", "repealed", "superseded"}


def version_as_of(record: LegalRecord, as_of: date | None = None) -> LegalRecordVersion | None:
    """Latest VERIFIED version whose effective date is on/before `as_of` (default: today).

    Proposed/pending legislation is never returned as law.
    """
    as_of = as_of or date.today()
    candidates = [
        v for v in record.versions
        if v.verification_status == "verified"
        and v.legal_status in SERVABLE_STATUSES
        and (v.effective_date is None or v.effective_date <= as_of)
    ]
    return candidates[-1] if candidates else None


def pending_future_version(record: LegalRecord, as_of: date | None = None) -> LegalRecordVersion | None:
    as_of = as_of or date.today()
    future = [v for v in record.versions if v.verification_status == "verified"
              and v.effective_date is not None and v.effective_date > as_of]
    return future[0] if future else None


_TOKEN = re.compile(r"[a-z0-9]+")


def search(session: Session, query: str, jurisdictions: list[str], as_of: date | None = None, limit: int = 20):
    """Simple keyword + exact-citation search over verified records.

    Placeholder for the hybrid (full-text + semantic) search planned in Phase 2;
    the contract — verified-only, jurisdiction-filtered, as-of-date aware — is final.
    """
    if not jurisdictions:
        raise ValueError("At least one jurisdiction is required; there is no default jurisdiction")
    q_tokens = set(_TOKEN.findall(query.lower()))
    records = session.scalars(select(LegalRecord).where(LegalRecord.jurisdiction_code.in_(jurisdictions))).all()
    scored = []
    for rec in records:
        ver = version_as_of(rec, as_of)
        if ver is None:
            continue
        if query.strip().lower() == rec.citation.lower():
            score = 1000
        else:
            hay = set(_TOKEN.findall(f"{rec.citation} {rec.title} {ver.official_text}".lower()))
            score = len(q_tokens & hay)
        if score:
            scored.append((score, rec, ver))
    scored.sort(key=lambda t: (-t[0], t[1].citation))
    return scored[:limit]
