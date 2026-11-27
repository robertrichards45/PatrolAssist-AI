"""Provider-independent AI gateway. Keys live only in server env vars.

Supported: Anthropic (PATROLASSIST_ANTHROPIC_API_KEY) and OpenAI (PATROLASSIST_OPENAI_API_KEY).
Every report draft passes a fabrication check against the officer's own facts, and
assistant answers about law are grounded in verified records with citations.
"""
from __future__ import annotations

import os
import re
from typing import Callable

REPORT_SYSTEM = """You edit police report narratives for clarity, grammar and professional tone.
STRICT RULES:
- Use ONLY facts in the officer's FACTS. Never add or infer people, names, times, dates, places, numbers, plates, evidence, statements, observations, motives, legal justifications, probable cause or conclusions.
- Keep every attribution exactly (who saw, who said, which document). Keep estimates labeled as estimates and unknowns as unknown.
- Keep chronological order. Keep the officer's person ({person} person).
- Use this agency wording: officer = "{officer}", report = "{report}", supervisor = "{supervisor}".
- If information is missing, do NOT fill it in; leave it out.
Return only the narrative text."""

ASSISTANT_SYSTEM = """You are PatrolAssist, a reference and productivity assistant for a {agency} officer.
- For legal questions, answer ONLY from the VERIFIED SOURCES below. Cite each source you use by its citation. If they don't answer the question, say the verified library doesn't cover it and suggest checking the official source or agency legal counsel. Never invent a law, citation, charge, case or enforcement authority.
- State that state law or agency policy may differ when relevant. You don't make enforcement decisions, risk assessments about individuals, or replace a supervisor, dispatcher or legal counsel.
- Be concise and practical.
VERIFIED SOURCES:
{sources}"""


class AIUnavailable(RuntimeError):
    pass


Provider = Callable[[str, list[dict]], str]


def _anthropic(system: str, messages: list[dict]) -> str:  # pragma: no cover - network
    import httpx
    key = os.environ["PATROLASSIST_ANTHROPIC_API_KEY"]
    r = httpx.post("https://api.anthropic.com/v1/messages", timeout=60, headers={"x-api-key": key, "anthropic-version": "2023-06-01"},
                   json={"model": os.environ.get("PATROLASSIST_ANTHROPIC_MODEL", "claude-sonnet-5-5"), "max_tokens": 1500, "system": system, "messages": messages})
    r.raise_for_status()
    return "".join(b.get("text", "") for b in r.json().get("content", []))


def _openai(system: str, messages: list[dict]) -> str:  # pragma: no cover - network
    import httpx
    key = os.environ["PATROLASSIST_OPENAI_API_KEY"]
    r = httpx.post("https://api.openai.com/v1/chat/completions", timeout=60, headers={"Authorization": f"Bearer {key}"},
                   json={"model": os.environ.get("PATROLASSIST_OPENAI_MODEL", "gpt-4o-mini"), "messages": [{"role": "system", "content": system}, *messages]})
    r.raise_for_status()
    return r.json()["choices"][0]["message"]["content"]


def get_provider() -> Provider:
    if os.environ.get("PATROLASSIST_ANTHROPIC_API_KEY"):
        return _anthropic
    if os.environ.get("PATROLASSIST_OPENAI_API_KEY"):
        return _openai
    raise AIUnavailable("AI is not configured on this server")


# ---------- Fabrication guard (mirrors mobile/src/core/fabrication.ts) ----------
STOP = {"I", "On", "At", "The", "A", "An", "He", "She", "They", "It", "We", "His", "Her", "Their", "Persons", "Disposition", "According",
        "Officer", "Deputy", "Trooper", "Agent", "Sergeant", "Approximately", "January", "February", "March", "April", "May", "June", "July",
        "August", "September", "October", "November", "December", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
        "AM", "PM", "This", "That", "After", "Before", "When", "While", "Upon", "During", "Then", "There", "Unknown", "Military", "Police", "Report"}


def _n(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


def unsupported_tokens(draft: str, source: str) -> list[dict]:
    src_n = _n(source)
    src_digits = {str(int(d)) for d in re.findall(r"\d+", source)}
    out, seen = [], set()

    def push(tok: str, kind: str):
        if (kind, tok) not in seen:
            seen.add((kind, tok))
            out.append({"token": tok, "kind": kind})

    for m in re.finditer(r"\b[A-Z0-9]*\d[A-Z0-9]*[A-Z][A-Z0-9]*\b|\b[A-Z]+\d[A-Z0-9]*\b", draft):
        if _n(m.group()) not in src_n:
            push(m.group(), "identifier")
    for m in re.finditer(r"\b\d+(\.\d+)?\b", draft):
        tok = m.group()
        if str(int(float(tok))) not in src_digits and tok.replace(".", "") not in src_n:
            push(tok, "number")
    for m in re.finditer(r"\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b", draft):
        for part in m.group().split():
            if part not in STOP and _n(part) not in src_n:
                push(part, "name")
    return out


def improve_report(facts: str, draft: str, person: str, terms: dict, provider: Provider | None = None) -> dict:
    provider = provider or get_provider()
    system = REPORT_SYSTEM.format(person=person, officer=terms.get("officer", "Officer"), report=terms.get("report", "Incident Report"), supervisor=terms.get("supervisor", "Supervisor"))
    text = provider(system, [{"role": "user", "content": f"FACTS:\n{facts}\n\nCURRENT NARRATIVE:\n{draft}"}]).strip()
    return {"text": text, "unsupported": unsupported_tokens(text, facts + "\n" + draft)}


def answer(messages: list[dict], sources: list[dict], agency: str, provider: Provider | None = None) -> dict:
    provider = provider or get_provider()
    src_text = "\n\n".join(f"[{s['citation']}] ({s['jurisdiction']}, effective {s['effective_date'] or 'n/a'}, verified {s['verified_at'] or 'n/a'})\n{s['text'][:4000]}" for s in sources) or "(none matched)"
    text = provider(ASSISTANT_SYSTEM.format(agency=agency or "law enforcement", sources=src_text), messages).strip()
    cited = [s for s in sources if s["citation"] in text]
    return {"text": text, "citations": [{"citation": s["citation"], "jurisdiction": s["jurisdiction"], "url": s["url"], "verified_at": s["verified_at"]} for s in cited]}
