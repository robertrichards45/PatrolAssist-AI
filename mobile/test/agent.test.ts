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
