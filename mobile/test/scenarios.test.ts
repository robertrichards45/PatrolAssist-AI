import { test } from "node:test";
import assert from "node:assert/strict";
import { SCENARIOS } from "../src/core/scenarios";

test("choice texts are unique within each scenario (the after-action review looks choices up by text)", () => {
  for (const s of SCENARIOS) {
    const texts = Object.values(s.nodes).flatMap((n) => n.choices ?? []).map((c) => c.text);
    assert.equal(new Set(texts).size, texts.length, s.id);
  }
});
