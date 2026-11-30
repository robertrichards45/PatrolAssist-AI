"""State statute adapters (standard library only, so the same code runs on the server,
in CI and on a build machine).

- fl_statutes: The Florida Senate's Florida Statutes (flsenate.gov/Laws/Statutes/<year>).
               Watches the edition index, so it moves to the next annual edition by itself.
               Chapters come from options.chapters and/or every chapter in options.titles.
- va_statutes: Code of Virginia through the General Assembly's Virginia Law web services
               (law.lis.virginia.gov/api/...Json). One request per section, so jobs list the
               titles/chapters an officer needs. History lines and side notes are dropped.
- az_statutes: Arizona Revised Statutes from the Arizona Legislature (azleg.gov): the title
               page lists every section; each section is a small HTML page stamped with the
               Legislative Council's creation date, used as the release point.
- wa_statutes: Revised Code of Washington from the Washington State Legislature
               (app.leg.wa.gov/RCW/default.aspx?cite=<chapter>&full=true): one page per chapter.
- oh_statutes: Ohio Revised Code from the Legislative Service Commission (codes.ohio.gov):
               one page per chapter with every section's text, effective date and latest
               legislation. The latest effective date in a job is its release point.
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


# ---------------------------------------------------------------- Virginia
VA_API = "https://law.lis.virginia.gov/api/"
# Placeholder sections: kept so old citations resolve, but never shown as law in effect.
VA_NOT_IN_EFFECT = r"(repealed|expired|reserved|not in effect|defeated at referendum)\b"
_VA_HIST = re.compile(r"^(Code \d{4}|\d{4},\s*c{1,2}\.|\d{4}, Sp\. Sess)")


def _va_body(body_html: str) -> list[str]:
    lines = []
    for m in re.finditer(r"<p\b([^>]*)>(.*?)</p>", body_html or "", re.S | re.I):
        attrs, inner = m.group(1), m.group(2)
        if "sidenote" in attrs:
            continue
        t = _norm(html.unescape(re.sub(r"<[^>]+>", "", inner)))
        if not t or _VA_HIST.match(t):
            continue
        lines.append(t)
    return lines


def va_statutes(body: bytes, *, fetch: Callable[[str], bytes] | None = None, options: dict | None = None, **_) -> list[Provision]:
    """body = CoVTitlesGetListOfJson (proves the service is up).
    options: {"titles": ["18.2"], "chapters": {"46.2": ["3", "8"]}, "as_of": "2026-11-30"}.
    A title listed in "chapters" fetches only those chapters; one in "titles" fetches every chapter."""
    import json as _json
    from datetime import date as _date
    if fetch is None:
        raise AdapterError("va_statutes needs a fetcher")
    opts = options or {}
    try:
        titles = {t["TitleNumber"] for t in _json.loads(body.decode("utf-8"))}
    except Exception as e:  # noqa: BLE001
        raise AdapterError(f"Virginia title list unreadable: {e}") from e
    release = f"Code of Virginia, retrieved {opts.get('as_of') or _date.today().isoformat()}"
    plan: list[tuple[str, list[str]]] = []
    for t in opts.get("titles", []):
        chs = _json.loads(fetch(f"{VA_API}CoVChaptersGetListOfJson/{t}").decode("utf-8")).get("ChapterList") or []
        plan.append((t, [c["ChapterNum"] for c in chs]))
    for t, chs in (opts.get("chapters") or {}).items():
        plan.append((t, [str(c) for c in chs]))
    out: list[Provision] = []
    seen: set[str] = set()
    for title, chapters in plan:
        if title not in titles:
            raise AdapterError(f"Virginia title {title} not in the Code's title list")
        for ch in chapters:
            listing = _json.loads(fetch(f"{VA_API}CoVSectionsGetListOfJson/{title}/{ch}").decode("utf-8"))
            nums = []
            def walk(o):
                if isinstance(o, dict):
                    if o.get("SectionNumber"):
                        nums.append(o["SectionNumber"].strip())
                    for v in o.values():
                        walk(v)
                elif isinstance(o, list):
                    for v in o:
                        walk(v)
            walk(listing)
            for num in nums:
                if num in seen:
                    continue
                seen.add(num)
                d = _json.loads(fetch(f"{VA_API}CoVSectionsGetSectionDetailsJson/{num}").decode("utf-8"))
                secs = d.get("ChapterList") or []
                if not secs:
                    continue  # repealed/expired sections come back empty
                sd = secs[0]
                title_text = _norm(html.unescape(sd.get("SectionTitle") or "")).rstrip(".")
                lines = _va_body(sd.get("Body") or "")
                text = "\n".join(lines) or title_text
                status = "repealed" if re.match(VA_NOT_IN_EFFECT, title_text, re.I) or text.lower().startswith("repealed") else "in_effect"
                out.append(Provision(citation=f"Va. Code § {num}", title=title_text, text=text, legal_status=status,
                                     release_point=release, source_url=f"https://law.lis.virginia.gov/vacode/{num}/"))
    if not out:
        raise AdapterError("No Virginia sections parsed")
    return out


# ---------------------------------------------------------------- Arizona
AZ_BASE = "https://www.azleg.gov"


def _az_num(sec: str) -> float:
    m = re.search(r"-(\d+)(?:\.(\d+))?", sec)
    return float(f"{m.group(1)}.{m.group(2) or 0}") if m else -1.0


def az_statutes(body: bytes, *, fetch: Callable[[str], bytes] | None = None, options: dict | None = None, **_) -> list[Provision]:
    """body = the title page (azleg.gov/arsDetail/?title=13). options: {"title": "28", "ranges": [[601, 1599]]}."""
    from datetime import datetime as _dt
    if fetch is None:
        raise AdapterError("az_statutes needs a fetcher")
    opts = options or {}
    title = str(opts.get("title", ""))
    page = body.decode("utf-8", errors="replace")
    links = re.findall(rf"docName=(https://www\.azleg\.gov/ars/{re.escape(title)}/[0-9A-Za-z-]+\.htm)", page)
    if not links:
        raise AdapterError(f"No sections listed for Arizona title {title}")
    ranges = [(float(a), float(b)) for a, b in opts.get("ranges", [])]
    out: list[Provision] = []
    dates: list[_dt] = []
    def url_num(u: str) -> float:  # ".../ars/28/01381.htm" -> 1381.0, ".../00101-01.htm" -> 101.01
        m = re.search(r"/(\d+)(?:-(\d+))?\.htm$", u)
        return float(f"{int(m.group(1))}.{m.group(2) or 0}") if m else -1.0
    for url in dict.fromkeys(links):  # keep order, drop repeats
        if ranges and not any(lo <= url_num(url) <= hi for lo, hi in ranges):
            continue  # skip out-of-range sections before downloading them
        doc = fetch(url).decode("utf-8", errors="replace")
        head = re.search(r"<TITLE>\s*([0-9A-Z]+-[0-9A-Za-z.]+)\s*-\s*(.*?)</TITLE>", doc, re.S | re.I)
        if not head:
            continue
        num, name = head.group(1).strip(), _norm(html.unescape(head.group(2)))
        if ranges and not any(lo <= _az_num(num) <= hi for lo, hi in ranges):
            continue
        d = re.search(r"Creation Date:\s*(\d{2}/\d{2}/\d{2})", doc)
        if d:
            try: dates.append(_dt.strptime(d.group(1), "%m/%d/%y"))
            except ValueError: pass
        paras = [_norm(html.unescape(re.sub(r"<[^>]+>", "", p_))) for p_ in re.findall(r"<p\b[^>]*>(.*?)</p>", doc, re.S | re.I)]
        paras = [p_ for p_ in paras if p_]
        if paras and paras[0].startswith(num):
            first = paras[0][len(num):].lstrip(". ").strip()
            paras = paras[1:] if first.rstrip(".") == name.rstrip(".") else [first] + paras[1:]
        text = "\n".join(paras) or name
        status = "repealed" if re.match(r"(repealed|expired)\b", name, re.I) or text.lower().startswith("repealed") else "in_effect"
        out.append(Provision(citation=f"Ariz. Rev. Stat. § {num}", title=name.rstrip("."), text=text, legal_status=status,
                             release_point="", source_url=url))
    if not out:
        raise AdapterError(f"No Arizona sections parsed for title {title}")
    stamp = max(dates).strftime("%Y-%m-%d") if dates else _dt.now().strftime("%Y-%m-%d")
    for p_ in out:
        p_.release_point = f"Arizona Revised Statutes, updated {stamp}"
    return out


# ---------------------------------------------------------------- Washington
WA_RCW = "https://app.leg.wa.gov/RCW/default.aspx?cite="
_WA_SEC = re.compile(r"<a name='(\d+[A-Z]?\.\d+[A-Z]?\.\d+[A-Z]?)'\s*></a>")


def _wa_parse_chapter(page: str, release: str) -> list[Provision]:
    out: dict[str, Provision] = {}
    parts = _WA_SEC.split(page)
    for i in range(1, len(parts) - 1, 2):
        num, chunk = parts[i], parts[i + 1]
        heads = re.findall(r"<h3>(.*?)</h3>", chunk, re.S)
        title = _norm(html.unescape(re.sub(r"<[^>]+>", "", heads[1]))).rstrip(".") if len(heads) > 1 else ""
        # Body ends where the session-law history ([ 2021 c 215 s 106; ... ]) or NOTES begin.
        stop = min([x for x in (chunk.find("margin-top:15pt"), chunk.find("<h3>NOTES:</h3>")) if x > 0] or [len(chunk)])
        lines = [_norm(html.unescape(re.sub(r"<[^>]+>", "", m))) for m in re.findall(r'<div style="text-indent:0\.5in;">(.*?)</div>', chunk[:stop], re.S)]
        text = "\n".join(x for x in lines if x) or title
        status = "repealed" if re.match(r"(repealed|recodified|decodified|expired)\b", title, re.I) else "in_effect"
        cit = f"Wash. Rev. Code § {num}"
        if cit in out:
            out[cit].text += "\n\n— Another version of this section —\n[" + title + "]\n" + text
            continue
        out[cit] = Provision(citation=cit, title=title, text=text, legal_status=status, release_point=release, source_url=f"{WA_RCW}{num}")
    return list(out.values())


def wa_statutes(body: bytes, *, fetch: Callable[[str], bytes] | None = None, options: dict | None = None, **_) -> list[Provision]:
    """body = a title's RCW page (lists its chapters as #9A.36 anchors). options: {"titles": ["9A"], "chapters": ["46.61"], "as_of": "2026-11-30"}."""
    from datetime import date as _date
    if fetch is None:
        raise AdapterError("wa_statutes needs a fetcher")
    opts = options or {}
    release = f"Revised Code of Washington, retrieved {opts.get('as_of') or _date.today().isoformat()}"
    chapters: list[str] = []
    for t in opts.get("titles", []):
        tp = body.decode("utf-8", errors="replace") if opts.get("titles", [None])[0] == t and body else fetch(f"{WA_RCW}{t}").decode("utf-8", errors="replace")
        # Chapter links appear as "#9A.36" (full-text page) or "cite=9A.36" (title page); skip section links (9A.36.041).
        found = re.findall(rf"(?:#|cite=)({re.escape(t)}\.\d+[A-Z]?)(?![\d.A-Z])", tp)
        if not found:
            raise AdapterError(f"No chapters listed for RCW title {t}")
        chapters += list(dict.fromkeys(found))
    chapters += [str(c) for c in opts.get("chapters", [])]
    out: list[Provision] = []
    for ch in dict.fromkeys(chapters):
        out += _wa_parse_chapter(fetch(f"{WA_RCW}{ch}&full=true").decode("utf-8", errors="replace"), release)
    if not out:
        raise AdapterError("No Washington sections parsed")
    return out


# ---------------------------------------------------------------- Ohio
OH_BASE = "https://codes.ohio.gov/ohio-revised-code/"


def _oh_parse_chapter(page: str) -> list[Provision]:
    from datetime import datetime as _dt
    out: list[Provision] = []
    blocks = re.split(r'<span id="content-head-\d+" class="content-head">', page)
    for b in blocks[1:]:
        head = re.search(r'<span class="content-head-text">\s*<a href="section-([\d.]+[A-Za-z]?)">Section\s+[\d.]+[A-Za-z]?\s*<span[^>]*>\|</span>\s*(.*?)</a>', b, re.S)
        if not head:
            continue
        num, title = head.group(1), _norm(html.unescape(re.sub(r"<[^>]+>", "", head.group(2)))).rstrip(".")
        eff = None
        m = re.search(r'<div class="label">Effective:</div>\s*<div class="value">([^<]+)</div>', b)
        if m:
            try:
                eff = _dt.strptime(_norm(m.group(1)), "%B %d, %Y").date()
            except ValueError:
                eff = None
        body = re.search(r'<section class="laws-body">(.*?)</section>', b, re.S)
        inner = re.sub(r'<div class="laws-notice">.*?</div>', "", body.group(1), flags=re.S) if body else ""
        lines = [_norm(html.unescape(re.sub(r"<[^>]+>", "", x))) for x in re.findall(r"<p\b[^>]*>(.*?)</p>", inner, re.S)]
        text = "\n".join(x for x in lines if x) or title
        status = "repealed" if re.match(r"(repealed|renumbered|expired)\b", title, re.I) else "in_effect"
        out.append(Provision(citation=f"Ohio Rev. Code § {num}", title=title, text=text, effective_date=eff, legal_status=status,
                             source_url=f"{OH_BASE}section-{num}"))
    return out


def oh_statutes(body: bytes, *, fetch: Callable[[str], bytes] | None = None, options: dict | None = None, **_) -> list[Provision]:
    """body = a title page (codes.ohio.gov/ohio-revised-code/title-29). options: {"titles": ["29"], "chapters": ["4511"]}."""
    if fetch is None:
        raise AdapterError("oh_statutes needs a fetcher")
    opts = options or {}
    chapters: list[str] = []
    for i, t in enumerate(opts.get("titles", [])):
        tp = body.decode("utf-8", errors="replace") if i == 0 and body else fetch(f"{OH_BASE}title-{t}").decode("utf-8", errors="replace")
        found = re.findall(r'href="chapter-(\d+[A-Z]?)"', tp)
        if not found:
            raise AdapterError(f"No chapters listed for Ohio title {t}")
        chapters += found
    chapters += [str(c) for c in opts.get("chapters", [])]
    out: list[Provision] = []
    for ch in dict.fromkeys(chapters):
        out += _oh_parse_chapter(fetch(f"{OH_BASE}chapter-{ch}").decode("utf-8", errors="replace"))
    if not out:
        raise AdapterError("No Ohio sections parsed")
    latest = max((p.effective_date for p in out if p.effective_date), default=None)
    for p in out:
        p.release_point = f"Ohio Revised Code, sections effective through {latest.isoformat()}" if latest else "Ohio Revised Code"
    return out


# ── Michigan ────────────────────────────────────────────────────────────────
# legislature.mi.gov publishes the Michigan Compiled Laws as one page per section, with act and
# division pages listing them. Each section page carries its history line ("Eff. Mar. 5, 2024").
MI_BASE = "https://www.legislature.mi.gov/Laws/MCL?objectName="
_MI_MONTHS = {"jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "june": 6, "jun": 6, "july": 7, "jul": 7, "aug": 8,
              "sept": 9, "sep": 9, "oct": 10, "nov": 11, "dec": 12}


def _mi_key(num: str) -> tuple:
    """'750.81a' -> (750, 81, 'a') so ranges and sorting follow the code's order."""
    m = re.match(r"(\d+)\.(\d+)([a-z]*)", num.lower())
    return (int(m.group(1)), int(m.group(2)), m.group(3)) if m else (0, 0, "")


def _mi_dates(history: str):
    from datetime import date as _d
    out = []
    for mon, day, year in re.findall(r"Eff\.\s*([A-Za-z]+)\.?\s+(\d{1,2}),\s*(\d{4})", history):
        m = _MI_MONTHS.get(mon.lower().rstrip("."))
        if m:
            try: out.append(_d(int(year), m, int(day)))
            except ValueError: pass
    return out


def _mi_parse_section(page: str, url: str) -> Provision | None:
    head = re.search(r'<h1 class="h4"[^>]*>\s*(\d+\.\d+[a-z]*)\s+(.*?)</h1>', page, re.S)
    if not head:
        return None
    num, name = head.group(1), _norm(html.unescape(re.sub(r"<[^>]+>", "", head.group(2)))).rstrip(".")
    start = head.end()
    hist_at = page.find('class="editorials', start)
    body = page[start:hist_at if hist_at > 0 else len(page)]
    paras = [_norm(html.unescape(re.sub(r"<[^>]+>", "", p_))) for p_ in re.findall(r"<p\b[^>]*>(.*?)</p>", body, re.S | re.I)]
    paras = [p_ for p_ in paras if p_ and not re.fullmatch(r"Sec\.\s*[0-9a-z.]+\.?", p_)]
    history = ""
    if hist_at > 0:
        end = page.find("</div>", hist_at)
        history = _norm(html.unescape(re.sub(r"<[^>]+>", " ", page[hist_at:end])))
    dates = _mi_dates(history)
    text = "\n".join(paras) or name
    repealed = bool(re.match(r"(repealed|expired)\b", name, re.I)) or bool(re.match(r"repealed\b", text, re.I))
    return Provision(citation=f"Mich. Comp. Laws § {num}", title=name, text=text,
                     effective_date=max(dates) if dates else None,
                     legal_status="repealed" if repealed else "in_effect", release_point="", source_url=url)


def mi_statutes(body: bytes, *, fetch: Callable[[str], bytes] | None = None, options: dict | None = None, **_) -> list[Provision]:
    """body = an act or division page (e.g. objectName=mcl-Act-328-of-1931). Walks its divisions and fetches each
    section. options: {"ranges": [["257.601", "257.750"]], "sections": ["600.2950"]} limit what is fetched."""
    if fetch is None:
        raise AdapterError("mi_statutes needs a fetcher")
    opts = options or {}
    ranges = [(_mi_key(a), _mi_key(b)[:2] + ("zzzz",)) for a, b in opts.get("ranges", [])]
    only = {s.lower() for s in opts.get("sections", [])}

    def wanted(num: str) -> bool:
        if only and num.lower() in only:
            return True
        if ranges:
            return any(lo <= _mi_key(num) <= hi for lo, hi in ranges)
        return not only

    if only and not ranges:  # a few named sections: fetch them directly instead of walking a large act
        out = [p_ for s_ in opts["sections"] if (p_ := _mi_parse_section(fetch(MI_BASE + "mcl-" + s_.replace(".", "-", 1)).decode("utf-8", errors="replace"), MI_BASE + "mcl-" + s_.replace(".", "-", 1)))]
        return _mi_finish(out)
    first = body.decode("utf-8", errors="replace")
    act = re.search(r"objectName=mcl-Act-(\d+)-of-(\d{4})", first)
    # Division names can carry commas and other punctuation ("...-VI-DRIVING-WHILE-INTOXICATED,-AND-RECKLESS-DRIVING").
    div_re = re.compile(rf"objectName=(mcl-{act.group(1)}-{act.group(2)}-[^\"&]+(?:&amp;[^\"&]+)*)\"") if act else None
    sections: list[str] = []
    seen_div: set[str] = set()
    queue = [first]
    while queue:
        page = queue.pop(0)
        for obj, label in re.findall(r'objectName=(mcl-\d+-\d+[a-z]*)"[^>]*>\s*Section\s+([0-9a-z.]+)', page):
            if obj not in sections:
                sections.append(obj)
        if div_re:
            for d in div_re.findall(page):
                if d not in seen_div:
                    seen_div.add(d)
                    from urllib.parse import quote
                    queue.append(fetch(MI_BASE + quote(html.unescape(d), safe="-,.()")).decode("utf-8", errors="replace"))
    if not sections:
        raise AdapterError("No Michigan sections listed on that page")
    through = re.search(r"Michigan Compiled Laws Complete Through ([^<\n]+?)\s*<", first)
    out: list[Provision] = []
    for obj in sections:
        num = obj[4:].replace("-", ".", 1)
        if not wanted(num):
            continue
        url = MI_BASE + obj
        p_ = _mi_parse_section(fetch(url).decode("utf-8", errors="replace"), url)
        if p_:
            out.append(p_)
    return _mi_finish(out, _norm(through.group(1)) if through else "")


def _mi_short_title(name: str) -> str:
    """Michigan catchlines can run hundreds of characters; keep the leading clauses that fit."""
    if len(name) <= 120:
        return name
    cut = name[:117]
    at = cut.rfind(";")
    return (cut[:at] if at > 40 else cut[:cut.rfind(" ")]).rstrip(" ;,") + "…"


def _mi_finish(out: list[Provision], through: str = "") -> list[Provision]:
    out = list({p_.citation: p_ for p_ in out}.values())
    if not out:
        raise AdapterError("No Michigan sections parsed")
    latest = max((p_.effective_date for p_ in out if p_.effective_date), default=None)
    for p_ in out:
        p_.title = _mi_short_title(p_.title)
        p_.release_point = (f"Michigan Compiled Laws, complete through {through}" if through
                            else f"Michigan Compiled Laws, sections effective through {latest.isoformat()}" if latest else "Michigan Compiled Laws")
    out.sort(key=lambda p_: _mi_key(p_.citation.split("§ ")[1]))
    return out


# ── Colorado ────────────────────────────────────────────────────────────────
# The Office of Legislative Legal Services publishes each title of the Colorado Revised Statutes as one
# Word-exported HTML file (olls.info/crs/crs<year>-title-<n>.htm). Each section starts with its bold number
# and catchline, its text follows, and a "Source:" history line closes it; annotations after that are skipped.
_CO_MONTHS = {m: i for i, m in enumerate(["january", "february", "march", "april", "may", "june", "july", "august",
                                          "september", "october", "november", "december"], 1)}


def _co_text(inner: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", inner)).replace("\xa0", " ")).strip()


def co_statutes(body: bytes, *, options: dict | None = None, page_url: str = "", **_) -> list[Provision]:
    """body = a whole CRS title (.htm). options: {"articles": ["4"], "sections": ["44-3-901"]} limit what is kept."""
    from datetime import date as _d
    opts = options or {}
    arts = {str(a) for a in opts.get("articles", [])}
    only = {str(s) for s in opts.get("sections", [])}
    page = body.decode("cp1252", errors="replace")
    year = re.search(r"Colorado Revised Statutes (\d{4})", page) or re.search(r"crs(\d{4})-title", page_url)
    out: list[Provision] = []
    cur: dict | None = None

    def close():
        if not cur:
            return
        num = cur["num"]
        art = num.split("-")[1]
        if (arts or only) and art not in arts and num not in only:
            return
        text = "\n".join(cur["paras"]).strip()
        name = cur["name"]
        repealed = "(repealed)" in name.lower() or bool(re.match(r"\(?repealed", text, re.I))
        name = re.sub(r"\s*\((repealed|reserved)\)\s*$", "", name, flags=re.I).rstrip(". ") or num
        dates = []
        # "L. 2022: (3) amended, ... effective March 1." — the year comes from the session law cited before it.
        law_year = None
        for m in re.finditer(r"L\.\s*(\d{2,4})\s*:|effective\s+([A-Z][a-z]+)\s+(\d{1,2})(?:,\s*(\d{4}))?", cur["source"]):
            if m.group(1):
                y = int(m.group(1)); law_year = y + 1900 if y < 100 else y
                continue
            mon, day, yr = m.group(2), m.group(3), m.group(4)
            y = int(yr) if yr else law_year
            if y and mon.lower() in _CO_MONTHS:
                try: dates.append(_d(y, _CO_MONTHS[mon.lower()], int(day)))
                except ValueError: pass
        out.append(Provision(citation=f"Colo. Rev. Stat. § {num}", title=name, text=text or name,
                             effective_date=max(dates) if dates else None,
                             legal_status="repealed" if repealed else "in_effect", release_point="", source_url=page_url))

    for inner in re.findall(r"<p\b[^>]*>(.*?)</p>", page, re.S | re.I):
        head = re.match(r"\s*<b><span[^>]*>\s*(\d+(?:\.\d+)?-\d+(?:\.\d+)?-\d+(?:\.\d+)?)\.\s*</span></b>(.*)", inner, re.S)
        if head:
            close()
            rest = head.group(2)
            t = re.search(r"<b>(.*?)</b>", rest, re.S)
            name = _co_text(t.group(1)) if t else _co_text(rest)
            after = _co_text(rest[t.end():]) if t else ""
            cur = {"num": head.group(1), "name": name, "paras": [after] if after else [], "source": "", "open": True}
            continue
        if not cur or not cur["open"]:
            continue
        txt = _co_text(inner)
        if not txt:
            continue
        if txt.startswith("Source:"):
            cur["source"] = txt
            cur["open"] = False
            continue
        if txt in ("ANNOTATION",) or txt.startswith(("Editor's note", "Cross references")):
            cur["open"] = False
            continue
        cur["paras"].append(txt)
    close()
    if not out:
        raise AdapterError("No Colorado sections parsed")
    rp = f"Colorado Revised Statutes {year.group(1)} (OLLS)" if year else "Colorado Revised Statutes (OLLS)"
    for p_ in out:
        p_.release_point = rp
    return out


# ── Pennsylvania ────────────────────────────────────────────────────────────
# palegis.us serves the consolidated statutes (Pa.C.S.) as HTML inside an iframe:
# /statutes/consolidated/view-statute?iFrame=true&txtType=HTM&ttl=18[&div=00.&chpt=027.]
# Each section is marked <div class="Comment">18c2701s</div> (text) and ...v (history line).
PA_FRAME = "https://www.palegis.us/statutes/consolidated/view-statute?23&iFrame=true&txtType=HTM"
_PA_MONTHS = {"jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "june": 6, "jun": 6, "july": 7, "jul": 7, "aug": 8,
              "sept": 9, "sep": 9, "oct": 10, "nov": 11, "dec": 12}


def _pa_date(mon: str, day: str, year: str):
    from datetime import date as _d
    m = _PA_MONTHS.get(mon.lower().rstrip("."))
    try:
        return _d(int(year), m, int(day)) if m else None
    except ValueError:
        return None


def _pa_effective(history: str):
    """'(Dec. 18, 2013, P.L.1198, No.118, eff. Jan. 1, 2014; June 22, 2001, ..., eff. 60 days)' -> latest date."""
    from datetime import timedelta
    best = None
    for part in history.strip("() ").split(";"):
        enacted = re.match(r"\s*([A-Z][a-z]+)\.?\s+(\d{1,2}),\s*(\d{4})", part)
        eff = re.search(r"eff\.\s*(.+)$", part)
        if not enacted or not eff:
            continue
        base = _pa_date(*enacted.groups())
        e = eff.group(1).strip().rstrip(")")
        when = None
        if m := re.match(r"([A-Z][a-z]+)\.?\s+(\d{1,2}),\s*(\d{4})", e):
            when = _pa_date(*m.groups())
        elif (m := re.match(r"(\d+)\s+days", e)) and base:
            when = base + timedelta(days=int(m.group(1)))
        elif e.startswith("imd") and base:
            when = base
        if when and (best is None or when > best):
            best = when
    return best


def _pa_text(inner: str) -> str:
    t = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", inner)).replace("\xa0", " ")).strip()
    return re.sub(r" ([,;:).])(?=\s|$)", r"\1", t)


def pa_statutes(body: bytes, *, fetch: Callable[[str], bytes] | None = None, options: dict | None = None, page_url: str = "", **_) -> list[Provision]:
    """body = a title or chapter iframe page. options: {"title": "75", "chapters": ["15", "38"]} fetches those chapters instead."""
    opts = options or {}
    pages: list[tuple[str, str]] = []
    if opts.get("chapters"):
        if fetch is None:
            raise AdapterError("pa_statutes needs a fetcher for chapters")
        for ch in opts["chapters"]:
            url = f"{PA_FRAME}&ttl={opts['title']}&div=00.&chpt={int(ch):03d}."
            pages.append((url, fetch(url).decode("utf-8", errors="replace")))
    else:
        pages.append((page_url, body.decode("utf-8", errors="replace")))
    out: list[Provision] = []
    for url, page in pages:
        marks = list(re.finditer(r'<div class="Comment">(\d+)c([0-9.]+)([a-z])</div>', page))
        for i, m in enumerate(marks):
            if m.group(3) != "s":
                continue
            title, num = m.group(1), m.group(2)
            end = marks[i + 1].start() if i + 1 < len(marks) else len(page)
            chunk = page[m.end():end]
            paras = [_pa_text(p_) for p_ in re.findall(r"<p\b[^>]*>(.*?)</p>", chunk, re.S | re.I)]
            paras = [p_ for p_ in paras if p_]
            if not paras:
                continue
            head = re.match(r"§\s*([0-9.]+)\.\s*(.*)", paras[0])
            name = head.group(2).strip() if head else paras[0]
            text_lines = paras[1:]
            history = ""
            if i + 1 < len(marks) and marks[i + 1].group(3) == "v" and marks[i + 1].group(2) == num:
                vend = marks[i + 2].start() if i + 2 < len(marks) else len(page)
                hp = [_pa_text(p_) for p_ in re.findall(r"<p\b[^>]*>(.*?)</p>", page[marks[i + 1].end():vend], re.S | re.I)]
                history = next((h for h in hp if h.startswith("(")), "")
            repealed = bool(re.search(r"\((repealed|expired|reserved|deleted by amendment)\)", name, re.I)) or (not text_lines and "repealed" in history.lower())
            struck = bool(re.search(r"\(unconstitutional\)", name, re.I))
            name = re.sub(r"\s*\((repealed|expired|reserved|deleted by amendment|unconstitutional)\)\.?\s*$", "", name, flags=re.I).rstrip(". ") or f"Section {num}"
            out.append(Provision(citation=f"{title} Pa.C.S. § {num}", title=name, text="\n".join(text_lines) or name,
                                 effective_date=_pa_effective(history), legal_status="repealed" if repealed else "enjoined" if struck else "in_effect",
                                 release_point="", source_url=url))
    if not out:
        raise AdapterError("No Pennsylvania sections parsed")
    revised = re.search(r'<meta name="revised" content="(\d{4}-\d{2}-\d{2})', pages[0][1])
    for p_ in out:
        p_.release_point = f"Pennsylvania Consolidated Statutes, as revised {revised.group(1)}" if revised else "Pennsylvania Consolidated Statutes"
    return list({p_.citation: p_ for p_ in out}.values())


# ── Missouri ────────────────────────────────────────────────────────────────
# revisor.mo.gov lists each chapter's sections with every enactment (bid) and its effective date, including
# versions that take effect later. We keep the version in effect on the build date.
MO_BASE = "https://revisor.mo.gov/main/"


def _mo_parse_section(page: str, num: str):
    m = re.search(r'<p class="norm">\s*<span class="bold">\s*\*?' + re.escape(num) + r'\.\s*(?:<span>[^<]*</span>)?(.*?)</span>(.*?)</p>', page, re.S)
    if not m:
        return None
    head = _pa_text(m.group(1))
    name = re.sub(r"\s*[—-]+\s*$", "", head).strip().rstrip(".")
    first = _pa_text(m.group(2))
    body_end = page.find('<div class="foot"', m.end())
    rest = page[m.end(): body_end if body_end > 0 else len(page)]
    lines = ([first] if first else []) + [t for t in (_pa_text(p_) for p_ in re.findall(r'<p class="norm">(.*?)</p>', rest, re.S)) if t]
    hist = ""
    if body_end > 0:
        foot = page[body_end: page.find("</div>", body_end)]
        hist = next((t for t in (_pa_text(p_) for p_ in re.findall(r"<p[^>]*>(.*?)</p>", foot, re.S)) if t.startswith("(")), "")
    return name, lines, hist


def mo_statutes(body: bytes, *, fetch: Callable[[str], bytes] | None = None, options: dict | None = None, page_url: str = "", **_) -> list[Provision]:
    """options: {"chapters": ["565", "570"], "sections": ["577.010"]}; sections limits a chapter to those numbers."""
    from datetime import date as _d
    if fetch is None:
        raise AdapterError("mo_statutes needs a fetcher")
    opts = options or {}
    only = set(opts.get("sections", []))
    today = opts.get("as_of") and _d.fromisoformat(opts["as_of"]) or _d.today()
    out: list[Provision] = []
    for ch in opts.get("chapters", []):
        listing = fetch(f"{MO_BASE}OneChapter.aspx?chapter={ch}").decode("utf-8", errors="replace")
        rows = re.findall(r'PageSelect\.aspx\?section=([0-9.]+)&amp;bid=(\d+)&amp;hl="[^>]*>[^<]*</a>\s*</td>\s*<td[^>]*>(.*?)</td>', listing, re.S)
        versions: dict[str, list[tuple]] = {}
        for num, bid, cell in rows:
            d = re.search(r"\((\d{1,2})/(\d{1,2})/(\d{4})\)", cell)
            eff = _d(int(d.group(3)), int(d.group(1)), int(d.group(2))) if d else None
            versions.setdefault(num, []).append((eff, bid, _pa_text(cell)))
        for num, vs in versions.items():
            if only and num not in only:
                continue
            current = [v for v in vs if v[0] is None or v[0] <= today]
            eff, bid, cell = max(current or vs, key=lambda v: v[0] or _d.min)
            url = f"{MO_BASE}OneSection.aspx?section={num}&bid={bid}"
            parsed = _mo_parse_section(fetch(url).decode("utf-8", errors="replace"), num)
            if not parsed:
                continue
            name, lines, hist = parsed
            repealed = bool(re.match(r"(repealed|transferred|expired)\b", name, re.I)) or bool(re.match(r"\(?repealed", " ".join(lines[:1]), re.I))
            out.append(Provision(citation=f"Mo. Rev. Stat. § {num}", title=name or num, text="\n".join(lines) or name,
                                 effective_date=eff, legal_status="repealed" if repealed else "in_effect",
                                 release_point=f"Revised Statutes of Missouri (revisor.mo.gov), versions in effect {today.isoformat()}",
                                 source_url=f"{MO_BASE}OneSection.aspx?section={num}"))
    if not out:
        raise AdapterError("No Missouri sections parsed")
    return out


# ── Wisconsin ───────────────────────────────────────────────────────────────
# docs.legis.wisconsin.gov serves each statute as a window of flat <div data-path="..." data-section="..."> elements:
# qsatxt_1sect (number, catchline, intro), qsatxt_2subsect / _3para / ... (text), qsnote_* (history, annotations).
WI_DOCS = "https://docs.legis.wisconsin.gov/document/statutes/"


def _wi_parse(page: str) -> dict[str, dict]:
    """Sections with any text on this page: {num: {"title", "parts": {data-path: line}, "head", "done"}}.
    Windows can start or stop partway through a section, so text is keyed by its data-path and merged later."""
    found: dict[str, dict] = {}
    last = None
    for cls, attrs, inner in re.findall(r'<div class="(qs[a-z_0-9]+)[^"]*"([^>]*)>(.*?)</div>', page, re.S):
        if cls.startswith("qsnote_"):
            if last:
                found[last]["done"] = True  # history and annotations follow the end of a section
            continue
        sec = re.search(r'data-section="([0-9.]+[a-z]*)"', attrs)
        path = re.search(r'data-path="([^"]+)"', attrs)
        if not cls.startswith("qsatxt_") or not sec or not path:
            continue
        num = sec.group(1)
        inner = re.sub(r'<a class="reference"[^>]*>.*?</a>|<span class="reference">.*?</span>', "", inner, flags=re.S)
        if last and last != num:
            found[last]["done"] = True
        entry = found.setdefault(num, {"title": "", "parts": {}, "head": False, "done": False})
        if cls == "qsatxt_1sect":
            t = re.search(r'<span class="qstitle_sect">(.*?)</span>\s*</span>', inner, re.S)
            entry["title"] = _pa_text(t.group(1)).rstrip(".") if t else ""
            entry["head"] = True
            inner = inner[t.end():] if t else re.sub(r'<span class="qsnum_sect">.*?</span>\s*</span>', "", inner, flags=re.S)
        line = _pa_text(inner)
        entry["parts"][path.group(1)] = line
        last = num
    return found


def wi_statutes(body: bytes, *, fetch: Callable[[str], bytes] | None = None, options: dict | None = None, page_url: str = "", **_) -> list[Provision]:
    """options: {"chapters": ["940", "946"], "sections": ["343.05"]}. A chapter is read by starting at its page and
    following the page's "Down" link window by window to the end; listed sections are fetched one by one."""
    from datetime import date as _d
    if fetch is None:
        raise AdapterError("wi_statutes needs a fetcher")
    opts = options or {}
    wanted: list[str] = list(opts.get("sections", []))
    got: dict[str, dict] = {}

    def take(found: dict[str, dict], chapter: str | None):
        for k, v in found.items():
            if chapter and k.split(".")[0] != chapter:
                continue
            g = got.setdefault(k, {"title": "", "parts": {}, "head": False, "done": False})
            g["parts"].update(v["parts"])
            g["title"] = g["title"] or v["title"]
            g["head"] = g["head"] or v["head"]
            g["done"] = g["done"] or v["done"]
            if k not in wanted:
                wanted.append(k)

    for ch in opts.get("chapters", []):
        url = f"https://docs.legis.wisconsin.gov/statutes/statutes/{ch}"
        seen_urls: set[str] = set()
        for _i in range(400):
            if url in seen_urls:
                break
            seen_urls.add(url)
            page = fetch(url).decode("utf-8", errors="replace")
            take(_wi_parse(page), ch)
            down = re.search(r"class='navigation'><a href='([^']+\?down=1)'", page)
            if not down or f"/statutes/statutes/{ch}/" not in down.group(1) + "/":
                break
            url = "https://docs.legis.wisconsin.gov" + html.unescape(down.group(1))
    for num in list(opts.get("sections", [])):
        if num not in got or not got[num]["done"] or not got[num]["head"]:
            take({k: v for k, v in _wi_parse(fetch(WI_DOCS + num).decode("utf-8", errors="replace")).items() if k == num}, None)
    wanted.sort(key=lambda n: (int(n.split(".")[0]), float("0." + re.sub(r"[a-z]", "", n.split(".")[1])), n))
    out = []
    for num in wanted:
        v = got.get(num)
        if not v or not v["head"]:
            continue
        text = "\n".join(x for x in v["parts"].values() if x).strip()
        repealed = bool(re.match(r"\(?(repealed|renumbered)", v["title"] or text, re.I))
        out.append(Provision(citation=f"Wis. Stat. § {num}", title=v["title"] or num, text=text or v["title"],
                             effective_date=None, legal_status="repealed" if repealed else "in_effect",
                             release_point=f"Wisconsin Statutes (docs.legis.wisconsin.gov), retrieved {_d.today().isoformat()}",
                             source_url=WI_DOCS + num))
    if not out:
        raise AdapterError("No Wisconsin sections parsed")
    return out


# ── Minnesota ───────────────────────────────────────────────────────────────
# revisor.mn.gov/statutes/cite/<chapter>/full is the whole chapter: <div class="section" id="stat.609.2242"> with an
# <h1 class="shn">609.2242 DOMESTIC ASSAULT.</h1>, <div class="subd"> subdivisions, then a "history" div.
MN_BASE = "https://www.revisor.mn.gov/statutes/cite/"


def _mn_title(t: str) -> str:
    t = t.strip().rstrip(".")
    return t[:1] + t[1:].lower() if t.isupper() else t


def mn_statutes(body: bytes, *, fetch: Callable[[str], bytes] | None = None, options: dict | None = None, page_url: str = "", **_) -> list[Provision]:
    """options: {"chapters": ["609", "169A"], "sections": ["171.24"]} (sections limits the chapters to those numbers)."""
    if fetch is None:
        raise AdapterError("mn_statutes needs a fetcher")
    opts = options or {}
    only = set(opts.get("sections", []))
    out: list[Provision] = []
    for ch in opts.get("chapters", []):
        url = f"{MN_BASE}{ch}/full"
        page = fetch(url).decode("utf-8", errors="replace")
        year = re.search(r"(\d{4}) Minnesota Statutes", page)
        parts = re.split(r'<div class="section" id="stat\.', page)[1:]
        for part in parts:
            end = part.find('<div class="history"')
            body_html = part[: end if end > 0 else len(part)]
            head = re.search(r'<h1 class="shn">\s*([0-9A-Z.]+)\s+(.*?)</h1>', body_html, re.S)
            if not head:
                continue
            num, title = head.group(1).rstrip("."), _mn_title(_pa_text(head.group(2)))
            if only and num not in only:
                continue
            rest = body_html[head.end():]
            rest = re.sub(r'<a [^>]*class="permalink"[^>]*>.*?</a>', "", rest, flags=re.S)
            lines = []
            for blk in re.findall(r'<h2 class="subd_no">(.*?)</h2>|<p\b[^>]*>(.*?)</p>|<div class="sr_by_subd"[^>]*>(.*?)</div>', rest, re.S):
                t = _pa_text(next(x for x in blk if x) if any(blk) else "")
                if t:
                    lines.append(t)
            repealed = bool(re.match(r"\[?(repealed|renumbered)", title, re.I))
            out.append(Provision(citation=f"Minn. Stat. § {num}", title=title, text="\n".join(lines) or title,
                                 effective_date=None, legal_status="repealed" if repealed else "in_effect",
                                 release_point=f"{year.group(1)} Minnesota Statutes (Office of the Revisor of Statutes)" if year else "Minnesota Statutes",
                                 source_url=f"{MN_BASE}{num}"))
    if not out:
        raise AdapterError("No Minnesota sections parsed")
    return out
