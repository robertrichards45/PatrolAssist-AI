import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import type { AgentMsg } from "../src/api";
import { converse, Io, runTool } from "../src/core/agentCore";
import { applyUpdates, emptyLibrary, LawVersion } from "../src/core/lawSync";

let all: LawVersion[] = [];
for (const f of readdirSync("assets/law/")) all = all.concat(JSON.parse(readFileSync("assets/law/" + f, "utf8")).versions);
const lib = applyUpdates(emptyLibrary(), all).library;
function memIo() {
  const db = new Map<string, unknown>(); const reminders: string[] = []; let n = 0;
  const io: Io = { read: async (k, f) => (db.has(k) ? db.get(k) : f) as never, write: async (k, v) => { db.set(k, v); }, remind: async (d) => { reminders.push(d); return "r1"; }, uid: () => `id${++n}` };
  return { io, db, reminders };
}
const juris = ["US-TX", "US-FED"];
const call = (id: string, name: string, args: object) => ({ id, type: "function" as const, function: { name, arguments: JSON.stringify(args) } });

test("a described situation runs a law search on the phone and the answer shows the cited section", async () => {
  const { io } = memIo();
  const seen: AgentMsg[][] = [];
  const replies: AgentMsg[] = [
    { role: "assistant", content: "", tool_calls: [call("a", "search_law", { query: "resisting arrest" })] },
    { role: "assistant", content: "Pulling away during cuffing fits resisting arrest, Tex. Penal Code § 38.03." },
  ];
  const r = await converse([{ role: "user", content: "guy pulled his arm away when I went to cuff him" }], { lib, juris, io }, async (m) => { seen.push(m); return replies.shift()!; });
  const toolMsg = seen[1].at(-1)!;
  assert.equal(toolMsg.role, "tool");
  assert.match(toolMsg.content, /38\.03/);
  assert.match(toolMsg.content, /official_text_start/);
  assert.deepEqual(r.laws.map((l) => l.citation), ["Tex. Penal Code § 38.03"]);
  assert.equal(r.transcript.length, 4);
});

test("start_report saves a draft with the officer's facts and opens it", async () => {
  const { io, db } = memIo();
  const out = await runTool("start_report", { incident_type: "theft", location: "Corner Mart", facts: [{ text: "Loss prevention saw him conceal a phone", attribution: "reported", source: "Loss prevention" }, { text: "", attribution: "observed" }], actions: ["Detained subject"] }, { lib, juris, io });
  const reports = db.get("reports") as { w: { incidentType: string; facts: { text: string; attribution: string }[]; location: string; actions: string[] } }[];
  assert.equal(reports.length, 1);
  assert.equal(reports[0].w.incidentType, "theft");
  assert.equal(reports[0].w.facts.length, 1);
  assert.equal(reports[0].w.facts[0].attribution, "reported");
  assert.equal(out.effect?.href, "/reports/[id]");
  assert.ok(out.effect?.go);
});

test("add_note sets a reminder; unknown citations and tools fail safely", async () => {
  const { io, db, reminders } = memIo();
  await runTool("add_note", { text: "Court: Miller case", category: "Court", due_date: "2099-01-14" }, { lib, juris, io });
  assert.equal((db.get("notebook") as unknown[]).length, 1);
  assert.deepEqual(reminders, ["2099-01-14"]);
  assert.match(JSON.stringify((await runTool("read_law", { citation: "Tex. Penal Code § 99.99" }, { lib, juris, io })).result), /isn't in the law library/);
  assert.match(JSON.stringify((await runTool("nope", {}, { lib, juris, io })).result), /Unknown tool/);
});

test("search_law can be limited to one of the officer's jurisdictions, never others", async () => {
  const { io } = memIo();
  const fed = await runTool("search_law", { query: "false statements", jurisdiction: "US-FED" }, { lib, juris, io });
  assert.ok((fed.laws ?? []).every((l) => l.jurisdiction === "US-FED"));
  const other = await runTool("search_law", { query: "assault", jurisdiction: "US-FL" }, { lib, juris, io });
  assert.ok((other.laws ?? []).every((l) => juris.includes(l.jurisdiction)));
});

test("a runaway tool loop stops", async () => {
  const { io } = memIo();
  const r = await converse([{ role: "user", content: "x" }], { lib, juris, io }, async () => ({ role: "assistant", content: "", tool_calls: [call("z", "open_tool", { tool: "calc" })] }));
  assert.match(r.text, /too many steps/);
});

import { groundedSources, unverifiedCitations } from "../src/core/agentCore";

test("citation check: only citations a tool returned pass", () => {
  const src = ["Tex. Penal Code § 38.03", "O.C.G.A. § 40-6-391", "18 U.S.C. 1001", "10 U.S.C. 892", "Terry v. Ohio, 392 U.S. 1 (1968)", "Tex. Code Crim. Proc. art. 14.01"];
  assert.deepEqual(unverifiedCitations("That's resisting under Tex. Penal Code § 38.03 and maybe § 38.04.", src), ["§ 38.04"]);
  assert.deepEqual(unverifiedCitations("DUI is O.C.G.A. § 40-6-391; open container is O.C.G.A. § 40-6-253.", src), ["O.C.G.A. § 40-6-253"]);
  assert.deepEqual(unverifiedCitations("False statements: 18 U.S.C. § 1001. Also 18 U.S.C. 1505.", src), ["18 U.S.C. 1505"]);
  assert.deepEqual(unverifiedCitations("Under Article 92, failure to obey.", src), []);
  assert.deepEqual(unverifiedCitations("Under Article 128, assault.", src), ["Article 128"]);
  assert.deepEqual(unverifiedCitations("Terry v. Ohio allows a frisk; Arizona v. Johnson extends it to passengers.", src), ["Arizona v. Johnson"]);
  assert.deepEqual(unverifiedCitations("No citations here, just advice to check your policy.", src), []);
});

test("an invented citation gets one automatic retry, then is removed if still unsupported", async () => {
  const { io } = memIo();
  const sent: AgentMsg[][] = [];
  const replies: AgentMsg[] = [
    { role: "assistant", content: "", tool_calls: [call("a", "search_law", { query: "resisting arrest" })] },
    { role: "assistant", content: "Resisting is Tex. Penal Code § 38.03; evading is Tex. Penal Code § 99.99." },
    { role: "assistant", content: "Resisting is Tex. Penal Code § 38.03. Evading might be Tex. Penal Code § 99.99." },
  ];
  const r = await converse([{ role: "user", content: "pulled away and ran" }], { lib, juris, io }, async (m) => { sent.push(m); return replies.shift()!; });
  assert.match(sent[2].at(-1)!.content, /Automatic check/);
  assert.ok(!r.text.includes("99.99"));
  assert.match(r.text, /citation removed/);
  assert.deepEqual(r.unverified, ["§ 99.99"]);
  assert.match(r.text, /38\.03/);
});

test("case law comes only from the app's case library", async () => {
  const { io } = memIo();
  const out = await runTool("search_case_law", { topic: "frisk pat down reasonable suspicion" }, { lib, juris, io });
  const res = (out.result as { decisions: { case: string }[] }).decisions;
  assert.ok(res.some((x) => x.case.startsWith("Terry v. Ohio")));
  const t: AgentMsg[] = [{ role: "tool", tool_call_id: "x", content: JSON.stringify(out.result) }];
  assert.deepEqual(unverifiedCitations("Under Terry v. Ohio you may frisk.", groundedSources(t)), []);
});

test("search_law drops unrelated sections that merely share a word, and start_report says what's still needed", async () => {
  const { io } = memIo();
  const ga = ["US-GA", "US-FED"];
  const r = await runTool("search_law", { query: "open container", jurisdiction: "US-GA" }, { lib, juris: ga, io });
  const titles = (r.result as { title: string }[]).map((x) => x.title);
  assert.ok(titles[0].includes("open container"));
  assert.ok(!titles.some((t) => /household garbage|prescription containers/i.test(t)), titles.join(" | "));
  const rep = await runTool("start_report", { incident_type: "dui", facts: [{ text: "Vehicle swerving", attribution: "observed" }] }, { lib, juris: ga, io });
  const res = rep.result as { incident_type: string; still_needed: string[] };
  assert.equal(res.incident_type, "dui");
  assert.ok(res.still_needed.some((x) => /field sobriety/i.test(x)));
});

test("conversational report editing: correct, add, confirm before removing, undo, final reports locked", async () => {
  const { io, db } = memIo();
  const ga = ["US-GA", "US-FED"];
  await runTool("start_report", { incident_type: "dui", facts: [{ text: "Open beer in the console", attribution: "unknown" }, { text: "Driver swerved", attribution: "observed" }] }, { lib, juris: ga, io });
  const id = (db.get("reports") as { id: string }[])[0].id;
  const read = (await runTool("read_report", { report_id: id }, { lib, juris: ga, io })).result as { facts: { fact_id: string; text: string }[] };
  const beer = read.facts.find((f) => f.text.includes("beer"))!.fact_id;
  const swerve = read.facts.find((f) => f.text.includes("swerved"))!.fact_id;
  const up = (await runTool("update_report", { report_id: id, correct_facts: [{ fact_id: beer, text: "Passenger said the open beer was his", attribution: "reported", source: "passenger" }], add_facts: [{ text: "Stop at Main St and 5th Ave", attribution: "observed" }], location: "Main St and 5th Ave" }, { lib, juris: ga, io })).result as { updated: boolean; changes: string[] };
  assert.equal(up.updated, true);
  assert.equal(up.changes.length, 3);
  let rep = (db.get("reports") as { w: { facts: { text: string; source?: string }[]; location: string }; revisions: unknown[]; reviewedByOfficer: boolean }[])[0];
  assert.equal(rep.w.facts.length, 3);
  assert.equal(rep.w.facts[0].source, "passenger");
  assert.equal(rep.revisions.length, 1);
  // Removing needs the officer's confirmation first; nothing changes until then.
  const ask = (await runTool("update_report", { report_id: id, remove_fact_ids: [swerve] }, { lib, juris: ga, io })).result as { needs_confirmation: boolean; would_remove: string[] };
  assert.equal(ask.needs_confirmation, true);
  assert.deepEqual(ask.would_remove, ["Driver swerved"]);
  assert.equal((db.get("reports") as { w: { facts: unknown[] } }[])[0].w.facts.length, 3);
  await runTool("update_report", { report_id: id, remove_fact_ids: [swerve], confirmed: true }, { lib, juris: ga, io });
  assert.equal((db.get("reports") as { w: { facts: unknown[] } }[])[0].w.facts.length, 2);
  // Undo restores the facts exactly as they were.
  const undo = (await runTool("undo_report_change", { report_id: id }, { lib, juris: ga, io })).result as { undone: string };
  assert.match(undo.undone, /removed "Driver swerved"/);
  rep = (db.get("reports") as typeof rep[])[0];
  assert.equal(rep.w.facts.length, 3);
  // Final reports can't be changed by the assistant.
  const all = db.get("reports") as { status: string }[]; all[0].status = "final";
  assert.match(JSON.stringify((await runTool("update_report", { report_id: id, add_facts: [{ text: "x", attribution: "observed" }] }, { lib, juris: ga, io })).result), /locked/);
});

test("policy search returns department policy labeled as policy, not law; nothing when none are published", async () => {
  const { io, db } = memIo();
  const none = (await runTool("search_policies", { query: "pursuit" }, { lib, juris, io })).result as { found: number };
  assert.equal(none.found, 0);
  db.set("policy_library", { policies: [
    { number: "4.12", title: "Vehicle Pursuits", category: "Operations", version: 3, effective_date: "2026-06-01", status: "active", text: "4.12.1 Officers may initiate a pursuit only for a violent felony.\n\n4.12.2 A supervisor shall monitor every pursuit." },
    { number: "2.1", title: "Uniforms", category: "Admin", version: 1, effective_date: null, status: "active", text: "Wear the uniform." },
  ] });
  const r = (await runTool("search_policies", { query: "when can I start a vehicle pursuit" }, { lib, juris, io })).result as { policy: string; kind: string; excerpt: string }[];
  assert.equal(r[0].policy, "4.12 Vehicle Pursuits");
  assert.match(r[0].kind, /not law/);
  assert.equal(r.length, 1);
});

test("update_report ignores fields resent unchanged", async () => {
  const { io, db } = memIo();
  await runTool("start_report", { incident_type: "dui", location: "Georgia", facts: [{ text: "Swerving", attribution: "observed" }] }, { lib, juris, io });
  const id = (db.get("reports") as { id: string; w: { facts: { id: string }[] } }[])[0];
  const r = (await runTool("update_report", { report_id: id.id, location: "Georgia", disposition: "", correct_facts: [{ fact_id: id.w.facts[0].id, text: "Swerving", attribution: "observed", source: "" }] }, { lib, juris, io })).result as { updated: boolean };
  assert.equal(r.updated, false);
});

test("update_report rewords actions; removing an action needs confirmation", async () => {
  const { io, db } = memIo();
  await runTool("start_report", { incident_type: "theft", facts: [{ text: "x", attribution: "observed" }], actions: ["Found phone in left jacket pocket", "Released subject"] }, { lib, juris, io });
  const id = (db.get("reports") as { id: string }[])[0].id;
  const ask = (await runTool("update_report", { report_id: id, replace_actions: [{ index: 0, text: "" }] }, { lib, juris, io })).result as { needs_confirmation: boolean };
  assert.equal(ask.needs_confirmation, true);
  await runTool("update_report", { report_id: id, replace_actions: [{ index: 0, text: "" }, { index: 1, text: "Released subject with a citation" }], confirmed: true }, { lib, juris, io });
  assert.deepEqual((db.get("reports") as { w: { actions: string[] } }[])[0].w.actions, ["Released subject with a citation"]);
});

test("check_elements keeps elements whose quotes are in the official text and drops invented ones", async () => {
  const { io, db } = memIo();
  const out = await runTool("check_elements", {
    citation: "Tex. Penal Code § 30.02",
    elements: [
      { element: "Without the owner's consent", quote: "without the effective consent of the owner", status: "met", facts: "Owner says no one had permission (owner)" },
      { element: "Entered a habitation or building", quote: "enters a habitation, or a building ... not then open to the public", status: "met", facts: "Officer saw him climb through the window" },
      { element: "Intent to commit theft", quote: "with intent to commit a felony, theft, or an assault", status: "not_shown", facts: "" },
      { element: "Carried a burglary tool", quote: "possesses a burglary tool at night", status: "met", facts: "" },
    ],
    missing_facts: ["Anything taken or moved inside?"],
  }, { lib, juris, io });
  const r = out.result as { elements_checked: number; dropped: string[]; not_shown: string[] };
  assert.equal(r.elements_checked, 3);
  assert.deepEqual(r.dropped, ["Carried a burglary tool"]);
  assert.deepEqual(r.not_shown, ["Intent to commit theft"]);
  const saved = db.get("element_checks") as { id: string; elements: unknown[]; missing: string[] }[];
  assert.equal(saved[0].elements.length, 3);
  assert.equal(out.effect?.href, "/elements");
  assert.equal(out.effect?.params?.ids, saved[0].id);
});

test("check_elements with no real quotes is refused, and comparing shows both offenses", async () => {
  const { io } = memIo();
  const bad = await runTool("check_elements", { citation: "Tex. Penal Code § 30.05", elements: [{ element: "Made up", quote: "knowingly loiters near a school", status: "met" }] }, { lib, juris, io });
  assert.match(String((bad.result as { error: string }).error), /word for word/);
  const first = await runTool("check_elements", { citation: "Tex. Penal Code § 30.02", elements: [{ element: "Entered a building", quote: "enters a habitation, or a building", status: "met" }] }, { lib, juris, io });
  const second = await runTool("check_elements", { citation: "Tex. Penal Code § 30.05", compare_with: "Tex. Penal Code § 30.02", elements: [{ element: "Had notice entry was forbidden", quote: "had notice that the entry was forbidden", status: "not_shown" }] }, { lib, juris, io });
  assert.equal(second.effect?.label, "Compare elements");
  assert.equal(second.effect?.params?.ids, `${first.effect!.params!.ids},${(second.effect!.params!.ids).split(",")[1]}`);
  assert.equal(second.effect!.params!.ids.split(",").length, 2);
});

test("published decisions from the server come first, are citable, and a failed search falls back to the cards", async () => {
  const { io } = memIo();
  const hit = { case: "Rodriguez v. United States, 575 U.S. 348", case_name: "Rodriguez v. United States", citation: "575 U.S. 348", court: "Supreme Court of the United States", court_id: "scotus", date: "2015-04-21", url: "https://www.courtlistener.com/opinion/x/", excerpt: "prolonging a traffic stop" };
  const seen: string[][] = [];
  io.caseLaw = async (_q, j) => { seen.push(j); return { configured: true, results: [hit, { ...hit, case: "Smith v. State, 1 S.W.3d 2", court_id: "texapp" }] }; };
  const out = await runTool("search_case_law", { topic: "extend traffic stop dog sniff" }, { lib, juris, io });
  const d = (out.result as { decisions: { case: string; authority: string; link?: string }[] }).decisions;
  assert.equal(d[0].case, "Rodriguez v. United States, 575 U.S. 348");
  assert.match(d[0].authority, /Supreme Court/);
  assert.match(d[1].authority, /intermediate/);
  assert.deepEqual(seen[0], juris);
  const t: AgentMsg[] = [{ role: "tool", tool_call_id: "x", content: JSON.stringify(out.result) }];
  assert.deepEqual(unverifiedCitations("Rodriguez v. United States says you can't extend the stop.", groundedSources(t)), []);
  io.caseLaw = async () => { throw new Error("offline"); };
  const off = await runTool("search_case_law", { topic: "frisk reasonable suspicion" }, { lib, juris, io });
  const r = off.result as { decisions: { case: string }[]; note: string };
  assert.ok(r.decisions.some((x) => x.case.startsWith("Terry v. Ohio")));
  assert.match(r.note, /offline/);
});

test("functional app-control tools: bookmarks, qualifications, calculator, settings, documents, statements", async () => {
  const { io, db } = memIo();
  const bm = await runTool("bookmark_law", { citation: "Tex. Penal Code § 30.02", notes: "Burglary ref" }, { lib, juris, io });
  assert.equal((bm.result as { bookmarked: boolean }).bookmarked, true);
  const badBm = await runTool("bookmark_law", { citation: "Tex. Penal Code § 999.99" }, { lib, juris, io });
  assert.ok((badBm.result as { error: string }).error);
  const listBm = await runTool("list_bookmarks", {}, { lib, juris, io });
  assert.equal((listBm.result as { citation: string }[])[0].citation, "Tex. Penal Code § 30.02");

  const qual = await runTool("add_qualification", { name: "EVOC", expires: "2027-06-01" }, { lib, juris, io });
  assert.equal((qual.result as { saved: boolean }).saved, true);

  const calc = await runTool("calculate", { kind: "shift_length", a: "18:00", b: "06:30" }, { lib, juris, io });
  assert.match(String((calc.result as { shift_length: string }).shift_length), /12 h 30 min/);

  const setOk = await runTool("update_setting", { key: "theme", value: "dark" }, { lib, juris, io });
  assert.equal((setOk.result as { updated: boolean }).updated, true);
  assert.equal((db.get("settings") as { theme: string }).theme, "dark");
  const setBad = await runTool("update_setting", { key: "token", value: "hack" }, { lib, juris, io });
  assert.ok((setBad.result as { error: string }).error);

  const docs = await runTool("search_documents", { query: "Burglary" }, { lib, juris, io });
  assert.equal((docs.result as { bookmarks: unknown[] }).bookmarks.length, 1);

  const st = await runTool("start_statement", { mode: "verbatim", witness_name: "J. Doe", summary: "Saw suspect flee" }, { lib, juris, io });
  assert.equal((st.result as { practice_mode: boolean }).practice_mode, true);
  assert.equal(st.effect?.href, "/statements");
});
