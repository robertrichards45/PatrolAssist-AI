from app import caselaw


class Resp:
    def __init__(self, code, data=None):
        self.status_code, self._d = code, data or {}

    def json(self):
        return self._d

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(self.status_code)


SAMPLE = {"results": [
    {"caseName": "Terry v. Ohio", "citation": ["392 U.S. 1"], "court": "Supreme Court of the United States", "court_id": "scotus",
     "dateFiled": "1968-06-10", "absolute_url": "/opinion/107729/terry-v-ohio/", "opinions": [{"snippet": "a <mark>frisk</mark> &amp; stop"}]},
    {"caseName": "", "citation": []},
    {"caseName": "In the Interest <mark>of</mark> K.H.", "citation": [], "court_id": "gactapp"},
]}


def test_not_configured_without_token(monkeypatch):
    monkeypatch.delenv("PATROLASSIST_COURTLISTENER_TOKEN", raising=False)
    assert caselaw.search("frisk", ["US-TX"]) == {"configured": False, "results": []}


def test_search_maps_results_and_limits_courts(monkeypatch):
    monkeypatch.setenv("PATROLASSIST_COURTLISTENER_TOKEN", "t")
    caselaw._cache.clear()
    seen = []

    def http(url, params, headers, timeout):
        seen.append(params)
        return Resp(200, SAMPLE)

    out = caselaw.search("stop and frisk", ["US-TX", "US-FED"], http=http)
    assert out["configured"] and len(out["results"]) == 2
    assert out["results"][1]["case"] == "In the Interest of K.H."
    r = out["results"][0]
    assert r["case"] == "Terry v. Ohio, 392 U.S. 1"
    assert r["excerpt"] == "a frisk & stop"
    assert r["url"].startswith("https://www.courtlistener.com/opinion/")
    courts = seen[0]["court"].split()
    assert courts[:4] == ["scotus", "tex", "texcrimapp", "texapp"] and "txctapp14" in courts and courts[-1] == "ca5"
    # cached: no second request
    caselaw.search("Stop and frisk", ["US-FED", "US-TX"], http=http)
    assert len(seen) == 1


def test_rejected_court_list_falls_back_to_supreme_court(monkeypatch):
    monkeypatch.setenv("PATROLASSIST_COURTLISTENER_TOKEN", "t")
    caselaw._cache.clear()
    seen = []

    def http(url, params, headers, timeout):
        seen.append(params["court"])
        return Resp(400) if len(seen) == 1 else Resp(200, SAMPLE)

    out = caselaw.search("frisk", ["US-GA"], http=http)
    assert seen == ["scotus ga gactapp ca11", "scotus"]
    assert out["results"][0]["case_name"] == "Terry v. Ohio"


def test_every_state_and_dc_has_courts_from_the_verified_list():
    import json
    from pathlib import Path
    data = json.loads((Path(caselaw.__file__).parent / "data" / "courtlistener_courts.json").read_text())
    known = set(data["verified_state_courts"]) | set(data["federal_courts"])
    states = [j["code"] for j in json.loads((Path(caselaw.__file__).parent / "data" / "jurisdictions.json").read_text()) if j["kind"] in ("state", "district")]
    missing = [j for j in states if j not in caselaw.COURTS]
    assert not missing, missing
    for j, ids in caselaw.COURTS.items():
        assert set(ids) <= known, (j, set(ids) - known)
        if j != "US-MIL":
            assert any(i.startswith("ca") and i[2:].isdigit() or i == "cadc" for i in ids), j
    assert caselaw.courts_for(["US-CA"])[0] == "scotus" and "calctapp2d" in caselaw.courts_for(["US-CA"]) and "ca9" in caselaw.courts_for(["US-CA"])
