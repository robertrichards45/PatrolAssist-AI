"""California codes from the Legislative Counsel's bulk database (downloads.leginfo.legislature.ca.gov).

The Legislature publishes its whole database as one zip per two-year session (pubinfo_2027.zip …), refreshed
weekly. Law sections are in LAW_SECTION_TBL.dat (tab-separated, text fields in backticks, NULL for empty); each
section's text is a separate .lob file of CAML XML. California sections have no official headings, so a
section's title is the heading of the chapter or article that contains it (LAW_TOC_TBL.dat).

leginfo.legislature.ca.gov itself blocks automated access; this bulk site is the Legislature's sanctioned route.
"""
from __future__ import annotations

import html
import io
import re
import zipfile
from datetime import date, datetime
from typing import Callable

from .provisions import AdapterError, Provision

CA_DOWNLOADS = "https://downloads.leginfo.legislature.ca.gov/"
CA_SECTION_URL = "https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode={code}&sectionNum={num}"
CA_NAMES = {
    "PEN": "Cal. Penal Code", "VEH": "Cal. Veh. Code", "HSC": "Cal. Health & Safety Code", "BPC": "Cal. Bus. & Prof. Code",
    "WIC": "Cal. Welf. & Inst. Code", "FAM": "Cal. Fam. Code", "EVID": "Cal. Evid. Code", "GOV": "Cal. Gov. Code",
}

_loaded: dict[int, dict] = {}


def _fields(line: str) -> list[str | None]:
    out: list[str | None] = []
    for f in line.rstrip("\r\n").split("\t"):
        out.append(None if f == "NULL" else (f[1:-1] if len(f) >= 2 and f[0] == "`" and f[-1] == "`" else f))
    return out


def _num(sec: str) -> float:
    m = re.match(r"(\d+)(?:\.(\d+))?", sec)
    if not m:
        return -1.0
    return float(f"{m.group(1)}.{m.group(2) or 0}")


def _caml_text(xml: str) -> str:
    t = re.sub(r"</p>|<br\s*/?>|</caml:\w+>(?=\s*<)", "\n", xml)
    t = html.unescape(re.sub(r"<[^>]+>", "", t))
    lines = [re.sub(r"[ \t\u00a0]+", " ", ln).strip() for ln in t.split("\n")]
    return "\n".join(ln for ln in lines if ln)


def _heading(raw: str) -> str:
    h = re.sub(r"\s*\[[^\]]*\]\s*$", "", raw or "").strip()                    # "[459. - 464.]"
    h = re.sub(r"^(DIVISION|TITLE|PART|CHAPTER|ARTICLE)\s+[0-9.A-Z]+\s*", "", h, flags=re.I).strip()
    h = h.rstrip(".").strip()
    return h.title() if h.isupper() else h


def _load(zbytes: bytes) -> dict:
    key = id(zbytes)
    if key in _loaded:
        return _loaded[key]
    z = zipfile.ZipFile(io.BytesIO(zbytes))
    names = set(z.namelist())
    if "LAW_SECTION_TBL.dat" not in names:
        raise AdapterError("The California download has no LAW_SECTION_TBL.dat")
    sections: dict[tuple[str, str], list[list]] = {}
    updated = ""
    with z.open("LAW_SECTION_TBL.dat") as f:
        for raw in io.TextIOWrapper(f, encoding="utf-8", errors="replace"):
            r = _fields(raw)
            if len(r) < 16 or r[15] != "Y" or not r[1] or not r[2]:
                continue
            sections.setdefault((r[1], r[2].rstrip(".")), []).append(r)
            if r[17] and r[17] > updated:
                updated = r[17]
    toc: dict[tuple, str] = {}
    if "LAW_TOC_TBL.dat" in names:
        with z.open("LAW_TOC_TBL.dat") as f:
            for raw in io.TextIOWrapper(f, encoding="utf-8", errors="replace"):
                r = _fields(raw)
                if len(r) >= 8 and r[7] == "Y":
                    toc[tuple(r[0:6])] = _heading(r[6] or "")
    data = {"zip": z, "sections": sections, "toc": toc, "updated": updated[:10]}
    _loaded[key] = data
    return data


def _title_for(toc: dict, code: str, row: list) -> str:
    div, title, part, chap, art = row[8], row[9], row[10], row[11], row[12]
    path = [div, title, part, chap, art]
    # The deepest heading on the section's path: article, then chapter, part, title, division.
    for depth in range(5, 0, -1):
        k = (code, *path[:depth], *([None] * (5 - depth)))
        if path[depth - 1] is not None and toc.get(k):
            return toc[k]
    return ""


def _current(rows: list[list], today: date) -> list:
    """The version in effect today; if every version is still to take effect, the earliest one."""
    def eff(r):
        return datetime.strptime(r[6][:10], "%Y-%m-%d").date() if r[6] else date.min
    now = [r for r in rows if eff(r) <= today]
    return max(now, key=eff) if now else min(rows, key=eff)


def ca_codes(body: bytes, *, fetch: Callable[[str], bytes] | None = None, options: dict | None = None, page_url: str = "", today: date | None = None, **_) -> list[Provision]:
    """options: {"code": "PEN", "ranges": [[459, 464.9], …]} (no ranges = the whole code).
    `body` is either the downloads listing page (the newest session zip is fetched) or the zip itself."""
    opts = options or {}
    code = opts.get("code")
    if code not in CA_NAMES:
        raise AdapterError(f"Unknown California code {code!r}")
    if body[:2] != b"PK":
        if fetch is None:
            raise AdapterError("ca_codes needs a fetcher for the session zip")
        years = sorted(set(re.findall(rb'href="pubinfo_(\d{4})\.zip"', body)))
        if not years:
            raise AdapterError("No pubinfo_YYYY.zip on the California downloads page")
        zname = f"pubinfo_{years[-1].decode()}.zip"
        body = fetch(CA_DOWNLOADS + zname)
    else:
        zname = page_url.rsplit("/", 1)[-1] or "pubinfo.zip"
    data = _load(body)
    ranges = [(float(a), float(b)) for a, b in opts.get("ranges", [])]
    today = today or date.today()
    release = f"California Legislative Counsel database ({zname}), updated {data['updated']}"
    out: list[Provision] = []
    for (c, num), rows in data["sections"].items():
        if c != code:
            continue
        n = _num(num)
        if ranges and not any(a <= n <= b for a, b in ranges):
            continue
        r = _current(rows, today)
        lob = r[14]
        try:
            xml = data["zip"].read(lob).decode("utf-8", errors="replace") if lob else ""
        except KeyError:
            continue
        text = _caml_text(xml)
        if not text:
            continue
        eff = datetime.strptime(r[6][:10], "%Y-%m-%d").date() if r[6] else None
        out.append(Provision(citation=f"{CA_NAMES[code]} § {num}", title=_title_for(data["toc"], code, r) or f"Section {num}", text=text,
                             effective_date=eff, legal_status="in_effect" if not eff or eff <= today else "future_effective",
                             release_point=release, source_url=CA_SECTION_URL.format(code=code, num=f"{num}.")))
    if not out:
        raise AdapterError(f"No California {code} sections in the requested ranges")
    out.sort(key=lambda p: _num(p.citation.rsplit("§ ", 1)[1]))
    return out
