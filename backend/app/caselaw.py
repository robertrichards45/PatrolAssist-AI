"""Court decisions from CourtListener (Free Law Project), searched by topic and limited to the courts whose
decisions bind or guide the officer's jurisdictions: the U.S. Supreme Court, the state's appellate courts and the
federal circuit that covers the state.

Results carry the court's own case name, citation, date and a link to the full opinion. PatrolAssist adds no
holding or summary here; the assistant may only cite a case that one of these results returned.

Needs a free CourtListener API token in PATROLASSIST_COURTLISTENER_TOKEN. Without it, search() reports
configured=False and the phone uses its built-in Supreme Court cards.
"""
from __future__ import annotations

import html
import os
import re
import time
from typing import Callable

API = "https://www.courtlistener.com/api/rest/v4/search/"
SITE = "https://www.courtlistener.com"

# CourtListener court ids: state high and intermediate appellate courts, plus the federal circuit covering the state.
COURTS: dict[str, list[str]] = {
    "US-AZ": ["ariz", "arizctapp", "ca9"],
    "US-CO": ["colo", "coloctapp", "ca10"],
    "US-FL": ["fla", "fladistctapp", "ca11"],
    "US-GA": ["ga", "gactapp", "ca11"],
    "US-MI": ["mich", "michctapp", "ca6"],
    "US-MN": ["minn", "minnctapp", "ca8"],
    "US-MO": ["mo", "moctapp", "ca8"],
    "US-NC": ["nc", "ncctapp", "ca4"],
    "US-OH": ["ohio", "ohioctapp", "ca6"],
    "US-PA": ["pa", "pasuperct", "pacommwct", "ca3"],
    "US-TX": ["tex", "texcrimapp", "texapp", "ca5"],
    "US-VA": ["va", "vactapp", "ca4"],
    "US-WA": ["wash", "washctapp", "ca9"],
    "US-WI": ["wis", "wisctapp", "ca7"],
    "US-MIL": ["armfor"],
}

_cache: dict[tuple, tuple[float, list[dict]]] = {}
CACHE_S = 24 * 3600


def token() -> str:
    return os.environ.get("PATROLASSIST_COURTLISTENER_TOKEN", "").strip()


def courts_for(jurisdictions: list[str]) -> list[str]:
    out = ["scotus"]
    for j in jurisdictions:
        for c in COURTS.get(j, []):
            if c not in out:
                out.append(c)
    return out


def _clean(snippet: str) -> str:
    t = html.unescape(re.sub(r"<[^>]+>", "", snippet or ""))
    t = re.sub(r"\s+", " ", t).strip()
    return t[:600]


def _row(r: dict) -> dict | None:
    name = (r.get("caseName") or "").strip()
    if not name:
        return None
    cites = [c for c in (r.get("citation") or []) if c]
    ops = r.get("opinions") or []
    return {
        "case": f"{name}, {cites[0]}" if cites else name,
        "case_name": name,
        "citation": cites[0] if cites else "",
        "court": r.get("court") or r.get("court_id") or "",
        "court_id": r.get("court_id") or "",
        "date": (r.get("dateFiled") or "")[:10],
        "url": SITE + r["absolute_url"] if r.get("absolute_url") else "",
        "excerpt": _clean(ops[0].get("snippet", "")) if ops else "",
    }


def search(query: str, jurisdictions: list[str], http: Callable | None = None, limit: int = 6) -> dict:
    """Search published opinions. Returns {configured, results, source}."""
    tok = token()
    if not tok:
        return {"configured": False, "results": []}
    q = query.strip()[:300]
    key = (q.lower(), tuple(sorted(jurisdictions)))
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < CACHE_S:
        return {"configured": True, "results": hit[1], "source": "CourtListener"}
    if http is None:
        import httpx
        http = httpx.get
    headers = {"Authorization": f"Token {tok}"}
    rows: list[dict] = []
    # The full court list first; if CourtListener rejects it, fall back to the Supreme Court alone.
    for courts in (courts_for(jurisdictions), ["scotus"]):
        r = http(API, params={"q": q, "type": "o", "court": " ".join(courts), "order_by": "score desc", "highlight": "on"}, headers=headers, timeout=20)
        if r.status_code == 400:
            continue
        r.raise_for_status()
        rows = [x for x in (_row(d) for d in r.json().get("results", [])) if x][:limit]
        break
    if len(_cache) > 500:
        _cache.clear()
    _cache[key] = (time.time(), rows)
    return {"configured": True, "results": rows, "source": "CourtListener"}
