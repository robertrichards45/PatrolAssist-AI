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
