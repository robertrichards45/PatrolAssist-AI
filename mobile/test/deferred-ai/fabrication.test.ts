import { test } from "node:test";
import assert from "node:assert/strict";
import { unsupportedTokens } from "../../src/core/fabrication";
import { buildNarrative } from "../../src/core/narrative";
import { BUILT_IN_PACKS } from "../../src/core/agency";
import { sample } from "../fixtures/report-sample";

// Explicit opt-in only after the owner authorizes AI testing.
test("fabrication guard flags invented names, plates and numbers", () => {
  const u = unsupportedTokens("Ruiz said Marcus Lee drove plate ABC123 at 45 mph.", ["Ruiz reported a theft"]);
  const toks = u.map((x) => x.token);
  for (const t of ["Marcus", "Lee", "ABC123", "45"]) assert.ok(toks.includes(t), t);
  assert.ok(!toks.includes("Ruiz"));
});

test("fabrication guard accepts facts in a deterministic narrative", () => {
  const n = buildNarrative(sample, { person: "first", timeFormat: "24h", terms: BUILT_IN_PACKS[0].terms });
  assert.deepEqual(unsupportedTokens(n, [JSON.stringify(sample)]).filter((t) => t.kind !== "time"), []);
});
