/** Same plain-language and held-out sets, scored on the new search (website engine first, then full code). */
import { readFileSync, readdirSync } from "node:fs";
import { lib } from "./load";
import { searchLaw } from "../src/core/lawSearch";
import { PLAIN_TX } from "./plain-tx";
import { PLAIN_FL } from "./plain-fl";
import { HELDOUT, HELDOUT2 } from "./heldout";
const cit = (f: ReturnType<typeof searchLaw>[number]) => f.entry?.current.citation ?? f.curated?.entry.code ?? "";
function run(name: string, st: string, set: [string, string[]][], verbose = false) {
  let n = 0, t1 = 0, t3 = 0; const miss: string[] = [];
  for (const [q, want] of set) {
    const r = searchLaw(lib, q, [st, "US-FED"]).slice(0, 3).map(cit);
    n++; if (want.includes(r[0])) t1++; else miss.push(`"${q}" -> ${r.slice(0, 3).join(" | ")}`); if (r.some((c) => want.includes(c))) t3++;
  }
  console.log(`${name}: top1 ${(100 * t1 / n).toFixed(0)}%  top3 ${(100 * t3 / n).toFixed(0)}%  (${n})`);
  if (verbose) console.log(miss.slice(0, 40).join("\n"));
}
run("plain TX", "US-TX", PLAIN_TX, process.argv.includes("-v"));
run("plain FL (held out)", "US-FL", PLAIN_FL, process.argv.includes("-v"));
let n = 0, t1 = 0;
for (const f of readdirSync("data/offense-maps").filter((f) => f.endsWith(".json"))) {
  const st = f.replace(".json", ""); const m = JSON.parse(readFileSync("data/offense-maps/" + f, "utf8")) as Record<string, string[]>;
  for (const [q, c] of [...HELDOUT, ...HELDOUT2]) { const want = m[c]; if (!want) continue; n++; if (want.includes(cit(searchLaw(lib, q, [st, "US-FED"])[0] ?? ({} as never)))) t1++; }
}
console.log(`call-type phrasings, 13 states: top1 ${(100 * t1 / n).toFixed(1)}% (${n})`);
