import { test } from "node:test";
import assert from "node:assert/strict";
import { answer, currentPrompt, debrief, LIVE_CALLS, liveEvent, signalsOf, startLive } from "../src/core/liveCalls";
import { COMPETENCIES } from "../src/core/scenarios";

const call = (id: string) => LIVE_CALLS.find((c) => c.id === id)!;

test("every call has unique ids, 4 phases, reachable rubric minimums and known competencies", () => {
  assert.equal(new Set(LIVE_CALLS.map((c) => c.id)).size, LIVE_CALLS.length);
  for (const c of LIVE_CALLS) {
    assert.equal(c.stages.length, 4, c.id);
    for (const s of c.stages) {
      assert.ok(s.rubric.minimum <= s.rubric.criteria.length, `${c.id}/${s.name}`);
      for (const cr of s.rubric.criteria) assert.ok((COMPETENCIES as readonly string[]).includes(cr.comp), cr.label);
    }
  }
});

test("content is agency-neutral: no base, branch or department-specific terms", () => {
  const text = JSON.stringify(LIVE_CALLS.map((c) => ({ ...c, triggers: undefined }))).toLowerCase();
  for (const bad of ["mcpd", "mclb", "installation", "ccn", "blotter", "cid", "watch commander", "marine", "navmc", "gcic", "albany"]) {
    assert.ok(!new RegExp(`\\b${bad}\\b`).test(text), `found "${bad}"`);
  }
});

test("a vague answer does not advance; a thorough one does and reveals new facts", () => {
  const c = call("refuse_leave");
  let run = startLive(c);
  const weak = answer(c, run, "I go in.");
  assert.equal(weak.grade.accepted, false);
  assert.equal(weak.run.stage, 0);
  const good = answer(c, weak.run, "I advise dispatch I'm on scene, approach safely keeping distance, and contact the manager first.");
  assert.equal(good.grade.accepted, true);
  assert.equal(good.run.stage, 1);
  assert.ok(good.reveal && good.reveal.includes("manager"));
});

test("antagonistic language raises risk, flags complaint risk and throws a live escalation event", () => {
  const c = call("refuse_leave");
  let run = answer(c, startLive(c), "Advise dispatch on scene, approach safely with distance, contact the manager, request backup.").run;
  const r = answer(c, run, "I tell him to shut up, keep my distance and hands visible, ask his side, and tell him the invitation was revoked.");
  assert.ok(r.run.engine.complaintRisk);
  assert.equal(r.run.engine.pending, "subject_escalation");
  assert.equal(currentPrompt(c, r.run)?.kind, "event");
  // The event must be handled before the call moves on.
  const fix = answer(c, r.run, "I step back to create distance, stay calm and give clear direction, and confirm backup with dispatch.");
  assert.equal(fix.grade.accepted, true);
  assert.equal(fix.run.engine.pending, null);
});

test("backup requested arrives two decisions later", () => {
  const c = call("escalating_stop");
  const r1 = answer(c, startLive(c), "Radio the stop location and plate to dispatch, offset position for visibility, note the violation observed, request backup.");
  assert.equal(r1.run.engine.backup, "en route");
  const r2 = answer(c, r1.run, "hmm");
  const r3 = answer(c, r2.run, "hmm");
  assert.equal(r3.run.engine.backup, "on scene");
});

test("search authority call: consent withdrawal event fires and the call finishes cleanly", () => {
  const c = call("search_authority");
  const steps = [
    "I personally observe the odor, try to locate the source in the vehicle, corroborate with more questions, and do not search without authority.",
    "I check current state law for probable cause; if I ask for consent it must be voluntary with the right to refuse, I define the scope, and I stop if they refuse.",
    "I stay within scope and stop if consent is withdrawn; I document where evidence is found; if nothing found I release; rights if custodial.",
  ];
  let run = startLive(c);
  for (const s of steps) run = answer(c, run, s).run;
  assert.equal(run.engine.pending, "consent_withdrawn");
  run = answer(c, run, "I stop the search since consent is withdrawn, reassess whether probable cause or a warrant gives independent authority, secure the scene, and document the time of withdrawal.").run;
  run = answer(c, run, "Based on facts I release with a warning, notify my supervisor and clear with dispatch, and document the consent scope and withdrawal in my report.").run;
  assert.equal(run.done, true);
  assert.equal(currentPrompt(c, run), null);
  const d = debrief(run);
  assert.equal(d.phases, 4);
  assert.ok(d.scores["Legal knowledge"]! > 50);
});

test("every live event's rubric is reachable", () => {
  for (const id of ["subject_escalation", "witness_departing", "vehicle_evidence_departure", "shoplifting_pressure", "rapid_reach", "patient_deterioration", "domestic_interference", "consent_withdrawn"] as const) {
    const ev = liveEvent(id);
    assert.ok(ev.rubric.minimum <= ev.rubric.criteria.length, id);
  }
});

test("signals pick up de-escalation and force language", () => {
  const s = signalsOf("I stay calm and explain, but if he swings I'll use force");
  assert.ok(s.deescalation && s.force && !s.backup);
});

test("crisis call: rushing in triggers the knife event, and slowing down resolves it", () => {
  const c = call("crisis_response");
  let run = answer(c, startLive(c), "Get his name, history and weapons from the caller, request a crisis team, EMS and a second unit, plan roles and keep dispatch updated.").run;
  assert.equal(run.stage, 1);
  const r = answer(c, run, "I tell him to shut up and go hands on to cuff him before he does anything, keeping distance and asking if he wants to hurt himself.");
  assert.equal(r.run.engine.pending, "crisis_escalation");
  const fix = answer(c, r.run, "I step back behind the doorway for cover and distance, slow down and talk calmly using his name, and request a supervisor and less-lethal per policy.");
  assert.equal(fix.grade.accepted, true);
  assert.equal(fix.run.engine.pending, null);
});

test("missing child: the search can't stall without the time-pressure event", () => {
  const c = call("missing_child");
  let run = answer(c, startLive(c), "Get a description and photo, where and when last seen, broadcast to all units and start searching the playground and restrooms.").run;
  run = answer(c, run, "hmm").run;
  run = answer(c, run, "I organize a grid search with assigned units, check the pond and parking lot, pull the camera video and notify my supervisor.").run;
  assert.equal(run.engine.pending, "missing_time_pressure");
  assert.ok(LIVE_CALLS.length >= 11);
});
