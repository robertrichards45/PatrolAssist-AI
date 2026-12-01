import { readFileSync, readdirSync } from "node:fs";
import { lib, searchLocal } from "./load";
import { CONCEPTS } from "./concepts";
const verbose = process.argv.includes("-v");
let n = 0, t1 = 0, t3 = 0; const per: Record<string, [number, number]> = {};
const fails: string[] = [];
for (const f of readdirSync("data/offense-maps").filter((f) => f.endsWith(".json"))) {
  const st = f.replace(".json", ""); const m = JSON.parse(readFileSync("data/offense-maps/" + f, "utf8")) as Record<string, string[]>;
  per[st] = [0, 0];
  for (const [name, aliases] of CONCEPTS) {
    const want = m[name]; if (!want) continue;
    for (const a of aliases) {
      const r = searchLocal(lib, a, [st, "US-FED"]).slice(0, 3).map((e) => e.current.citation);
      n++; per[st][1]++;
      if (want.includes(r[0])) { t1++; per[st][0]++; } else fails.push(`${st} ${name} "${a}" -> ${r[0] ?? "none"}`);
      if (r.some((c) => want.includes(c))) t3++;
    }
  }
}
console.log(`queries ${n}  top1 ${(100 * t1 / n).toFixed(1)}%  top3 ${(100 * t3 / n).toFixed(1)}%`);
console.log(Object.entries(per).map(([s, [a, b]]) => `${s} ${Math.round(100 * a / b)}%`).join("  "));
if (verbose) console.log(fails.join("\n"));
