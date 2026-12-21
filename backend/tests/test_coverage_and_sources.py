import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import create_app

DATA_DIR = Path(__file__).resolve().parent.parent / "app" / "data"


def test_all_jurisdictions_have_registered_official_sources():
    jurisdictions = json.loads((DATA_DIR / "jurisdictions.json").read_text(encoding="utf-8"))
    sources = json.loads((DATA_DIR / "sources.json").read_text(encoding="utf-8"))

    by_jur = {s["jurisdiction"] for s in sources}
    missing = [j["code"] for j in jurisdictions if j["code"] not in by_jur]
    assert missing == [], f"Jurisdictions missing from sources.json: {missing}"
    assert len(sources) >= 66

    for s in sources:
        assert s["url"].startswith("https://"), f"Non-HTTPS source URL: {s['id']}"
        if s["status"] == "candidate":
            assert isinstance(s["reliability_tier"], int) and s["reliability_tier"] in (1, 2, 3)


def test_coverage_endpoint_does_not_claim_candidate_sources_as_verified(tmp_path, monkeypatch):
    monkeypatch.delenv("MCPD_DATABASE_URL", raising=False)
    app = create_app(f"sqlite:///{tmp_path / 'cov.db'}")
    with TestClient(app) as c:
        r = c.get("/v1/coverage")
        assert r.status_code == 200
        jurs = r.json()["jurisdictions"]
        assert len(jurs) == 58
        by_code = {j["code"]: j for j in jurs}
        # Candidate-only jurisdictions (e.g. US-CA, US-NY) must have 0 verified records and not claim verified status
        for code in ("US-CA", "US-NY", "US-AL", "US-DC"):
            assert by_code[code]["registered_sources"] >= 1
            assert by_code[code]["verified_records"] == 0
            assert by_code[code]["coverage_status"] != "verified"
