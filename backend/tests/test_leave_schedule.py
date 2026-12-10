from decimal import Decimal as D
from datetime import datetime, timezone
import pytest
from app.leave_domain import LeaveError
from app.leave_schedule import Interval, DutyShift, local_time, chargeable_hours


def t(value, zone='America/New_York', fold=None):
    return local_time(value, zone, fold)


def i(a,b):
    return Interval(t(a),t(b))


def test_twelve_and_half_hour_overnight_shift():
    duty = i('2026-12-07T18:00','2026-12-08T06:30')
    assert chargeable_hours(duty,(DutyShift(duty),)) == D('12.5')


def test_partial_shift_and_unpaid_break():
    duty = i('2026-12-07T18:00','2026-12-08T06:30')
    rest = i('2026-12-07T23:45','2026-12-08T00:15')
    request = i('2026-12-07T23:00','2026-12-08T01:00')
    assert chargeable_hours(request,(DutyShift(duty,(rest,)),)) == D('1.5')


def test_multi_day_only_scheduled_duty():
    shifts = tuple(DutyShift(i(f'2026-12-{day}T08:00',f'2026-12-{day}T14:00')) for day in ('07','09'))
    assert chargeable_hours(i('2026-12-07T00:00','2026-12-10T00:00'), shifts) == D('12')
    assert chargeable_hours(i('2026-12-08T00:00','2026-12-09T00:00'), shifts) == 0


def test_daylight_saving_spring():
    shift = i('2026-03-08T00:00','2026-03-08T08:00')
    assert chargeable_hours(shift,(DutyShift(shift),)) == 7


def test_daylight_saving_fall():
    shift = i('2026-11-01T00:00','2026-11-01T08:00')
    assert chargeable_hours(shift,(DutyShift(shift),)) == 9
    with pytest.raises(LeaveError): t('2026-11-01T01:30')
    assert Interval(t('2026-11-01T01:30',fold=0),t('2026-11-01T01:30',fold=1)).seconds == 3600


@pytest.mark.parametrize('value,zone',[('2026-03-08T02:30','America/New_York'),('2026-12-07T00:00+00:00','America/New_York'),('garbage','America/New_York'),('2026-12-07T00:00','bad-zone')])
def test_bad_local_time(value,zone):
    with pytest.raises(LeaveError): t(value,zone)


def test_overlapping_shifts_and_breaks_rejected():
    a=i('2026-12-07T08:00','2026-12-07T16:00')
    b=i('2026-12-07T15:00','2026-12-07T17:00')
    with pytest.raises(LeaveError): chargeable_hours(a,(DutyShift(a),DutyShift(b)))
    with pytest.raises(LeaveError): DutyShift(a,(b,))
    rest=i('2026-12-07T10:00','2026-12-07T11:00')
    with pytest.raises(LeaveError): DutyShift(a,(rest,rest))


def test_naive_or_reversed_interval_rejected():
    with pytest.raises(LeaveError): Interval(datetime(2026,12,7),datetime(2026,12,8))
    with pytest.raises(LeaveError): i('2026-12-08T00:00','2026-12-07T00:00')


def test_other_time_zone_same_instant():
    shift=i('2026-12-07T08:00','2026-12-07T16:00')
    request=Interval(datetime(2026,12,7,13,tzinfo=timezone.utc),datetime(2026,12,7,15,tzinfo=timezone.utc))
    assert chargeable_hours(request,(DutyShift(shift),)) == 2

@pytest.mark.parametrize('fold',[True,False,0.0,1.0])
def test_fold_requires_explicit_integer(fold):
    with pytest.raises(LeaveError): local_time('2026-11-01T01:30:00','America/New_York',fold)
