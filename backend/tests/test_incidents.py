import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture()
def c(tmp_path, monkeypatch):
    monkeypatch.delenv("MCPD_DATABASE_URL", raising=False)
    monkeypatch.setenv("PATROLASSIST_ADMIN_TOKEN", "owner-secret")
    app = create_app(f"sqlite:///{tmp_path / 'inc.db'}")
    with TestClient(app) as client:
        yield client


def _auth(c: TestClient, email="inc@example.com"):
    r = c.post("/v1/auth/register", json={"email": email, "password": "correct horse battery"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def test_incident_lifecycle_deduplication_and_reopen(c: TestClient):
    payload = {
        "subsystem": "ai_turn",
        "action": "chat_turn",
        "code": "timeout_504",
        "severity": "P2",
        "recovery_action": "retry_1",
        "app_version": "1.0.0",
    }
    assert c.post("/v1/diagnostics/incidents", json=payload).status_code == 401

    h = _auth(c)
    r1 = c.post("/v1/diagnostics/incidents", json=payload, headers=h)
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["status"] == "contained"
    assert d1["occurrences"] == 1
    assert d1["reopened"] is False

    # Same fingerprint deduplicates and increments occurrences
    r2 = c.post("/v1/diagnostics/incidents", json=payload, headers=h)
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["id"] == d1["id"]
    assert d2["occurrences"] == 2
    assert d2["reopened"] is False

    # Admin resolves the incident
    assert c.post("/admin/login", data={"token": "owner-secret"}, follow_redirects=False).status_code == 303
    c.cookies.set("pa_admin", "owner-secret")
    page = c.get("/admin/incidents")
    assert page.status_code == 200
    assert "timeout_504" in page.text

    upd = c.post(
        f"/admin/incidents/{d1['id']}",
        data={"status": "resolved", "recovery_action": "Increased timeout"},
        follow_redirects=False,
    )
    assert upd.status_code == 303

    # Recurrence after resolution automatically reopens the incident
    r3 = c.post("/v1/diagnostics/incidents", json=payload, headers=h)
    assert r3.status_code == 200
    d3 = r3.json()
    assert d3["id"] == d1["id"]
    assert d3["occurrences"] == 3
    assert d3["status"] == "detected"
    assert d3["reopened"] is True
