"""Build the offline law packs that ship inside the app.

Downloads the CURRENT official text from each publisher using the same adapters as the
server's monitors (app/data/monitors.json), one pack per "pack" id:
  us-code -> Office of the Law Revision Counsel (Title 18, Controlled Substances Act, UCMJ)
  tx      -> Texas Legislative Council (Penal Code, Code of Criminal Procedure, traffic, ...)
  fl      -> The Florida Senate (Title XLVI crimes, criminal procedure, traffic, alcohol, DV)
  nc      -> NC General Assembly (Chs. 14, 15A, 20, 90 Art. 5, 18B, 50B, 19A)
  az      -> Arizona Legislature (Title 13, Title 28 chs. 3-4, Title 4 §§ 241-251)
  mn      -> Minnesota Revisor (609, 152, 624, 629, 518B, 169A, 169, 171, 340A)
  wi      -> Wisconsin LRB (Criminal Code chs. 939-948, drugs, arrest, licenses, rules of the road, alcohol, injunctions)
  mo      -> Missouri Revisor (criminal chs. 565-579, protection orders, arrest, licenses, traffic, liquor minors)
  pa      -> Pennsylvania LRB (Title 18, Title 75 patrol chapters, PFA, police jurisdiction)
  co      -> Colorado OLLS (Title 18, Title 42 arts. 2 and 4, Title 16 art. 3, 44-3-901)
  mi      -> Michigan Legislature (Penal Code, Vehicle Code patrol parts, arrest, controlled substances, liquor, PPOs)
  oh      -> Ohio LSC (Title 29 + traffic, licensing, liquor chapters)
  wa      -> Washington Legislature (Title 9A + patrol chapters)
  va      -> Virginia General Assembly (Titles 18.2, 19.2, 46.2 selected chapters, 4.1 ch. 3)

Only official text is included — no summaries, no AI. The phone shows it as the
"built-in law pack" and replaces/extends it with server updates once a server exists.

Usage: python -m scripts.build_lawpack --pack us-code --out ../mobile/assets/law/us-code.lawpack
       python -m scripts.build_lawpack --pack tx --out ../mobile/assets/law/tx.lawpack
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.adapters import parse  # noqa: E402

UA = "PatrolAssistAI-lawpack/1.0 (+official-source download at build time)"


def http_fetch(url: str) -> bytes:  # pragma: no cover - network
    """Polite fetch: one request at a time with a short pause; retries with growing waits for flaky connections.
    A publisher that rate-limits (HTTP 429/503, e.g. flsenate.gov) is waited out — Retry-After if it says, else up to minutes."""
    import urllib.error
    pause = float(os.environ.get("LAWPACK_PAUSE", "0.4"))
    for attempt in range(8):
        try:
            time.sleep(pause)
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=180) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if attempt == 7 or e.code not in (429, 500, 502, 503, 504):
                raise
            ra = e.headers.get("Retry-After", "") if e.headers else ""
            wait = int(ra) if ra.isdigit() else 30 * (attempt + 1)
            pause = max(pause, 2.0)  # slow down for the rest of the run
            print(f"{e.code} from {url.split('/')[2]}; waiting {min(wait, 300)}s", file=sys.stderr)
            time.sleep(min(wait, 300))
        except Exception:  # noqa: BLE001
            if attempt == 7:
                raise
            time.sleep(5 * (attempt + 1))
    raise RuntimeError("unreachable")


PUBLISHERS = {
    "us-code": ("Office of the Law Revision Counsel, U.S. House of Representatives",
                "Official U.S. Code text from uscode.house.gov at the release point shown. Reference only."),
    "tx": ("Texas Legislative Council",
           "Official Texas statutes from statutes.capitol.texas.gov, as published on the date shown. Reference only."),
    "fl": ("The Florida Legislature (Florida Senate)",
           "Florida Statutes from flsenate.gov, edition shown. Only the printed Florida Statutes are official. Reference only."),
    "va": ("Virginia General Assembly (Division of Legislative Automated Systems)",
           "Code of Virginia from law.lis.virginia.gov, retrieved on the date shown. Statute text only; annotations are the publisher's. Reference only."),
    "az": ("Arizona State Legislature (Legislative Council)",
           "Arizona Revised Statutes from azleg.gov, as updated on the date shown. Reference only."),
    "wa": ("Washington State Legislature (Office of the Code Reviser)",
           "Revised Code of Washington from app.leg.wa.gov, retrieved on the date shown. Reference only."),
    "mn": ("Minnesota Office of the Revisor of Statutes",
           "Minnesota Statutes from revisor.mn.gov, current edition. Reference only."),
    "wi": ("Wisconsin Legislative Reference Bureau",
           "Wisconsin Statutes from docs.legis.wisconsin.gov, without the court annotations. Reference only."),
    "mo": ("Missouri Revisor of Statutes",
           "Revised Statutes of Missouri from revisor.mo.gov, the version of each section in effect on the build date. Reference only."),
    "pa": ("Pennsylvania Legislative Reference Bureau",
           "Pennsylvania Consolidated Statutes from palegis.us, with effective dates from each section's history. Reference only."),
    "co": ("Colorado Office of Legislative Legal Services",
           "Colorado Revised Statutes from the OLLS yearly title printouts (uncertified), with effective dates from each section's history. Annotations are not included. Reference only."),
    "mi": ("Michigan Legislature",
           "Michigan Compiled Laws from legislature.mi.gov, with each section's latest effective date from its history line. Reference only."),
    "oh": ("Ohio Legislative Service Commission",
           "Ohio Revised Code from codes.ohio.gov, with each section's effective date. Authenticated PDFs are on codes.ohio.gov. Reference only."),
    "ga": ("Georgia Code Revision Commission (via Public.Resource.Org)",
           "Official Code of Georgia statute text from the State's release files, republished by Public.Resource.Org. The release date is shown on every section; Georgia's newest bulk release is from November 2022, so recent amendments may be missing. Check the official code before charging. Reference only."),
    "ca": ("California Legislative Counsel",
           "California codes from the Legislative Counsel's bulk database (downloads.leginfo.legislature.ca.gov), the version of each section in effect on the build date. California sections have no official headings; each title is the heading of its chapter or article. Reference only."),
    "nc": ("North Carolina General Assembly",
           "North Carolina General Statutes from ncleg.gov, current through the session law shown. The website copy is not the official printed set. Reference only."),
}


def build(fetch=http_fetch, monitors_path: Path | None = None, pack: str = "us-code") -> dict:
    monitors_path = monitors_path or Path(__file__).resolve().parents[1] / "app" / "data" / "monitors.json"
    jobs = [j for j in json.loads(monitors_path.read_text(encoding="utf-8")) if j.get("pack", "us-code") == pack]
    if not jobs:
        raise SystemExit(f"No monitors for pack '{pack}'")
    built = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    page_cache: dict[str, bytes] = {}
    cached = lambda u: page_cache.setdefault(u, fetch(u))
    versions, sources = [], []
    for job in jobs:
        provisions = parse(job["adapter"], cached(job["url"]), fetch=cached, options=job.get("options", {}), page_url=job["url"])
        if not provisions:
            raise SystemExit(f"No sections for {job['title_hint']}")
        sources.append({"jurisdiction": job["jurisdiction"], "title": job["title_hint"], "sections": len(provisions),
                        "release_point": provisions[0].release_point})
        for p in provisions:
            versions.append({
                "citation": p.citation, "jurisdiction": job["jurisdiction"], "title": p.title, "version": 1,
                "official_text": p.text, "legal_status": p.legal_status, "effective_date": p.effective_date.isoformat() if p.effective_date else None,
                "official_source_url": p.source_url, "verified_at": built, "summary": None,
            })
    publisher, note = PUBLISHERS.get(pack, ("", "Official text. Reference only."))
    return {"format": 1, "pack": pack, "built_at": built, "publisher": publisher, "note": note,
            "sources": sources, "versions": versions}


def main() -> None:  # pragma: no cover - CLI
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--pack", default="us-code", choices=sorted(PUBLISHERS))
    args = ap.parse_args()
    pack = build(pack=args.pack)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(pack, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for s in pack["sources"]:
        print(f"{s['jurisdiction']}: {s['title']} — {s['sections']} sections (release {s['release_point']})")
    print(f"Wrote {out} — {len(pack['versions'])} sections, {out.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
