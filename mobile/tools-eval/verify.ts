import { readFileSync } from "node:fs";
import { lib } from "./load";
const st = process.argv[2];
const m = JSON.parse(readFileSync(`data/offense-maps/${st}.json`, "utf8")) as Record<string, string[]>;
let bad = 0;
for (const [k, cites] of Object.entries(m)) for (const c of cites) {
  const e = Object.values(lib.entries).find((x) => x.current.jurisdiction === st && x.current.citation === c);
  if (!e) { bad++; console.log(`MISS ${k}: ${c}`); }
  else if (e.current.legal_status !== "in_effect") console.log(`STATUS ${k}: ${c} ${e.current.legal_status}`);
}
console.log(st, Object.keys(m).length, "concepts,", bad, "missing");
