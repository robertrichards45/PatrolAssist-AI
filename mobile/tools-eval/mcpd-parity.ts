import { readFileSync } from "node:fs";
import { searchEntries, Entry } from "../src/core/mcpd/engine";
const corpus = JSON.parse(readFileSync("src/core/mcpd/corpus.json", "utf8")) as Entry[];
const exp = JSON.parse(readFileSync("/tmp/mcpd_expected.json", "utf8")) as Record<string, [string, number, number, string][]>;
let n = 0, top1 = 0, set3 = 0, exact = 0; const bad: string[] = [];
const t = performance.now();
for (const [q, want] of Object.entries(exp)) {
  const got = searchEntries(corpus, q).slice(0, 8).map((m) => [m.entry.code, m.score] as const);
  n++;
  const w = want.map((x) => x[0]), g = got.map((x) => x[0]);
  if ((w[0] ?? "") === (g[0] ?? "")) top1++; else bad.push(`${q}\n   web: ${w.slice(0, 4).join(", ")}\n   app: ${g.slice(0, 4).join(", ")}`);
  if (new Set(w.slice(0, 3)).size === new Set(g.slice(0, 3)).size && w.slice(0, 3).every((x) => g.slice(0, 3).includes(x))) set3++;
  if (JSON.stringify(w) === JSON.stringify(g)) exact++;
}
console.log(`queries ${n}: same top result ${top1} (${(100 * top1 / n).toFixed(1)}%), same top-3 ${set3}, identical lists ${exact}; ${((performance.now() - t) / n).toFixed(1)} ms/query`);
console.log(bad.slice(0, 25).join("\n"));
