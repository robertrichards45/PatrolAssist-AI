import { lib, searchLocal } from "./load";
import { PLAIN_TX } from "./plain-tx";
import { PLAIN_FL } from "./plain-fl";
const have = new Set(Object.values(lib.entries).map((e) => e.current.citation));
const verbose = process.argv.includes("-v");
for (const [st, set] of [["US-TX", PLAIN_TX], ["US-FL", PLAIN_FL]] as const) {
  let n = 0, t1 = 0, t3 = 0, t5 = 0; const out: string[] = [];
  for (const [q, want] of set) {
    if (!want.some((w) => have.has(w))) { out.push(`SKIP (not in pack) ${q}: ${want}`); continue; }
    const r = searchLocal(lib, q, [st, "US-FED"]).slice(0, 5).map((e) => e.current.citation);
    n++; const i = r.findIndex((c) => want.includes(c));
    if (i === 0) t1++; if (i >= 0 && i < 3) t3++; if (i >= 0) t5++;
    if (i !== 0) out.push(`${i < 0 ? "MISS" : "#" + (i + 1)} "${q}" -> ${r.slice(0, 3).join(" | ")}`);
  }
  console.log(`plain ${st} ${n}: top1 ${(100 * t1 / n).toFixed(0)}% top3 ${(100 * t3 / n).toFixed(0)}% top5 ${(100 * t5 / n).toFixed(0)}%`);
  if (verbose) console.log(out.join("\n"));
  if (st === "US-FL") console.log(out.filter((l) => l.startsWith("SKIP")).join("\n"));
}
