"""Core data model: jurisdictions, source authorities, versioned legal records, audit log.

Design rules (from the V2.0 directive):
- Every legal record is tied to a jurisdiction and an official source.
- Text changes create a NEW version; old versions are never overwritten or deleted.
- Only records with verification_status == "verified" are served as reference results.
- Effective dates are first-class so date-specific ("what was the law on the
  incident date?") lookups are possible.
"""
from __future__ import annotations

from datetime import date, datetime, timezone

from sqlalchemy import JSON, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


COVERAGE_STATUSES = (
    "not_yet_integrated",
    "source_configured",
    "initial_ingestion",
    "partial_coverage",
    "verification_in_progress",
    "verified_for_listed_categories",
    "stale",
    "temporarily_unavailable",
)

VERIFICATION_STATUSES = ("unverified", "pending_review", "verified", "rejected", "withdrawn")

LEGAL_STATUSES = (
    "introduced", "pending", "passed", "enacted", "future_effective", "in_effect",
    "suspended", "enjoined", "repealed", "superseded",
)


class Jurisdiction(Base):
    __tablename__ = "jurisdictions"
    code: Mapped[str] = mapped_column(String(16), primary_key=True)  # e.g. US-GA, US-FED, US-MIL
    name: Mapped[str] = mapped_column(String(120))
    kind: Mapped[str] = mapped_column(String(20))  # state | district | territory | federal | military | tribal | local
    coverage_status: Mapped[str] = mapped_column(String(40), default="not_yet_integrated")
    coverage_categories: Mapped[list] = mapped_column(JSON, default=list)
    last_successful_sync: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_full_verification: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class SourceAuthority(Base):
    __tablename__ = "source_authorities"
    id: Mapped[str] = mapped_column(String(60), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    url: Mapped[str] = mapped_column(String(500))
    jurisdiction_code: Mapped[str] = mapped_column(ForeignKey("jurisdictions.code"))
    source_type: Mapped[str] = mapped_column(String(40))
    access_methods: Mapped[list] = mapped_column(JSON, default=list)
    status: Mapped[str] = mapped_column(String(20), default="candidate")  # candidate | verified | disabled
    reliability_tier: Mapped[int] = mapped_column(Integer, default=1)
    notes: Mapped[str] = mapped_column(Text, default="")


class LegalRecord(Base):
    """A stable identity for one legal provision (e.g. O.C.G.A. 16-8-2)."""
    __tablename__ = "legal_records"
    __table_args__ = (UniqueConstraint("jurisdiction_code", "citation"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    jurisdiction_code: Mapped[str] = mapped_column(ForeignKey("jurisdictions.code"), index=True)
    citation: Mapped[str] = mapped_column(String(120), index=True)
    title: Mapped[str] = mapped_column(String(400))
    category: Mapped[str] = mapped_column(String(60), default="")
    source_id: Mapped[str] = mapped_column(ForeignKey("source_authorities.id"))
    versions: Mapped[list["LegalRecordVersion"]] = relationship(
        back_populates="record", order_by="LegalRecordVersion.version_number", cascade="save-update, merge"
    )


class LegalRecordVersion(Base):
    __tablename__ = "legal_record_versions"
    __table_args__ = (UniqueConstraint("record_id", "version_number"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    record_id: Mapped[int] = mapped_column(ForeignKey("legal_records.id"), index=True)
    version_number: Mapped[int] = mapped_column(Integer)
    official_text: Mapped[str] = mapped_column(Text)
    plain_language_summary: Mapped[str] = mapped_column(Text, default="")  # AI/editor text — never authority
    summary_review_status: Mapped[str] = mapped_column(String(20), default="unreviewed")
    elements: Mapped[list] = mapped_column(JSON, default=list)
    legal_status: Mapped[str] = mapped_column(String(20), default="in_effect")
    effective_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    repeal_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    official_source_url: Mapped[str] = mapped_column(String(500))
    content_checksum: Mapped[str] = mapped_column(String(64), index=True)
    retrieved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    verification_status: Mapped[str] = mapped_column(String(20), default="unverified")
    record: Mapped[LegalRecord] = relationship(back_populates="versions")


class AuditLog(Base):
    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    actor: Mapped[str] = mapped_column(String(80))
    action: Mapped[str] = mapped_column(String(60))
    subject: Mapped[str] = mapped_column(String(200))
    detail: Mapped[dict] = mapped_column(JSON, default=dict)
