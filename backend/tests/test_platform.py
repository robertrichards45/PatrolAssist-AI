from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app import ai, monitor
from app.adapters import AdapterError, parse
from app.main import create_app
from app.models import TIERS, ContentDependency, DetectedChange, Jurisdiction, MonitorJob, SourceAuthority, User

USLM = b"""<?xml version="1.0"?><uscDoc xmlns="http://xml.house.gov/schemas/uslm/1.0"><main><title identifier="/us/usc/t18">
<section identifier="/us/usc/t18/s1001"><num>\xc2\xa7 1001.</num><heading>Statements or entries generally</heading>
<subsection><content>Whoever knowingly and willfully falsifies a material fact shall be fined.</content></subsection>
<sourceCredit>(June 25, 1948)</sourceCredit></section>
<section identifier="/us/usc/t18/s1002"><num>\xc2\xa7 1002.</num><heading>Repealed.</heading><content>Repealed.</content></section>
</title></main></uscDoc>"""


@pytest.fixture()
def app(tmp_path, monkeypatch):
    monkeypatch.setenv("PATROLASSIST_ADMIN_TOKEN", "owner-secret")
    for k in ("PATROLASSIST_ANTHROPIC_API_KEY", "PATROLASSIST_OPENAI_API_KEY", "MCPD_DATABASE_URL"):
        monkeypatch.delenv(k, raising=False)
    a = create_app(f"sqlite:///{tmp_path/'p.db'}")
    with TestClient(a) as c:
        a.state.client = c
        with a.state.session_factory.begin() as s:  # starter monitors would hit the network; tests add their own
            for j in s.scalars(select(MonitorJob)):
                j.enabled = False
        yield a


def client(app) -> TestClient:
    return app.state.client


def token(app, email="officer@example.com"):
    r = client(app).post("/v1/auth/register", json={"email": email, "password": "correct horse battery"})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def add_job(app, url="https://uscode.example/t18.xml", adapter="uslm_xml", source_status="candidate", **kw):
    with app.state.session_factory.begin() as s:
        s.get(SourceAuthority, "uscode").status = source_status
        j = MonitorJob(source_id="uscode", jurisdiction_code="US-FED", url=url, adapter=adapter, interval_minutes=60, next_run=datetime.now(timezone.utc) - timedelta(minutes=1), **kw)
        s.add(j)
        s.flush()
        return j.id


# ---------------- adapters ----------------
def test_uslm_adapter_extracts_sections_and_repeals():
    ps = parse("uslm_xml", USLM)
    assert [p.citation for p in ps] == ["18 U.S.C. 1001", "18 U.S.C. 1002"]
    assert "falsifies a material fact" in ps[0].text and "1948" not in ps[0].text
    assert ps[1].legal_status == "repealed"


def test_plain_text_adapter_and_errors():
    ps = parse("plain_text", b"<html><nav>menu</nav><p>Section 16-8-2. A person commits theft by taking when...</p></html>", citation_hint="O.C.G.A. 16-8-2", title_hint="Theft by taking")
    assert ps[0].citation == "O.C.G.A. 16-8-2" and "menu" not in ps[0].text
    with pytest.raises(AdapterError):
        parse("plain_text", b"<p>x</p>", citation_hint="X")
    with pytest.raises(AdapterError):
        parse("uslm_xml", b"not xml")


# ---------------- continuous intelligence: law changes flow to phones ----------------
def test_candidate_source_changes_wait_for_review_then_reach_phones(app):
    jid = add_job(app)
    body = {"v": USLM}
    with app.state.session_factory.begin() as s:
        stats = monitor.run_due_jobs(s, fetch=lambda url: body["v"])
    assert stats == {"jobs": 1, "changes": 2, "published": 0, "failures": 0}
    # Nothing reaches phones until a reviewer verifies it.
    assert client(app).get("/v1/legal/changes", params={"jurisdiction": "US-FED"}).json()["versions"] == []

    c = client(app)
    c.cookies.set("pa_admin", "owner-secret")
    assert "18 U.S.C. 1001" in c.get("/admin/review").text
    with app.state.session_factory() as s:
        ids = [x.id for x in s.scalars(select(DetectedChange).order_by(DetectedChange.id))]
    r = c.post(f"/admin/review/{ids[0]}", data={"action": "publish", "reviewer": "J. Smith", "effective_date": "1948-06-25", "legal_status": "in_effect"}, follow_redirects=False)
    assert r.status_code == 303
    c.post(f"/admin/review/{ids[1]}", data={"action": "reject", "reviewer": "J. Smith", "note": "already repealed"})

    sync = client(app).get("/v1/legal/changes", params={"jurisdiction": "US-FED"}).json()
    assert [v["citation"] for v in sync["versions"]] == ["18 U.S.C. 1001"]
    first_sync = sync["server_time"]

    # The law is amended at the source -> detected -> published -> phone pulls ONLY the change.
    body["v"] = USLM.replace(b"shall be fined", b"shall be fined or imprisoned not more than 5 years")
    with app.state.session_factory.begin() as s:
        s.get(MonitorJob, jid).next_run = datetime.now(timezone.utc) - timedelta(minutes=1)
        s.get(SourceAuthority, "uscode").status = "verified"  # official source verified -> official text auto-publishes
        stats = monitor.run_due_jobs(s, fetch=lambda url: body["v"])
    assert stats["published"] == 1
    later = client(app).get("/v1/legal/changes", params={"jurisdiction": "US-FED", "since": first_sync}).json()["versions"]
    assert len(later) == 1 and later[0]["version"] == 2 and "imprisoned" in later[0]["official_text"]

    feed = client(app).get("/v1/updates", params={"jurisdiction": "US-FED"}).json()["updates"]
    assert any("18 U.S.C. 1001 amended" == u["headline"] for u in feed)
    with app.state.session_factory() as s:
        assert s.get(Jurisdiction, "US-FED").coverage_status == "initial_ingestion"


def test_unchanged_source_creates_nothing_and_editorial_changes_dont_spam(app):
    jid = add_job(app, source_status="verified")
    with app.state.session_factory.begin() as s:
        monitor.run_due_jobs(s, fetch=lambda u: USLM)
        s.get(MonitorJob, jid).next_run = datetime.now(timezone.utc) - timedelta(minutes=1)
        assert monitor.run_due_jobs(s, fetch=lambda u: USLM)["changes"] == 0
        s.get(MonitorJob, jid).next_run = datetime.now(timezone.utc) - timedelta(minutes=1)
        stats = monitor.run_due_jobs(s, fetch=lambda u: USLM.replace(b"shall be fined.", b"shall be fined;"))
        assert stats["changes"] == 1
        ch = s.scalars(select(DetectedChange).order_by(DetectedChange.id.desc())).first()
        assert ch.change_kind == "editorial"
    feed = client(app).get("/v1/updates").json()["updates"]
    assert all("corrected" not in u["headline"] for u in feed)


def test_dependent_content_is_flagged_when_law_changes(app):
    add_job(app, source_status="verified")
    with app.state.session_factory.begin() as s:
        s.add(ContentDependency(content_key="lesson:false_statements", jurisdiction_code="US-FED", citation="18 U.S.C. 1001"))
        monitor.run_due_jobs(s, fetch=lambda u: USLM)
    with app.state.session_factory() as s:
        assert s.scalar(select(ContentDependency).where(ContentDependency.content_key == "lesson:false_statements")).status == "update_available"
        # Seeded links for content that relies on other laws stay current.
        assert s.scalar(select(ContentDependency).where(ContentDependency.content_key == "lesson:art31")).status == "current"  # different law


def test_failing_source_backs_off_goes_stale_and_never_looks_current(app):
    jid = add_job(app, source_status="verified")
    with app.state.session_factory.begin() as s:
        monitor.run_due_jobs(s, fetch=lambda u: USLM)
        now = datetime.now(timezone.utc)
        for i in range(3):
            j = s.get(MonitorJob, jid)
            j.next_run = now - timedelta(minutes=1)
            monitor.run_due_jobs(s, fetch=lambda u: (_ for _ in ()).throw(ConnectionError("site down")), now=now)
        j = s.get(MonitorJob, jid)
        assert j.failures == 3 and "site down" in j.last_error
        assert (j.next_run.replace(tzinfo=timezone.utc) - now) >= timedelta(minutes=240)  # exponential backoff
        assert s.get(Jurisdiction, "US-FED").coverage_status == "stale"
        assert next(f for f in monitor.freshness(s) if f["job_id"] == jid)["state"] == "failing"


# ---------------- accounts / AI ----------------
class FakeProvider:
    def __init__(self, reply):
        self.reply, self.calls = reply, []

    def __call__(self, system, messages):
        self.calls.append((system, messages))
        return self.reply


def test_auth_flow(app):
    t = token(app)
    c = client(app)
    assert c.post("/v1/auth/register", json={"email": "officer@example.com", "password": "correct horse battery"}).status_code == 409
    assert c.post("/v1/auth/login", json={"email": "officer@example.com", "password": "wrong password!"}).status_code == 401
    assert c.post("/v1/auth/login", json={"email": "OFFICER@example.com", "password": "correct horse battery"}).status_code == 200
    me = c.get("/v1/me", headers={"Authorization": f"Bearer {t}"}).json()
    assert me["tier"] == "free" and me["ai_limit_per_day"] == TIERS["free"]
    assert c.get("/v1/me").status_code == 401
    assert c.delete("/v1/me", headers={"Authorization": f"Bearer {t}"}).json() == {"deleted": True}
    assert c.get("/v1/me", headers={"Authorization": f"Bearer {t}"}).status_code == 401


def test_ai_report_flags_fabrication_and_enforces_limits(app):
    t = token(app)
    h = {"Authorization": f"Bearer {t}"}
    c = client(app)
    assert c.post("/v1/ai/report", json={"facts": "x", "draft": "y"}, headers=h).status_code == 503  # no provider configured
    fake = FakeProvider("On March 4, I observed a cut lock. Marcus Lee drove plate ABC123.")
    app.state.ai_provider = fake
    r = c.post("/v1/ai/report", json={"facts": "2026-03-04 cut lock observed 1200 Main", "draft": "I observed a cut lock.", "terms": {"officer": "Deputy"}}, headers=h).json()
    toks = {u["token"] for u in r["unsupported"]}
    assert {"Marcus", "Lee", "ABC123"} <= toks
    assert "Deputy" in fake.calls[0][0] and "Never add" in fake.calls[0][0]
    for _ in range(TIERS["free"] - 2):
        assert c.post("/v1/ai/report", json={"facts": "a", "draft": "b"}, headers=h).status_code == 200
    assert c.post("/v1/ai/report", json={"facts": "a", "draft": "b"}, headers=h).status_code == 429


def test_assistant_grounds_answers_in_verified_law(app):
    add_job(app, source_status="verified")
    with app.state.session_factory.begin() as s:
        monitor.run_due_jobs(s, fetch=lambda u: USLM)
    app.state.ai_provider = FakeProvider("Under 18 U.S.C. 1001, knowingly falsifying a material fact is a federal offense.")
    t = token(app)
    r = client(app).post("/v1/ai/assistant", headers={"Authorization": f"Bearer {t}"},
                         json={"messages": [{"role": "user", "content": "falsifies material fact federal"}], "jurisdictions": ["US-FED"], "agency": "Military police"}).json()
    assert r["citations"][0]["citation"] == "18 U.S.C. 1001"
    system = app.state.ai_provider.calls[0][0]
    assert "VERIFIED SOURCES" in system and "falsifies a material fact" in system and "Military police" in system


def test_fabrication_guard_python():
    toks = {u["token"] for u in ai.unsupported_tokens("Ruiz said Marcus Lee drove ABC123 at 45 mph.", "Ruiz reported a theft")}
    assert {"Marcus", "Lee", "ABC123", "45"} <= toks and "Ruiz" not in toks


# ---------------- feedback / admin ----------------
def test_feedback_and_admin_protection(app):
    c = client(app)
    assert c.post("/v1/feedback", json={"category": "Feature request", "message": "Add K9 report type"}).status_code == 200
    assert c.get("/admin").status_code == 401
    assert c.post("/admin/login", data={"token": "nope"}).status_code == 401
    r = c.post("/admin/login", data={"token": "owner-secret"}, follow_redirects=False)
    assert r.status_code == 303
    c.cookies.set("pa_admin", "owner-secret")
    dash = c.get("/admin").text
    assert "Pending law changes" in dash and "Coverage" in dash
    assert "Add K9 report type" in c.get("/admin/feedback").text
    r = c.post("/admin/sources", data={"id": "ga-test", "name": "GA code page", "url": "https://example.gov/ga", "jurisdiction": "US-GA"}, follow_redirects=False)
    assert r.status_code == 303
    with app.state.session_factory() as s:
        assert s.get(Jurisdiction, "US-GA").coverage_status == "source_configured"
    assert c.post("/admin/monitors", data={"source_id": "ga-test", "jurisdiction": "US-GA", "url": "https://example.gov/ga/16-8-2", "citation_hint": "O.C.G.A. 16-8-2"}, follow_redirects=False).status_code == 303
    assert "example.gov/ga/16-8-2" in c.get("/admin/sources").text


# ---------------- real federal / military source adapter ----------------
def _zip(xml: bytes) -> bytes:
    import io, zipfile
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr("usc10.xml", xml)
    return b.getvalue()


UCMJ = b"""<uscDoc xmlns="http://xml.house.gov/schemas/uslm/1.0"><main><title identifier="/us/usc/t10">
<section identifier="/us/usc/t10/s101"><num>101.</num><heading>Definitions</heading><content>Not UCMJ.</content></section>
<section identifier="/us/usc/t10/s831"><num>831.</num><heading>Art. 31. Compulsory self-incrimination prohibited</heading><content>No person subject to this chapter may compel any person to incriminate himself.</content></section>
<section identifier="/us/usc/t10/s928"><num>928.</num><heading>Art. 128. Assault</heading><content>Any person subject to this chapter who unlawfully attempts or offers to do bodily harm is guilty of assault.</content></section>
</title></main></uscDoc>"""
PAGE = b'<html><a href="releasepoints/us/pl/119/80/xml_usc10@119-80.zip">Title 10 XML</a><a href="releasepoints/us/pl/119/80/xml_usc18@119-80.zip">18</a></html>'


def test_uscode_release_adapter_finds_current_release_and_filters_ucmj():
    seen = []
    def fetch(url):
        seen.append(url)
        return _zip(UCMJ)
    ps = parse("uscode_release", PAGE, fetch=fetch, options={"title": "10", "from": 801, "to": 946}, page_url="https://uscode.house.gov/download/download.shtml")
    assert seen == ["https://uscode.house.gov/download/releasepoints/us/pl/119/80/xml_usc10@119-80.zip"]
    assert [p.citation for p in ps] == ["10 U.S.C. 831", "10 U.S.C. 928"]
    assert ps[0].release_point == "119-80" and "Art. 31" in ps[0].title
    assert ps[1].source_url.endswith("title10-section928&num=0&edition=prelim")
    with pytest.raises(AdapterError):
        parse("uscode_release", b"<html>no links</html>", fetch=fetch, options={"title": "10"})


def test_starter_monitors_are_seeded_for_federal_and_military_law(app):
    with app.state.session_factory() as s:
        jobs = s.scalars(select(MonitorJob).where(MonitorJob.adapter == "uscode_release")).all()
    assert {(j.jurisdiction_code, j.options["title"]) for j in jobs} == {("US-FED", "18"), ("US-FED", "21"), ("US-MIL", "10")}


def test_ucmj_monitor_end_to_end_with_bulk_publish(app):
    with app.state.session_factory.begin() as s:
        job = s.scalar(select(MonitorJob).where(MonitorJob.jurisdiction_code == "US-MIL"))
        job.enabled = True
        job.next_run = datetime.now(timezone.utc) - timedelta(minutes=1)
        jid = job.id
        stats = monitor.run_due_jobs(s, fetch=lambda u: PAGE if u.endswith("download.html") else _zip(UCMJ))
    assert stats["changes"] == 2 and stats["published"] == 0
    c = client(app)
    c.cookies.set("pa_admin", "owner-secret")
    assert "Verify &amp; publish all 2" in c.get("/admin/review").text or "Verify & publish all 2" in c.get("/admin/review").text
    c.post(f"/admin/review/bulk/{jid}", data={"reviewer": "R. Richards"})
    v = c.get("/v1/legal/changes", params={"jurisdiction": "US-MIL"}).json()["versions"]
    assert sorted(x["citation"] for x in v) == ["10 U.S.C. 831", "10 U.S.C. 928"]
    assert all("uscode.house.gov/view.xhtml" in x["official_source_url"] for x in v)
    # The Article 31 lesson depends on 10 U.S.C. 831 and is now flagged for review.
    with app.state.session_factory() as s:
        dep = s.scalar(select(ContentDependency).where(ContentDependency.content_key == "lesson:art31"))
    assert dep.jurisdiction_code == "US-MIL" and dep.status == "update_available"
