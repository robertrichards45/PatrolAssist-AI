from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.main import create_app
from app.models import AuditLog

TODAY = datetime.now(timezone.utc).date()
LATER = TODAY + timedelta(days=10)


def register(c, email):
    r = c.post("/v1/auth/register", json={"email": email, "password": "synthetic strong password"})
    assert r.status_code == 200
    return {"Authorization": "Bearer " + r.json()["token"]}


@pytest.fixture
def pilot(tmp_path, monkeypatch):
    monkeypatch.delenv("MCPD_DATABASE_URL", raising=False)
    app = create_app(f"sqlite:///{tmp_path/'pilot.db'}", enable_leave_catalog=True)
    with TestClient(app) as c:
        admin = register(c, "chief@example.invalid")
        member = register(c, "officer@example.invalid")
        outside = register(c, "outside@example.invalid")
        org = c.post("/v1/orgs", json={"name": "Synthetic agency"}, headers=admin).json()
        assert c.post("/v1/orgs/join", json={"code": org["invite_code"]}, headers=member).status_code == 200
        yield c, app, admin, member, outside, org["id"]


def payload(**kw):
    data = dict(expected_version=0, label="Annual leave", unit="hours", increment="0.125",
                bucket="annual", effective=TODAY.isoformat(), policy_reference="Synthetic policy", enabled=True)
    data.update(kw)
    return data


def route(org):
    return f"/v1/orgs/{org}/leave-categories"


def test_disabled_by_default(tmp_path, monkeypatch):
    monkeypatch.delenv("MCPD_DATABASE_URL", raising=False)
    with TestClient(create_app(f"sqlite:///{tmp_path/'disabled.db'}")) as c:
        assert c.get(route(1), params={"as_of": TODAY.isoformat()}).status_code == 404


def test_authentication_and_scope(pilot):
    c, _, admin, member, outside, org = pilot
    path = route(org)
    assert c.get(path, params={"as_of": TODAY.isoformat()}).status_code == 401
    assert c.get(path, params={"as_of": TODAY.isoformat()}, headers=outside).status_code == 404
    assert c.post(path+"/annual", json=payload(), headers=member).status_code == 404
    assert c.post(path+"/annual", json=payload(), headers=outside).status_code == 404
    assert c.get(route(org+999), params={"as_of": TODAY.isoformat()}, headers=admin).status_code == 404


def test_publication_catalog_history_and_audit(pilot):
    c, app, admin, member, outside, org = pilot
    path = route(org)
    initial = c.post(path+"/annual", json=payload(), headers=admin)
    assert initial.status_code == 201, initial.text
    assert initial.json()["increment"] == "0.125"
    assert initial.headers["cache-control"] == "private, no-store"
    next_version = c.post(path+"/annual", json=payload(expected_version=1, effective=LATER.isoformat(), enabled=False), headers=admin)
    assert next_version.status_code == 201, next_version.text
    read = c.get(path, params={"as_of": TODAY.isoformat()}, headers=member)
    assert read.json()["org_id"] == org and read.json()["categories"][0]["version"] == 1
    assert read.headers["cache-control"] == "private, no-store"
    assert c.get(path, params={"as_of": LATER.isoformat()}, headers=member).json()["categories"] == []
    assert c.get(path+"/annual/history", headers=member).status_code == 404
    page = c.get(path+"/annual/history", params={"limit": 1}, headers=admin).json()
    assert page["versions"][0]["version"] == 1 and page["next_after_version"] == 1
    page = c.get(path+"/annual/history", params={"limit": 1, "after_version": 1}, headers=admin).json()
    assert page["versions"][0]["version"] == 2 and page["next_after_version"] is None
    with app.state.session_factory() as s:
        rows = list(s.scalars(select(AuditLog).where(AuditLog.action == "leave.category_published")))
        assert len(rows) == 2
        assert {row.detail["version"] for row in rows} == {1, 2}


def test_stale_conflict_no_duplicate_audit(pilot):
    c, app, admin, _, _, org = pilot
    path = route(org)+"/annual"
    assert c.post(path, json=payload(), headers=admin).status_code == 201
    assert c.post(path, json=payload(), headers=admin).status_code == 409
    with app.state.session_factory() as s:
        assert len(list(s.scalars(select(AuditLog).where(AuditLog.action == "leave.category_published")))) == 1


@pytest.mark.parametrize("bad", [{"expected_version": True}, {"increment": 0.125}, {"enabled": 1},
    {"actor_id": 999}, {"org_id": 999}, {"increment": "NaN"}, {"policy_reference": " "},
    {"effective": (TODAY-timedelta(days=1)).isoformat()}, {"bucket": "bad code"}])
def test_invalid_payload(pilot, bad):
    c, _, admin, _, _, org = pilot
    assert c.post(route(org)+"/annual", json=payload(**bad), headers=admin).status_code == 422


def test_membership_revocation(pilot):
    c, _, admin, member, _, org = pilot
    path = route(org)
    assert c.post(path+"/annual", json=payload(), headers=admin).status_code == 201
    assert c.post(f"/v1/orgs/{org}/leave", headers=member).status_code == 200
    assert c.get(path, params={"as_of": TODAY.isoformat()}, headers=member).status_code == 404
