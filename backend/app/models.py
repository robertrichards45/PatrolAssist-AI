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


# ---------------------------------------------------------------------------
# Accounts, subscriptions, AI usage
# ---------------------------------------------------------------------------
TIERS = {"free": 40,  # raised while the app is free during testing; lower before charging
          "officer_pro": 100, "professional": 300, "department": 1000}  # AI requests per day


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(200), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(200))
    role: Mapped[str] = mapped_column(String(20), default="officer")  # officer | reviewer | admin
    tier: Mapped[str] = mapped_column(String(20), default="free")
    tier_source: Mapped[str] = mapped_column(String(20), default="")    # "" | appstore | playstore | department | manual
    totp_secret: Mapped[str] = mapped_column(String(64), default="")
    mfa_enabled: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SessionToken(Base):
    __tablename__ = "session_tokens"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class AISpend(Base):
    """Daily AI token use per model, for the owner's spending view and the daily budget cutoff."""
    __tablename__ = "ai_spend"
    __table_args__ = (UniqueConstraint("day", "model"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    model: Mapped[str] = mapped_column(String(80))
    requests: Mapped[int] = mapped_column(Integer, default=0)
    input_tokens: Mapped[int] = mapped_column(Integer, default=0)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0)


class AIUsage(Base):
    __tablename__ = "ai_usage"
    __table_args__ = (UniqueConstraint("user_id", "day"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    day: Mapped[date] = mapped_column(Date)
    count: Mapped[int] = mapped_column(Integer, default=0)


# ---------------------------------------------------------------------------
# Continuous Intelligence Engine
# ---------------------------------------------------------------------------
class MonitorJob(Base):
    """One monitored official publication (a code section, title XML, forms page, court feed...)."""
    __tablename__ = "monitor_jobs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    source_id: Mapped[str] = mapped_column(ForeignKey("source_authorities.id"))
    jurisdiction_code: Mapped[str] = mapped_column(ForeignKey("jurisdictions.code"))
    url: Mapped[str] = mapped_column(String(500))
    adapter: Mapped[str] = mapped_column(String(40), default="plain_text")  # how to parse the publication
    category: Mapped[str] = mapped_column(String(40), default="Legal update")
    citation_hint: Mapped[str] = mapped_column(String(120), default="")      # for single-provision adapters
    title_hint: Mapped[str] = mapped_column(String(300), default="")
    options: Mapped[dict] = mapped_column(JSON, default=dict)                  # adapter options, e.g. {"title": "18"}
    interval_minutes: Mapped[int] = mapped_column(Integer, default=1440)
    enabled: Mapped[bool] = mapped_column(default=True)
    last_attempt: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_success: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    next_run: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_checksum: Mapped[str] = mapped_column(String(64), default="")
    failures: Mapped[int] = mapped_column(Integer, default=0)
    last_error: Mapped[str] = mapped_column(Text, default="")


class DetectedChange(Base):
    """A change found by a monitor, waiting for verification/review before publication."""
    __tablename__ = "detected_changes"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("monitor_jobs.id"), index=True)
    jurisdiction_code: Mapped[str] = mapped_column(String(16))
    citation: Mapped[str] = mapped_column(String(120))
    title: Mapped[str] = mapped_column(String(400))
    official_text: Mapped[str] = mapped_column(Text)
    previous_text: Mapped[str] = mapped_column(Text, default="")
    effective_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    legal_status: Mapped[str] = mapped_column(String(20), default="in_effect")
    source_url: Mapped[str] = mapped_column(String(500))
    detected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    change_kind: Mapped[str] = mapped_column(String(20), default="substantive")  # new | substantive | editorial
    risk: Mapped[str] = mapped_column(String(20), default="authoritative")       # low | authoritative | interpretive
    status: Mapped[str] = mapped_column(String(20), default="pending")           # pending | published | rejected
    reviewer: Mapped[str] = mapped_column(String(80), default="")
    review_note: Mapped[str] = mapped_column(Text, default="")


class ContentDependency(Base):
    """Links app content (lessons, scenarios, checklists, templates) to the legal records it relies on."""
    __tablename__ = "content_dependencies"
    __table_args__ = (UniqueConstraint("content_key", "jurisdiction_code", "citation"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    content_key: Mapped[str] = mapped_column(String(120), index=True)  # e.g. "lesson:miranda", "scenario:silent_suspect"
    jurisdiction_code: Mapped[str] = mapped_column(String(16))
    citation: Mapped[str] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(String(30), default="current")  # current | update_available | under_review | stale


class UpdateItem(Base):
    """An item in the officer-facing Intelligence Center feed."""
    __tablename__ = "update_items"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    headline: Mapped[str] = mapped_column(String(300))
    category: Mapped[str] = mapped_column(String(40))
    jurisdiction_code: Mapped[str] = mapped_column(String(16), index=True)
    published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    effective_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    summary: Mapped[str] = mapped_column(Text)
    source_url: Mapped[str] = mapped_column(String(500))
    verification: Mapped[str] = mapped_column(String(40), default="Verified source text")


class Feedback(Base):
    __tablename__ = "feedback"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    category: Mapped[str] = mapped_column(String(60))
    message: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    status: Mapped[str] = mapped_column(String(20), default="new")


# ---------------------------------------------------------------------------
# Departments (Department Edition): organizations, membership, policy library
# ---------------------------------------------------------------------------
class Organization(Base):
    __tablename__ = "organizations"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    agency_type: Mapped[str] = mapped_column(String(60), default="")
    pack: Mapped[dict] = mapped_column(JSON, default=dict)          # department agency pack (wording, incident types, required items)
    invite_code_hash: Mapped[str] = mapped_column(String(64), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Membership(Base):
    __tablename__ = "memberships"
    __table_args__ = (UniqueConstraint("user_id", "org_id"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    org_id: Mapped[int] = mapped_column(ForeignKey("organizations.id"), index=True)
    role: Mapped[str] = mapped_column(String(20), default="member")  # member | supervisor | org_admin


class Policy(Base):
    __tablename__ = "policies"
    __table_args__ = (UniqueConstraint("org_id", "number"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    org_id: Mapped[int] = mapped_column(ForeignKey("organizations.id"), index=True)
    number: Mapped[str] = mapped_column(String(40))
    title: Mapped[str] = mapped_column(String(300))
    category: Mapped[str] = mapped_column(String(60), default="General")
    versions: Mapped[list["PolicyVersion"]] = relationship(order_by="PolicyVersion.version", cascade="save-update, merge")


class PolicyVersion(Base):
    __tablename__ = "policy_versions"
    __table_args__ = (UniqueConstraint("policy_id", "version"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    policy_id: Mapped[int] = mapped_column(ForeignKey("policies.id"), index=True)
    version: Mapped[int] = mapped_column(Integer)
    text: Mapped[str] = mapped_column(Text)
    effective_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    change_note: Mapped[str] = mapped_column(Text, default="")
    published_by: Mapped[str] = mapped_column(String(200))
    published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    status: Mapped[str] = mapped_column(String(20), default="active")  # active | rescinded


# ---------------------------------------------------------------------------
# Push notifications (Expo push service)
# ---------------------------------------------------------------------------
class PushToken(Base):
    __tablename__ = "push_tokens"
    token: Mapped[str] = mapped_column(String(200), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    jurisdictions: Mapped[list] = mapped_column(JSON, default=list)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class PushOutbox(Base):
    """Queued notifications; the worker batches them per device so officers get one summary, not a flood."""
    __tablename__ = "push_outbox"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    jurisdiction_code: Mapped[str | None] = mapped_column(String(16), nullable=True)
    org_id: Mapped[int | None] = mapped_column(ForeignKey("organizations.id"), nullable=True)
    kind: Mapped[str] = mapped_column(String(20))           # law | policy
    text: Mapped[str] = mapped_column(String(300))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    sent: Mapped[bool] = mapped_column(default=False)


# Agency leave policy configuration only; no employee balances or requests.
class LeaveCategoryVersion(Base):
    __tablename__ = "leave_category_versions"
    __table_args__ = (UniqueConstraint("org_id", "code", "version"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    org_id: Mapped[int] = mapped_column(ForeignKey("organizations.id"), index=True)
    code: Mapped[str] = mapped_column(String(60))
    version: Mapped[int] = mapped_column(Integer)
    label: Mapped[str] = mapped_column(String(160))
    unit: Mapped[str] = mapped_column(String(10))
    # Store exact ten-thousandths as integer text, avoiding SQLite float conversion
    # and platform-dependent decimal rounding. Service validates all writes.
    increment_scaled: Mapped[str] = mapped_column(String(14))
    balance_bucket: Mapped[str] = mapped_column(String(60))
    effective: Mapped[date] = mapped_column(Date)
    policy_reference: Mapped[str] = mapped_column(String(300))
    enabled: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class DiagnosticIncident(Base):
    """Privacy-minimized technical incident register (Part V §20–21). Never stores PII or report prose."""
    __tablename__ = "diagnostic_incidents"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    fingerprint: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    subsystem: Mapped[str] = mapped_column(String(40))
    action: Mapped[str] = mapped_column(String(80))
    code: Mapped[str] = mapped_column(String(120), default="")
    severity: Mapped[str] = mapped_column(String(4), default="P2")       # P0 | P1 | P2 | P3
    status: Mapped[str] = mapped_column(String(24), default="detected")  # detected|contained|reproducing|corrected|verified|resolved
    occurrences: Mapped[int] = mapped_column(Integer, default=1)
    recovery_action: Mapped[str] = mapped_column(String(120), default="")
    app_version: Mapped[str] = mapped_column(String(24), default="")
    first_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
