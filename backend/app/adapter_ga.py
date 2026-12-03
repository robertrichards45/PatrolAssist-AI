"""Official Code of Georgia (O.C.G.A.) from Public.Resource.Org's bulk releases on the Internet Archive.

The State releases the code as RTF files; Public.Resource.Org republishes them (item gov.ga.ocga.2018,
folders releaseNN.YYYY.MM...). The statute text is public domain (Georgia v. Public.Resource.Org, 2020).
The State's own free copy (LexisNexis) forbids reproduction, so this is the only copy an app may carry.

The adapter reads the item's file list, takes the newest release folder, downloads the titles a job
names, and keeps each section's heading and statute text. Annotations, history and editor's notes are
dropped. Releases have stopped at release 86 (November 2022); the release point is shown with every
section so officers can see the age. Whenever a newer release appears, the weekly job picks it up.
"""
from __future__ import annotations

import json
import re
from typing import Callable

from .provisions import AdapterError, Provision

GA_ITEM = "https://archive.org/metadata/gov.ga.ocga.2018"
GA_DL = "https://archive.org/download/gov.ga.ocga.2018/"
_REL = re.compile(r"^release(\d+)\.(\d{4})\.(\d{2})(?:\.(\d{2}))?/")


def newest_release(meta: dict) -> tuple[str, str]:
    """('release86.2022.11', '2022-11') from the item's file list."""
    best = None
    for f in meta.get("files", []):
        m = _REL.match(f.get("name", ""))
        if m:
            key = int(m.group(1))
            if best is None or key > best[0]:
                best = (key, f["name"].split("/")[0], f"{m.group(2)}-{m.group(3)}" + (f"-{m.group(4)}" if m.group(4) else ""))
    if not best:
        raise AdapterError("No OCGA release folders found")
    return best[1], best[2]


_CTRL = re.compile(r"\\([a-z]+)(-?\d+)? ?|\\'([0-9a-f]{2})|\\([^a-z])|([{}])|([^\\{}]+)", re.I)


def rtf_paragraphs(rtf: str) -> list[tuple[int, str]]:
    """(style number, plain text) for each paragraph, skipping hidden runs, bookmarks and header tables."""
    rtf = rtf.replace("\r", "").replace("\n", "")
    out: list[tuple[int, str]] = []
    stack: list[tuple[bool, bool]] = []  # (skip group, hidden)
    skip = hidden = False
    style = 0
    buf: list[str] = []
    hid: list[str] = []  # hidden text: only kept for the section markers (style 15: "Text", "History"…)
    dest_pending = False
    for m in _CTRL.finditer(rtf):
        word, num, hexch, sym, brace, text = m.groups()
        if brace == "{":
            stack.append((skip, hidden)); dest_pending = False
            continue
        if brace == "}":
            skip, hidden = stack.pop() if stack else (False, False)
            continue
        if sym is not None:
            if sym == "*":
                skip = True  # \* destination: ignorable (bookmarks etc.)
            elif sym == "~" and not (skip or hidden):
                buf.append(" ")
            elif sym in "\\{}" and not (skip or hidden):
                buf.append(sym)
            continue
        if hexch is not None:
            if not (skip or hidden):
                buf.append(bytes([int(hexch, 16)]).decode("cp1252", errors="replace"))
            continue
        if word is not None:
            w = word.lower()
            if w in ("fonttbl", "colortbl", "stylesheet", "info", "pict", "header", "footer", "listtable", "listoverridetable"):
                skip = True
            elif w == "v":
                hidden = num != "0"
            elif w == "pard":
                style = 0
            elif w == "s" and num is not None:
                style = int(num)
            elif w in ("par", "line"):
                if w == "line":
                    buf.append(" ")
                    continue
                t = re.sub(r"\s+", " ", "".join(hid if style == 15 else buf)).strip()
                if t:
                    out.append((style, t))
                buf = []; hid = []
            elif w == "tab" and not (skip or hidden):
                buf.append(" ")
            continue
        if text is not None and not skip:
            (hid if hidden else buf).append(text)
    return out


_SEC = re.compile(r"^(\d+[A-Z]?-\d+[A-Z]?-\d+(?:\.\d+)?)\.\s+(.*)$")
SECTION_STYLE = 14
# Paragraph styles that hold statute text (s59 numbered text, s0 Normal, s16-25 subsection levels, s46 blockquote, s47 center, s50 form).
TEXT_STYLES = {0, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 46, 47, 50, 51, 59, 60, 61, 62, 63}


def parse_title(rtf: str, *, chapters: set[str] | None, release: str, url: str) -> list[Provision]:
    paras = rtf_paragraphs(rtf)
    out: list[Provision] = []
    cur: dict | None = None
    in_text = False

    def flush():
        if cur and cur["lines"]:
            text = "\n".join(cur["lines"])
            status = "repealed" if re.match(r"^(Repealed|Reserved)\b", text) or re.search(r"\b(Repealed|Reserved)\.?\s*$", cur["title"]) else "in_effect"
            out.append(Provision(citation=f"O.C.G.A. § {cur['num']}", title=cur["title"].rstrip("."), text=text, legal_status=status,
                                 release_point=release, source_url=url))

    for style, t in paras:
        if style == SECTION_STYLE:
            m = _SEC.match(t)
            if m:
                flush()
                num, title = m.group(1), m.group(2)
                ch = "-".join(num.split("-")[:2])
                cur = {"num": num, "title": title, "lines": []} if (not chapters or ch in chapters) else None
                in_text = False
                continue
        if cur is None:
            continue
        if style == 15:  # hidden section markers: "Text", "History", "Annotations"…
            in_text = t.strip().lower() == "text"
            continue
        if in_text and style in TEXT_STYLES:
            cur["lines"].append(t)
    flush()
    return out


def ga_statutes(body: bytes, *, fetch: Callable[[str], bytes] | None = None, options: dict | None = None, **_) -> list[Provision]:
    """body: the item's metadata JSON. options.titles: ["16", "40", ...]; options.chapters: optional {"40": ["5", "6"]}."""
    if fetch is None:
        raise AdapterError("ga_statutes needs fetch")
    options = options or {}
    release, release_date = newest_release(json.loads(body.decode("utf-8")))
    out: list[Provision] = []
    for t in options.get("titles", []):
        url = f"{GA_DL}{release}/gov.ga.ocga.title.{t}.rtf"
        chs = options.get("chapters", {}).get(str(t))
        chapters = {f"{t}-{c}" for c in chs} if chs else None
        out.extend(parse_title(fetch(url).decode("cp1252", errors="replace"), chapters=chapters,
                               release=f"OCGA {release.split('.')[0].replace('release', 'release ')} ({release_date})", url=url))
    if not out:
        raise AdapterError("No Georgia sections parsed")
    return out
