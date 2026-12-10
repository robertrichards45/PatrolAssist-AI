"""Organization-scoped leave category configuration.

No employee records, no payroll, no default legal entitlement.
Use trusted authenticated user IDs; caller owns the session transaction.
"""
from datetime import date
from decimal import Decimal
import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from .leave_domain import Category, LeaveError, Unit
from .models import LeaveCategoryVersion, Membership, Organization


class CatalogAccessDenied(LeaveError):
    pass


class CatalogVersionConflict(LeaveError):
    pass


def _scope(s: Session, org_id: int, actor_id: int, write=False):
    if type(org_id) is not int or type(actor_id) is not int:
        raise CatalogAccessDenied("Access denied")
    # Lock organization before a write to serialize version creation on PostgreSQL.
    q = select(Organization).where(Organization.id == org_id)
    if write:
        q = q.with_for_update()
    if s.scalar(q) is None:
        raise CatalogAccessDenied("Access denied")
    q = select(Membership).where(Membership.org_id == org_id, Membership.user_id == actor_id)
    if write:
        q = q.with_for_update()
    membership = s.scalar(q)
    if membership is None or membership.role not in ("member", "supervisor", "org_admin"):
        raise CatalogAccessDenied("Access denied")
    if write and membership.role != "org_admin":
        raise CatalogAccessDenied("Access denied")


def _code(value):
    if not isinstance(value, str) or not re.fullmatch(r"[a-z][a-z0-9_-]{0,59}", value):
        raise LeaveError("Invalid category or balance bucket code")
    return value


def _text(value, limit):
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > limit:
        raise LeaveError("Invalid label or policy reference")
    return value.strip()


def _scaled(value):
    # Reject exponent, excessive precision, and unbounded input before Decimal arithmetic.
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{1,10}(?:\.[0-9]{1,4})?", value):
        raise LeaveError("Enter a positive decimal increment with at most four fractional digits")
    amount = Decimal(value)
    if amount <= 0:
        raise LeaveError("Positive increment required")
    return str(int(amount * 10000))


def _domain(row):
    return Category(str(row.org_id), row.code, row.version, row.label, Unit(row.unit),
                    Decimal(row.increment_scaled) / Decimal(10000), row.effective,
                    row.policy_reference, row.enabled, row.balance_bucket)


def publish_category(s: Session, org_id: int, actor_id: int, *, code: str,
                     expected_version: int, label: str, unit: Unit, increment: str,
                     bucket: str, effective: date, policy_reference: str, enabled: bool,
                     today: date) -> Category:
    _scope(s, org_id, actor_id, write=True)
    code, bucket = _code(code), _code(bucket)
    label, source = _text(label, 160), _text(policy_reference, 300)
    scaled = _scaled(increment)
    if not isinstance(unit, Unit) or type(enabled) is not bool:
        raise LeaveError("Invalid unit or enabled status")
    if type(expected_version) is not int or expected_version < 0:
        raise LeaveError("Invalid version")
    if type(effective) is not date or type(today) is not date or effective < today:
        raise LeaveError("New configuration cannot be backdated")
    prior = s.scalar(select(LeaveCategoryVersion).where(
        LeaveCategoryVersion.org_id == org_id, LeaveCategoryVersion.code == code
    ).order_by(LeaveCategoryVersion.version.desc()).limit(1))
    if (prior.version if prior else 0) != expected_version:
        raise CatalogVersionConflict("Stale category version; refresh")
    if prior and effective < prior.effective:
        raise LeaveError("Effective date cannot precede latest version")
    # A new unit/bucket must use a new category identity, not silently change ledger semantics.
    if prior and (prior.unit != unit.value or prior.balance_bucket != bucket):
        raise LeaveError("Use a new category code to change unit or balance bucket")
    row = LeaveCategoryVersion(org_id=org_id, code=code, version=expected_version+1,
                              label=label, unit=unit.value, increment_scaled=scaled,
                              balance_bucket=bucket, effective=effective,
                              policy_reference=source, enabled=enabled)
    result = _domain(row)
    s.add(row)
    s.flush()
    return result


def category_catalog(s: Session, org_id: int, actor_id: int, as_of: date) -> list[Category]:
    _scope(s, org_id, actor_id)
    if type(as_of) is not date:
        raise LeaveError("Invalid catalog date")
    rows = s.scalars(select(LeaveCategoryVersion).where(
        LeaveCategoryVersion.org_id == org_id, LeaveCategoryVersion.effective <= as_of
    ).order_by(LeaveCategoryVersion.code, LeaveCategoryVersion.version.desc()))
    seen = set()
    out = []
    for row in rows:
        if row.code in seen:
            continue
        seen.add(row.code)
        if row.enabled:
            out.append(_domain(row))
    return out


def category_history(s: Session, org_id: int, actor_id: int, code: str,
                     after_version: int = 0, limit: int = 50) -> tuple[list[Category], int | None]:
    # Admin-only: includes unpublished future and disabled configuration.
    _scope(s, org_id, actor_id, write=True)
    code = _code(code)
    if type(after_version) is not int or after_version < 0 or type(limit) is not int or not 1 <= limit <= 100:
        raise LeaveError("Invalid history page")
    rows = list(s.scalars(select(LeaveCategoryVersion).where(
        LeaveCategoryVersion.org_id == org_id,
        LeaveCategoryVersion.code == code,
        LeaveCategoryVersion.version > after_version,
    ).order_by(LeaveCategoryVersion.version).limit(limit + 1)))
    page = rows[:limit]
    return [_domain(row) for row in page], page[-1].version if len(rows) > limit else None
