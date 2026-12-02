/**
 * Law-search accuracy across every shipped state. Fails if the right statute stops coming up first
 * for what officers actually type, or if a law update removes a section a call type points to.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { applyUpdates, emptyLibrary, LawVersion, searchLocal } from "../src/core/lawSync";
import { matchConcepts, words } from "../src/core/offenses";
import OFF from "../src/core/offenses.json";
import { HELDOUT, HELDOUT2 } from "./heldout-queries";

const DIR = "assets/law/";
let all: LawVersion[] = [];
for (const f of readdirSync(DIR)) all = all.concat(JSON.parse(readFileSync(DIR + f, "utf8")).versions);
const lib = applyUpdates(emptyLibrary(), all).library;
const STATES = (OFF as unknown as { states: Record<string, Record<string, string[]>> }).states;
const CONCEPTS = (OFF as unknown as { concepts: Record<string, { aliases: string[] }> }).concepts;

test("matching is by word, ignores filler and word forms", () => {
  assert.deepEqual(words("What's the law on driving drunk?"), ["driv", "drunk"]);
  assert.equal(matchConcepts("Hit and run")[0].concept, "hit and run");
  assert.equal(matchConcepts("husband hit his wife")[0].concept, "domestic");
  assert.equal(matchConcepts("sexual assault")[0].concept, "sexual assault");
  assert.deepEqual(matchConcepts("weather radar"), []);
});

test("every call-type citation exists in the shipped law packs and is in effect", () => {
  const have = new Map(Object.values(lib.entries).map((e) => [`${e.current.jurisdiction}|${e.current.citation}`, e.current.legal_status]));
  const bad: string[] = [];
  for (const [st, m] of Object.entries(STATES)) for (const [c, cites] of Object.entries(m)) for (const cite of cites) {
    const s = have.get(`${st}|${cite}`); if (s !== "in_effect") bad.push(`${st} ${c}: ${cite} (${s ?? "missing"})`);
  }
  assert.deepEqual(bad, []);
});

function accuracy(queries: [string, string][]) {
  let n = 0, top1 = 0, top3 = 0; const misses: string[] = [];
  for (const [st, m] of Object.entries(STATES)) for (const [q, c] of queries) {
    const want = m[c]; if (!want) continue;
    const r = searchLocal(lib, q, [st, "US-FED"]).slice(0, 3).map((e) => e.current.citation);
    n++; if (want.includes(r[0])) top1++; else misses.push(`${st} "${q}" -> ${r[0]}`);
    if (r.some((x) => want.includes(x))) top3++;
  }
  return { top1: top1 / n, top3: top3 / n, misses };
}

test("call-type names find the right statute first in every state", () => {
  const q: [string, string][] = Object.entries(CONCEPTS).flatMap(([c, v]) => v.aliases.map((a) => [a, c] as [string, string]));
  const r = accuracy(q);
  assert.ok(r.top1 >= 0.98, `top1 ${(r.top1 * 100).toFixed(1)}%\n${r.misses.slice(0, 20).join("\n")}`);
});

test("everyday phrasings (not in the alias lists) find the right statute", () => {
  const a = accuracy(HELDOUT), b = accuracy(HELDOUT2);
  assert.ok(a.top1 >= 0.97, `held-out top1 ${(a.top1 * 100).toFixed(1)}%\n${a.misses.slice(0, 20).join("\n")}`);
  assert.ok(b.top1 >= 0.93 && b.top3 >= 0.98, `held-out 2 top1 ${(b.top1 * 100).toFixed(1)}%\n${b.misses.slice(0, 20).join("\n")}`);
});

test("specific queries aren't hijacked by a call type", () => {
  const top = (q: string) => searchLocal(lib, q, ["US-TX", "US-FED"])[0].current.citation;
  assert.equal(top("insurance fraud"), "Tex. Penal Code § 35.02");
  assert.equal(top("49.04"), "Tex. Penal Code § 49.04");
  assert.equal(top("money laundering").includes("34.02") || top("money laundering").includes("13A.265"), true);
});

import { PLAIN_TX } from "./plain-tx";
import { PLAIN_FL } from "./plain-fl";

test("plain-language situations (no statute words) find the right law near the top", () => {
  const have = new Set(Object.values(lib.entries).map((e) => e.current.citation));
  const score = (st: string, set: [string, string[]][]) => {
    let n = 0, t1 = 0, t3 = 0;
    for (const [q, want] of set) {
      if (!want.some((w) => have.has(w))) continue;
      const r = searchLocal(lib, q, [st, "US-FED"]).slice(0, 3).map((e) => e.current.citation);
      n++; if (want.includes(r[0])) t1++; if (r.some((c) => want.includes(c))) t3++;
    }
    return { t1: t1 / n, t3: t3 / n };
  };
  const tx = score("US-TX", PLAIN_TX), fl = score("US-FL", PLAIN_FL); // Florida set is held out (never tuned against)
  assert.ok(tx.t1 >= 0.53 && tx.t3 >= 0.78, `TX plain top1 ${tx.t1} top3 ${tx.t3}`);
  assert.ok(fl.t1 >= 0.40 && fl.t3 >= 0.68, `FL plain top1 ${fl.t1} top3 ${fl.t3}`);
});
