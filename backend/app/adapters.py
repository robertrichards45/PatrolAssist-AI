"""Parsers that turn an official publication into provisions.

Each state publishes differently, so each source gets an adapter. Adapters only
EXTRACT official text; they never summarize or rewrite it.

- plain_text: one provision per monitored URL (HTML or text page for a single section)
- uslm_xml:   United States Legislative Markup (U.S. Code XML from the Office of the Law
              Revision Counsel and GovInfo). One provision per <section>.

Adding a state = writing one adapter here plus registering its sources/jobs.
"""
from __future__ import annotations

import html
import re
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import date


@dataclass
class Provision:
    citation: str
    title: str
    text: str
    effective_date: date | None = None
    legal_status: str = "in_effect"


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
        num_el = next((c for c in el if _local(c.tag) == "num"), None)
        head_el = next((c for c in el if _local(c.tag) == "heading"), None)
        parts = []
        for c in el:
            if _local(c.tag) in ("num", "heading", "sourceCredit", "notes"):
                continue
            parts.append(" ".join("".join(c.itertext()).split()))
        text = "\n".join(p for p in parts if p)
        if not text:
            continue
        heading = " ".join("".join(head_el.itertext()).split()) if head_el is not None else ""
        status = "repealed" if "repealed" in heading.lower() else "in_effect"
        out.append(Provision(citation=f"{m.group(1)} U.S.C. {m.group(2)}", title=heading or (num_el.text if num_el is not None else ""), text=text, legal_status=status))
    if not out:
        raise AdapterError("No sections found in USLM XML")
    return out


ADAPTERS = {"plain_text": plain_text, "uslm_xml": uslm_xml}


def parse(adapter: str, body: bytes, **hints) -> list[Provision]:
    fn = ADAPTERS.get(adapter)
    if fn is None:
        raise AdapterError(f"Unknown adapter '{adapter}'")
    return fn(body, **hints)
