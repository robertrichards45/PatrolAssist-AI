"""Write manifest.json for the published law packs (the file phones check for updates).

Usage: python -m scripts.law_manifest --dir published/ --reports reports/ --out published/manifest.json
Each pack entry: built_at, sections (count of current sections), bytes, and what changed in the last run.
The phone downloads a pack only when its built_at differs from the one it has, then checks that the
downloaded pack's built_at and section count match the manifest before using it.
"""
from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path


def build_manifest(pack_dir: Path, report_dir: Path | None) -> dict:
    packs = {}
    for f in sorted(pack_dir.glob("*.lawpack")):
        data = json.loads(f.read_text(encoding="utf-8"))
        rep_file = report_dir / f"{f.stem}.json" if report_dir else None
        rep = json.loads(rep_file.read_text(encoding="utf-8")) if rep_file and rep_file.exists() else None
        packs[f.stem] = {
            "built_at": data["built_at"], "versions": len(data["versions"]), "bytes": f.stat().st_size,
            "publisher": data.get("publisher", ""), "path": f"packs/{f.name}",
            "last_run": {"changed": len(rep["changed"]), "added": len(rep["added"]), "missing": len(rep.get("missing", []))} if rep else None,
        }
    return {"format": 1, "updated": datetime.now(timezone.utc).replace(microsecond=0).isoformat(), "packs": packs}


def main() -> None:  # pragma: no cover - CLI
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", required=True)
    ap.add_argument("--reports")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    m = build_manifest(Path(a.dir), Path(a.reports) if a.reports else None)
    Path(a.out).write_text(json.dumps(m, indent=1), encoding="utf-8")
    for k, p in m["packs"].items():
        print(k, p["built_at"], p["versions"], "sections", p["last_run"])


if __name__ == "__main__":
    main()
