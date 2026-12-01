import { readFileSync, readdirSync } from "node:fs";
import { lib, searchLocal } from "./load";
import { HELDOUT, HELDOUT2 } from "./heldout";
const SET = process.argv.includes("--2") ? HELDOUT2 : HELDOUT;
let n = 0, t1 = 0, t3 = 0; const fails: string[] = [];
for (const f of readdirSync("data/offense-maps").filter((f) => f.endsWith(".json"))) {
  const st = f.replace(".json", ""); const m = JSON.parse(readFileSync("data/offense-maps/" + f, "utf8")) as Record<string, string[]>;
  for (const [q, c] of SET) {
    const want = m[c]; if (!want) continue;
    const r = searchLocal(lib, q, [st, "US-FED"]).slice(0, 3).map((e) => e.current.citation);
    n++; if (want.includes(r[0])) t1++; else fails.push(`${st} "${q}" -> ${r[0] ?? "none"}`);
    if (r.some((x) => want.includes(x))) t3++;
  }
}
console.log(`held-out ${n}  top1 ${(100 * t1 / n).toFixed(1)}%  top3 ${(100 * t3 / n).toFixed(1)}%`);
if (process.argv.includes("-v")) console.log(fails.join("\n"));
