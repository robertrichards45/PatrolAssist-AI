"""State statute adapters (standard library only, so the same code runs on the server,
in CI and on a build machine).

- fl_statutes: The Florida Senate's Florida Statutes (flsenate.gov/Laws/Statutes/<year>).
               Watches the edition index, so it moves to the next annual edition by itself.
               Chapters come from options.chapters and/or every chapter in options.titles.
- nc_statutes: North Carolina General Assembly's General Statutes, one HTML file per chapter
               (ncleg.gov/EnactedLegislation/Statutes/HTML/ByChapter/Chapter_<n>.html).
               The "changes through S.L. ####-##" line is the release point.

Both extract official text only: section number, catchline and the numbered subdivisions.
Session-law history is dropped; editor's notes that change meaning (effective dates,
"Note.—" lines in Florida) are kept in brackets.
"""
from __future__ import annotations

import html
import re
from html.parser import HTMLParser
from typing import Callable

from .provisions import AdapterError, Provision

_WS = re.compile(r"[ \t     ]+")


def _norm(t: str) -> str:
    return _WS.sub(" ", t).strip()


# ---------------------------------------------------------------- tiny DOM (stdlib)
class _El:
    __slots__ = ("tag", "cls", "children", "parent")

    def __init__(self, tag: str, cls: str, parent: "_El | None"):
        self.tag, self.cls, self.children, self.parent = tag, cls, [], parent

    def has(self, c: str) -> bool:
        return c in self.cls.split()

    def text(self) -> str:
        return "".join(ch if isinstance(ch, str) else ch.text() for ch in self.children)

    def find_all(self, pred) -> list["_El"]:
        out = []
        for ch in self.children:
            if isinstance(ch, _El):
                if pred(ch):
                    out.append(ch)
                out.extend(ch.find_all(pred))
        return out

    def kids(self) -> list["_El"]:
        return [c for c in self.children if isinstance(c, _El)]


_VOID = {"br", "img", "hr", "meta", "link", "input", "col", "area", "base", "wbr", "source"}


class _Tree(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = _El("root", "", None)
        self.cur = self.root

    def handle_starttag(self, tag, attrs):
        el = _El(tag, dict(attrs).get("class") or "", self.cur)
        self.cur.children.append(el)
        if tag not in _VOID:
            self.cur = el

    def handle_startendtag(self, tag, attrs):
        self.cur.children.append(_El(tag, dict(attrs).get("class") or "", self.cur))

    def handle_endtag(self, tag):
        n = self.cur
        while n is not self.root and n.tag != tag:
            n = n.parent
        if n is not self.root:
            self.cur = n.parent

    def handle_data(self, data):
        self.cur.children.append(data)


def _dom(page: str) -> _El:
    t = _Tree()
    t.feed(page)
    return t.root


# ---------------------------------------------------------------- Florida
FL_BASE = "https://www.flsenate.gov"


def _fl_lines(body: _El) -> list[str]:
    """Each numbered subdivision on its own line: '(1) text', '(a) text' ..."""
    lines: list[str] = []

    def walk(el: _El):
        num = ""
        buf: list[str] = []
        for ch in el.children:
            if isinstance(ch, str):
                buf.append(ch)
            elif ch.has("Number") and not num and not "".join(buf).strip():
                num = _norm(ch.text())
            elif ch.tag == "div":
                if _norm("".join(buf)) or num:
                    lines.append(_norm(f"{num} {''.join(buf)}"))
                    num, buf = "", []
                walk(ch)
            else:
                buf.append(ch.text())
        if _norm("".join(buf)) or num:
            lines.append(_norm(f"{num} {''.join(buf)}"))

    walk(body)
    return [ln for ln in lines if ln]


def _fl_parse_chapter(page: str, year: str, chapter: str) -> list[Provision]:
    root = _dom(page)
    out: list[Provision] = []
    for sec in root.find_all(lambda e: e.tag == "div" and e.has("Section")):
        num_el = next((k for k in sec.kids() if k.has("SectionNumber")), None)
        if num_el is None:
            continue
        num = _norm(num_el.text())
        catch = next((k for k in sec.kids() if k.has("Catchline")), None)
        title = _norm(catch.text()).rstrip("—").rstrip(".") if catch is not None else ""
        body = next((k for k in sec.kids() if k.has("SectionBody")), None)
        lines = _fl_lines(body) if body is not None else []
        for note in (k for k in sec.kids() if k.has("Note")):
            t = _norm(note.text())
            if t:
                lines.append(f"[{t}]")
        text = "\n".join(lines)
        low = title.lower()
        status = "repealed" if low.startswith("repealed") or text.lower().startswith("repealed") else "in_effect"
        if not text:
            text = title or "(no text)"
        out.append(Provision(
            citation=f"Fla. Stat. § {num}", title=title, text=text, legal_status=status,
            release_point=f"{year} Florida Statutes",
            source_url=f"{FL_BASE}/Laws/Statutes/{year}/{num}",
        ))
    return out


def fl_statutes(body: bytes, *, fetch: Callable[[str], bytes] | None = None, options: dict | None = None, **_) -> list[Provision]:
    """body = flsenate.gov/Laws/Statutes (edition index). options: {"chapters": ["316"], "titles": ["46"]}."""
    if fetch is None:
        raise AdapterError("fl_statutes needs a fetcher")
    opts = options or {}
    page = body.decode("utf-8", errors="replace")
    years = re.findall(r"/Laws/Statutes/(\d{4})\b", page)
    year = str(opts.get("year") or (max(years) if years else ""))
    if not year:
        raise AdapterError("Could not find the current Florida Statutes edition on the index page")
    chapters: list[str] = [str(c) for c in opts.get("chapters", [])]
    for t in opts.get("titles", []):
        tp = fetch(f"{FL_BASE}/Laws/Statutes/{year}/Title{t}").decode("utf-8", errors="replace")
        found = re.findall(rf"/Laws/Statutes/{year}/Chapter(\d+[A-Z]?)\b", tp)
        if not found:
            raise AdapterError(f"No chapters listed for Florida Title {t}")
        chapters += found
    skip = {str(c) for c in opts.get("skip_chapters", [])}
    seen, out = set(), []
    for ch in chapters:
        if ch in seen or ch in skip:
            continue
        seen.add(ch)
        cp = fetch(f"{FL_BASE}/Laws/Statutes/{year}/Chapter{ch}/All").decode("utf-8", errors="replace")
        out += _fl_parse_chapter(cp, year, ch)
    if not out:
        raise AdapterError("No Florida sections parsed — the page layout may have changed")
    return out


# ---------------------------------------------------------------- North Carolina
NC_CHAPTER_URL = "https://www.ncleg.gov/EnactedLegislation/Statutes/HTML/ByChapter/Chapter_{ch}.html"
_NC_HEAD = re.compile(r"^§\s*([0-9A-Z]+-[0-9A-Za-z]+(?:\.[0-9A-Za-z]+)*)[.:]\s*(.*)$")
_NC_RANGE = re.compile(r"^§§\s*")
# Trailing session-law history, e.g. "(5 Edw. 4, c. 2; 1891, c. 205, s. 1; 2019-177, s. 9(a).)" — may contain nested parens.
_NC_TAIL = re.compile(r"\s*\(((?:[^()]|\([^()]*\))*)\)\s*$")


def _nc_strip_history(text: str) -> str:
    m = _NC_TAIL.search(text)
    if not m:
        return text
    inner = m.group(1)
    if re.search(r"\b(1[6-9]|20)\d{2}\b", inner) and re.search(r"\b(c|s|ss|ch|art|Ex\. Sess)\.\s*\d", inner) and inner.rstrip().endswith("."):
        return text[: m.start()].rstrip()
    return text


def _nc_paragraphs(page: str) -> list[str]:
    root = _dom(page)
    out = []
    for p in root.find_all(lambda e: e.tag in ("p", "h3", "h4")):
        if p.tag == "p" and any(isinstance(c, _El) and c.tag == "p" for c in p.children):
            continue
        out.append(_norm(html.unescape(p.text())))
    return out


def _nc_num(sec: str) -> float:
    m = re.search(r"-(\d+(?:\.\d+)?)", sec)
    return float(m.group(1)) if m else -1.0


def _nc_parse_chapter(page: str, release: str, ranges: list | None) -> list[Provision]:
    out: list[Provision] = []
    cur: Provision | None = None
    for t in _nc_paragraphs(page):
        if not t:
            continue
        if _NC_RANGE.match(t):  # "§§ 14-6 through 14-7.1: Repealed ..." — ranges of repealed/reserved sections
            cur = None
            continue
        m = _NC_HEAD.match(t)
        if m:
            num, rest = m.group(1), m.group(2).strip()
            title = rest.rstrip(".")
            status = "repealed" if re.match(r"\(?(repealed|reserved|recodified|transferred|expired)\b", rest, re.I) else "in_effect"
            if status == "repealed":  # "Recodified as G.S. 14-27.20 by Session Laws 2015-181 ..." -> title "Recodified as G.S. 14-27.20"
                title = re.split(r"\s+by Session Laws|,\s*effective", rest, maxsplit=1)[0].strip(" .[]") or "Repealed"
                if title.lower().startswith("(repealed)"):  # "(Repealed) Unlawful transportation." -> "Repealed: Unlawful transportation"
                    title = "Repealed: " + re.sub(r"\s*\(\d{4}.*$", "", title[10:]).strip(" .")
            if ranges and not any(lo <= _nc_num(num) <= hi for lo, hi in ranges):
                cur = None
                continue
            # Short sections put the text after the catchline on the same line: "§ 14-1. Felonies and misdemeanors defined. A felony is ..."
            cur = Provision(citation=f"N.C. Gen. Stat. § {num}", title=title[:200], text="", legal_status=status,
                            release_point=release, source_url=f"https://www.ncleg.gov/EnactedLegislation/Statutes/HTML/BySection/Chapter_{num.split('-')[0]}/GS_{num}.html")
            out.append(cur)
            continue
        if cur is None or re.match(r"^(Chapter|Article|Part|Subchapter|SUBCHAPTER|ARTICLE)\s+[0-9A-Z]+[.:]", t):
            if cur is not None and re.match(r"^(Article|Part|Subchapter|SUBCHAPTER|ARTICLE)\s", t):
                cur = None
            continue
        cur.text += ("\n" if cur.text else "") + t
    merged: dict[str, Provision] = {}
    for p in out:
        p.text = _nc_strip_history(p.text).strip() or p.title
        prev = merged.get(p.citation)
        if prev is None:
            merged[p.citation] = p
        else:  # NC prints some sections twice, e.g. "(Effective until July 1, 2027)" and "(Effective July 1, 2027)"
            prev.text += f"\n\n— Another version of this section —\n[{p.title}]\n{p.text}"
            if prev.legal_status == "repealed" and p.legal_status != "repealed":
                prev.legal_status = p.legal_status
    return list(merged.values())


def nc_statutes(body: bytes, *, fetch: Callable[[str], bytes] | None = None, options: dict | None = None, **_) -> list[Provision]:
    """body = ncleg.gov/Laws/GeneralStatutes (shows "changes through S.L. ####-##").
    options: {"chapters": ["14", "20"], "section_ranges": {"90": [86, 113.99]}}."""
    if fetch is None:
        raise AdapterError("nc_statutes needs a fetcher")
    opts = options or {}
    page = body.decode("utf-8", errors="replace")
    m = re.search(r"changes through\s+(S\.L\.\s*\d{4}-\d+)", re.sub(r"<[^>]+>", "", page), re.I)
    release = f"through {m.group(1)}" if m else ""
    ranges = opts.get("section_ranges", {})
    out: list[Provision] = []
    for ch in [str(c) for c in opts.get("chapters", [])]:
        cp = fetch(NC_CHAPTER_URL.format(ch=ch)).decode("utf-8", errors="replace")
        out += _nc_parse_chapter(cp, release, [tuple(ranges[ch])] if ch in ranges else None)
    if not out:
        raise AdapterError("No North Carolina sections parsed — the page layout may have changed")
    return out
