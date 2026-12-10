"""Pure, synthetic-data leave ledger prototype. No database, API, or payroll connection.

All inputs must be resolved from authenticated server-side membership and authorized
agency policy before integration. This module is not a source of leave entitlement.
"""
from __future__ import annotations
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from enum import Enum

class LeaveError(ValueError):
    pass

class Unit(str, Enum):
    HOURS = 'hours'
    DAYS = 'days'

class EntryKind(str, Enum):
    OPENING = 'opening'
    ACCRUAL = 'accrual'
    USED = 'used'
    ADJUSTMENT = 'adjustment'
    EXPIRATION = 'expiration'
    REVERSAL = 'reversal'

@dataclass(frozen=True)
class Category:
    tenant: str
    code: str
    version: int
    label: str
    unit: Unit
    increment: Decimal
    effective: date
    source: str
    enabled: bool = False
    balance_bucket: str | None = None

    def __post_init__(self):
        if not all(isinstance(x, str) and x.strip() for x in (self.tenant, self.code, self.label)):
            raise LeaveError('Tenant, code and label required')
        if not isinstance(self.unit, Unit) or type(self.version) is not int or self.version < 1:
            raise LeaveError('Invalid version or unit')
        if type(self.effective) is not date:
            raise LeaveError('Effective date required')
        if not isinstance(self.increment, Decimal) or not self.increment.is_finite() or self.increment <= 0:
            raise LeaveError('Positive finite decimal increment required')
        if self.enabled and (not isinstance(self.source, str) or not self.source.strip()):
            raise LeaveError('Enabled category requires a policy reference')
        if self.balance_bucket is not None and not self.balance_bucket.strip():
            raise LeaveError('Invalid balance bucket')

    def validate_quantity(self, amount: Decimal) -> None:
        if not isinstance(amount, Decimal) or not amount.is_finite() or amount <= 0:
            raise LeaveError('Positive finite decimal quantity required')
        if amount % self.increment != 0:
            raise LeaveError('Quantity must match configured increment')

@dataclass(frozen=True)
class Entry:
    id: str
    tenant: str
    member: str
    bucket: str
    unit: Unit
    kind: EntryKind
    quantity: Decimal  # signed amount
    effective: date
    actor: str
    source: str
    reason: str
    reverses: str | None = None
    request_id: str | None = None

    def __post_init__(self):
        if not all(isinstance(x, str) and x.strip() for x in (self.id, self.tenant, self.member, self.bucket, self.actor, self.source, self.reason)):
            raise LeaveError('Required audit field missing')
        if not isinstance(self.unit, Unit) or not isinstance(self.kind, EntryKind) or type(self.effective) is not date:
            raise LeaveError('Invalid ledger metadata')
        if not isinstance(self.quantity, Decimal) or not self.quantity.is_finite() or self.quantity == 0:
            raise LeaveError('Nonzero finite decimal required')
        if self.kind in (EntryKind.OPENING, EntryKind.ACCRUAL) and self.quantity < 0:
            raise LeaveError('Opening and accrual must be positive')
        if self.kind in (EntryKind.USED, EntryKind.EXPIRATION) and self.quantity > 0:
            raise LeaveError('Used and expiration must be negative')
        if (self.kind == EntryKind.REVERSAL) != bool(self.reverses):
            raise LeaveError('Only reversals must identify original entry')
        if self.kind == EntryKind.USED and not self.request_id:
            raise LeaveError('Actual charge must link to approved request')

@dataclass(frozen=True)
class Scope:
    """Resolved membership, not client-supplied identity. Prototype permission boundary."""
    tenant: str
    member: str
    actor: str
    can_adjust: bool = False

@dataclass(frozen=True)
class Ledger:
    """Immutable single-tenant, single-member, single-unit balance bucket."""
    tenant: str
    member: str
    bucket: str
    unit: Unit
    entries: tuple[Entry, ...] = ()

    def _check_scope(self, scope: Scope, write: bool = False) -> None:
        if (scope.tenant, scope.member) != (self.tenant, self.member):
            raise LeaveError('Access denied')
        if write and not scope.can_adjust:
            raise LeaveError('Adjustment permission required')

    def append(self, scope: Scope, entry: Entry, *, approved_request: LeaveRequest | None = None) -> 'Ledger':
        self._check_scope(scope, write=True)
        if (entry.tenant, entry.member, entry.bucket, entry.unit) != (self.tenant, self.member, self.bucket, self.unit):
            raise LeaveError('Ledger scope or unit mismatch')
        if entry.actor != scope.actor:
            raise LeaveError('Actor mismatch')
        existing = {x.id: x for x in self.entries}
        if entry.id in existing:
            if existing[entry.id] == entry:
                return self  # exact retry, not a second charge
            raise LeaveError('Conflicting transaction ID')
        if entry.kind == EntryKind.OPENING and any(x.kind == EntryKind.OPENING for x in self.entries):
            raise LeaveError('Opening balance already recorded; use adjustment')
        if entry.kind == EntryKind.USED:
            if approved_request is None or approved_request.status != RequestStatus.APPROVED:
                raise LeaveError('Actual charge requires an approved request')
            if (approved_request.id, approved_request.tenant, approved_request.member,
                approved_request.bucket, approved_request.unit) != (
                entry.request_id, self.tenant, self.member, self.bucket, self.unit):
                raise LeaveError('Approved request does not match charge')
            if entry.quantity != -approved_request.quantity or entry.effective < approved_request.end:
                raise LeaveError('Charge differs from approved quantity or precedes leave end; reconcile separately')
            if any(x.kind == EntryKind.USED and x.request_id == entry.request_id for x in self.entries):
                raise LeaveError('Request already charged; use correction')
        if entry.kind == EntryKind.REVERSAL:
            original = existing.get(entry.reverses)
            if original is None or original.kind == EntryKind.REVERSAL:
                raise LeaveError('Unknown or invalid reversal target')
            if entry.quantity != -original.quantity or entry.effective < original.effective:
                raise LeaveError('Reversal must negate original on or after its effective date')
            if any(x.reverses == original.id for x in self.entries):
                raise LeaveError('Already reversed')
        return Ledger(self.tenant, self.member, self.bucket, self.unit, self.entries + (entry,))

    def balance_as_of(self, scope: Scope, day: date) -> Decimal:
        self._check_scope(scope)
        if type(day) is not date:
            raise LeaveError('As-of date required')
        return sum((x.quantity for x in self.entries if x.effective <= day), Decimal('0'))

class RequestStatus(str, Enum):
    PENDING = 'pending'
    APPROVED = 'approved'
    DENIED = 'denied'
    WITHDRAWN = 'withdrawn'

@dataclass(frozen=True)
class RequestEvent:
    actor: str
    previous: RequestStatus | None
    current: RequestStatus
    date: date
    reason: str

@dataclass(frozen=True)
class LeaveRequest:
    """One-step approval prototype; no balance or payroll changes on approval."""
    id: str
    tenant: str
    member: str
    category_code: str
    category_version: int
    bucket: str
    unit: Unit
    quantity: Decimal
    start: date
    end: date
    status: RequestStatus
    events: tuple[RequestEvent, ...]

    @classmethod
    def submit(cls, scope: Scope, category: Category, request_id: str, amount: Decimal,
               start: date, end: date, today: date) -> 'LeaveRequest':
        if scope.tenant != category.tenant or scope.actor != scope.member:
            raise LeaveError('Only the member may submit in their tenant')
        if not isinstance(request_id, str) or not request_id.strip():
            raise LeaveError('Request identifier required')
        if any(type(d) is not date for d in (start, end, today)) or end < start:
            raise LeaveError('Invalid date range')
        if not category.enabled or category.effective > start:
            raise LeaveError('Category unavailable for the requested start date')
        category.validate_quantity(amount)
        return cls(request_id, scope.tenant, scope.member, category.code, category.version, category.balance_bucket or category.code,
                   category.unit, amount, start, end, RequestStatus.PENDING,
                   (RequestEvent(scope.actor, None, RequestStatus.PENDING, today, 'Submitted'),))

    def transition(self, scope: Scope, status: RequestStatus, today: date, reason: str,
                   expected_revision: int, *, delegated_approval: bool = False) -> 'LeaveRequest':
        from dataclasses import replace
        if (scope.tenant, scope.member) != (self.tenant, self.member):
            raise LeaveError('Access denied')
        if expected_revision != len(self.events):
            raise LeaveError('Stale revision; refresh before changing request')
        if self.status != RequestStatus.PENDING:
            raise LeaveError('Finalized request requires a separate correction workflow')
        if not isinstance(status, RequestStatus) or type(today) is not date or today < self.events[-1].date:
            raise LeaveError('Invalid status or transition date')
        if not isinstance(reason, str) or not reason.strip():
            raise LeaveError('Decision reason required')
        if status == RequestStatus.WITHDRAWN:
            if scope.actor != self.member:
                raise LeaveError('Only the requester may withdraw')
        elif status in (RequestStatus.APPROVED, RequestStatus.DENIED):
            if not delegated_approval or scope.actor == self.member:
                raise LeaveError('Independent delegated approval required')
        else:
            raise LeaveError('Invalid transition')
        event = RequestEvent(scope.actor, self.status, status, today, reason)
        return replace(self, status=status, events=self.events + (event,))
