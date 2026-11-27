"""Build the offline law pack that ships inside the app.

Runs in the GitHub iPhone/Android builds: downloads the CURRENT official U.S. Code
release from the Office of the Law Revision Counsel (uscode.house.gov) using the same
adapter as the server's monitors, and writes official section text for the starter
monitors in app/data/monitors.json (Title 18, Controlled Substances Act, UCMJ).

Only official text is included — no summaries, no AI. The phone shows it as the
"built-in law pack" and replaces/extends it with server updates once a server exists.

Usage: python -m scripts.build_lawpack --out ../mobile/assets/law/us-code.lawpack
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.adapters import parse  # noqa: E402

UA = "PatrolAssistAI-lawpack/1.0 (+official-source download at build time)"


def http_fetch(url: str) -> bytes:  # pragma: no cover - network
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=180) as r:
        return r.read()


def build(fetch=http_fetch, monitors_path: Path | None = None) -> dict:
    monitors_path = monitors_path or Path(__file__).resolve().parents[1] / "app" / "data" / "monitors.json"
    jobs = [j for j in json.loads(monitors_path.read_text(encoding="utf-8")) if j["adapter"] == "uscode_release"]
    built = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    page_cache: dict[str, bytes] = {}
    cached = lambda u: page_cache.setdefault(u, fetch(u))
    versions, sources = [], []
    for job in jobs:
        provisions = parse("uscode_release", cached(job["url"]), fetch=cached, options=job.get("options", {}), page_url=job["url"])
        if not provisions:
            raise SystemExit(f"No sections for {job['title_hint']}")
        sources.append({"jurisdiction": job["jurisdiction"], "title": job["title_hint"], "sections": len(provisions),
                        "release_point": provisions[0].release_point})
        for p in provisions:
            versions.append({
                "citation": p.citation, "jurisdiction": job["jurisdiction"], "title": p.title, "version": 1,
                "official_text": p.text, "legal_status": p.legal_status, "effective_date": None,
                "official_source_url": p.source_url, "verified_at": built, "summary": None,
            })
    return {"format": 1, "built_at": built, "publisher": "Office of the Law Revision Counsel, U.S. House of Representatives",
            "note": "Official U.S. Code text from uscode.house.gov at the release point shown. Reference only.",
            "sources": sources, "versions": versions}


def main() -> None:  # pragma: no cover - CLI
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    pack = build()
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(pack, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for s in pack["sources"]:
        print(f"{s['jurisdiction']}: {s['title']} — {s['sections']} sections (release {s['release_point']})")
    print(f"Wrote {out} — {len(pack['versions'])} sections, {out.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
