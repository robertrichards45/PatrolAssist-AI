"""Synthetic administrative reporting helpers, not payroll or qualification decisions."""
from datetime import date, timedelta
from .leave_schedule import Interval, instant, local_time
from .leave_domain import LeaveError


def local_period(first: date, last: date, zone: str, max_days=31):
    if type(first) is not date or type(last) is not date or last<first or (last-first).days>=max_days:
        raise LeaveError('Invalid administrative reporting period')
    try:
        end=last+timedelta(days=1)
        return Interval(instant(local_time(first.isoformat()+'T00:00:00',zone)),instant(local_time(end.isoformat()+'T00:00:00',zone)))
    except (OverflowError, ValueError) as exc:
        raise LeaveError('Invalid administrative reporting boundary') from exc
