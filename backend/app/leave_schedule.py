"""Synthetic, agency-configurable duty-time arithmetic; no statutory entitlements."""
from dataclasses import dataclass
from datetime import datetime, timezone, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo
from .leave_domain import LeaveError


def instant(value: datetime) -> datetime:
    if not isinstance(value, datetime) or value.tzinfo is None or value.utcoffset() is None:
        raise LeaveError('Timezone-aware timestamp required')
    utc = value.astimezone(timezone.utc)
    if utc.astimezone(value.tzinfo).replace(tzinfo=None) != value.replace(tzinfo=None):
        raise LeaveError('Nonexistent local time')
    return utc


@dataclass(frozen=True)
class Interval:
    start: datetime
    end: datetime

    def __post_init__(self):
        if instant(self.end) <= instant(self.start):
            raise LeaveError('End must follow start')

    def overlap(self, other: 'Interval') -> 'Interval | None':
        start = max(instant(self.start), instant(other.start))
        end = min(instant(self.end), instant(other.end))
        return Interval(start, end) if end > start else None

    @property
    def seconds(self) -> Decimal:
        delta = instant(self.end) - instant(self.start)
        return Decimal(delta.days * 86400 + delta.seconds) + Decimal(delta.microseconds) / Decimal(1000000)


def disjoint(intervals):
    ordered = sorted(intervals, key=lambda x: instant(x.start))
    for a, b in zip(ordered, ordered[1:]):
        if instant(a.end) > instant(b.start):
            raise LeaveError('Overlapping schedule intervals require reconciliation')
    return ordered


@dataclass(frozen=True)
class DutyShift:
    duty: Interval
    unpaid_breaks: tuple[Interval, ...] = ()

    def __post_init__(self):
        disjoint(self.unpaid_breaks)
        for rest in self.unpaid_breaks:
            if self.duty.overlap(rest) != Interval(instant(rest.start), instant(rest.end)):
                raise LeaveError('Break must be inside scheduled duty')


def chargeable_hours(request: Interval, shifts: tuple[DutyShift, ...]) -> Decimal:
    """Actual elapsed overlap with duty minus configured unpaid breaks; no implicit rounding."""
    disjoint([s.duty for s in shifts])
    seconds = Decimal(0)
    for shift in shifts:
        overlap = request.overlap(shift.duty)
        if overlap is not None:
            seconds += overlap.seconds
            for rest in shift.unpaid_breaks:
                cut = overlap.overlap(rest)
                if cut is not None:
                    seconds -= cut.seconds
    return seconds / Decimal(3600)


def local_time(value: str, zone: str, fold: int | None = None) -> datetime:
    """Reject ambiguous local times unless the caller explicitly chooses a fold."""
    try:
        parsed = datetime.fromisoformat(value)
        tz = ZoneInfo(zone)
    except (ValueError, KeyError, TypeError) as exc:
        raise LeaveError('Invalid local timestamp or timezone') from exc
    if parsed.tzinfo is not None or (fold is not None and (type(fold) is not int or fold not in (0, 1))):
        raise LeaveError('Use local timestamp and explicit timezone')
    first = parsed.replace(tzinfo=tz, fold=0)
    second = parsed.replace(tzinfo=tz, fold=1)
    instant(first)
    if first.utcoffset() != second.utcoffset() and fold is None:
        raise LeaveError('Ambiguous local time; select first or second occurrence')
    return parsed.replace(tzinfo=tz, fold=fold or 0)
