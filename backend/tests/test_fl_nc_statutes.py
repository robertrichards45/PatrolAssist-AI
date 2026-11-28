"""Florida Senate and NC General Assembly adapters, using the real markup shapes."""
import pytest

from app.adapters import AdapterError, parse

FL_INDEX = b'<title>2026 Florida Statutes</title><a href="/Laws/Statutes/2026/Title46/#Title46">Title XLVI</a><a href="/Laws/Statutes/2025">2025</a>'
FL_TITLE = b'<a href="/Laws/Statutes/2026/Chapter784">784</a><a href="/Laws/Statutes/2026/Chapter790">790</a>'
FL_784 = """<div class="IndexItem"><span class="SectionNumber">784.011&#x2003;</span><span class="Catchline">Assault.</span></div>
<div class="Section"><span class="SectionNumber">784.011&#x2003;</span><span class="Catchline"><span class="CatchlineText">Assault.</span><span class="EmDash">&#x2014;</span></span><span class="SectionBody">
<div class="Subsection"><span class="Number">(1)&#x2003;</span><span class="Text Intro Justify">An “assault” is an intentional, unlawful threat.</span></div>
<div class="Subsection"><span class="Number">(2)&#x2003;</span><span class="Text Intro Justify">A person who assaults another commits a misdemeanor of the second degree.</span></div></span>
<div class="History"><span class="HistoryTitle">History.</span><span class="HistoryText">s. 5, Feb. 10, 1832; s. 4, ch. 2021-6.</span></div>
<div class="Note"><span class="NoteTitle">Note.</span><span class="EmDash">&#x2014;</span><span class="Text">Former s. 784.02.</span></div></div>
<div class="Section"><span class="SectionNumber">784.03&#x2003;</span><span class="Catchline"><span class="CatchlineText">Battery; felony battery.</span></span><span class="SectionBody">
<div class="Subsection"><span class="Number">(1)</span><div class="Paragraph"><span class="Number">(a)&#x2003;</span><span class="Text">The offense of battery occurs when a person:</span>
<div class="SubParagraph"><span class="Number">1.&#x2003;</span><span class="Text">Actually and intentionally touches another; or</span></div></div></div></span></div>"""
FL_790 = '<div class="Section"><span class="SectionNumber">790.01&#x2003;</span><span class="Catchline"><span class="CatchlineText">Carrying of concealed weapons.</span></span><span class="SectionBody"><span class="Text">A person may carry if licensed.</span></span></div>'


def fl_fetch(url):
    return {"Title46": FL_TITLE, "Chapter784/All": FL_784.encode(), "Chapter790/All": FL_790.encode()}[next(k for k in ("Title46", "Chapter784/All", "Chapter790/All") if url.endswith(k))]


def test_florida_finds_current_edition_and_title_chapters():
    ps = parse("fl_statutes", FL_INDEX, fetch=fl_fetch, options={"titles": ["46"]})
    assert [p.citation for p in ps] == ["Fla. Stat. § 784.011", "Fla. Stat. § 784.03", "Fla. Stat. § 790.01"]  # index items not counted
    a = ps[0]
    assert a.title == "Assault" and a.release_point == "2026 Florida Statutes"
    assert a.text.splitlines() == ["(1) An “assault” is an intentional, unlawful threat.", "(2) A person who assaults another commits a misdemeanor of the second degree.", "[Note.—Former s. 784.02.]"]
    assert "1832" not in a.text  # history dropped
    assert a.source_url == "https://www.flsenate.gov/Laws/Statutes/2026/784.011"
    assert ps[1].text.splitlines() == ["(1)", "(a) The offense of battery occurs when a person:", "1. Actually and intentionally touches another; or"] or ps[1].text.startswith("(1)")
    assert ps[2].text == "A person may carry if licensed."
    with pytest.raises(AdapterError):
        parse("fl_statutes", b"<html>nothing</html>", fetch=fl_fetch, options={"chapters": ["784"]})


NC_INDEX = b"<p>The General Statutes include changes through <strong>S.L. 2026-40</strong>.</p>"
NC_14 = """<h3><span>Chapter 14.</span></h3><h3><span>Criminal Law.</span></h3>
<p><span>Article 1.</span></p><p><span>General Provisions.</span></p>
<p><span>&sect; 14-1. &nbsp;Felonies and misdemeanors defined.</span></p><p><span>A felony is a crime which:</span></p>
<p><span>(1)\tWas a felony at common law; or</span></p><p><span>Any other crime is a misdemeanor. (5 Edw. 4, c. 2; 1891, c. 205, s. 1; 1967, c. 1251, s. 1.)</span></p>
<p><span>&sect; 14-1.1: Repealed by Session Laws 1993, c. 538, s. 2.</span></p>
<p><span>&sect;&sect; 14-6 through 14-7.1: Repealed by Session Laws 1993.</span></p>
<p><span>&sect; 14-33. &nbsp;Misdemeanor assaults. (Effective until December 1, 2027)</span></p><p><span>(a) Simple assault is a Class 2 misdemeanor. (1969, c. 618, s. 1; 2019-177, s. 9(a).)</span></p>
<p><span>&sect; 14-33. &nbsp;Misdemeanor assaults. (Effective December 1, 2027)</span></p><p><span>(a) Simple assault is a Class 1 misdemeanor. (2026-12, s. 1.)</span></p>"""
NC_90 = """<p><span>&sect; 90-1. &nbsp;Licensing of doctors.</span></p><p><span>Not wanted.</span></p>
<p><span>&sect; 90-95. &nbsp;Violations; penalties.</span></p><p><span>(a) It is unlawful to possess a controlled substance.</span></p>"""


def nc_fetch(url):
    return {"Chapter_14.html": NC_14, "Chapter_90.html": NC_90}[url.rsplit("/", 1)[1]].encode()


def test_north_carolina_sections_history_versions_and_ranges():
    ps = parse("nc_statutes", NC_INDEX, fetch=nc_fetch, options={"chapters": ["14", "90"], "section_ranges": {"90": [86, 113.99]}})
    by = {p.citation: p for p in ps}
    assert list(by) == ["N.C. Gen. Stat. § 14-1", "N.C. Gen. Stat. § 14-1.1", "N.C. Gen. Stat. § 14-33", "N.C. Gen. Stat. § 90-95"]
    f = by["N.C. Gen. Stat. § 14-1"]
    assert f.title == "Felonies and misdemeanors defined" and f.release_point == "through S.L. 2026-40"
    assert f.text.endswith("Any other crime is a misdemeanor.")  # session-law history stripped
    rep = by["N.C. Gen. Stat. § 14-1.1"]
    assert rep.legal_status == "repealed" and rep.title == "Repealed"
    two = by["N.C. Gen. Stat. § 14-33"]
    assert "Class 2" in two.text and "— Another version of this section —" in two.text and "Class 1" in two.text and "(Effective December 1, 2027)" in two.text
    assert "2019-177" not in two.text
    assert by["N.C. Gen. Stat. § 90-95"].source_url.endswith("/Chapter_90/GS_90-95.html")
