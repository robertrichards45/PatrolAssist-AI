"""Parsers that turn an official publication into provisions.

Each state publishes differently, so each source gets an adapter. Adapters only
EXTRACT official text; they never summarize or rewrite it.

- plain_text: one provision per monitored URL (HTML or text page for a single section)
- uslm_xml:   United States Legislative Markup (U.S. Code XML from the Office of the Law
              Revision Counsel and GovInfo). One provision per <section>.
- uscode_release: watches the OLRC download page, finds the CURRENT release point's XML
              zip for one title, downloads it and parses it with uslm_xml. Optional
              section range (e.g. Title 10 sections 801-946a = the UCMJ).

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


@dataclass
class Provision:
    citation: str
    title: str
    text: str
    effective_date: date | None = None
    legal_status: str = "in_effect"
    release_point: str = ""
    source_url: str = ""


class AdapterError(ValueError):
    pass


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


ADAPTERS = {"plain_text": plain_text, "uslm_xml": uslm_xml, "uscode_release": uscode_release}


def parse(adapter: str, body: bytes, **hints) -> list[Provision]:
    fn = ADAPTERS.get(adapter)
    if fn is None:
        raise AdapterError(f"Unknown adapter '{adapter}'")
    return fn(body, **hints)
