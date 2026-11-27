"""Continuous Intelligence Engine: watch official sources, detect changes, route them
through review, publish verified versions, and propagate to dependent content.

Flow:  MonitorJob (scheduled) → fetch → adapter → compare with current version
       → DetectedChange (pending) → review/auto-publish by risk → LegalRecordVersion
       (verified) → UpdateItem for officers + dependent content flagged → phones sync.

Nothing is published silently: every step writes the audit log, failures back off
and are surfaced, and a failed source never makes stale content look current.
"""
from __future__ import annotations

import hashlib
import re
from datetime import datetime, timedelta, timezone
from typing import Callable

from sqlalchemy import select
from sqlalchemy.orm import Session

from .adapters import AdapterError, parse
from .legal import checksum, ingest_official_text, mark_verified
from .models import AuditLog, ContentDependency, PushOutbox, DetectedChange, Jurisdiction, LegalRecord, MonitorJob, SourceAuthority, UpdateItem

Fetcher = Callable[[str], bytes]
MAX_BACKOFF = timedelta(hours=24)
STALE_AFTER_FAILURES = 3


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _aware(dt: datetime | None) -> datetime | None:
    return dt.replace(tzinfo=timezone.utc) if dt is not None and dt.tzinfo is None else dt


def default_fetcher(url: str) -> bytes:  # pragma: no cover - network
    import httpx
    r = httpx.get(url, timeout=30, follow_redirects=True, headers={"User-Agent": "PatrolAssistAI-monitor/1.0 (+official-source monitoring)"})
    r.raise_for_status()
    return r.content


def _normalize(t: str) -> str:
    return re.sub(r"\s+", " ", t).strip().lower()


def classify(old: str, new: str) -> str:
    """'editorial' when only punctuation/case/whitespace changed, else 'substantive'."""
    if not old:
        return "new"
    strip = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())
    return "editorial" if strip(old) == strip(new) else "substantive"


def run_job(s: Session, job: MonitorJob, fetch: Fetcher, now: datetime | None = None) -> list[DetectedChange]:
    now = now or now_utc()
    job.last_attempt = now
    try:
        body = fetch(job.url)
        provisions = parse(job.adapter, body, citation_hint=job.citation_hint, title_hint=job.title_hint, fetch=fetch, options=job.options or {}, page_url=job.url)
    except (AdapterError, Exception) as e:  # noqa: BLE001 - every failure must be recorded, never swallowed
        job.failures += 1
        job.last_error = f"{type(e).__name__}: {e}"[:2000]
        backoff = min(timedelta(minutes=job.interval_minutes) * (2 ** (job.failures - 1)), MAX_BACKOFF)
        job.next_run = now + max(backoff, timedelta(minutes=5))
        s.add(AuditLog(actor="monitor", action="monitor.failure", subject=job.url, detail={"failures": job.failures, "error": job.last_error}))
        if job.failures >= STALE_AFTER_FAILURES:
            j = s.get(Jurisdiction, job.jurisdiction_code)
            if j and j.coverage_status not in ("not_yet_integrated",):
                j.coverage_status = "stale"
        return []

    job.failures = 0
    job.last_error = ""
    job.last_success = now
    job.next_run = now + timedelta(minutes=job.interval_minutes)
    digest = hashlib.sha256(b"".join(_normalize(p.text).encode() for p in provisions)).hexdigest()
    if digest == job.last_checksum:
        return []
    job.last_checksum = digest

    found: list[DetectedChange] = []
    for p in provisions:
        rec = s.scalar(select(LegalRecord).where(LegalRecord.jurisdiction_code == job.jurisdiction_code, LegalRecord.citation == p.citation))
        latest = rec.versions[-1] if rec and rec.versions else None
        if latest and latest.content_checksum == checksum(p.text) and latest.legal_status == p.legal_status:
            continue
        # A reviewer already rejected this exact text: don't re-queue it.
        rejected = s.scalars(select(DetectedChange).where(DetectedChange.jurisdiction_code == job.jurisdiction_code, DetectedChange.citation == p.citation, DetectedChange.status == "rejected")).all()
        if any(checksum(r.official_text) == checksum(p.text) for r in rejected):
            continue
        already = s.scalar(select(DetectedChange).where(DetectedChange.job_id == job.id, DetectedChange.citation == p.citation, DetectedChange.status == "pending"))
        if already:
            already.official_text, already.detected_at = p.text, now
            continue
        kind = classify(latest.official_text if latest else "", p.text)
        ch = DetectedChange(job_id=job.id, jurisdiction_code=job.jurisdiction_code, citation=p.citation, title=p.title,
                            official_text=p.text, previous_text=latest.official_text if latest else "", effective_date=p.effective_date,
                            legal_status=p.legal_status, source_url=p.source_url or job.url, change_kind=kind,
                            risk="low" if kind == "editorial" else "authoritative", detected_at=now)
        s.add(ch)
        found.append(ch)
        s.add(AuditLog(actor="monitor", action="monitor.change_detected", subject=f"{job.jurisdiction_code} {p.citation}", detail={"kind": kind}))
    s.flush()
    return found


def run_due_jobs(s: Session, fetch: Fetcher = default_fetcher, now: datetime | None = None, auto_publish: bool = True) -> dict:
    """Run every enabled job whose next_run has arrived. Official source text from a
    verified source is published automatically; interpretations never are."""
    now = now or now_utc()
    jobs = [j for j in s.scalars(select(MonitorJob).where(MonitorJob.enabled.is_(True))) if _aware(j.next_run) <= now]
    stats = {"jobs": 0, "changes": 0, "published": 0, "failures": 0}
    for job in jobs:
        stats["jobs"] += 1
        changes = run_job(s, job, fetch, now)
        if job.failures:
            stats["failures"] += 1
        stats["changes"] += len(changes)
        if auto_publish:
            src = s.get(SourceAuthority, job.source_id)
            for ch in changes:
                if src and src.status == "verified":
                    publish(s, ch, reviewer="auto:verified-source")
                    stats["published"] += 1
    return stats


def publish(s: Session, ch: DetectedChange, reviewer: str, note: str = "") -> None:
    """Publish a detected change as a verified version, notify officers, flag dependent content."""
    if ch.status != "pending":
        raise ValueError(f"Change {ch.id} is already {ch.status}")
    job = s.get(MonitorJob, ch.job_id)
    res = ingest_official_text(s, jurisdiction_code=ch.jurisdiction_code, citation=ch.citation, title=ch.title,
                               official_text=ch.official_text, source_id=job.source_id, official_source_url=ch.source_url,
                               effective_date=ch.effective_date, legal_status=ch.legal_status, actor=reviewer)
    mark_verified(s, res.version, actor=reviewer)
    ch.status, ch.reviewer, ch.review_note = "published", reviewer, note

    kind_text = {"new": "added", "substantive": "amended", "editorial": "corrected (editorial)"}.get(ch.change_kind, "updated")
    if ch.change_kind != "editorial":
        s.add(PushOutbox(jurisdiction_code=ch.jurisdiction_code, kind="law", text=f"{ch.citation} {kind_text}"))
        s.add(UpdateItem(
            headline=f"{ch.citation} {kind_text}" if ch.legal_status != "repealed" else f"{ch.citation} repealed",
            category=job.category, jurisdiction_code=ch.jurisdiction_code, effective_date=ch.effective_date,
            summary=f"{ch.title}. Official text updated from the source; plain-language interpretation pending review.",
            source_url=ch.source_url,
        ))
    deps = s.scalars(select(ContentDependency).where(ContentDependency.jurisdiction_code == ch.jurisdiction_code, ContentDependency.citation == ch.citation)).all()
    for d in deps:
        d.status = "update_available"
    s.add(AuditLog(actor=reviewer, action="monitor.published", subject=f"{ch.jurisdiction_code} {ch.citation}",
                   detail={"change_id": ch.id, "dependents_flagged": [d.content_key for d in deps]}))

    j = s.get(Jurisdiction, ch.jurisdiction_code)
    if j:
        j.last_successful_sync = now_utc()
        if j.coverage_status in ("not_yet_integrated", "source_configured", "stale"):
            j.coverage_status = "initial_ingestion"


def reject(s: Session, ch: DetectedChange, reviewer: str, note: str) -> None:
    if ch.status != "pending":
        raise ValueError(f"Change {ch.id} is already {ch.status}")
    ch.status, ch.reviewer, ch.review_note = "rejected", reviewer, note
    s.add(AuditLog(actor=reviewer, action="monitor.rejected", subject=f"{ch.jurisdiction_code} {ch.citation}", detail={"note": note}))


def freshness(s: Session, now: datetime | None = None) -> list[dict]:
    """Per-job freshness: a job overdue by more than 2x its interval, or failing, is not 'current'."""
    now = now or now_utc()
    out = []
    for j in s.scalars(select(MonitorJob).order_by(MonitorJob.id)):
        last = _aware(j.last_success)
        overdue = last is None or (now - last) > timedelta(minutes=j.interval_minutes * 2)
        state = "failing" if j.failures else ("never_checked" if last is None else ("overdue" if overdue else "current"))
        out.append({"job_id": j.id, "url": j.url, "jurisdiction": j.jurisdiction_code, "state": state,
                    "last_success": last, "failures": j.failures, "last_error": j.last_error})
    return out
