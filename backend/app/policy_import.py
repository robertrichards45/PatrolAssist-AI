"""Turn a department's policy manual (PDF, Word or plain text) into separate policies for review.

Nothing is published here: the supervisor sees the drafts on the phone, fixes or unticks them, and publishes.
The text is the department's own words; nothing is rewritten or summarized.
"""
from __future__ import annotations

import io
import re

MAX_BYTES = 15 * 1024 * 1024
MAX_POLICIES = 400

# "Policy 300 Use of Force", "General Order 4.02 – Pursuits", "SOP #12: Body Cameras", "Chapter 7 Arrests"
LABELED = re.compile(r"^\s*(?:policy|general\s+order|g\.\s?o\.|directive|sop|standard\s+operating\s+procedure|procedure|chapter|section)\s*(?:no\.?|number|#)?\s*([0-9][0-9A-Za-z.\-]*)\s*[:.\-\u2013\u2014]?\s+(.{3,120})$", re.I)
# Lexipol-style "300 Use of Force" or "300 USE OF FORCE": a 3-4 digit number, no decimal, then a title.
NUMBERED = re.compile(r"^\s*(\d{3,4})\s+([A-Z][A-Za-z0-9 ,&/'()\-]{3,100})$")


class ImportError_(ValueError):
    pass


def extract_text(filename: str, data: bytes) -> str:
    if len(data) > MAX_BYTES:
        raise ImportError_("The file is larger than 15 MB. Split the manual into smaller files.")
    name = filename.lower()
    if name.endswith(".pdf") or data[:5] == b"%PDF-":
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(data))
        text = "\n".join((p.extract_text() or "") for p in reader.pages)
        if len(text.strip()) < 40:
            raise ImportError_("No text found in this PDF. It may be a scan; export it with text (OCR) and try again.")
        return text
    if name.endswith(".docx") or data[:2] == b"PK":
        import docx
        d = docx.Document(io.BytesIO(data))
        return "\n".join(p.text for p in d.paragraphs)
    if name.endswith((".txt", ".md")):
        return data.decode("utf-8", errors="replace")
    raise ImportError_("Use a PDF, Word (.docx) or text file.")


def split_policies(text: str, fallback_title: str = "Imported policy") -> list[dict]:
    """Split at policy headings. Decimal subsections (300.1 Purpose) stay inside their policy."""
    lines = [ln.rstrip() for ln in text.replace("\r", "").split("\n")]
    heads: list[tuple[int, str, str]] = []
    for i, ln in enumerate(lines):
        if re.search(r"\.{4,}\s*\d+\s*$", ln):  # a table-of-contents line ("Use of Force ...... 12")
            continue
        m = LABELED.match(ln) or NUMBERED.match(ln)
        if m:
            heads.append((i, m.group(1).rstrip(".-"), re.sub(r"\s+", " ", m.group(2)).strip(" .:-")))
    # Keep the last occurrence of each number: a table of contents often lists every policy first.
    last = {}
    for h in heads:
        last[h[1]] = h
    heads = sorted(last.values())
    out = []
    for k, (i, number, title) in enumerate(heads):
        end = heads[k + 1][0] if k + 1 < len(heads) else len(lines)
        body = "\n".join(lines[i + 1:end]).strip()
        body = re.sub(r"\n{3,}", "\n\n", body)
        if len(body) < 20:
            continue
        out.append({"number": number, "title": title[:300].title() if title.isupper() else title[:300], "text": body[:200_000]})
    if not out:
        body = re.sub(r"\n{3,}", "\n\n", text).strip()
        if not body:
            raise ImportError_("The file has no text.")
        out = [{"number": "1", "title": fallback_title[:300], "text": body[:200_000]}]
    return out[:MAX_POLICIES]
