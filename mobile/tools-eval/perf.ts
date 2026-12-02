import { applyUpdates, emptyLibrary, LawVersion, searchLocal } from "../src/core/lawSync";
import { readFileSync, readdirSync } from "node:fs";
import { HELDOUT } from "./heldout";
const DIR = new URL("../assets/law/", import.meta.url).pathname;
let all: LawVersion[] = []; for (const f of readdirSync(DIR)) all = all.concat(JSON.parse(readFileSync(DIR + f, "utf8")).versions);
let t = performance.now(); const lib = applyUpdates(emptyLibrary(), all).library; console.log("library of", all.length, "sections:", Math.round(performance.now() - t), "ms");
for (const juris of [["US-TX", "US-FED"], ["US-OH", "US-FED", "US-MIL"]]) {
  t = performance.now(); searchLocal(lib, "warmup", juris); const idx = performance.now() - t;
  const qs = HELDOUT.map(([q]) => q); const odd = ["", "   ", "§", "a".repeat(5000), "🚓🚨", "' OR 1=1 --", "<script>alert(1)</script>", "((((", "\\\\", "49.04", "§§ 12-34.5:6", "the of and a", "x".repeat(200) + " y"];
  t = performance.now(); let n = 0; for (const q of [...qs, ...odd]) { searchLocal(lib, q, juris); n++; }
  const per = (performance.now() - t) / n;
  console.log(juris.join(","), "index build", Math.round(idx), "ms; per query", per.toFixed(1), "ms over", n, "queries (incl. odd input)");
}
