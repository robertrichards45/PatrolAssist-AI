import { test } from "node:test";
import assert from "node:assert/strict";
import { isManifest, packIsValid, packsToFetch, Manifest } from "../src/core/lawOnline";
import { applyUpdates, emptyLibrary, LawVersion } from "../src/core/lawSync";

const entry = (built_at: string, versions = 1) => ({ built_at, versions, bytes: 10, publisher: "p", path: "packs/x.lawpack" });
const m: Manifest = { format: 1, updated: "2026-12-07", packs: { tx: entry("2026-12-07T08:00:00+00:00"), "us-code": entry("2026-12-07T08:00:00+00:00"), fl: entry("2026-12-07T08:00:00+00:00") } };
const v = (text: string, version: number): LawVersion => ({ citation: "Tex. Penal Code § 49.04", jurisdiction: "US-TX", title: "Driving While Intoxicated", version, official_text: text, legal_status: "in_effect", effective_date: null, official_source_url: "u", verified_at: null });

test("downloads only packs this phone uses that are newer than installed", () => {
  assert.ok(isManifest(m) && !isManifest({ format: 2 }) && !isManifest(null));
  assert.deepEqual(packsToFetch(m, ["us-code", "tx"], { "us-code": "2026-12-07T08:00:00+00:00", tx: "2026-11-28T04:03:51+00:00" }), ["tx"]);
  assert.deepEqual(packsToFetch(m, ["us-code", "tx"], { tx: "2026-12-08T00:00:00+00:00" }), ["us-code"]); // bundled newer than published: keep it
  assert.deepEqual(packsToFetch(m, ["oh"], {}), []); // not published
});

test("a truncated or mismatched download is rejected", () => {
  const good = { pack: "tx", built_at: m.packs.tx.built_at, sources: [], versions: [v("a", 1)] };
  assert.ok(packIsValid(good, "tx", m.packs.tx));
  assert.ok(!packIsValid({ ...good, versions: [] }, "tx", m.packs.tx));
  assert.ok(!packIsValid({ ...good, built_at: "2026-11-01" }, "tx", m.packs.tx));
  assert.ok(!packIsValid({ ...good, pack: "fl" }, "tx", m.packs.tx));
});

test("an amended section from an online pack shows as a change and keeps the old version", () => {
  const lib = applyUpdates(emptyLibrary(["US-TX"]), [v("old text", 1)], "2026-11-28").library;
  const same = applyUpdates(lib, [v("old text", 1)], "2026-12-07");
  assert.equal(same.changed.length, 0);
  const res = applyUpdates(lib, [v("new text", 2)], "2026-12-07");
  const e = res.library.entries["US-TX|Tex. Penal Code § 49.04"];
  assert.deepEqual(res.changed, ["US-TX|Tex. Penal Code § 49.04"]);
  assert.equal(e.current.official_text, "new text"); assert.equal(e.history.length, 2); assert.equal(e.changedAt, "2026-12-07"); assert.equal(e.reviewed, false);
});
