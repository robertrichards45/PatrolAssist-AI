"""Build one or more monitor jobs and merge them into an existing law pack (no full re-download).
usage (from backend/): python scripts/merge_job.py <pack-id> <existing.lawpack> <substring of title_hint>"""
import json, sys, tempfile
from pathlib import Path
sys.path.insert(0, str(Path.cwd()))
from scripts.build_lawpack import build  # noqa: E402

pack_id, existing, match = sys.argv[1], Path(sys.argv[2]), sys.argv[3]
jobs = [j for j in json.loads(Path("app/data/monitors.json").read_text(encoding="utf-8")) if j.get("pack") == pack_id and match in j["title_hint"]]
if not jobs:
    raise SystemExit(f"no job matches {match!r}")
with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
    json.dump(jobs, f)
part = build(monitors_path=Path(f.name), pack=pack_id)
pack = json.loads(existing.read_text(encoding="utf-8"))
have = {(v["jurisdiction"], v["citation"]) for v in pack["versions"]}
new = [v for v in part["versions"] if (v["jurisdiction"], v["citation"]) not in have]
pack["versions"] += new
# Replace any source for the same title (the part before " — "), so a widened job doesn't leave a stale entry.
heads = {s["title"].split(" — ")[0] for s in part["sources"]}
pack["sources"] = [s for s in pack["sources"] if s["title"].split(" — ")[0] not in heads] + part["sources"]
pack["built_at"] = part["built_at"]
existing.write_text(json.dumps(pack, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"merged {len(new)} new sections from {len(jobs)} job(s); pack now {len(pack['versions'])} sections")
