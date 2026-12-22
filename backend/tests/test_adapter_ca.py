import io
import zipfile
from datetime import date

import pytest

from app.adapter_ca import ca_codes, _heading
from app.provisions import AdapterError


def row(code, num, eff, div, title, part, chap, art, lob, active="Y"):
    q = lambda v: "NULL" if v is None else f"`{v}`"
    effs = "NULL" if eff is None else f"{eff} 00:00:00"
    return "\t".join([q(f"{code}{num}x"), q(code), q(num), q("2023"), q("1"), q("1"), effs, q("id_x"), q(div), q(title), q(part), q(chap), q(art),
                      q("Amended by Stats. 2023."), lob, q(active), q("LEG_ESI"), "2026-12-10 01:00:16"])


def toc(code, div, title, part, chap, art, heading):
    q = lambda v: "NULL" if v is None else f"`{v}`"
    return "\t".join([q(code), q(div), q(title), q(part), q(chap), q(art), q(heading), q("Y"), q("LEG_ESI"), "2026-12-05 01:00:07", "1", "1", "1", q("1"), q("Y"), q(""), "NULL", "NULL", "NULL"])


def make_zip():
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("LAW_SECTION_TBL.dat", "\n".join([
            row("PEN", "459.", "1983-01-01", None, "13.", "1.", "2.", None, "L1.lob"),
            row("PEN", "460.", "2000-01-01", None, "13.", "1.", "2.", None, "L2.lob"),
            row("PEN", "460.", "2031-01-01", None, "13.", "1.", "2.", None, "L3.lob", active="N"),   # future version, not active
            row("PEN", "243.", "2027-01-01", None, "13.", "1.", "2.", None, "L7.lob"),               # active version takes effect later
            row("PEN", "243.", "2020-01-01", None, "13.", "1.", "2.", None, "L8.lob", active="N"),   # today's version
            row("PEN", "422.", "2027-01-01", None, "13.", "1.", "2.", None, "L9.lob"),               # later version only
            row("PEN", "602.", None, None, "13.", "1.", "4.", None, "L4.lob"),
            row("PEN", "999.", None, None, "13.", "1.", "2.", None, "L5.lob", active="N"),  # inactive
            row("VEH", "23152.", "2017-01-01", "11.5.", None, None, "1.", None, "L6.lob"),
            row("PEN", "[370.]", None, None, "13.", "1.", "2.", None, "L5.lob"),
        ]) + "\n")
        z.writestr("LAW_TOC_TBL.dat", "\n".join([
            toc("PEN", None, "13.", None, None, None, "TITLE 13. OF CRIMES AGAINST PROPERTY [450. - 593d.]"),
            toc("PEN", None, "13.", "1.", "2.", None, "CHAPTER 2. Burglary [459. - 464.]"),
            toc("VEH", "11.5.", None, None, "1.", None, "CHAPTER 1. Driving Under the Influence [23152. - 23153.]"),
        ]) + "\n")
        cm = '<caml:Content xmlns:caml="http://lc.ca.gov/legalservices/schemas/caml.1#"><p>{}</p></caml:Content>'
        z.writestr("L1.lob", cm.format("Every person who enters any house &amp; room … with intent to commit grand or petit larceny is guilty of burglary."))
        z.writestr("L2.lob", cm.format("(a)Every burglary of an inhabited dwelling house is burglary of the first degree.</p><p>(b)(1)All other kinds are second degree."))
        z.writestr("L3.lob", cm.format("FUTURE TEXT"))
        z.writestr("L4.lob", cm.format("Except as provided, every person who willfully commits a trespass is guilty of a misdemeanor."))
        z.writestr("L5.lob", cm.format("old"))
        z.writestr("L7.lob", cm.format("NEW battery text"))
        z.writestr("L8.lob", cm.format("OLD battery text"))
        z.writestr("L9.lob", cm.format("NEW threats text"))
        z.writestr("L6.lob", cm.format("It is unlawful for a person who is under the influence of any alcoholic beverage to drive a vehicle."))
    return buf.getvalue()


ZIP = make_zip()
LISTING = b'<a href="pubinfo_2025.zip">x</a> <a href="pubinfo_2027.zip">y</a> <a href="pubinfo_daily_Mon.zip">z</a>'


def test_penal_code_sections_titles_and_current_versions():
    fetched = []
    out = ca_codes(LISTING, fetch=lambda u: fetched.append(u) or ZIP, options={"code": "PEN"}, today=date(2026, 12, 22))
    assert fetched == ["https://downloads.leginfo.legislature.ca.gov/pubinfo_2027.zip"]
    by = {p.citation: p for p in out}
    assert list(by) == ["Cal. Penal Code § 243", "Cal. Penal Code § 422", "Cal. Penal Code § 459", "Cal. Penal Code § 460", "Cal. Penal Code § 602"]
    b = by["Cal. Penal Code § 243"]
    assert b.text.startswith("OLD battery text\n\n[Amended version, effective January 1, 2027]\nNEW battery text")
    assert b.effective_date == date(2020, 1, 1) and b.legal_status == "in_effect"
    t = by["Cal. Penal Code § 422"]
    assert t.text.startswith("[This text takes effect January 1, 2027.") and t.text.endswith("NEW threats text") and t.legal_status == "in_effect"
    assert by["Cal. Penal Code § 459"].title == "Burglary"
    assert "& room" in by["Cal. Penal Code § 459"].text
    assert by["Cal. Penal Code § 460"].text == "(a) Every burglary of an inhabited dwelling house is burglary of the first degree.\n(b)(1) All other kinds are second degree."
    assert by["Cal. Penal Code § 460"].effective_date == date(2000, 1, 1)
    assert by["Cal. Penal Code § 602"].title == "Of Crimes Against Property"     # falls back to the title heading
    assert by["Cal. Penal Code § 459"].source_url.endswith("lawCode=PEN&sectionNum=459.")
    assert "pubinfo_2027.zip" in by["Cal. Penal Code § 459"].release_point


def test_ranges_and_other_codes():
    out = ca_codes(ZIP, options={"code": "PEN", "ranges": [[459, 459.99]]}, page_url="x/pubinfo_2027.zip", today=date(2026, 12, 22))
    assert [p.citation for p in out] == ["Cal. Penal Code § 459"]
    veh = ca_codes(ZIP, options={"code": "VEH"}, today=date(2026, 12, 22))
    assert veh[0].citation == "Cal. Veh. Code § 23152" and veh[0].title == "Driving Under the Influence"
    with pytest.raises(AdapterError):
        ca_codes(ZIP, options={"code": "XYZ"})


def test_heading_cleanup():
    assert _heading("CHAPTER 2.5. Certification of Minority Enterprises [2050. - 2057.]") == "Certification of Minority Enterprises"
    assert _heading("ARTICLE 1. General Provisions [100. - 102.]") == "General Provisions"
