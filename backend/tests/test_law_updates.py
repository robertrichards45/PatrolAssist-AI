import json

import pytest

from scripts.law_manifest import build_manifest
from scripts.version_lawpack import SuspiciousPack, assign_versions


def sec(cite, text="t", v=1, status="in_effect"):
    return {"citation": cite, "jurisdiction": "US-TX", "title": cite, "version": v, "official_text": text,
            "legal_status": status, "effective_date": None, "official_source_url": "u", "verified_at": "x", "summary": None}


def pack(secs, built="2026-12-07T00:00:00+00:00"):
    return {"format": 1, "pack": "tx", "built_at": built, "sources": [], "versions": secs}


def test_unchanged_keeps_version_changed_bumps_new_starts_at_one():
    prev = pack([sec(f"§ {i}", v=3 if i == 1 else 1) for i in range(1, 41)])
    new = pack([sec("§ 1")] + [sec("§ 2", text="amended")] + [sec(f"§ {i}") for i in range(3, 41)] + [sec("§ 99")])
    out, rep = assign_versions(new, prev)
    by = {v["citation"]: v for v in out["versions"]}
    assert by["§ 1"]["version"] == 3 and by["§ 2"]["version"] == 2 and by["§ 99"]["version"] == 1
    assert rep["changed"] == ["§ 2"] and rep["added"] == ["§ 99"] and rep["removed"] == []


def test_missing_section_is_kept_unchanged_not_repealed():
    prev = pack([sec(f"§ {i}", text=f"text {i}") for i in range(1, 41)])
    new = pack([sec(f"§ {i}", text=f"text {i}") for i in range(1, 40)])
    out, rep = assign_versions(new, prev)
    kept = next(v for v in out["versions"] if v["citation"] == "§ 40")
    assert kept["legal_status"] == "in_effect" and kept["version"] == 1 and kept["official_text"] == "text 40"
    assert rep["missing"] == ["§ 40"] and rep["changed"] == []


def test_spacing_only_differences_are_not_changes():
    prev = pack([sec("§ 1", text="as provided under section 565.033 .  Next")] + [sec(f"§ {i}") for i in range(2, 41)])
    new = pack([sec("§ 1", text="as provided under section 565.033. Next")] + [sec(f"§ {i}") for i in range(2, 41)])
    out, rep = assign_versions(new, prev)
    assert rep["changed"] == [] and all(v["version"] == 1 for v in out["versions"])


def test_publisher_repeal_is_a_change():
    prev = pack([sec(f"§ {i}") for i in range(1, 41)])
    new = pack([sec("§ 1", text="Repealed by L. 2026", status="repealed")] + [sec(f"§ {i}") for i in range(2, 41)])
    out, rep = assign_versions(new, prev)
    assert rep["changed"] == ["§ 1"] and out["versions"][0]["version"] == 2


def test_short_download_is_refused():
    prev = pack([sec(f"§ {i}") for i in range(100)])
    with pytest.raises(SuspiciousPack):
        assign_versions(pack([sec(f"§ {i}") for i in range(80)]), prev)
    with pytest.raises(SuspiciousPack):  # same size, but many sections replaced by others
        assign_versions(pack([sec(f"§ {i}") for i in range(90)] + [sec(f"new {i}") for i in range(10)]), prev)


def test_first_publication_and_manifest(tmp_path):
    out, rep = assign_versions(pack([sec("§ 1"), sec("§ 2")]), None)
    assert rep["first_publication"] and rep["added"] == [] and {v["version"] for v in out["versions"]} == {1}
    (tmp_path / "tx.lawpack").write_text(json.dumps(out))
    (tmp_path / "r").mkdir(); (tmp_path / "r" / "tx.json").write_text(json.dumps(rep))
    m = build_manifest(tmp_path, tmp_path / "r")
    assert m["packs"]["tx"]["versions"] == 2 and m["packs"]["tx"]["path"] == "packs/tx.lawpack"
    assert m["packs"]["tx"]["built_at"] == out["built_at"]


def test_retitled_section_is_held_for_review():
    prev = pack([sec(f"§ {i}") for i in range(1, 41)])
    wrong = {**sec("§ 1", text="water skis"), "title": "Unlawful use of water skis"}
    out, rep = assign_versions(pack([wrong] + [sec(f"§ {i}") for i in range(2, 41)]), prev)
    assert rep["held"] == ["§ 1"] and rep["changed"] == [] and out["versions"][0]["official_text"] == "t"
