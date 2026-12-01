"""Give a freshly downloaded law pack the right version numbers, compared with the last published one.

build_lawpack.py downloads the current official text and labels every section version 1. The phone
keeps every version it has seen and treats a higher version number as a change, so before a pack is
published each section is compared with the previous pack:

  * same title, text, status and effective date  -> same version number (re-verified today)
  * anything different                           -> previous version + 1 (shows on the phone's Changes tab)
  * new section                                  -> version 1
  * section missing from this download           -> previous version carried over unchanged, listed as "missing"
    (a missing section is far more often a download or parsing problem than a repeal; real repeals arrive
    as the publisher's own "Repealed" text and status)
  * section whose title changed                  -> previous version kept, listed as "held" for review
    (statutes are almost never retitled; a new title usually means the page was parsed wrong)
Differences in spacing only (e.g. "565.033 ." vs "565.033.") are not changes.

Safety: an official site that is down or changed its layout can make a download come back short. If the
new pack has fewer than 90% of the previous sections, or drops more than 5% of them, nothing is published
for that pack (exit code 2) and the phones keep the previous one.

Usage: python -m scripts.version_lawpack --new new.lawpack --prev prev.lawpack --out out.lawpack --report report.json
       (--prev may be missing; then this is the first publication and every section starts at version 1.)
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

FIELDS = ("title", "official_text", "legal_status", "effective_date")
MIN_KEEP = 0.90      # new pack must have at least this share of the previous sections
MAX_REMOVED = 0.05   # and may drop at most this share of them


class SuspiciousPack(Exception):
    pass


def norm(x):
    if not isinstance(x, str):
        return x
    return re.sub(r"\s+([.,;:)])", r"\1", re.sub(r"\s+", " ", x)).strip()


def same(a: dict, b: dict) -> bool:
    return all(norm(a.get(f)) == norm(b.get(f)) for f in FIELDS)


def key(v: dict) -> tuple[str, str]:
    return (v["jurisdiction"], v["citation"])


def assign_versions(new: dict, prev: dict | None) -> tuple[dict, dict]:
    """Returns (pack to publish, report). Raises SuspiciousPack if the download looks incomplete."""
    built = new["built_at"]
    prev_by_key = {key(v): v for v in (prev or {}).get("versions", [])}
    seen: set[tuple[str, str]] = set()
    out, added, changed, held = [], [], [], []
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
        elif same(p, v):
            out.append({**v, "version": p["version"]})
        elif norm(p.get("title")) != norm(v.get("title")) and p.get("legal_status") == v.get("legal_status"):
            out.append(p)
            held.append(v["citation"])
        else:
            out.append({**v, "version": p["version"] + 1})
            changed.append(v["citation"])

    missing_keys = [k for k in prev_by_key if k not in seen]
    live_prev = sum(1 for k in prev_by_key if prev_by_key[k].get("legal_status") != "repealed")
    if prev is not None and live_prev:
        if len(seen) < MIN_KEEP * live_prev:
            raise SuspiciousPack(f"only {len(seen)} sections, previous pack had {live_prev}")
        missing_live = [k for k in missing_keys if prev_by_key[k].get("legal_status") != "repealed"]
        if len(missing_live) > MAX_REMOVED * live_prev:
            raise SuspiciousPack(f"{len(missing_live)} of {live_prev} sections disappeared")
    out.extend(prev_by_key[k] for k in missing_keys)  # carried over unchanged
    removed = [prev_by_key[k]["citation"] for k in missing_keys if prev_by_key[k].get("legal_status") != "repealed"]

    pack = {**new, "versions": out}
    report = {"pack": new.get("pack"), "built_at": built, "sections": len(seen),
              "added": added, "changed": changed, "removed": [], "missing": removed, "held": held, "first_publication": prev is None}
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
          f"{len(report['changed'])} changed, {len(report['missing'])} missing from this download (kept), "
          f"{len(report['held'])} retitled (held for review)")


if __name__ == "__main__":
    main()
