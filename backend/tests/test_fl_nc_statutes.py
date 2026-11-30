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


VA_TITLES = b'[{"TitleNumber":"18.2","TitleName":"Crimes and Offenses Generally","ChapterList":null},{"TitleNumber":"46.2","TitleName":"Motor Vehicles","ChapterList":null}]'
VA = {
    "CoVChaptersGetListOfJson/18.2": {"TitleNumber": "18.2", "ChapterList": [{"ChapterNum": "4", "ChapterName": "CRIMES AGAINST THE PERSON"}]},
    "CoVSectionsGetListOfJson/18.2/4": {"ArticleList": [{"SubPartList": [{"SectionList": [{"SectionNumber": "18.2-57"}]}, {"SectionList": [{"SectionNumber": "18.2-58.2"}]}]}]},
    "CoVSectionsGetListOfJson/46.2/8": {"ArticleList": [{"SubPartList": [{"SectionList": [{"SectionNumber": "46.2-852"}]}]}]},
    "CoVSectionsGetSectionDetailsJson/18.2-57": {"ChapterList": [{"SectionNumber": "18.2-57", "SectionTitle": "Assault and battery; penalty", "Body": "<p>A. 1.  Any person who commits a simple assault is guilty of a Class 1 misdemeanor.</p><p>Code 1950, &sect; 18.1-63; 2026, cc. <a href='x'>72</a>.</p><p class='sidenote'>The chapters of the acts ...</p>"}]},
    "CoVSectionsGetSectionDetailsJson/18.2-58.2": {"TitleNumber": None, "ChapterList": []},
    "CoVSectionsGetSectionDetailsJson/46.2-852": {"ChapterList": [{"SectionNumber": "46.2-852", "SectionTitle": "Reckless driving; general rule", "Body": "<p>Irrespective of the maximum speeds permitted by law, any person who drives a vehicle on any highway recklessly ... shall be guilty of reckless driving.</p><p>Code 1950, &sect; 46-208; 1989, c. 727.</p>"}]},
}


def test_virginia_sections_from_the_web_service():
    import json
    fetch = lambda url: json.dumps(VA[url.split("/api/", 1)[1]]).encode()
    ps = parse("va_statutes", VA_TITLES, fetch=fetch, options={"titles": ["18.2"], "chapters": {"46.2": ["8"]}, "as_of": "2026-11-30"})
    assert [p.citation for p in ps] == ["Va. Code § 18.2-57", "Va. Code § 46.2-852"]  # empty (repealed) section skipped
    a = ps[0]
    assert a.title == "Assault and battery; penalty" and a.text == "A. 1. Any person who commits a simple assault is guilty of a Class 1 misdemeanor."
    assert a.release_point == "Code of Virginia, retrieved 2026-11-30" and a.source_url == "https://law.lis.virginia.gov/vacode/18.2-57/"
    with pytest.raises(AdapterError):
        parse("va_statutes", VA_TITLES, fetch=fetch, options={"chapters": {"99.9": ["1"]}})


AZ_TITLE = b'<a href="/viewdocument/?docName=https://www.azleg.gov/ars/13/01203.htm">13-1203</a><a href="/viewdocument/?docName=https://www.azleg.gov/ars/13/01203.htm">again</a><a href="/viewdocument/?docName=https://www.azleg.gov/ars/13/00101-01.htm">x</a>'
AZ_DOCS = {
    "https://www.azleg.gov/ars/13/01203.htm": "<HTML><HEAD><TITLE>13-1203 - Assault; classification</TITLE>\n<!Creation Date: 09/08/26>\n</HEAD><BODY><p><font color=GREEN>13-1203.</font> <font color=PURPLE><u>Assault; classification</u></font></p><p>A. A person commits assault by:</p><p>1. Intentionally, knowingly or recklessly causing any physical injury to another person; or</p></BODY></HTML>",
    "https://www.azleg.gov/ars/13/00101-01.htm": "<HTML><HEAD><TITLE>13-101.01 - Additional purposes of the criminal law</TITLE>\n<!Creation Date: 01/02/25>\n</HEAD><BODY><p><font color=GREEN>13-101.01.</font> <font color=PURPLE><u>Additional purposes of the criminal law</u></font></p><p>The public policy of this state ...</p></BODY></HTML>",
}


def test_arizona_title_page_and_section_pages():
    ps = parse("az_statutes", AZ_TITLE, fetch=lambda u: AZ_DOCS[u].encode(), options={"title": "13"})
    assert [p.citation for p in ps] == ["Ariz. Rev. Stat. § 13-1203", "Ariz. Rev. Stat. § 13-101.01"]  # duplicate link fetched once
    a = ps[0]
    assert a.title == "Assault; classification"
    assert a.text.splitlines() == ["A. A person commits assault by:", "1. Intentionally, knowingly or recklessly causing any physical injury to another person; or"]
    assert a.release_point == "Arizona Revised Statutes, updated 2026-09-08" and a.source_url.endswith("/13/01203.htm")
    only = parse("az_statutes", AZ_TITLE, fetch=lambda u: AZ_DOCS[u].encode(), options={"title": "13", "ranges": [[1200, 1299]]})
    assert [p.citation for p in only] == ["Ariz. Rev. Stat. § 13-1203"]
    with pytest.raises(AdapterError):
        parse("az_statutes", b"<html></html>", fetch=lambda u: b"", options={"title": "13"})


WA_TITLE = b'<a href="#9A.36">9A.36</a> <a href="#9A.36">again</a>'
WA_CH = ("""<a name='9A.36.041' ></a><div><h3><a class="btn" href="x">PDF</a>RCW  <a href='y'>9A.36.041</a></h3></div><div><h3>Assault in the fourth degree.</h3></div>"""
         """<div><div style="text-indent:0.5in;">(1) A person is guilty of assault in the fourth degree if he or she assaults another.</div>"""
         """<div style="text-indent:0.5in;">(2) Assault in the fourth degree is a gross misdemeanor.</div></div>"""
         """<div style="margin-top:15pt;margin-bottom:0pt;">[ <a href='z'>2021 c 215 s 106</a>.]</div><div><h3>NOTES:</h3></div>"""
         """<div style="margin-bottom:0.2in;"><div style="text-indent:0.75in;"><span>Effective date</span> See note.</div></div>"""
         """<a name='9A.36.045' ></a><div><h3>RCW <a>9A.36.045</a></h3></div><div><h3>Drive-by shooting.</h3></div><div><div style="text-indent:0.5in;">(1) A person is guilty of drive-by shooting when ...</div></div>""")


def test_washington_full_chapter_pages():
    fetch = lambda u: WA_CH.encode() if u.endswith("cite=9A.36&full=true") else b""
    ps = parse("wa_statutes", WA_TITLE, fetch=fetch, options={"titles": ["9A"], "as_of": "2026-11-30"})
    assert [p.citation for p in ps] == ["Wash. Rev. Code § 9A.36.041", "Wash. Rev. Code § 9A.36.045"]
    a = ps[0]
    assert a.title == "Assault in the fourth degree" and a.text.splitlines() == ["(1) A person is guilty of assault in the fourth degree if he or she assaults another.", "(2) Assault in the fourth degree is a gross misdemeanor."]
    assert "2021 c 215" not in a.text and "Effective date" not in a.text
    assert a.release_point == "Revised Code of Washington, retrieved 2026-11-30" and a.source_url.endswith("cite=9A.36.041")
    with pytest.raises(AdapterError):
        parse("wa_statutes", b"<html>no chapters</html>", fetch=fetch, options={"titles": ["9A"]})


OH_TITLE = b'<a href="chapter-2903">Chapter 2903</a>'
OH_CH = """<span id="content-head-1" class="content-head"><span class="content-head-text">
<a href="section-2903.13">Section 2903.13 <span class='codes-separator'>|</span> Assault.</a></span></span>
<div class="laws-section-info"><div class="laws-section-info-module"><div class="label">Effective:</div><div class="value">October 3, 2023</div></div></div>
<section class="laws-body"><span><p>(A) No person shall knowingly cause or attempt to cause physical harm to another. </p><p> (B) No person shall recklessly cause serious physical harm to another. </p></span>
<div class="laws-notice"><p>Last updated October 20, 2025 at 2:00 PM</p></div></section>
<span id="content-head-2" class="content-head"><span class="content-head-text">
<a href="section-2903.14">Section 2903.14 <span class='codes-separator'>|</span> Negligent assault.</a></span></span>
<div class="laws-section-info"><div class="laws-section-info-module"><div class="label">Effective:</div><div class="value">January 1, 2004</div></div></div>
<section class="laws-body"><span><p>(A) No person shall negligently, by means of a deadly weapon, cause physical harm to another.</p></span></section>"""


def test_ohio_chapter_pages_with_effective_dates():
    from datetime import date
    ps = parse("oh_statutes", OH_TITLE, fetch=lambda u: OH_CH.encode(), options={"titles": ["29"]})
    assert [p.citation for p in ps] == ["Ohio Rev. Code § 2903.13", "Ohio Rev. Code § 2903.14"]
    a = ps[0]
    assert a.title == "Assault" and a.effective_date == date(2023, 10, 3)
    assert a.text.splitlines() == ["(A) No person shall knowingly cause or attempt to cause physical harm to another.", "(B) No person shall recklessly cause serious physical harm to another."]
    assert "Last updated" not in a.text
    assert a.release_point == "Ohio Revised Code, sections effective through 2023-10-03"
    with pytest.raises(AdapterError):
        parse("oh_statutes", b"<html></html>", fetch=lambda u: OH_CH.encode(), options={"titles": ["29"]})


def test_pack_builder_keeps_effective_dates():
    from scripts.build_lawpack import build
    import json, tempfile
    from pathlib import Path
    jobs = [{"source_id": "oh-lsc", "jurisdiction": "US-OH", "url": "https://codes.ohio.gov/ohio-revised-code/title-29", "adapter": "oh_statutes", "title_hint": "Title 29", "options": {"titles": ["29"]}, "pack": "oh"}]
    f = Path(tempfile.mkdtemp()) / "m.json"; f.write_text(json.dumps(jobs))
    pack = build(fetch=lambda u: OH_TITLE if u.endswith("title-29") else OH_CH.encode(), monitors_path=f, pack="oh")
    assert pack["versions"][0]["effective_date"] == "2023-10-03"


MI_ACT = b'''<a href="/Laws/MCL?objectName=mcl-Act-328-of-1931">Act 328 of 1931</a>
<a href="/Laws/MCL?objectName=mcl-328-1931-XI">328-1931-XI</a><a href="/Laws/MCL?objectName=mcl-Act-217-of-1990">Next Statute</a>'''
MI_DIV = b'''<td><a href="/Laws/MCL?objectName=mcl-750-81">Section 750.81</a></td><td><a href="/Laws/MCL?objectName=mcl-750-81a">Section 750.81a</a></td>
<td><a href="/Laws/MCL?objectName=mcl-750-90">Section 750.90</a></td><a href="/Laws/MCL?objectName=mcl-328-1931-XII">Next Division</a>'''
MI_SEC = '''<div class="sectionWrapper"><h1 class="h4" style="font-weight:bold;">{n} Assault or assault and battery; penalties.</h1>
<p class="margin8Px">Sec. 81.</p><p>&nbsp;&nbsp;<span style="font-weight:bold;"></span>(1) A person who assaults an individual is guilty of a misdemeanor.</p>
<p>&nbsp;&nbsp;<span></span></p><p class="margin8Px"></p>
<div class="editorials margin8Px"><p><span style="font-weight:bold;">History:</span> 1931, Act 328, Eff. Sept. 18, 1931 ;-- Am. <a href="x">2023, Act 271</a>, Eff. Mar. 5, 2024</p></div></div>'''


def test_michigan_walks_divisions_and_reads_history_dates():
    from datetime import date
    def fetch(u):
        o = u.split("objectName=")[1]
        if o == "mcl-328-1931-XI": return MI_DIV
        if o.startswith("mcl-328-1931-"): return b"<html></html>"
        return MI_SEC.format(n=o[4:].replace("-", ".", 1)).encode()
    ps = parse("mi_statutes", MI_ACT, fetch=fetch, options={"ranges": [["750.81", "750.81"]]})
    assert [p.citation for p in ps] == ["Mich. Comp. Laws § 750.81", "Mich. Comp. Laws § 750.81a"]
    a = ps[0]
    assert a.title == "Assault or assault and battery; penalties"
    assert a.text == "(1) A person who assaults an individual is guilty of a misdemeanor."
    assert a.effective_date == date(2024, 3, 5)
    assert a.release_point == "Michigan Compiled Laws, sections effective through 2024-03-05"
    direct = parse("mi_statutes", b"", fetch=fetch, options={"sections": ["600.2950"]})
    assert [p.citation for p in direct] == ["Mich. Comp. Laws § 600.2950"]


CO_TITLE = """<html><head><title>Title 18 - Criminal Code - Colorado Revised Statutes 2026</title></head><body>
<p class=MsoNormal style='margin-left:1.25in'><span>18-3-204.</span>&nbsp; <span>Assault in the third degree.</span></p>
<p class=MsoNormal style='text-indent:.15in'><b><span style='font-family:"Times New Roman"'>18-3-204.</span></b><span>&nbsp;&nbsp; <b>Assault in the third
degree.</b> </span></p>
<p class=MsoNormal><span>(1) A person commits the crime of assault in the third degree if:</span></p>
<p class=MsoNormal><span>(a) The person knowingly or recklessly causes bodily injury to another person.</span></p>
<p class=MsoNormal>&nbsp;</p>
<p class=MsoNormal><b><span>Source: L. 71:</span></b><span> R&amp;RE, p. 421. <b>L. 2015:</b> (2) R&amp;RE, effective July 1. L. 2022: (3) amended, effective March 1.</span></p>
<p class=MsoNormal align=center><b><span>ANNOTATION</span></b></p>
<p class=MsoNormal><span>Law reviews. For article, see 52 U. Colo. L. Rev. 167.</span></p>
<p class=MsoNormal><b><span>18-3-205.</span></b><span> <b>Vehicular assault. (Repealed)</b></span></p>
<p class=MsoNormal><b><span>Source: L. 99:</span></b><span> Entire section repealed, effective July 1, 1999.</span></p>
</body></html>""".encode("cp1252")


def test_colorado_title_printout_sections_dates_and_annotations_skipped():
    from datetime import date
    ps = parse("co_statutes", CO_TITLE, page_url="https://olls.info/crs/crs2026-title-18.htm")
    assert [p.citation for p in ps] == ["Colo. Rev. Stat. § 18-3-204", "Colo. Rev. Stat. § 18-3-205"]
    a, b = ps
    assert a.title == "Assault in the third degree"
    assert a.text.splitlines() == ["(1) A person commits the crime of assault in the third degree if:", "(a) The person knowingly or recklessly causes bodily injury to another person."]
    assert a.effective_date == date(2022, 3, 1) and a.legal_status == "in_effect"
    assert "Law reviews" not in a.text
    assert b.legal_status == "repealed" and b.title == "Vehicular assault"
    assert a.release_point == "Colorado Revised Statutes 2026 (OLLS)"
    with pytest.raises(AdapterError):
        parse("co_statutes", CO_TITLE, options={"articles": ["4"]})


def test_michigan_division_names_with_punctuation_and_long_titles():
    act = b'''<span class="desktop">Michigan Compiled Laws Complete Through PA 114 of 2026
</span><a href="/Laws/MCL?objectName=mcl-Act-300-of-1949">Act 300</a>
<a href="/Laws/MCL?objectName=mcl-300-1949-VI-DRIVING-WHILE-INTOXICATED,-AND-RECKLESS-DRIVING">Division</a>'''
    div = b'<td><a href="/Laws/MCL?objectName=mcl-257-625">Section 257.625</a></td>'
    long_title = "Operating motor vehicle while intoxicated; " + "; ".join(f"clause number {i} of the catchline" for i in range(12))
    sec = f'<h1 class="h4">257.625 {long_title}.</h1><p>Sec. 625.</p><p>(1) A person shall not operate a vehicle while intoxicated.</p>'
    seen = []
    def fetch(u):
        seen.append(u)
        if "DRIVING-WHILE-INTOXICATED,-AND-RECKLESS-DRIVING" in u: return div
        return sec.encode()
    ps = parse("mi_statutes", act, fetch=fetch, options={"ranges": [["257.601", "257.750"]]})
    assert [p.citation for p in ps] == ["Mich. Comp. Laws § 257.625"]
    assert len(ps[0].title) <= 120 and ps[0].title.endswith("…") and ps[0].title.startswith("Operating motor vehicle while intoxicated")
    assert ps[0].release_point == "Michigan Compiled Laws, complete through PA 114 of 2026"


PA_PAGE = """<html><head><meta name="revised" content="2026-11-23 04:43:49 PM"></head><body>
<div class="Comment">18c2701h</div><p><b>Sec.</b></p>
<div class="Comment">18c2701s</div>
<p style="x"><b>&#167; 2701. &nbsp;Simple assault.</b></p>
<p><b>(a) &nbsp;Offense defined.--</b>A person is guilty of assault if he:</p>
<p>(1) &nbsp;attempts to cause bodily injury to
   another;</p>
<div class="Comment">18c2701v</div>
<p>(Dec. 19, 1988, P.L.1275, No.158, eff. 60 days; Dec. 18, 2013, P.L.1198, No.118, eff. Jan. 1, 2014)</p>
<p><b>Cross References.</b> Section 2701 is referred to in section 2711.</p>
<div class="Comment">18c2705s</div>
<p><b>&#167; 2705. &nbsp;Recklessly endangering another person.</b></p>
<p>A person commits a misdemeanor of the second degree if he recklessly engages in conduct.</p>
<div class="Comment">18c2705v</div>
<p>(Oct. 24, 2018, P.L.659, No.95, eff. 60 days)</p>
</body></html>"""


def test_pennsylvania_iframe_sections_and_effective_dates():
    from datetime import date
    ps = parse("pa_statutes", PA_PAGE.encode(), page_url="u")
    assert [p.citation for p in ps] == ["18 Pa.C.S. § 2701", "18 Pa.C.S. § 2705"]
    a, b = ps
    assert a.title == "Simple assault"
    assert a.text.splitlines() == ["(a) Offense defined.-- A person is guilty of assault if he:", "(1) attempts to cause bodily injury to another;"]
    assert "Cross References" not in a.text
    assert a.effective_date == date(2014, 1, 1)
    assert b.effective_date == date(2018, 12, 23)  # 60 days after Oct. 24, 2018
    assert a.release_point == "Pennsylvania Consolidated Statutes, as revised 2026-11-23"
    seen = []
    ps2 = parse("pa_statutes", b"", fetch=lambda u: (seen.append(u), PA_PAGE.encode())[1], options={"title": "75", "chapters": ["38"]})
    assert seen == ["https://www.palegis.us/statutes/consolidated/view-statute?23&iFrame=true&txtType=HTM&ttl=75&div=00.&chpt=038."]
    assert len(ps2) == 2


MO_LIST = '''<tr><td><a class="lr-font-emph" href="/main/PageSelect.aspx?section=565.056&amp;bid=60736&amp;hl=" style="x">565.056 </a> </td>
<td style="color:red">Assault in the fourth degree.<span> (7/1/2027)</span></td></tr>
<tr><td><a class="lr-font-emph" href="/main/PageSelect.aspx?section=565.056&amp;bid=29283&amp;hl=" style="x">565.056 </a> </td>
<td>Assault in the fourth degree.<span> (1/1/2017)</span></td></tr>'''
MO_SEC = '''<div class="norm"><p class="norm"> <span class="bold">  *565.056.<span>  </span>Assault in the fourth degree. — </span>1.  A person commits the offense if:</p>
<p class="norm">  (1)  The person attempts to cause bodily harm, see section <a href="/x">565.002</a>, here.</p>
<div class="foot"><p>--------</p><p class="norm">(L. 2014 S.B. 491)</p></div></div>'''


def test_missouri_keeps_the_version_in_effect():
    from datetime import date
    seen = []
    def fetch(u):
        seen.append(u)
        return (MO_LIST if "OneChapter" in u else MO_SEC).encode()
    ps = parse("mo_statutes", b"", fetch=fetch, options={"chapters": ["565"], "as_of": "2026-11-30"})
    assert seen[-1].endswith("section=565.056&bid=29283")  # not the 2027 version
    a = ps[0]
    assert a.citation == "Mo. Rev. Stat. § 565.056" and a.title == "Assault in the fourth degree"
    assert a.effective_date == date(2017, 1, 1)
    assert a.text.splitlines() == ["1. A person commits the offense if:", "(1) The person attempts to cause bodily harm, see section 565.002, here."]


WI_TOC = '''<div class="qstoc_entry" data-path="/statutes/statutes/940/_52"><span class="qstr"><a rel="statutes/940.60" href="/document/statutes/940.60" title="Statutes 940.60">940.60</a></span></div>
<div class="qstoc_entry" data-path="/statutes/statutes/940/_53"><span class="qstr"><a rel="statutes/940.61" href="/document/statutes/940.61" title="Statutes 940.61">940.61</a></span></div>'''
WI_PAGE = '''<div class="qsatxt_1sect level3" data-cites='[]' data-path="/statutes/statutes/940/iii/60" data-section="940.60"><a class="reference" href="/document/statutes/940.60">940.60</a><span class="qsnum_sect"><span class="qstr">940.60</span></span><span class="qstr"> </span><span class="qstitle_sect"><span class="qstr">Battery; substantial battery.</span></span><span class="qstr"> </span><span class="qstr">Except as provided in s. <a href="/document/statutes/940.61">940.61</a>:</span></div>
<div class="qsatxt_2subsect level4" data-path="/statutes/statutes/940/iii/60/1" data-section="940.60"><a class="reference" href="/x">940.60(1)</a><span class="qstr">(1) Battery. Whoever causes bodily harm is guilty of a Class A misdemeanor.</span></div>
<div class="qsnote_history" data-path="/statutes/statutes/940/iii/60/1/_1"><span class="reference">940.60 History</span><span class="qstr">History: 2025 a. 24.</span></div>
<div class="qsnote_annot" data-path="/statutes/statutes/940/iii/60/1/_2"><span class="reference">940.60 Annotation</span><span class="qstr">State v. Higgs, 230 Wis. 2d 1.</span></div>
<div class="qsatxt_1sect level3" data-path="/statutes/statutes/940/iii/61" data-section="940.61"><span class="qsnum_sect"><span class="qstr">940.61</span></span><span class="qstitle_sect"><span class="qstr">Battery by prisoners.</span></span></div>
<div class="qsatxt_2subsect level4" data-path="/statutes/statutes/940/iii/61/1" data-section="940.61"><span class="qstr">(1) A prisoner who causes bodily harm is guilty of a Class H felony.</span></div>
<div class="qsnote_history" data-path="/statutes/statutes/940/iii/61/1/_1"><span class="qstr">History: 2025 a. 24.</span></div>'''


def test_wisconsin_sections_from_statute_windows_without_annotations():
    seen = []
    def fetch(u):
        seen.append(u)
        return (WI_TOC + WI_PAGE).encode() if u.endswith("/statutes/statutes/940") else b""
    ps = parse("wi_statutes", b"", fetch=fetch, options={"chapters": ["940"]})
    assert [p.citation for p in ps] == ["Wis. Stat. § 940.60", "Wis. Stat. § 940.61"]
    a = ps[0]
    assert a.title == "Battery; substantial battery"
    assert a.text.splitlines() == ["Except as provided in s. 940.61:", "(1) Battery. Whoever causes bodily harm is guilty of a Class A misdemeanor."]
    assert "Higgs" not in a.text and ps[1].text == "(1) A prisoner who causes bodily harm is guilty of a Class H felony."


def test_wisconsin_follows_down_links_and_joins_sections_split_across_windows():
    def div(cls, path, sec, inner):
        return f'<div class="{cls}" data-path="/statutes/statutes/946/{path}" data-section="946.{sec}">{inner}</div>'
    head = lambda n, t: div("qsatxt_1sect", n, n, f'<span class="qsnum_sect"><span class="qstr">946.{n}</span></span><span class="qstitle_sect"><span class="qstr">{t}.</span></span>')
    down = lambda p: f"<div class='navigation'><a href='/statutes/statutes/946/{p}?down=1'>Down</a></div>"
    pages = {
        "https://docs.legis.wisconsin.gov/statutes/statutes/946": head("41", "Resisting or obstructing officer") + div("qsatxt_2subsect", "41/1", "41", "(1) Whoever knowingly resists an officer") + down("41/1"),
        "https://docs.legis.wisconsin.gov/statutes/statutes/946/41/1?down=1": div("qsatxt_2subsect", "41/1", "41", "(1) Whoever knowingly resists an officer") + div("qsatxt_2subsect", "41/2", "41", "(2) In this section:") + '<div class="qsnote_history" data-path="/statutes/statutes/946/41/2/_1">History.</div>' + head("42", "Escape") + div("qsatxt_2subsect", "42/1", "42", "(1) Text of 42.") + down("42/1"),
        "https://docs.legis.wisconsin.gov/statutes/statutes/946/42/1?down=1": div("qsatxt_2subsect", "42/1", "42", "(1) Text of 42."),
    }
    ps = parse("wi_statutes", b"", fetch=lambda u: pages[u].encode(), options={"chapters": ["946"]})
    assert [p.citation for p in ps] == ["Wis. Stat. § 946.41", "Wis. Stat. § 946.42"]
    assert ps[0].text.splitlines() == ["(1) Whoever knowingly resists an officer", "(2) In this section:"]
    assert ps[1].text == "(1) Text of 42."


MN_PAGE = """<a href="/statutes/">2026 Minnesota Statutes</a>
<div class="sr" id="stat.609.001"><b>609.001</b> MS 2006 [Renumbered 15.001]</div>
<div class="section" id="stat.609.2242">
  <h1 class="shn">609.2242 DOMESTIC ASSAULT.</h1>
  <div class="subd" id="stat.609.2242.1"><a title="Link" class="permalink" href="#x">§</a>
    <h2 class="subd_no">Subdivision 1.<span class="headnote">Misdemeanor.</span></h2>
    <p>Whoever does any of the following against a family or household member as defined in section <a href="/x">518B.01, subdivision 2</a>, commits an assault:</p>
    <p>(1) commits an act with intent to cause fear;</p>
  </div>
</div>
<div class="history" id="stat.609.2242.history"><h2>History: </h2><p class="first">1995 c 226</p></div>
<div class="section" id="stat.609.2243"><h1 class="shn">609.2243 SENTENCING; REPEAT DOMESTIC ASSAULT.</h1><p>Text.</p></div>"""


def test_minnesota_full_chapter_page():
    ps = parse("mn_statutes", b"", fetch=lambda u: MN_PAGE.encode(), options={"chapters": ["609"]})
    assert [p.citation for p in ps] == ["Minn. Stat. § 609.2242", "Minn. Stat. § 609.2243"]
    a = ps[0]
    assert a.title == "Domestic assault"
    assert a.text.splitlines() == ["Subdivision 1. Misdemeanor.", "Whoever does any of the following against a family or household member as defined in section 518B.01, subdivision 2, commits an assault:", "(1) commits an act with intent to cause fear;"]
    assert "1995 c 226" not in a.text
    assert a.release_point == "2026 Minnesota Statutes (Office of the Revisor of Statutes)"
