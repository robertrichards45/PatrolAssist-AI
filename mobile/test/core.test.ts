import { test } from "node:test";
import assert from "node:assert/strict";
import { BUILT_IN_PACKS, importPack, packForAgencyType, term } from "../src/core/agency";
import { AGENCY_TYPES } from "../src/profile-data";
import { applyStyle, dismissRule, emptyRuleFeedback, emptyStyle, isDue, learnFromEdit, newCard, rank, recordCompetency, recordUse, review, weakest } from "../src/core/learning";
import { buildNarrative, FiveW, missingFields } from "../src/core/narrative";
import { extractTimes, inspect } from "../src/core/inspector";
import { unsupportedTokens } from "../src/core/fabrication";
import { choose, isFinished, recommend, SCENARIOS, scoreRun, startRun } from "../src/core/scenarios";
import { CARDS } from "../src/core/lessons";
import { INCIDENT_GUIDES } from "../src/core/incidents";
import { addDays, daysBetween, minutesBetween, overtime, to24h } from "../src/core/calculators";
import { applyUpdates, emptyLibrary, LawVersion, searchLocal, staleDays, versionOn } from "../src/core/lawSync";

// ---------- Versatility ----------
test("every agency type in onboarding has a pack", () => {
  for (const a of AGENCY_TYPES) assert.equal(packForAgencyType(a).label, a, `missing pack for ${a}`);
});
test("packs change wording for different agencies", () => {
  assert.equal(packForAgencyType("Sheriff's department").terms.officer, "Deputy");
  assert.equal(packForAgencyType("State police").terms.officer, "Trooper");
  assert.match(packForAgencyType("Military police").rightsAdvisement, /Article 31\(b\)/);
  assert.equal(term("The {officer} filed a {report}.", packForAgencyType("Sheriff's department").terms), "The Deputy filed a Offense Report.");
});
test("every pack's incident types have a guide", () => {
  const ids = new Set(INCIDENT_GUIDES.map((g) => g.id));
  for (const p of BUILT_IN_PACKS) for (const i of p.incidentTypes) assert.ok(ids.has(i), `${p.id}: ${i}`);
});
test("department pack import overrides and validates", () => {
  const { pack, warnings } = importPack(BUILT_IN_PACKS[0], { label: "Springfield PD", terms: { supervisor: "Watch Commander", bogus: "x" }, reportSections: "nope" });
  assert.equal(pack.label, "Springfield PD"); assert.equal(pack.terms.supervisor, "Watch Commander"); assert.equal(pack.source, "imported");
  assert.equal(warnings.length, 2);
  assert.throws(() => importPack(BUILT_IN_PACKS[0], "bad"));
});

// ---------- Learning ----------
test("spaced repetition grows intervals and resets on lapse", () => {
  const d = new Date("2026-01-01T12:00:00Z");
  let c = newCard(d); assert.ok(isDue(c, d));
  c = review(c, 2, d); assert.equal(c.intervalDays, 1);
  c = review(c, 2, d); assert.equal(c.intervalDays, 6);
  c = review(c, 2, d); assert.equal(c.intervalDays, 15);
  assert.ok(!isDue(c, d));
  c = review(c, 0, d); assert.equal(c.intervalDays, 1); assert.equal(c.lapses, 1);
});
test("competency mastery finds weakest, unpracticed first", () => {
  let m = recordCompetency({}, "Ethics", 90); m = recordCompetency(m, "Documentation", 30);
  assert.deepEqual(weakest(m, ["Ethics", "Documentation", "Communication"], 2), ["Communication", "Documentation"]);
});
test("style learns repeated edits and applies them", () => {
  let p = emptyStyle();
  p = learnFromEdit(p, "I observed the vehicle parked. I contacted the driver.", "I observed the vehicle parked. I made contact with the driver.");
  assert.equal(applyStyle("I contacted the driver.", p), "I contacted the driver.", "one edit is not enough");
  p = learnFromEdit(p, "I contacted the clerk.", "I made contact with the clerk.");
  assert.equal(applyStyle("I contacted the owner.", p), "I made contact with the owner.");
  assert.equal(p.person, "first");
});
test("inspector mutes a non-critical rule after 3 dismissals, never a critical one", () => {
  let f = emptyRuleFeedback();
  for (let i = 0; i < 3; i++) f = dismissRule(dismissRule(f, "long_sentence"), "no_date");
  const r = inspect("short text", f);
  assert.ok(r.findings.some((x) => x.ruleId === "no_date"));
});
test("usage ranking floats frequent recent items up", () => {
  const now = Date.now(); let u = recordUse({}, "c", now); u = recordUse(u, "c", now);
  assert.deepEqual(rank(["a", "b", "c"], u, now), ["c", "a", "b"]);
});

// ---------- Report writing ----------
const sample: FiveW = {
  incidentType: "theft", date: "2026-03-04", location: "1200 Main Street", who: [{ id: "1", role: "Victim", name: "Dana Ruiz" }],
  facts: [
    { id: "2", text: "the bicycle was missing from the rack", attribution: "reported", source: "Ruiz", time: "14:20" },
    { id: "1", text: "a cut cable lock on the ground", attribution: "observed", time: "14:05" },
  ],
  actions: ["photographed the lock", "provided a case number"], disposition: "Report only; forwarded to investigations",
};
test("narrative is chronological, attributed and adds nothing", () => {
  const n = buildNarrative(sample, { person: "first", timeFormat: "24h", terms: BUILT_IN_PACKS[0].terms });
  assert.ok(n.indexOf("1405") < n.indexOf("1420"), "chronological");
  assert.match(n, /Ruiz stated the bicycle was missing/);
  assert.match(n, /I observed a cut cable lock/);
  assert.deepEqual(unsupportedTokens(n, [JSON.stringify(sample)]).filter((t) => t.kind !== "time"), []);
});
test("third-person narrative uses agency wording", () => {
  const n = buildNarrative(sample, { person: "third", timeFormat: "12h", terms: packForAgencyType("Sheriff's department").terms });
  assert.match(n, /the reporting deputy responded/); assert.match(n, /2:05 PM/);
});
test("missing fields are listed instead of guessed", () => {
  assert.deepEqual(missingFields({ ...sample, location: "", disposition: "" }), ["Where: location", "Disposition"]);
});
test("inspector catches problems and passes a good report", () => {
  const bad = inspect("it was reported that some stuff was stolen. he was obviously lying. recieved call at 1430 hours, arrived 1410 hours. FTO advised.");
  const ids = bad.findings.map((f) => f.ruleId);
  for (const id of ["no_date", "no_location", "no_disposition", "time_order", "undefined_abbr", "unclear_attribution", "spelling", "conclusory_obviously"]) assert.ok(ids.includes(id), id);
  const good = inspect(buildNarrative(sample, { person: "first", timeFormat: "24h", terms: BUILT_IN_PACKS[0].terms }));
  assert.ok(good.overall >= 90, `score ${good.overall}: ${good.findings.map((f) => f.ruleId)}`);
  assert.deepEqual(extractTimes("at 2:05 PM and 1430 hours"), [845, 870]);
});
test("fabrication guard flags invented names, plates and numbers", () => {
  const u = unsupportedTokens("Ruiz said Marcus Lee drove plate ABC123 at 45 mph.", ["Ruiz reported a theft"]);
  const toks = u.map((x) => x.token);
  for (const t of ["Marcus", "Lee", "ABC123", "45"]) assert.ok(toks.includes(t), t);
  assert.ok(!toks.includes("Ruiz"));
});

// ---------- Training ----------
test("all scenarios are well-formed and reachable to an ending", () => {
  for (const s of SCENARIOS) {
    assert.ok(s.nodes[s.start], s.id);
    for (const n of Object.values(s.nodes)) for (const c of n.choices ?? []) assert.ok(s.nodes[c.next], `${s.id}:${n.id}->${c.next}`);
    let st = startRun(s); let steps = 0;
    while (!isFinished(s, st) && steps++ < 20) st = choose(s, st, 0);
    assert.ok(isFinished(s, st), `${s.id} ends`);
    const { results } = scoreRun(s, st, {});
    for (const v of Object.values(results)) assert.ok(v! >= 0 && v! <= 100);
  }
});
test("recommendation targets weak competencies", () => {
  const m = { Communication: { score: 95, attempts: 3 }, "Officer safety": { score: 95, attempts: 3 }, "Community relations": { score: 95, attempts: 3 }, "Decision making": { score: 95, attempts: 3 }, Documentation: { score: 95, attempts: 3 }, Ethics: { score: 10, attempts: 3 }, "Legal knowledge": { score: 95, attempts: 3 } };
  assert.ok(recommend(m, [], 3).competencies.includes("Ethics"));
});
test("lesson cards are unique and cases cited", () => {
  assert.equal(new Set(CARDS.map((c) => c.id)).size, CARDS.length);
  for (const c of CARDS.filter((c) => c.deck !== "Report writing")) assert.ok(c.cite, c.id);
});

// ---------- Calculators ----------
test("calculators", () => {
  assert.equal(minutesBetween("22:00", "06:30"), 510);
  assert.deepEqual(overtime(44, 40, 30), { regular: 40, ot: 4, regularPay: 1200, otPay: 180, total: 1380 });
  assert.equal(daysBetween("2026-01-01", "2026-03-01"), 59); assert.equal(addDays("2026-12-30", 3), "2027-01-02");
  assert.equal(to24h("12:05 am"), "0005"); assert.equal(to24h("1:30 PM"), "1330");
});

// ---------- Law library updates ----------
const v = (version: number, eff: string, text: string, status = "in_effect"): LawVersion => ({ citation: "18 U.S.C. 1001", jurisdiction: "US-FED", title: "Statements", version, official_text: text, legal_status: status, effective_date: eff, official_source_url: "https://uscode.house.gov/", verified_at: "2026-01-01" });
test("law library picks up changes, keeps history, answers 'law on incident date'", () => {
  let { library, added } = applyUpdates(emptyLibrary(["US-FED"]), [v(1, "2000-01-01", "old text")]);
  assert.equal(added.length, 1);
  const r2 = applyUpdates(library, [v(2, "2026-07-01", "new text")]);
  assert.equal(r2.changed.length, 1);
  const e = r2.library.entries["US-FED|18 U.S.C. 1001"];
  assert.equal(e.current.official_text, "new text"); assert.equal(e.reviewed, false);
  assert.equal(versionOn(e, "2026-03-01")!.official_text, "old text");
  assert.equal(versionOn(e, "2026-08-01")!.official_text, "new text");
  assert.equal(applyUpdates(r2.library, [v(2, "2026-07-01", "new text")]).changed.length, 0, "idempotent");
  assert.equal(searchLocal(r2.library, "statements", ["US-FED"]).length, 1);
  assert.equal(searchLocal(r2.library, "statements", ["US-GA"]).length, 0);
  assert.equal(staleDays(emptyLibrary()), null);
});

import { expandQuery, rank as rankSearch } from "../src/core/search";
test("phone search ranks with plain-language synonyms like the server", () => {
  const docs = [
    { citation: "18 U.S.C. 1001", title: "Statements or entries generally", text: "Whoever knowingly and willfully falsifies a material fact." },
    { citation: "18 U.S.C. 2119", title: "Motor vehicles", text: "Whoever takes a motor vehicle from the person of another by force and violence." },
    { citation: "18 U.S.C. 922", title: "Unlawful acts", text: "It shall be unlawful for any person to ship a firearm in interstate commerce." },
  ];
  assert.ok(expandQuery("DUI stop").includes("intoxicat")); // stems
  assert.equal(docs[rankSearch("lying to federal agents", docs)[0].index].citation, "18 U.S.C. 1001");
  assert.equal(docs[rankSearch("carjacking", docs)[0].index].citation, "18 U.S.C. 2119");
  assert.equal(docs[rankSearch("gun", docs)[0].index].citation, "18 U.S.C. 922");
  assert.equal(rankSearch("18 U.S.C. § 2119", docs)[0].score, 1000);
});

test("department pack required items are enforced by the inspector", () => {
  const { pack } = importPack(BUILT_IN_PACKS[0], { requiredItems: ["body-worn camera"] });
  assert.deepEqual(pack.requiredItems, ["body-worn camera"]);
  const r = inspect("On March 4, 2026 at 1405 hours I responded to 1200 Main Street. Disposition: report only.", undefined, pack.requiredItems);
  assert.ok(r.findings.some((f) => f.ruleId === "dept_required_body-worn camera" && f.critical));
});
