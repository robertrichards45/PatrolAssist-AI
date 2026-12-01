"""Give a freshly downloaded law pack the right version numbers, compared with the last published one.

build_lawpack.py downloads the current official text and labels every section version 1. The phone
keeps every version it has seen and treats a higher version number as a change, so before a pack is
published each section is compared with the previous pack:

  * same title, text, status and effective date  -> same version number (re-verified today)
  * anything different                           -> previous version + 1 (shows on the phone's Changes tab)
  * new section                                  -> version 1
  * section no longer in the official code       -> previous version + 1, status "repealed", previous text kept

Safety: an official site that is down or changed its layout can make a download come back short. If the
new pack has fewer than 90% of the previous sections, or drops more than 5% of them, nothing is published
for that pack (exit code 2) and the phones keep the previous one.

Usage: python -m scripts.version_lawpack --new new.lawpack --prev prev.lawpack --out out.lawpack --report report.json
       (--prev may be missing; then this is the first publication and every section starts at version 1.)
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

FIELDS = ("title", "official_text", "legal_status", "effective_date")
MIN_KEEP = 0.90      # new pack must have at least this share of the previous sections
MAX_REMOVED = 0.05   # and may drop at most this share of them


class SuspiciousPack(Exception):
    pass


def key(v: dict) -> tuple[str, str]:
    return (v["jurisdiction"], v["citation"])


def assign_versions(new: dict, prev: dict | None) -> tuple[dict, dict]:
    """Returns (pack to publish, report). Raises SuspiciousPack if the download looks incomplete."""
    built = new["built_at"]
    prev_by_key = {key(v): v for v in (prev or {}).get("versions", [])}
    seen: set[tuple[str, str]] = set()
    out, added, changed = [], [], []
    for v in new["versions"]:
        k = key(v)
        if k in seen:  # the same section listed twice in a source: keep the first
            continue
        seen.add(k)
        p = prev_by_key.get(k)
        if p is None:
            out.append({**v, "version": 1})
            if prev is not None:
                added.append(v["citation"])
        elif all(p.get(f) == v.get(f) for f in FIELDS):
            out.append({**v, "version": p["version"]})
        else:
            out.append({**v, "version": p["version"] + 1})
            changed.append(v["citation"])

    removed_keys = [k for k in prev_by_key if k not in seen and prev_by_key[k].get("legal_status") != "repealed"]
    already_repealed = [prev_by_key[k] for k in prev_by_key if k not in seen and prev_by_key[k].get("legal_status") == "repealed"]
    live_prev = len(prev_by_key) - len(already_repealed)
    if prev is not None and live_prev:
        if len(seen) < MIN_KEEP * live_prev:
            raise SuspiciousPack(f"only {len(seen)} sections, previous pack had {live_prev}")
        if len(removed_keys) > MAX_REMOVED * live_prev:
            raise SuspiciousPack(f"{len(removed_keys)} of {live_prev} sections disappeared")
    removed = []
    for k in removed_keys:
        p = prev_by_key[k]
        out.append({**p, "version": p["version"] + 1, "legal_status": "repealed", "verified_at": built,
                    "summary": f"No longer in the official code as of {built[:10]}. The last published text is shown."})
        removed.append(p["citation"])
    out.extend(already_repealed)  # keep them so a phone that never saw the repeal still gets it

    pack = {**new, "versions": out}
    report = {"pack": new.get("pack"), "built_at": built, "sections": len(seen),
              "added": added, "changed": changed, "removed": removed, "first_publication": prev is None}
    return pack, report


def main() -> None:  # pragma: no cover - CLI
    ap = argparse.ArgumentParser()
    ap.add_argument("--new", required=True)
    ap.add_argument("--prev")
    ap.add_argument("--out", required=True)
    ap.add_argument("--report", required=True)
    a = ap.parse_args()
    new = json.loads(Path(a.new).read_text(encoding="utf-8"))
    prev = json.loads(Path(a.prev).read_text(encoding="utf-8")) if a.prev and Path(a.prev).exists() and Path(a.prev).stat().st_size else None
    try:
        pack, report = assign_versions(new, prev)
    except SuspiciousPack as e:
        print(f"NOT PUBLISHED — {new.get('pack')}: {e}. Phones keep the previous pack.", file=sys.stderr)
        sys.exit(2)
    Path(a.out).write_text(json.dumps(pack, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    Path(a.report).write_text(json.dumps(report, indent=1), encoding="utf-8")
    print(f"{report['pack']}: {report['sections']} sections — {len(report['added'])} added, "
          f"{len(report['changed'])} changed, {len(report['removed'])} no longer in the code")


if __name__ == "__main__":
    main()
