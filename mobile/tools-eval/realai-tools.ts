/**
 * Real-AI conversation harness (tool side). The live server's model answers in a browser; this runs the
 * phone's real tools (law search on the shipped packs, reports, notes) for the tool calls it asked for.
 * Usage: node --import tsx tools-eval/realai-tools.ts <transcript.json> <JURIS,JURIS>
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import type { AgentMsg } from "../src/api";
import { groundedSources, Io, runTool, unverifiedCitations } from "../src/core/agentCore";
import { applyUpdates, emptyLibrary, LawVersion } from "../src/core/lawSync";

const [file, j] = process.argv.slice(2);
const juris = j.split(",");
let all: LawVersion[] = [];
for (const f of readdirSync("assets/law/")) all = all.concat(JSON.parse(readFileSync("assets/law/" + f, "utf8")).versions);
const lib = applyUpdates(emptyLibrary(), all.filter((v) => juris.includes(v.jurisdiction))).library;
const dbFile = file + ".db.json";
let db: Record<string, unknown> = {}; try { db = JSON.parse(readFileSync(dbFile, "utf8")); } catch { /* first run */ }
let n = 0;
const io: Io = { read: async (k, f) => (k in db ? db[k] : f) as never, write: async (k, v) => { db[k] = v; }, remind: async () => "r", uid: () => `id${Date.now()}${n++}` };
const t: AgentMsg[] = JSON.parse(readFileSync(file, "utf8"));
const last = t[t.length - 1];
(async () => {
  if (last.role === "assistant" && last.tool_calls?.length) {
    for (const c of last.tool_calls) {
      let args = {}; try { args = JSON.parse(c.function.arguments); } catch { /* bad args */ }
      const out = await runTool(c.function.name, args, { lib, juris, io });
      t.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(out.result) });
      console.log(`TOOL ${c.function.name} ${c.function.arguments} -> ${JSON.stringify(out.result).slice(0, 160)}`);
    }
    writeFileSync(file, JSON.stringify(t)); writeFileSync(dbFile, JSON.stringify(db));
  } else if (last.role === "assistant") {
    console.log("FINAL:\n" + last.content);
    console.log("UNVERIFIED:", JSON.stringify(unverifiedCitations(last.content, groundedSources(t))));
  }
})();
