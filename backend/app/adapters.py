"""Parsers that turn an official publication into provisions.

Each state publishes differently, so each source gets an adapter. Adapters only
EXTRACT official text; they never summarize or rewrite it.

- plain_text: one provision per monitored URL (HTML or text page for a single section)
- uslm_xml:   United States Legislative Markup (U.S. Code XML from the Office of the Law
              Revision Counsel and GovInfo). One provision per <section>.
- uscode_release: watches the OLRC download page, finds the CURRENT release point's XML
              zip for one title, downloads it and parses it with uslm_xml. Optional
              section range (e.g. Title 10 sections 801-946a = the UCMJ).

- tx_statutes: Texas Legislative Council code zips (tcss.legis.texas.gov/resources/zips/
              <CODE>.htm.zip), one HTML file per chapter. One provision per section/article;
              session-law history notes are dropped; split versions ("Text of section
              effective ...") are kept together and labeled.

Adding a state = writing one adapter here plus registering its sources/jobs.
"""
from __future__ import annotations

import html
import io
import re
import xml.etree.ElementTree as ET
import zipfile
from typing import Callable
from urllib.parse import urljoin
from dataclasses import dataclass
from datetime import date


from .provisions import AdapterError, Provision  # noqa: E402,F401  (re-exported)


def _strip_html(raw: str) -> str:
    raw = re.sub(r"(?is)<(script|style|nav|header|footer)[^>]*>.*?</\1>", " ", raw)
    raw = re.sub(r"(?i)<br\s*/?>|</p>|</div>|</li>|</h\d>", "\n", raw)
    raw = re.sub(r"<[^>]+>", " ", raw)
    raw = html.unescape(raw)
    raw = re.sub(r"[ \t\r\f\v]+", " ", raw)
    return re.sub(r"\n\s*\n+", "\n\n", raw).strip()


def plain_text(body: bytes, *, citation_hint: str = "", title_hint: str = "", **_) -> list[Provision]:
    if not citation_hint:
        raise AdapterError("plain_text adapter needs the job's citation_hint")
    text = _strip_html(body.decode("utf-8", errors="replace"))
    if len(text) < 20:
        raise AdapterError("Publication text is empty or too short — the source layout may have changed")
    return [Provision(citation=citation_hint, title=title_hint or citation_hint, text=text)]


_NS = re.compile(r"^\{[^}]+\}")


def _local(tag: str) -> str:
    return _NS.sub("", tag)


_BLOCK = {"subsection", "paragraph", "subparagraph", "clause", "subclause", "item", "subitem", "chapeau", "continuation", "p", "content"}
_SKIP = {"num", "heading", "sourceCredit", "notes", "toc"}


def _text(el, top: bool = True) -> str:
    """Readable text of a USLM element: footnotes dropped, each subdivision on its own line
    with its number and heading, inline references kept as plain text."""
    out: list[str] = []
    tag = _local(el.tag)
    if tag == "note" or (tag == "ref" and "footnoteRef" in (el.get("class") or "")):
        return ""
    if not top and tag in _BLOCK and tag not in ("content", "chapeau", "continuation", "p"):
        num = next((c for c in el if _local(c.tag) == "num"), None)
        head = next((c for c in el if _local(c.tag) == "heading"), None)
        label = " ".join(x for x in ["".join(num.itertext()).strip() if num is not None else "", "".join(head.itertext()).strip() if head is not None else ""] if x)
        out.append("\n" + (label + " " if label else ""))
    if el.text and tag not in _SKIP:
        out.append(el.text)
    for c in el:
        ct = _local(c.tag)
        if ct in _SKIP and not (top is False and ct in ("num", "heading")):
            pass
        elif ct not in ("num", "heading"):
            out.append(_text(c, top=False))
        if c.tail:
            out.append(c.tail)
    return "".join(out)


def _clean(t: str) -> str:
    lines = [re.sub(r"[ \t\u00a0\u2009\u202f]+", " ", ln).strip() for ln in t.split("\n")]
    return "\n".join(ln for ln in lines if ln)


def uslm_xml(body: bytes, *, title_hint: str = "", **_) -> list[Provision]:
    try:
        root = ET.fromstring(body)
    except ET.ParseError as e:
        raise AdapterError(f"Not valid XML: {e}") from e
    out: list[Provision] = []
    for el in root.iter():
        if _local(el.tag) != "section":
            continue
        ident = el.get("identifier", "")  # e.g. /us/usc/t18/s1001
        m = re.match(r"/us/usc/t(\w+)/s([\w.-]+)$", ident)
        if not m:
            continue
        head_el = next((c for c in el if _local(c.tag) == "heading"), None)
        heading = " ".join("".join(head_el.itertext()).split()) if head_el is not None else ""
        text = _clean(_text(el))
        status_attr = (el.get("status") or "").lower()
        if status_attr == "repealed" or heading.lower().startswith("repealed"):
            status = "repealed"
        elif status_attr in ("renumbered", "transferred", "omitted"):
            status = "superseded"
        else:
            status = "in_effect"
        if not text:
            text = heading or status
        if not text:
            continue
        out.append(Provision(citation=f"{m.group(1)} U.S.C. {m.group(2)}", title=heading, text=text, legal_status=status))
    if not out:
        raise AdapterError("No sections found in USLM XML")
    return out


def _section_num(citation: str) -> tuple[int, str]:
    m = re.search(r"U\.S\.C\. (\d+)(\w*)", citation)
    return (int(m.group(1)), m.group(2)) if m else (-1, "")


def uscode_release(body: bytes, *, fetch: Callable[[str], bytes] | None = None, options: dict | None = None, page_url: str = "", **_) -> list[Provision]:
    """body = the OLRC download page. options: {"title": "18", "from": 801, "to": 946}."""
    if fetch is None:
        raise AdapterError("uscode_release needs a fetcher")
    opts = options or {}
    title = str(opts.get("title", "")).strip()
    if not title:
        raise AdapterError("uscode_release needs options.title")
    page = body.decode("utf-8", errors="replace")
    links = re.findall(r'href="([^"]*xml_usc0*' + re.escape(title) + r'@[^"]+\.zip)"', page, flags=re.I)
    if not links:
        raise AdapterError(f"No XML download link for Title {title} found — the download page layout may have changed")
    zip_url = urljoin(page_url or "https://uscode.house.gov/download.html", links[0])
    release = re.search(r"@([\w-]+)\.zip", zip_url)
    try:
        z = zipfile.ZipFile(io.BytesIO(fetch(zip_url)))
    except zipfile.BadZipFile as e:
        raise AdapterError(f"Downloaded file is not a zip: {e}") from e
    xml_names = [n for n in z.namelist() if n.lower().endswith(".xml")]
    if not xml_names:
        raise AdapterError("Zip contains no XML")
    provisions = uslm_xml(z.read(xml_names[0]))
    lo, hi = opts.get("from"), opts.get("to")
    if lo is not None or hi is not None:
        provisions = [p for p in provisions if (lo is None or _section_num(p.citation)[0] >= int(lo)) and (hi is None or _section_num(p.citation)[0] <= int(hi))]
    if not provisions:
        raise AdapterError("No sections in the requested range")
    for p in provisions:
        p.release_point = release.group(1) if release else ""
        num, suffix = _section_num(p.citation)
        # Human-readable official page for the section on uscode.house.gov
        p.source_url = f"https://uscode.house.gov/view.xhtml?req=granuleid:USC-prelim-title{title}-section{num}{suffix}&num=0&edition=prelim"
    return provisions


TX_CODES = {  # TLC code -> (citation prefix, display name). CR uses "art." not "§".
    "PE": ("Tex. Penal Code §", "Penal Code"),
    "CR": ("Tex. Code Crim. Proc. art.", "Code of Criminal Procedure"),
    "TN": ("Tex. Transp. Code §", "Transportation Code"),
    "HS": ("Tex. Health & Safety Code §", "Health and Safety Code"),
    "AL": ("Tex. Alco. Bev. Code §", "Alcoholic Beverage Code"),
    "FA": ("Tex. Fam. Code §", "Family Code"),
    "GV": ("Tex. Gov't Code §", "Government Code"),
    "OC": ("Tex. Occ. Code §", "Occupations Code"),
    "ED": ("Tex. Educ. Code §", "Education Code"),
    "PR": ("Tex. Parks & Wild. Code §", "Parks and Wildlife Code"),
}
_TX_HEAD = re.compile(r'<a[^>]*href="([^"]*#([^"]+))"[^>]*font-weight:bold;?"?[^>]*>((?:Sec|Art)\.\s*(?:[^<]|<a\b[^>]*>[^<]*</a>)*?)</a>', re.I)
_TX_HISTORY = re.compile(r"^(Acts \d{4}|Added by|Amended by|Redesignated|Renumbered|Transferred|Reenacted|Expired)", re.I)
_TX_P = re.compile(r"<p\b([^>]*)>(.*?)</p>", re.S | re.I)


def _tx_plain(fragment: str) -> str:
    t = re.sub(r"<[^>]+>", "", fragment)
    return re.sub(r"[ \t   ]+", " ", html.unescape(t)).strip()


def _tx_title(head: str) -> str:
    # "Sec. 29.02.  ROBBERY." -> "Robbery"; keep short words lower-case, acronyms upper.
    name = re.sub(r"^(Sec|Art)\.\s*[\w.\-]+?\.\s+", "", head.strip(), flags=re.I).rstrip(". ")
    small = {"a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with", "without"}
    words = []
    for i, w in enumerate(name.split()):
        lw = w.lower()
        words.append(w if (len(w) <= 4 and w.isupper() and lw not in small and not w.isalpha()) else (lw if i and lw in small else lw[:1].upper() + lw[1:]))
    return " ".join(words)


def _tx_sections(page: str) -> list[tuple[str, str, str, str, list[str]]]:
    """-> [(num, heading, source_url, first_line, [lines...])] in document order."""
    chunks = re.split(r'<p class="left"><a name="', page)
    out = []
    for ch in chunks[1:]:
        m = _TX_HEAD.search(ch)
        if not m:
            continue
        num = m.group(2).strip()
        lines, note_lines = [], []
        for pm in _TX_P.finditer(ch):
            attrs, inner = pm.group(1), pm.group(2)
            if pm.start() <= m.start() < pm.end():  # the paragraph that holds the heading: keep the text after it
                body = inner[inner.find(m.group(0)) + len(m.group(0)):] if m.group(0) in inner else ""
                t = _tx_plain(body)
                if t:
                    lines.append(t)
                continue
            if pm.end() <= m.start():  # labels before the heading, e.g. "Text of section effective on ..."
                t = _tx_plain(inner)
                if t.lower().startswith("text of"):
                    note_lines.append(f"[{t}]")
                continue
            t = _tx_plain(inner)
            if not t:
                continue
            if "center" in attrs:
                if t.lower().startswith("text of"):
                    lines.append(f"[{t}]")  # version label, e.g. "Text of subsection as amended by Acts 2025 ..."
                    continue
                if t == t.upper():
                    break  # next CHAPTER / SUBCHAPTER heading
                lines.append(t)  # in-section heading, e.g. "Article I. Purpose and Policy" in a compact
                continue
            if "text-indent" not in attrs and _TX_HISTORY.match(t):
                break  # session-law history: not part of the operative text
            lines.append(t)
        out.append((num, _tx_plain(m.group(3)), m.group(1).replace("&amp;", "&"), "", note_lines + lines))
    return out


def _tx_chapter_of(name: str) -> str:
    m = re.match(r"[a-z]+\.([0-9a-z]+)(?:\.v\d+)?\.htm$", name.lower())
    return m.group(1).upper() if m else ""


def tx_statutes(body: bytes, *, options: dict | None = None, **_) -> list[Provision]:
    """body = <CODE>.htm.zip from the Texas Legislative Council file server.
    options: {"code": "PE", "chapters": ["481"], "chapter_ranges": [[501, 750]]} — both optional (= whole code)."""
    opts = options or {}
    code = str(opts.get("code", "")).upper()
    if code not in TX_CODES:
        raise AdapterError(f"tx_statutes: unknown or missing options.code '{code}'")
    prefix, _name = TX_CODES[code]
    wanted = {str(c).upper() for c in opts.get("chapters", [])}
    ranges = [(int(a), int(b)) for a, b in opts.get("chapter_ranges", [])]

    def keep(name: str) -> bool:
        ch = _tx_chapter_of(name)
        if not wanted and not ranges:
            return True
        n = int(re.match(r"\d+", ch).group()) if re.match(r"\d+", ch) else -1
        return ch in wanted or any(a <= n <= b for a, b in ranges)
    try:
        z = zipfile.ZipFile(io.BytesIO(body))
    except zipfile.BadZipFile as e:
        raise AdapterError(f"Not a zip: {e}") from e
    names = [n for n in z.namelist() if n.lower().endswith(".htm") and keep(n)]
    if not names:
        raise AdapterError("No chapter files matched")
    stamp = max(z.getinfo(n).date_time for n in names)
    release = "TLC %04d-%02d-%02d" % stamp[:3]
    merged: dict[str, Provision] = {}
    order: list[str] = []
    for n in sorted(names, key=lambda x: (len(_tx_chapter_of(x)), _tx_chapter_of(x))):
        page = z.read(n).decode("utf-8-sig", errors="replace")
        for num, head, url, _f, lines in _tx_sections(page):
            text = "\n".join(lines).strip()
            if not text:
                continue
            title = _tx_title(head)
            low = (title + " " + text[:80]).lower()
            status = "repealed" if (title.lower().startswith("repealed") or text.lower().startswith("repealed by")) else "in_effect"
            cit = f"{prefix} {num}"
            if cit in merged:  # Texas sometimes prints two versions of a section (different effective dates)
                merged[cit].text += "\n\n— Another version of this section —\n" + text
                continue
            merged[cit] = Provision(citation=cit, title=title, text=text, legal_status=status, release_point=release,
                                    source_url=url or f"https://statutes.capitol.texas.gov/Docs/{code}/htm/{code}.{_tx_chapter_of(n)}.htm#{num}")
            order.append(cit)
    if not order:
        raise AdapterError("No sections parsed — the Texas file layout may have changed")
    return [merged[c] for c in order]


ADAPTERS = {"plain_text": plain_text, "uslm_xml": uslm_xml, "uscode_release": uscode_release, "tx_statutes": tx_statutes}


def parse(adapter: str, body: bytes, **hints) -> list[Provision]:
    fn = ADAPTERS.get(adapter)
    if fn is None:
        raise AdapterError(f"Unknown adapter '{adapter}'")
    return fn(body, **hints)


# State adapters live in their own module; registered here so parse() finds them.
from .adapters_states import az_statutes, mn_statutes, wi_statutes, mo_statutes, pa_statutes, fl_statutes, nc_statutes, co_statutes, mi_statutes, oh_statutes, va_statutes, wa_statutes  # noqa: E402

from .adapter_ga import ga_statutes  # noqa: E402
ADAPTERS.update({"ga_statutes": ga_statutes})
from .adapter_ca import ca_codes  # noqa: E402
ADAPTERS.update({"ca_codes": ca_codes})
ADAPTERS.update({"fl_statutes": fl_statutes, "nc_statutes": nc_statutes, "va_statutes": va_statutes, "az_statutes": az_statutes, "wa_statutes": wa_statutes, "oh_statutes": oh_statutes, "mi_statutes": mi_statutes, "co_statutes": co_statutes, "pa_statutes": pa_statutes, "mo_statutes": mo_statutes, "wi_statutes": wi_statutes, "mn_statutes": mn_statutes})
