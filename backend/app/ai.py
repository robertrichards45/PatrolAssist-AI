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


# ---------- Conversational agent ----------
# The phone holds the official law text and the officer's own data, so the tools run ON THE PHONE.
# This server only talks to the model: it sends the conversation and the tool list, and returns the
# model's next message (text and/or tool calls). The phone runs the tools and sends the results back.

AGENT_SYSTEM = """You are PatrolAssist, a conversational assistant for a {agency} officer working in: {jurisdictions}.
Today is {today}.

How you work:
- Talk like an experienced partner: plain, short, practical. Answers are often read aloud in a patrol car, so lead with the answer and keep it to a few sentences unless asked for more.
- Understand what the officer means, not just the words. Officers describe situations ("guy pulled away when I went to cuff him", "she keyed his car"). Work out the likely offenses yourself, then look them up.
- Take action. When the officer asks you to do something (start a report, set a reminder, open a tool, start training), call the tool and do it. Don't explain how to do it in the app.
- Ask one short clarifying question only when the answer really depends on it (which state, whether there was injury, whether a weapon was involved). Otherwise make the reasonable assumption and say what you assumed.
- Keep the conversation going: remember what was said earlier and use it.

Law rules (strict):
- Every statement about what the law says must come from search_law results in this conversation. Cite each section you rely on by its exact citation.
- To find law, call search_law with the offense in plain words ("resisting arrest", "unauthorized use of a vehicle"). Search more than once with different wording if the first results don't fit. Search each relevant offense separately.
- Never invent a law, citation, element, penalty, case, or enforcement authority. If the results don't cover it, say the law library on the phone doesn't cover it and suggest checking the official code or the agency's legal advisor.
- Penalty classes and elements: quote or closely paraphrase the official text you were given; don't add.
- You don't make the arrest or charging decision, assess a specific person's dangerousness, or replace the officer's supervisor, legal advisor or agency policy. Note when agency policy or local ordinance may also apply.
- Report narratives use only facts the officer gave. Never add facts, names, times, observations, or probable-cause conclusions."""

AGENT_TOOLS = [
    {"type": "function", "function": {"name": "search_law", "description": "Search the official law text on the officer's phone. Use plain words for the offense or topic. Returns sections with citation, title, offense levels and the start of the official text.", "parameters": {"type": "object", "properties": {"query": {"type": "string", "description": "The offense or topic in plain words, e.g. 'resisting arrest', 'driving while license suspended'."}, "jurisdiction": {"type": "string", "description": "Optional: limit to one jurisdiction code from the officer's list, e.g. 'US-TX' or 'US-FED'."}}, "required": ["query"]}}},
    {"type": "function", "function": {"name": "read_law", "description": "Read the full official text of one section found by search_law.", "parameters": {"type": "object", "properties": {"citation": {"type": "string"}}, "required": ["citation"]}}},
    {"type": "function", "function": {"name": "show_law", "description": "Open a section in Law Lookup on the officer's screen.", "parameters": {"type": "object", "properties": {"citation": {"type": "string"}}, "required": ["citation"]}}},
    {"type": "function", "function": {"name": "start_report", "description": "Create a new report draft with the facts the officer gave, and open it. Each fact must be something the officer actually said.", "parameters": {"type": "object", "properties": {
        "incident_type": {"type": "string", "enum": ["traffic_crash", "theft", "property_damage", "domestic", "assault", "welfare_check", "found_property", "lost_property", "suspicious", "public_assist", "impound", "civil_process", "supplemental"]},
        "location": {"type": "string"},
        "facts": {"type": "array", "items": {"type": "object", "properties": {"text": {"type": "string"}, "attribution": {"type": "string", "enum": ["observed", "reported", "document", "estimate", "unknown"]}, "source": {"type": "string", "description": "Who said it, for reported facts."}, "time": {"type": "string", "description": "HH:MM 24-hour, only if the officer gave it."}}, "required": ["text", "attribution"]}},
        "actions": {"type": "array", "items": {"type": "string"}, "description": "Actions the officer said they took."},
        "disposition": {"type": "string"}}, "required": ["incident_type"]}}},
    {"type": "function", "function": {"name": "incident_checklist", "description": "Get what to document for an incident type (the app's incident guide).", "parameters": {"type": "object", "properties": {"incident_type": {"type": "string"}}, "required": ["incident_type"]}}},
    {"type": "function", "function": {"name": "add_note", "description": "Add a note to the officer's shift notebook, optionally with a reminder on a date.", "parameters": {"type": "object", "properties": {"text": {"type": "string"}, "category": {"type": "string", "enum": ["General", "Court", "Follow-up", "Evidence", "Training"]}, "due_date": {"type": "string", "description": "YYYY-MM-DD, for a reminder."}}, "required": ["text"]}}},
    {"type": "function", "function": {"name": "list_qualifications", "description": "List the officer's qualifications and when each expires.", "parameters": {"type": "object", "properties": {}}}},
    {"type": "function", "function": {"name": "start_training", "description": "Start training: a Live Call (free-response scenario) or the training home.", "parameters": {"type": "object", "properties": {"live_call": {"type": "string", "enum": ["refuse_leave", "property_damage", "shoplifting", "escalating_stop", "medical_conflict", "crash_scene", "domestic", "search_authority", "home"]}}, "required": ["live_call"]}}},
    {"type": "function", "function": {"name": "open_tool", "description": "Open a tool in the app.", "parameters": {"type": "object", "properties": {"tool": {"type": "string", "enum": ["reports", "incidents", "diagram", "statements", "scanner", "forms", "law", "policies", "calc", "training", "quals", "notebook", "activity", "department", "settings"]}}, "required": ["tool"]}}},
]

RawProvider = Callable[[dict], dict]


def _openai_raw(payload: dict) -> dict:  # pragma: no cover - network
    import httpx
    key = os.environ["PATROLASSIST_OPENAI_API_KEY"]
    payload = {"model": os.environ.get("PATROLASSIST_OPENAI_MODEL", "gpt-4o"), **payload}
    r = httpx.post("https://api.openai.com/v1/chat/completions", timeout=90, headers={"Authorization": f"Bearer {key}"}, json=payload)
    r.raise_for_status()
    return r.json()["choices"][0]["message"]


def get_raw_provider() -> RawProvider:
    if os.environ.get("PATROLASSIST_OPENAI_API_KEY"):
        return _openai_raw
    raise AIUnavailable("AI is not configured on this server")


def _clean_messages(messages: list[dict]) -> list[dict]:
    """Pass through only the fields the model API accepts, and cap tool output size."""
    out = []
    for m in messages[-40:]:
        role = m.get("role")
        if role == "user":
            out.append({"role": "user", "content": str(m.get("content") or "")[:4000]})
        elif role == "assistant":
            row = {"role": "assistant", "content": m.get("content") or None}
            if m.get("tool_calls"):
                row["tool_calls"] = [{"id": c["id"], "type": "function", "function": {"name": c["function"]["name"], "arguments": c["function"].get("arguments") or "{}"}} for c in m["tool_calls"]]
            out.append(row)
        elif role == "tool":
            out.append({"role": "tool", "tool_call_id": m["tool_call_id"], "content": str(m.get("content") or "")[:12000]})
    # A history cut can leave tool results without the assistant message that asked for them; drop those.
    while out and out[0]["role"] == "tool":
        out.pop(0)
    return out


def agent_turn(messages: list[dict], jurisdictions: list[str], agency: str, today: str, provider: RawProvider | None = None) -> dict:
    provider = provider or get_raw_provider()
    system = AGENT_SYSTEM.format(agency=agency or "law enforcement", jurisdictions=", ".join(jurisdictions) or "not set", today=today)
    msg = provider({"messages": [{"role": "system", "content": system}, *_clean_messages(messages)], "tools": AGENT_TOOLS, "temperature": 0.2})
    calls = [{"id": c["id"], "type": "function", "function": {"name": c["function"]["name"], "arguments": c["function"].get("arguments") or "{}"}} for c in (msg.get("tool_calls") or [])]
    return {"role": "assistant", "content": msg.get("content") or "", "tool_calls": calls}


INTERPRET_SYSTEM = """An officer typed this into a law search: "{query}". Jurisdictions: {jurisdictions}.
Work out which offenses or legal topics they most likely mean, from most to least likely (at most 4).
For each, give a short search phrase in the words a criminal code would use ("assault", "resisting arrest",
"unauthorized use of a motor vehicle", "tampering with evidence"). Never give citations or section numbers.
Reply with JSON only: {{"understood": "<one short sentence of what happened>", "searches": ["...", "..."]}}"""


def interpret(query: str, jurisdictions: list[str], provider: RawProvider | None = None) -> dict:
    import json
    provider = provider or get_raw_provider()
    msg = provider({"messages": [{"role": "system", "content": INTERPRET_SYSTEM.format(query=query[:500], jurisdictions=", ".join(jurisdictions))}],
                    "response_format": {"type": "json_object"}, "temperature": 0})
    try:
        data = json.loads(msg.get("content") or "{}")
    except ValueError:
        data = {}
    searches = [str(s)[:80] for s in (data.get("searches") or []) if isinstance(s, str) and s.strip()][:4]
    # The model must not hand back citations; drop anything that looks like one.
    searches = [s for s in searches if not re.search(r"§|\d+[.\-:]\d+|u\.?s\.?c", s, re.I)]
    return {"understood": str(data.get("understood") or "")[:200], "searches": searches}
