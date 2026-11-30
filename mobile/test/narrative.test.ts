import assert from "node:assert/strict";
import { test } from "node:test";
import { buildNarrative, FiveW } from "../src/core/narrative";

const T = { officer: "Officer", report: "Incident Report", supervisor: "Sergeant" } as never;
const w: FiveW = {
  incidentType: "assault", date: "2026-11-28", location: "Elm Street",
  who: [{ id: "1", name: "Dana Ruiz", role: "victim" }],
  facts: [
    { id: "a", text: "dispatch advised of a disturbance", attribution: "observed", time: "21:42" },
    { id: "b", text: "I arrived and saw Ruiz holding a towel to her eye", attribution: "observed", time: "21:49" },
    { id: "c", text: "Hale pushed her into the door frame", attribution: "reported", source: "Ruiz", time: "21:52" },
    { id: "d", text: "The door frame was cracked", attribution: "observed", time: "21:58" },
  ],
  actions: ["I requested EMS"], disposition: "Report taken",
};

test("names, I and acronyms keep their capitals; common words are lowercased mid-sentence", () => {
  const t = buildNarrative(w, { person: "first", timeFormat: "24h", terms: T });
  assert.match(t, /Ruiz stated Hale pushed her/);
  assert.match(t, /I observed the door frame was cracked/);
  assert.doesNotMatch(t, /observed i arrived|stated hale/);
});

test("first-person and dispatch facts stand on their own; no doubled I", () => {
  const t = buildNarrative(w, { person: "first", timeFormat: "24h", terms: T });
  assert.match(t, /2142 hours, dispatch advised of a disturbance\./);
  assert.match(t, /2149 hours, I arrived and saw Ruiz/);
  assert.match(t, / I requested EMS\./);
  assert.doesNotMatch(t, /I I |observed dispatch/);
});

test("third person turns the officer's own 'I' into their name", () => {
  const t = buildNarrative(w, { person: "third", timeFormat: "12h", terms: T, officerName: "Lee" });
  assert.match(t, /9:49 PM, Officer Lee arrived/);
  assert.match(t, /Officer Lee requested EMS/);
  assert.doesNotMatch(t, /\bI arrived|\bI requested/);
});

test("untimed facts follow the timed ones, and a leading 'A' is lowercased", () => {
  const t = buildNarrative({ ...w, facts: [
    { id: "x", text: "A black laptop bag was missing", attribution: "observed", time: "" },
    { id: "y", text: "Ruiz locked the car", attribution: "observed", time: "14:05" },
  ] }, { person: "first", timeFormat: "24h", terms: T });
  assert.match(t, /I observed a black laptop bag was missing/);
  assert.ok(t.indexOf("1405 hours") < t.indexOf("laptop bag"));
});
