import { test } from "node:test";
import assert from "node:assert/strict";
import { addLookup, elapsed, endShift, NO_SHIFT, onDuty, reportsThisShift, startShift } from "../src/core/shift";

const t0 = Date.parse("2026-12-01T22:00:00Z");

test("shift clock counts up from the start", () => {
  const s = startShift(new Date(t0));
  assert.equal(onDuty(s, t0 + 1000), true);
  assert.equal(elapsed(s, t0 + (3 * 3600 + 42 * 60 + 18) * 1000), "03:42:18");
  assert.equal(elapsed(NO_SHIFT, t0), "00:00:00");
});

test("a shift left running for 16 hours is treated as ended", () => {
  const s = startShift(new Date(t0));
  assert.equal(onDuty(s, t0 + 16 * 3600_000), false);
  assert.equal(addLookup(s, t0 + 17 * 3600_000).lookups, 0);
});

test("lookups and reports count only during the shift", () => {
  let s = startShift(new Date(t0));
  s = addLookup(addLookup(s, t0 + 60_000), t0 + 120_000);
  assert.equal(s.lookups, 2);
  assert.equal(addLookup(endShift(), t0).lookups, 0);
  const reports = [{ createdAt: "2026-12-01T21:00:00Z" }, { createdAt: "2026-12-01T23:00:00Z" }];
  assert.equal(reportsThisShift(s, reports, t0 + 3 * 3600_000), 1);
  assert.equal(reportsThisShift(endShift(), reports, t0), 0);
});
