import time

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app import push, totp
from app.main import create_app
from app.models import PushOutbox, PushToken


@pytest.fixture()
def c(tmp_path, monkeypatch):
    monkeypatch.delenv("MCPD_DATABASE_URL", raising=False)
    monkeypatch.setenv("PATROLASSIST_REVENUECAT_WEBHOOK_SECRET", "rc-secret")
    app = create_app(f"sqlite:///{tmp_path/'s.db'}")
    with TestClient(app) as client:
        client.app_ = app
        yield client


def reg(c, email="a@b.example"):
    return {"Authorization": "Bearer " + c.post("/v1/auth/register", json={"email": email, "password": "correct horse battery"}).json()["token"]}


def test_totp_matches_rfc6238_vector():
    secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"  # base32 of "12345678901234567890"
    assert totp.code_at(secret, 59) == "287082"           # RFC 6238 test vector (last 6 digits of 94287082)
    assert totp.code_at(secret, 1111111109) == "081804"   # 07081804
    assert totp.verify(secret, "287 082", t=59) and not totp.verify(secret, "000000", t=59)


def test_two_step_sign_in(c):
    h = reg(c)
    setup = c.post("/v1/auth/mfa/setup", headers=h).json()
    assert setup["otpauth_uri"].startswith("otpauth://totp/PatrolAssist%20AI:")
    assert c.post("/v1/auth/mfa/enable", json={"code": "123456"}, headers=h).status_code == 400
    assert c.post("/v1/auth/mfa/enable", json={"code": totp.code_at(setup["secret"])}, headers=h).json() == {"mfa_enabled": True}
    creds = {"email": "a@b.example", "password": "correct horse battery"}
    r = c.post("/v1/auth/login", json=creds)
    assert r.status_code == 401 and r.json()["detail"] == "mfa_required"
    assert c.post("/v1/auth/login", json={**creds, "code": "000000"}).json()["detail"] == "Wrong authenticator code"
    assert c.post("/v1/auth/login", json={**creds, "code": totp.code_at(setup["secret"])}).status_code == 200
    assert c.get("/v1/me", headers=h).json()["mfa_enabled"] is True


def test_push_batches_one_summary_per_device(c):
    h1, h2 = reg(c, "ga@x.example"), reg(c, "tx@x.example")
    c.post("/v1/push/register", json={"token": "ExponentPushToken[ga-device]", "jurisdictions": ["US-GA", "US-FED"]}, headers=h1)
    c.post("/v1/push/register", json={"token": "ExponentPushToken[tx-device]", "jurisdictions": ["US-TX"]}, headers=h2)
    org = c.post("/v1/orgs", json={"name": "Dept"}, headers=h2).json()
    c.post(f"/v1/orgs/{org['id']}/policies", json={"number": "1.1", "title": "Pursuits", "text": "x"}, headers=h2)
    with c.app_.state.session_factory.begin() as s:
        s.add_all([PushOutbox(jurisdiction_code="US-GA", kind="law", text="O.C.G.A. 16-8-2 amended"),
                   PushOutbox(jurisdiction_code="US-FED", kind="law", text="18 U.S.C. 1001 amended"),
                   PushOutbox(jurisdiction_code="US-CA", kind="law", text="Cal. Penal Code 484 amended")])
    sent = []
    with c.app_.state.session_factory.begin() as s:
        assert push.flush(s, send=sent.extend) == 2
        assert push.flush(s, send=sent.extend) == 0   # nothing re-sent
    by = {m["to"]: m for m in sent}
    assert by["ExponentPushToken[ga-device]"]["title"] == "2 law changes for you"
    assert "Pursuits" in by["ExponentPushToken[tx-device]"]["body"] and "policy update" in by["ExponentPushToken[tx-device]"]["title"]
    assert all("Cal. Penal" not in m["body"] for m in sent)


def test_revenuecat_webhook_sets_and_expires_tier(c):
    h = reg(c)
    uid = c.get("/v1/me", headers=h).json()["id"]
    ev = lambda t, ents=(): {"event": {"type": t, "app_user_id": str(uid), "entitlement_ids": list(ents), "store": "APP_STORE"}}
    assert c.post("/v1/billing/revenuecat", json=ev("INITIAL_PURCHASE", ["officer_pro"])).status_code == 401
    auth = {"Authorization": "Bearer rc-secret"}
    assert c.post("/v1/billing/revenuecat", json=ev("INITIAL_PURCHASE", ["professional"]), headers=auth).json()["tier"] == "professional"
    me = c.get("/v1/me", headers=h).json()
    assert me["ai_limit_per_day"] == 300
    assert me["features"]["ai_assistant"] is True
    assert c.post("/v1/billing/revenuecat", json=ev("CANCELLATION"), headers=auth).json()["tier"] == "professional"
    assert c.post("/v1/billing/revenuecat", json=ev("BILLING_ISSUE"), headers=auth).json()["tier"] == "professional"
    assert c.post("/v1/billing/restore", headers=h).json()["tier"] == "professional"
    assert c.post("/v1/billing/revenuecat", json=ev("REVOCATION"), headers=auth).json()["tier"] == "free"
    assert c.post("/v1/billing/restore", headers=h).json()["tier"] == "free"
    assert c.post("/v1/billing/revenuecat", json=ev("INITIAL_PURCHASE", ["officer_pro"]), headers=auth).json()["tier"] == "officer_pro"
    assert c.post("/v1/billing/revenuecat", json=ev("EXPIRATION"), headers=auth).json()["tier"] == "free"
