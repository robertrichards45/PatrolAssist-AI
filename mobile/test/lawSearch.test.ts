/** Law Lookup routing: Georgia/military profiles get the website engine plus the Georgia code; other states keep the call-type search. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { applyUpdates, emptyLibrary, LawVersion } from "../src/core/lawSync";
import { fixSpelling, searchLaw } from "../src/core/lawSearch";

let all: LawVersion[] = [];
for (const f of readdirSync("assets/law/")) all = all.concat(JSON.parse(readFileSync("assets/law/" + f, "utf8")).versions);
const lib = applyUpdates(emptyLibrary(), all).library;
const GA = ["US-GA", "US-MIL", "US-FED"];

test("the website's regression searches pass in the app for a Georgia + military officer (base orders excluded)", () => {
  const src = readFileSync("test/fixtures/mcpd_regression_cases.py", "utf8");
  const cases = [...src.matchAll(/Case\(\s*"([^"]+)",\s*\(((?:"[^"]*",?\s*)+)\)/g)].map((m) => ({ q: m[1], want: [...m[2].matchAll(/"([^"]+)"/g)].map((x) => x[1]) }));
  assert.ok(cases.length >= 85);
  // Installation base orders (MCLB Albany) are deliberately not part of PatrolAssist; drop expectations that only they could meet.
  for (const c of cases) c.want = c.want.filter((w) => !w.startsWith("MCLBAO"));
  cases.splice(0, cases.length, ...cases.filter((c) => c.want.length));
  let pass = 0;
  for (const c of cases) {
    const codes = searchLaw(lib, c.q, GA).filter((f) => f.curated).map((f) => f.curated!.entry.code);
    if (c.want.some((w) => codes.slice(0, 6).includes(w))) pass++;
  }
  assert.ok(pass >= cases.length - 2, `${pass}/${cases.length}`);
});

test("Georgia results open the official 2022 Georgia text", () => {
  const r = searchLaw(lib, "husband hit his wife", GA);
  assert.equal(r[0].entry?.current.citation, "O.C.G.A. § 16-5-23");
  assert.match(r[0].entry!.current.official_text, /simple battery/i);
  assert.ok(r[0].curated && r[0].curated.entry.elements?.length);
  assert.equal(searchLaw(lib, "marine refused a direct order", GA)[0].entry?.current.citation, "10 U.S.C. 892");
  // Not in the website's reference list, so the full Georgia code answers.
  assert.match(searchLaw(lib, "kid bought cigarettes", GA)[0].entry!.current.citation, /^O\.C\.G\.A\. § 16-12-17/);
});

test("other states keep the call-type search, with the website's spelling fixes", () => {
  assert.equal(fixSpelling("posession of marjauana"), "possession of marijuana");
  assert.equal(searchLaw(lib, "hit and run", ["US-TX", "US-FED"])[0].entry?.current.citation, "Tex. Transp. Code § 550.021");
  assert.equal(searchLaw(lib, "posession of marjauana", ["US-TX", "US-FED"])[0].entry?.current.citation, "Tex. Health & Safety Code § 481.121");
});

test("Georgia plain-language financial and vehicle theft searches lead with the correct offense", () => {
  assert.equal(searchLaw(lib, "credit card fraud", GA)[0].entry?.current.citation, "O.C.G.A. § 16-9-33");
  assert.equal(searchLaw(lib, "used someone else's credit card", GA)[0].entry?.current.citation, "O.C.G.A. § 16-9-33");
  assert.equal(searchLaw(lib, "car theft", GA)[0].entry?.current.citation, "O.C.G.A. § 16-8-2");
});

test("observed backing collision references lead without asserting an offense", () => {
  const q = "Man driving a truck back in to a pole";
  const hits = searchLaw(lib, q, GA);
  assert.equal(hits[0].entry?.current.citation, "O.C.G.A. § 40-6-240");
  assert.ok(hits.slice(0, 3).some(f => f.entry?.current.citation === "O.C.G.A. § 40-6-272"));
});
