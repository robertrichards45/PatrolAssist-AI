import io

import docx
import pytest
from fastapi.testclient import TestClient

from app import policy_import as pi
from app.main import create_app

MANUAL = """Springfield PD Policy Manual (synthetic)
Table of Contents
300 Use of Force ........ 4
314 Vehicle Pursuits ........ 9

300 USE OF FORCE
300.1 PURPOSE AND SCOPE
This policy provides guidelines on the reasonable use of force.
300.2 POLICY
Officers shall use only that amount of force that reasonably appears necessary.

314 Vehicle Pursuits
314.1 PURPOSE
This policy provides guidelines for vehicle pursuits.
314.2 WHEN TO TERMINATE
A pursuit shall be terminated when the danger outweighs the need to apprehend.
"""


def test_split_lexipol_style_manual_keeps_subsections_and_skips_contents():
    out = pi.split_policies(MANUAL)
    assert [(p["number"], p["title"]) for p in out] == [("300", "Use Of Force"), ("314", "Vehicle Pursuits")]
    assert "300.2 POLICY" in out[0]["text"] and "pursuit" not in out[0]["text"].lower()
    assert out[1]["text"].endswith("need to apprehend.")


def test_labeled_headings_and_fallback():
    out = pi.split_policies("General Order 4.02 - Body-Worn Cameras\nCameras are activated on every call for service.\nGeneral Order 4.03: Evidence\nEvidence is logged before end of shift.")
    assert [(p["number"], p["title"]) for p in out] == [("4.02", "Body-Worn Cameras"), ("4.03", "Evidence")]
    one = pi.split_policies("Officers keep radios on at all times while on duty.", "Radio rules")
    assert one == [{"number": "1", "title": "Radio rules", "text": "Officers keep radios on at all times while on duty."}]


def test_extract_docx_and_reject_other_files():
    d = docx.Document()
    for line in MANUAL.splitlines():
        d.add_paragraph(line)
    buf = io.BytesIO(); d.save(buf)
    assert "314 Vehicle Pursuits" in pi.extract_text("manual.docx", buf.getvalue())
    with pytest.raises(pi.ImportError_):
        pi.extract_text("manual.exe", b"MZ\x90\x00")


@pytest.fixture()
def c(tmp_path, monkeypatch):
    monkeypatch.delenv("MCPD_DATABASE_URL", raising=False)
    with TestClient(create_app(f"sqlite:///{tmp_path/'p.db'}")) as client:
        yield client


def auth(c, email):
    t = c.post("/v1/auth/register", json={"email": email, "password": "correct horse battery"}).json()["token"]
    return {"Authorization": f"Bearer {t}"}


def test_import_endpoint_previews_without_publishing_and_needs_supervisor(c):
    chief, officer = auth(c, "chief@pd.example"), auth(c, "ofc@pd.example")
    org = c.post("/v1/orgs", json={"name": "Springfield PD", "agency_type": "Municipal police"}, headers=chief).json()
    c.post("/v1/orgs/join", json={"code": org["invite_code"]}, headers=officer)
    files = {"file": ("manual.txt", MANUAL.encode(), "text/plain")}
    r = c.post(f"/v1/orgs/{org['id']}/policies/import", files=files, headers=chief)
    assert r.status_code == 200 and len(r.json()["drafts"]) == 2
    assert c.get(f"/v1/orgs/{org['id']}/policies", headers=chief).json()["policies"] == []
    assert c.post(f"/v1/orgs/{org['id']}/policies/import", files=files, headers=officer).status_code == 403
    bad = c.post(f"/v1/orgs/{org['id']}/policies/import", files={"file": ("x.exe", b"MZ", "application/octet-stream")}, headers=chief)
    assert bad.status_code == 400
