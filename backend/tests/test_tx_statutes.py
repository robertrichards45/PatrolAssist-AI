"""Texas Legislative Council adapter: real markup shapes from statutes.capitol.texas.gov."""
import io
import zipfile

import pytest

from app.adapters import AdapterError, parse

HEAD = '<html><body><pre xml:space="preserve"><p class="center" style="font-weight:bold;">PENAL CODE</p><br /><p class="center" style="font-weight:bold;">CHAPTER 29. ROBBERY</p><br />'


def sec(num, head, body, history=True, pre=""):
    h = f'<p class="left">Acts 1973, 63rd Leg., p. 883, ch. 399, Sec. 1, eff. Jan. 1, 1974.</p><p class="left">Amended by: </p><p style="text-indent:7ex;" class="left">Acts 2019, 86th Leg., R.S., Ch. 1 (S.B. <a href="x">1</a>), Sec. 1, eff. September 1, 2019.</p>' if history else ""
    return (f'<p class="left"><a name="{num}"></a><a name="62131.53446"></a></p>{pre}'
            f'<p style="text-indent:7ex;" class="left"><a target="_blank" href="https://statutes.capitol.texas.gov/Docs/PE/htm/PE.29.htm#{num}" style="color:inherit;font-weight:bold;">{head}</a>  {body[0]}</p>'
            + "".join(f'<p style="text-indent:13ex;" class="left">{b}</p>' for b in body[1:]) + h + "\n")


def tlc_zip(files):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for name, html in files.items():
            z.writestr(zipfile.ZipInfo(name, (2026, 9, 1, 0, 0, 0)), "﻿" + html)
    return buf.getvalue()


PE29 = HEAD + sec("29.02", "Sec. 29.02.  ROBBERY.", ["(a)  A person commits an offense if, in the course of committing theft as defined in Chapter <a href=\"y\">31</a> and with intent to obtain or maintain control of the property, he:", "(1)  intentionally, knowingly, or recklessly causes bodily injury to another;  or", "(b)  An offense under this section is a felony of the second degree."]) \
    + sec("29.03", "Sec. 29.03.  AGGRAVATED ROBBERY.", ["(a) A person commits an offense if he commits robbery as defined in Section 29.02, and he:"],
          pre='<p class="left"> </p><p class="center">Text of section effective on September 1, 2027</p>') \
    + sec("29.03", "Sec. 29.03.  AGGRAVATED ROBBERY.", ["(a) An older version."]) \
    + '<p class="center" style="font-weight:bold;">SUBCHAPTER B. OTHER</p>'


def test_parses_sections_drops_history_keeps_first_line():
    ps = parse("tx_statutes", tlc_zip({"pe.29.htm": PE29}), options={"code": "PE"})
    rob = ps[0]
    assert rob.citation == "Tex. Penal Code § 29.02" and rob.title == "Robbery"
    assert rob.text.startswith("(a) A person commits an offense if, in the course of committing theft as defined in Chapter 31")
    assert "felony of the second degree" in rob.text and "Acts 1973" not in rob.text and "Amended by" not in rob.text
    assert rob.release_point == "TLC 2026-09-01"
    assert rob.source_url == "https://statutes.capitol.texas.gov/Docs/PE/htm/PE.29.htm#29.02"


def test_two_versions_of_a_section_are_kept_together_and_labeled():
    agg = parse("tx_statutes", tlc_zip({"pe.29.htm": PE29}), options={"code": "PE"})[1]
    assert agg.title == "Aggravated Robbery"
    assert agg.text.startswith("[Text of section effective on September 1, 2027]")
    assert "— Another version of this section —" in agg.text and "An older version." in agg.text


def test_chapter_filters_and_citation_styles():
    cr = HEAD.replace("PENAL CODE", "CODE OF CRIMINAL PROCEDURE") + sec("14.01", "Art. 14.01. OFFENSE WITHIN VIEW.", ["(a) A peace officer may arrest."])
    z = tlc_zip({"cr.14.htm": cr, "cr.2.htm": cr.replace("14.01", "2.13")})
    ps = parse("tx_statutes", z, options={"code": "CR", "chapters": ["14"]})
    assert [p.citation for p in ps] == ["Tex. Code Crim. Proc. art. 14.01"]
    tn = tlc_zip({"tn.545.htm": PE29, "tn.201.htm": PE29})
    assert {p.citation.split()[0] for p in parse("tx_statutes", tn, options={"code": "TN", "chapter_ranges": [[501, 799]]})} == {"Tex."}
    with pytest.raises(AdapterError):
        parse("tx_statutes", tn, options={"code": "TN", "chapters": ["999"]})
    with pytest.raises(AdapterError):
        parse("tx_statutes", z, options={"code": "XX"})


def test_texas_monitors_and_pack_build():
    from scripts.build_lawpack import build
    files = {"PE": tlc_zip({"pe.29.htm": PE29})}
    for c in ("CR", "TN", "HS", "AL", "FA"):
        files[c] = tlc_zip({f"{c.lower()}.{ch}.htm": PE29 for ch in ("14", "545", "481", "71", "106")})
    pack = build(fetch=lambda url: files[url.rsplit("/", 1)[1].split(".")[0]], pack="tx")
    assert pack["pack"] == "tx" and pack["publisher"] == "Texas Legislative Council"
    assert {s["jurisdiction"] for s in pack["sources"]} == {"US-TX"} and len(pack["sources"]) == 6
    assert all(v["jurisdiction"] == "US-TX" and v["official_text"] for v in pack["versions"])
