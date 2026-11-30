import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture()
def c(tmp_path, monkeypatch):
    monkeypatch.delenv("MCPD_DATABASE_URL", raising=False)
    with TestClient(create_app(f"sqlite:///{tmp_path/'o.db'}")) as client:
        yield client


def auth(c, email):
    t = c.post("/v1/auth/register", json={"email": email, "password": "correct horse battery"}).json()["token"]
    return {"Authorization": f"Bearer {t}"}


def test_department_flow(c):
    chief, officer, outsider = auth(c, "chief@pd.example"), auth(c, "ofc@pd.example"), auth(c, "x@other.example")
    org = c.post("/v1/orgs", json={"name": "Springfield PD", "agency_type": "Municipal police"}, headers=chief).json()
    oid, code = org["id"], org["invite_code"]
    assert c.post("/v1/orgs/join", json={"code": "WRONG-CODE-1"}, headers=officer).status_code == 404
    assert c.post("/v1/orgs/join", json={"code": code.lower()}, headers=officer).json()["name"] == "Springfield PD"
    assert c.get("/v1/me", headers=officer).json()["tier"] == "department"

    # Department pack reaches members; unknown fields rejected; members can't change it.
    assert c.put(f"/v1/orgs/{oid}/pack", json={"bogus": 1}, headers=chief).status_code == 400
    assert c.put(f"/v1/orgs/{oid}/pack", json={"label": "Springfield PD", "terms": {"supervisor": "Watch Commander"}, "requiredItems": ["body-worn camera"]}, headers=officer).status_code == 403
    assert c.put(f"/v1/orgs/{oid}/pack", json={"label": "Springfield PD", "terms": {"supervisor": "Watch Commander"}, "requiredItems": ["body-worn camera"]}, headers=chief).status_code == 200
    mine = c.get("/v1/orgs/mine", headers=officer).json()["orgs"][0]
    assert mine["role"] == "member" and mine["pack"]["terms"]["supervisor"] == "Watch Commander"

    # Policies: supervisors publish versions; members read; outsiders can't.
    assert c.post(f"/v1/orgs/{oid}/policies", json={"number": "300.1", "title": "Use of Force", "text": "v1"}, headers=officer).status_code == 403
    c.put(f"/v1/orgs/{oid}/roles", json={"email": "ofc@pd.example", "role": "supervisor"}, headers=chief)
    assert c.post(f"/v1/orgs/{oid}/policies", json={"number": "300.1", "title": "Use of Force", "text": "Version one."}, headers=officer).json()["version"] == 1
    first = c.get(f"/v1/orgs/{oid}/policies", headers=chief).json()
    assert c.post(f"/v1/orgs/{oid}/policies", json={"number": "300.1", "title": "Use of Force", "text": "Version two.", "change_note": "Updated reporting"}, headers=chief).json()["version"] == 2
    later = c.get(f"/v1/orgs/{oid}/policies", params={"since": first["server_time"]}, headers=officer).json()["policies"][0]
    assert later["text"] == "Version two." and later["changed_since"] and len(later["history"]) == 2
    assert c.get(f"/v1/orgs/{oid}/policies", headers=outsider).status_code == 403
    c.post(f"/v1/orgs/{oid}/policies/300.1/rescind", headers=chief)
    assert c.get(f"/v1/orgs/{oid}/policies", headers=officer).json()["policies"][0]["status"] == "rescinded"
    # New code invalidates the old one.
    new = c.post(f"/v1/orgs/{oid}/rotate-code", headers=chief).json()["invite_code"]
    assert new != code and c.post("/v1/orgs/join", json={"code": code}, headers=outsider).status_code == 404


def test_deleting_an_account_removes_membership_and_push_token(c):
    """App Store rule: accounts made in the app can be deleted in the app, including department members."""
    from sqlalchemy import func, select
    from app.models import Membership, PushToken
    chief, officer = auth(c, "chief2@pd.example"), auth(c, "ofc2@pd.example")
    code = c.post("/v1/orgs", json={"name": "Shelbyville PD", "agency_type": "Municipal police"}, headers=chief).json()["invite_code"]
    c.post("/v1/orgs/join", json={"code": code}, headers=officer)
    c.post("/v1/push/register", json={"token": "ExponentPushToken[abc123]", "jurisdictions": ["US-TX"]}, headers=officer)
    uid = c.get("/v1/me", headers=officer).json()["id"]
    app = getattr(c, "app_", None) or c.app
    with app.state.session_factory() as s:
        assert s.scalar(select(func.count()).select_from(Membership).where(Membership.user_id == uid)) == 1
        assert s.scalar(select(func.count()).select_from(PushToken).where(PushToken.user_id == uid)) == 1
    assert c.delete("/v1/me", headers=officer).json() == {"deleted": True}
    assert c.get("/v1/me", headers=officer).status_code == 401
    with app.state.session_factory() as s:
        assert s.scalar(select(func.count()).select_from(Membership).where(Membership.user_id == uid)) == 0
        assert s.scalar(select(func.count()).select_from(PushToken).where(PushToken.user_id == uid)) == 0
