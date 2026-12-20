from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from app import guard
from app.legal import ingest_official_text, mark_verified, version_as_of
from app.main import create_app


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.delenv("MCPD_DATABASE_URL", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    app = create_app(f"sqlite:///{tmp_path/'t.db'}")
    with TestClient(app) as c:
        c.app = app
        yield c


# ---- Original MCPD protection -------------------------------------------------

@pytest.mark.parametrize("url", [
    "postgresql://u:p@db.railway.internal:5432/mcpd",
    "https://mcpd.up.railway.app/api",
    "git@github.com:robertrichards45/MCPD.git",
    "https://github.com/robertrichards45/mcpd",
])
def test_guard_blocks_mcpd_targets(url):
    assert guard.find_forbidden_marker(url)
    with pytest.raises(guard.OriginalMCPDAccessError):
        guard.assert_not_original_mcpd({"DATABASE_URL": url})


def test_guard_allows_patrolassist_targets():
    assert guard.find_forbidden_marker("postgresql://u:p@host:5432/patrolassist") is None
    assert guard.find_forbidden_marker("https://github.com/robertrichards45/PatrolAssist-AI") is None
    guard.assert_not_original_mcpd({"DATABASE_URL": "postgresql://u:p@host:5432/patrolassist"})


def test_guard_rejects_copied_mcpd_env():
    with pytest.raises(guard.OriginalMCPDAccessError):
        guard.assert_not_original_mcpd({"MCPD_DATABASE_URL": "sqlite://"})


def test_app_refuses_mcpd_database():
    with pytest.raises(guard.OriginalMCPDAccessError):
        create_app("postgresql://u:p@host:5432/mcpd")


# ---- Nationwide jurisdiction registry ----------------------------------------

def test_all_states_dc_territories_federal_military(client):
    rows = client.get("/v1/jurisdictions").json()
    kinds = {}
    for r in rows:
        kinds.setdefault(r["kind"], []).append(r["code"])
    assert len(kinds["state"]) == 50
    assert kinds["district"] == ["US-DC"]
    assert sorted(kinds["territory"]) == ["US-AS", "US-GU", "US-MP", "US-PR", "US-VI"]
    assert kinds["federal"] == ["US-FED"] and kinds["military"] == ["US-MIL"]


def test_coverage_is_honest_when_empty(client):
    data = client.get("/v1/coverage").json()
    assert len(data["jurisdictions"]) == 58
    for j in data["jurisdictions"]:
        assert j["verified_records"] == 0
        assert j["coverage_status"] in ("not_yet_integrated", "source_configured")  # configured source, nothing ingested yet
        assert "percent" not in str(j).lower()


def test_search_requires_jurisdiction_no_georgia_default(client):
    r = client.get("/v1/legal/search", params={"q": "theft"})
    assert r.status_code == 422  # jurisdiction is mandatory


# ---- Versioned legal records ---------------------------------------------------

def _ingest(s, text, eff=None, status="in_effect"):
    return ingest_official_text(
        s, jurisdiction_code="US-FED", citation="18 U.S.C. 1001", title="Statements or entries generally",
        official_text=text, source_id="uscode", official_source_url="https://uscode.house.gov/",
        effective_date=eff, legal_status=status)


def test_versioning_keeps_history_and_dedupes(client):
    SessionLocal = client.app.state.session_factory
    with SessionLocal.begin() as s:
        r1 = _ingest(s, "Original text.")
        r2 = _ingest(s, "Original   text.")  # whitespace-only difference -> same checksum
        assert r1.created_new_version and not r2.created_new_version
        r3 = _ingest(s, "Amended text.")
        assert r3.version.version_number == 2
        assert [v.official_text for v in r3.record.versions] == ["Original text.", "Amended text."]


def test_unverified_text_is_never_served(client):
    SessionLocal = client.app.state.session_factory
    with SessionLocal.begin() as s:
        _ingest(s, "Knowingly and willfully falsifies a material fact.")
    r = client.get("/v1/legal/search", params={"q": "falsifies", "jurisdiction": "US-FED"}).json()
    assert r["results"] == []


def test_verified_search_and_pending_interpretation_notice(client):
    SessionLocal = client.app.state.session_factory
    with SessionLocal.begin() as s:
        res = _ingest(s, "Knowingly and willfully falsifies a material fact.", eff=date(2000, 1, 1))
        mark_verified(s, res.version, actor="reviewer")
    r = client.get("/v1/legal/search", params={"q": "falsifies material", "jurisdiction": "US-FED"}).json()
    assert r["results"][0]["citation"] == "18 U.S.C. 1001"
    assert r["results"][0]["summary"] is None
    assert r["results"][0]["summary_notice"] == "Interpretation pending review"
    assert "Not legal advice" in r["disclaimer"]


def test_as_of_date_and_future_effective(client):
    SessionLocal = client.app.state.session_factory
    today = date.today()
    with SessionLocal.begin() as s:
        old = _ingest(s, "Old wording.", eff=date(2010, 1, 1))
        mark_verified(s, old.version, "reviewer")
        new = _ingest(s, "New wording.", eff=today + timedelta(days=30), status="future_effective")
        mark_verified(s, new.version, "reviewer")
        rec = new.record
        assert version_as_of(rec, today).official_text == "Old wording."
        assert version_as_of(rec, today + timedelta(days=31)).official_text == "New wording."
        assert version_as_of(rec, date(2005, 1, 1)) is None


def test_proposed_bill_never_shown_as_law(client):
    SessionLocal = client.app.state.session_factory
    with SessionLocal.begin() as s:
        res = _ingest(s, "Proposed bill text.", status="introduced")
        mark_verified(s, res.version, "reviewer")
        assert version_as_of(res.record) is None


def test_empty_official_text_rejected(client):
    SessionLocal = client.app.state.session_factory
    with SessionLocal.begin() as s, pytest.raises(ValueError):
        _ingest(s, "   ")


def test_ranked_search_with_plain_language_synonyms(client):
    SessionLocal = client.app.state.session_factory
    with SessionLocal.begin() as s:
        for cit, title, text in [
            ("18 U.S.C. 1001", "Statements or entries generally", "Whoever knowingly and willfully falsifies a material fact."),
            ("18 U.S.C. 2119", "Motor vehicles", "Whoever takes a motor vehicle from the person of another by force and violence."),
            ("18 U.S.C. 922", "Unlawful acts", "It shall be unlawful for any person to ship a firearm in interstate commerce."),
        ]:
            r = ingest_official_text(s, jurisdiction_code="US-FED", citation=cit, title=title, official_text=text,
                                     source_id="uscode", official_source_url="https://uscode.house.gov/")
            mark_verified(s, r.version, "reviewer")
    get = lambda q: client.get("/v1/legal/search", params={"q": q, "jurisdiction": "US-FED"}).json()["results"]
    assert get("lying to federal agents")[0]["citation"] == "18 U.S.C. 1001"       # synonym: lying -> false statement
    assert get("carjacking")[0]["citation"] == "18 U.S.C. 2119"
    assert get("gun shipped across state lines")[0]["citation"] == "18 U.S.C. 922"  # gun -> firearm
    assert get("18 U.S.C. § 2119")[0]["score"] == 1000                              # exact citation wins


def test_every_starter_monitor_points_at_a_registered_source():
    # Postgres enforces this foreign key (SQLite in tests doesn't), so a missing source crashes production startup.
    import json
    from pathlib import Path
    data = Path(__file__).resolve().parents[1] / "app" / "data"
    sources = {s["id"] for s in json.loads((data / "sources.json").read_text(encoding="utf-8"))}
    missing = sorted({m["source_id"] for m in json.loads((data / "monitors.json").read_text(encoding="utf-8"))} - sources)
    assert missing == []


def test_public_privacy_and_terms_pages(client):
    p = client.get("/privacy")
    assert p.status_code == 200
    assert "PatrolAssist AI" in p.text and "Privacy Policy" in p.text
    t = client.get("/terms")
    assert t.status_code == 200
    assert "PatrolAssist AI" in t.text and "No Legal Advice" in t.text


def test_voice_transcribe_and_speak_endpoints(client):
    assert client.post("/v1/ai/speak", json={"text": "Hello"}).status_code == 401
    tok = client.post("/v1/auth/device", json={"device_id": "device-1234567890ab", "secret": "s" * 32}).json()["token"]
    h = {"Authorization": f"Bearer {tok}"}
    client.app.state.ai_transcribe = lambda raw, name, ct: "driver ran from the scene"
    client.app.state.ai_speak = lambda text, voice: b"ID3fake-mp3"
    r1 = client.post("/v1/ai/transcribe", headers=h, files={"file": ("speech.m4a", b"audio-bytes", "audio/m4a")})
    assert r1.status_code == 200 and r1.json()["text"] == "driver ran from the scene"
    r2 = client.post("/v1/ai/speak", headers=h, json={"text": "Check Georgia Code 40-6-270", "voice": "onyx"})
    assert r2.status_code == 200 and r2.content == b"ID3fake-mp3" and r2.headers["content-type"] == "audio/mpeg"


def test_logout_revokes_session_and_password_change(client):
    r = client.post("/v1/auth/register", json={"email": "sec@example.com", "password": "old-password-1234"})
    assert r.status_code == 200
    tok = r.json()["token"]
    h = {"Authorization": f"Bearer {tok}"}
    assert client.get("/v1/me", headers=h).status_code == 200
    assert client.post("/v1/auth/password", headers=h, json={"current_password": "wrong", "new_password": "new-password-5678"}).status_code == 401
    assert client.post("/v1/auth/password", headers=h, json={"current_password": "old-password-1234", "new_password": "new-password-5678"}).status_code == 200
    assert client.post("/v1/auth/logout", headers=h).status_code == 200
    assert client.get("/v1/me", headers=h).status_code == 401
    assert client.post("/v1/auth/login", json={"email": "sec@example.com", "password": "new-password-5678"}).status_code == 200
