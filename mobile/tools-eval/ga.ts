/** The website's 91 regression searches, run in the app for a Georgia + military + federal officer. */
import { readFileSync } from "node:fs";
import { lib } from "./load";
import { searchLaw } from "../src/core/lawSearch";
const src = readFileSync("/home/claude/robertrichards45/mcpd/app/scripts/legal_regression_check.py", "utf8");
const cases = [...src.matchAll(/Case\(\s*"([^"]+)",\s*\(([^)]*)\)(?:,\s*\(([^)]*)\))?/g)].map((m) => ({ q: m[1], want: [...m[2].matchAll(/"([^"]+)"/g)].map((x) => x[1]), no: [...(m[3] ?? "").matchAll(/"([^"]+)"/g)].map((x) => x[1]) }));
let pass = 0; const fails: string[] = [];
for (const c of cases) {
  const r = searchLaw(lib, c.q, ["US-GA", "US-MIL", "US-FED"]).filter((f) => f.curated).map((f) => f.curated!.entry.code);
  const ok = c.want.some((w) => r.slice(0, 6).includes(w)) && !c.no.some((x) => r.slice(0, 3).includes(x));
  if (ok) pass++; else fails.push(`${c.q} -> ${r.slice(0, 5).join(", ")} (want ${c.want.join("/")})`);
}
console.log(`website regression in app: ${pass}/${cases.length}`); console.log(fails.join("\n"));
const showcase = ["guy left the scene after a crash", "husband hit his wife", "marine refused a direct order", "kid bought cigarettes", "drove off without paying for gas", "possesion of marjauana"];
for (const q of showcase) console.log(q, "->", searchLaw(lib, q, ["US-GA", "US-MIL", "US-FED"]).slice(0, 3).map((f) => `${f.curated ? "★" : ""}${f.entry?.current.citation ?? f.curated?.entry.code}`).join(" | "));
