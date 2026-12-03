/**
 * The website's legal lookup, ported. Parity: the app must return exactly the website's results
 * (same entries, same order) for every search in the website's query log and regression suite.
 * fixtures/mcpd-expected.json was produced by running app/services/legal_lookup.py from the MCPD repo.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { searchEntries, Entry } from "../src/core/mcpd/engine";
import { ratio } from "../src/core/mcpd/difflib";

const corpus = JSON.parse(readFileSync("src/core/mcpd/corpus.json", "utf8")) as Entry[];
const expected = JSON.parse(readFileSync("test/fixtures/mcpd-expected.json", "utf8")) as Record<string, [string, number][]>;

test("difflib ratio matches Python", () => {
  assert.equal(ratio("drunk driving", "driving under the influence").toFixed(6), "0.350000");
  assert.equal(ratio("abc", "abd").toFixed(6), "0.666667");
});

test("same results as the website for all 648 logged and regression searches", () => {
  const diffs: string[] = [];
  for (const [q, want] of Object.entries(expected)) {
    const got = searchEntries(corpus, q).slice(0, 8).map((m) => [m.entry.code, m.score]);
    if (JSON.stringify(got) !== JSON.stringify(want.map((w) => [w[0], w[1]]))) diffs.push(q);
  }
  assert.deepEqual(diffs, []);
});
