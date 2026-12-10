from datetime import date, timedelta
from decimal import Decimal
import pytest

from app.db import Base, make_engine, make_session_factory
from app.models import Membership, Organization, User
from app.leave_domain import LeaveError, Unit
from app.leave_catalog import publish_category, category_catalog
from app.administrative_period import local_period

D = date(2026, 12, 9)


@pytest.fixture
def db(tmp_path):
    engine = make_engine(f"sqlite:///{tmp_path/'catalog.db'}")
    Base.metadata.create_all(engine)
    factory = make_session_factory(engine)
    with factory.begin() as s:
        for i in (1, 2):
            s.add(Organization(id=i, name=f"Synthetic {i}", invite_code_hash=f"test-{i}", pack={}))
        for i in (1, 2, 3, 4):
            s.add(User(id=i, email=f"demo{i}@example.invalid", password_hash="synthetic"))
        s.flush()
        for uid, oid, role in ((1, 1, "org_admin"), (2, 1, "member"), (3, 2, "org_admin"), (4, 1, "supervisor")):
            s.add(Membership(user_id=uid, org_id=oid, role=role))
    yield factory
    engine.dispose()


def create(s, **kw):
    p = dict(org_id=1, actor_id=1, code="annual", expected_version=0, label="Annual leave",
             unit=Unit.HOURS, increment="0.125", bucket="annual", effective=D,
             policy_reference="Synthetic policy", enabled=True, today=D)
    p.update(kw)
    return publish_category(s, **p)


def test_persistent_exact_configuration(db):
    with db.begin() as s:
        assert create(s).increment == Decimal("0.125")
    with db() as s:
        found = category_catalog(s, 1, 2, D)
        assert len(found) == 1 and found[0].increment == Decimal("0.125")
        assert found[0].source == "Synthetic policy"
        assert category_catalog(s, 2, 3, D) == []


def test_future_versions_and_disable_preserve_history(db):
    later = D + timedelta(days=10)
    with db.begin() as s:
        create(s)
        create(s, expected_version=1, effective=later, enabled=False)
    with db() as s:
        assert category_catalog(s, 1, 2, D)[0].version == 1
        assert category_catalog(s, 1, 2, later) == []


@pytest.mark.parametrize("actor", [2, 3, 4, 999, True])
def test_write_permission(db, actor):
    with db.begin() as s:
        with pytest.raises(LeaveError, match="Access denied"):
            create(s, actor_id=actor)


def test_cross_org_read_and_membership_revocation(db):
    with db.begin() as s:
        create(s)
        with pytest.raises(LeaveError, match="Access denied"):
            category_catalog(s, 1, 3, D)
        m = s.query(Membership).filter_by(user_id=2, org_id=1).one()
        s.delete(m)
    with db() as s:
        with pytest.raises(LeaveError, match="Access denied"):
            category_catalog(s, 1, 2, D)


@pytest.mark.parametrize("changes", [
    {"increment": "0"}, {"increment": "0.00001"}, {"increment": "NaN"},
    {"increment": "1e4"}, {"increment": "12345678901"}, {"increment": 0.25},
    {"code": " bad"}, {"bucket": ""}, {"label": " "}, {"policy_reference": ""},
    {"unit": "hours"}, {"expected_version": True}, {"enabled": 1},
    {"effective": D-timedelta(days=1)},
])
def test_invalid_config(db, changes):
    with db.begin() as s:
        with pytest.raises(LeaveError):
            create(s, **changes)


def test_stale_and_unit_bucket_changes_rejected(db):
    with db.begin() as s:
        create(s)
        with pytest.raises(LeaveError, match="Stale"):
            create(s)
        for changes in ({"unit": Unit.DAYS}, {"bucket": "other"}):
            with pytest.raises(LeaveError, match="new category"):
                create(s, expected_version=1, **changes)


def test_effective_date_cannot_regress(db):
    with db.begin() as s:
        create(s, effective=D+timedelta(days=5))
        with pytest.raises(LeaveError, match="Effective date"):
            create(s, expected_version=1)


def test_unknown_categories_empty(db):
    with db() as s:
        assert category_catalog(s, 1, 1, D) == []


@pytest.mark.parametrize("day,seconds", [(date(2026,3,8),82800),(date(2026,11,1),90000)])
def test_reporting_period_dst(day, seconds):
    assert local_period(day, day, "America/New_York").seconds == seconds


@pytest.mark.parametrize("first,last,zone", [(D,D-timedelta(days=1),"UTC"),
    (D,D+timedelta(days=31),"UTC"),(D,D,"Not/AZone"),(date.max,date.max,"UTC")])
def test_invalid_period(first,last,zone):
    with pytest.raises(LeaveError):
        local_period(first,last,zone)
