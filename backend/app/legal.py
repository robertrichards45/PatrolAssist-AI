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
_STOP = {"the", "a", "an", "of", "to", "in", "on", "for", "or", "and", "is", "what", "how", "when", "can", "i", "my", "law", "laws", "about", "does", "do", "with", "by", "be", "it"}


def _load_synonyms() -> dict[str, list[str]]:
    import json
    from pathlib import Path
    raw = json.loads((Path(__file__).parent / "data" / "search_synonyms.json").read_text(encoding="utf-8"))
    return {k: v for k, v in raw.items() if not k.startswith("_")}


SYNONYMS = _load_synonyms()


def expand_query(query: str) -> list[str]:
    """Query terms plus statute-language synonyms for plain words officers use."""
    q = query.lower()
    terms = [t for t in _TOKEN.findall(q) if t not in _STOP]
    extra: list[str] = []
    for key, syns in SYNONYMS.items():
        if re.search(rf"\b{re.escape(key)}\b", q):
            for phrase in syns:
                extra.extend(t for t in _TOKEN.findall(phrase) if t not in _STOP)
    return list(dict.fromkeys(terms + extra))


def _stem(t: str) -> str:
    for suf in ("ing", "ies", "es", "ed", "s"):
        if len(t) > len(suf) + 3 and t.endswith(suf):
            return t[: -len(suf)]
    return t


def bm25_rank(query: str, docs: list[tuple[str, str, str]], k1: float = 1.4, b: float = 0.75) -> list[tuple[float, int]]:
    """docs = (citation, title, text). Title terms count 3x. Exact citation match wins outright."""
    import math
    qn = query.strip().lower().replace("§", "").replace("  ", " ")
    q_terms = [_stem(t) for t in expand_query(query)]
    if not q_terms and not qn:
        return []
    toks = []
    for cit, title, text in docs:
        tt = [_stem(x) for x in _TOKEN.findall(title.lower())]
        bt = [_stem(x) for x in _TOKEN.findall(text.lower())]
        toks.append(tt * 3 + bt + [_stem(x) for x in _TOKEN.findall(cit.lower())])
    n = len(docs) or 1
    avg = sum(len(t) for t in toks) / n or 1
    df: dict[str, int] = {}
    for t in toks:
        for term in set(t):
            df[term] = df.get(term, 0) + 1
    out = []
    for i, (cit, _, _) in enumerate(docs):
        c = cit.lower().replace("§", "").strip()
        if qn and (qn == c or qn.replace(" ", "") == c.replace(" ", "")):
            out.append((1000.0, i))
            continue
        tf: dict[str, int] = {}
        for term in toks[i]:
            tf[term] = tf.get(term, 0) + 1
        score = 0.0
        for term in q_terms:
            f = tf.get(term, 0)
            if not f:
                continue
            idf = math.log(1 + (n - df[term] + 0.5) / (df[term] + 0.5))
            score += idf * f * (k1 + 1) / (f + k1 * (1 - b + b * len(toks[i]) / avg))
        if score > 0:
            out.append((round(score, 4), i))
    out.sort(key=lambda x: -x[0])
    return out


def search(session: Session, query: str, jurisdictions: list[str], as_of: date | None = None, limit: int = 20):
    """Ranked (BM25 + synonyms + exact citation) search over VERIFIED versions only,
    filtered to the officer's jurisdictions and the version in force on `as_of`."""
    if not jurisdictions:
        raise ValueError("At least one jurisdiction is required; there is no default jurisdiction")
    records = session.scalars(select(LegalRecord).where(LegalRecord.jurisdiction_code.in_(jurisdictions))).all()
    pairs = [(rec, ver) for rec in records if (ver := version_as_of(rec, as_of)) is not None]
    ranked = bm25_rank(query, [(r.citation, r.title, v.official_text) for r, v in pairs])
    return [(score, pairs[i][0], pairs[i][1]) for score, i in ranked[:limit]]
