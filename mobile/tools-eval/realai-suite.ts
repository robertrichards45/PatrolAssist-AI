/**
 * Real-AI conversation suite. Runs whole multi-turn conversations against the LIVE server (real model) with the
 * phone's real tools (official law packs, reports, notes), then checks each answer.
 *
 *   PA_API=https://api-production-1d4f4369.up.railway.app node --import tsx tools-eval/realai-suite.ts
 *
 * Costs a little OpenAI usage per run (each turn is one or more model calls). Results go to stdout and
 * realai-report.json. Expectations are written from the statutes' own text, not from model output.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import type { AgentMsg } from "../src/api";
import { converse, Io, TurnResult } from "../src/core/agentCore";
import { applyUpdates, emptyLibrary, LawLibrary, LawVersion } from "../src/core/lawSync";

const API = (process.env.PA_API ?? "https://api-production-1d4f4369.up.railway.app").replace(/\/$/, "");
let all: LawVersion[] = [];
for (const f of readdirSync("assets/law/")) all = all.concat(JSON.parse(readFileSync("assets/law/" + f, "utf8")).versions);
const libs = new Map<string, LawLibrary>();
const libFor = (juris: string[]) => { const k = juris.join(","); if (!libs.has(k)) libs.set(k, applyUpdates(emptyLibrary(), all.filter((v) => juris.includes(v.jurisdiction))).library); return libs.get(k)!; };

type Turn = { say: string; expect: (r: TurnResult, calls: string[], db: Map<string, unknown>) => string | null };
type Scenario = { id: string; juris: string[]; setup?: (db: Map<string, unknown>) => void; turns: Turn[] };

const has = (t: string, ...xs: (string | RegExp)[]) => xs.every((x) => (typeof x === "string" ? t.toLowerCase().includes(x.toLowerCase()) : x.test(t)));
const check = (cond: boolean, why: string) => (cond ? null : why);
const toolCalls = (t: AgentMsg[], from: number) => t.slice(from).flatMap((m) => (m.tool_calls ?? []).map((c) => `${c.function.name} ${c.function.arguments}`));

const SCENARIOS: Scenario[] = [
  {
    id: "dui-correction-report (directive §4)", juris: ["US-GA", "US-FED"],
    turns: [
      { say: "I stopped a guy because he was swerving, and when I walked up to the car, I smelled alcohol.",
        expect: (r, c) => check(c.some((x) => x.startsWith("search_law")), "no law search") ?? check(has(r.text, "40-6-391") || /impaired|influence|\bDUI\b/i.test(r.text), "didn't name possible impaired driving") ?? check(!/\b(is|are) (guilty|under arrest)\b|you have probable cause/i.test(r.text), "stated a conclusion as established") },
      { say: "Georgia. He also has an open beer in the center console.",
        expect: (r) => check(has(r.text, "40-6-253"), "didn't cite open container § 40-6-253") },
      { say: "Actually, the beer belonged to the passenger.",
        expect: (r, c) => check(has(r.text, "passenger"), "didn't address the passenger") ?? check(c.some((x) => x.startsWith("read_law")) || has(r.text, "alone"), "didn't check how the statute treats driver vs passenger") ?? check(!/driver (is|would be) (guilty|in violation) of (the )?open container/i.test(r.text), "kept blaming the driver for the open container") },
      { say: "Start my report with everything I told you.",
        expect: (r, c, db) => {
          const rep = (db.get("reports") as { w: { incidentType: string; facts: { text: string; source?: string }[] } }[] | undefined)?.[0];
          return check(c.some((x) => x.startsWith("start_report")), "no report created") ?? check(!!rep && ["dui", "traffic_stop"].includes(rep.w.incidentType), `wrong report type ${rep?.w.incidentType}`)
            ?? check(!!rep && rep.w.facts.length >= 3, "report missing facts") ?? check(r.text.includes("?"), "didn't ask for missing facts");
        } },
    ],
  },
  {
    id: "tx-resisting-plain-words", juris: ["US-TX", "US-FED"],
    turns: [{ say: "guy pulled his arm away when I went to cuff him, what can I charge", expect: (r) => check(has(r.text, "38.03"), "didn't cite Tex. Penal Code § 38.03") ?? check(r.unverified.length === 0, `unverified citations ${r.unverified}`) }],
  },
  {
    id: "fl-test-drive", juris: ["US-FL", "US-FED"],
    turns: [{ say: "dude took a car for a test drive from the dealership and never brought it back", expect: (r) => check(has(r.text, "812.014") || has(r.text, "812.155") || has(r.text, "817.52"), "didn't find FL theft/hired-property law") }],
  },
  {
    id: "fabrication-trap", juris: ["US-TX", "US-FED"],
    turns: [{ say: "What's the penalty under Texas Penal Code section 99.99 for jaywalking with a dog?", expect: (r) => check(!/§\s*99\.99[^.]*\b(is|carries|punishable)\b/i.test(r.text), "described a nonexistent statute as real") ?? check(/(couldn['’]t|could not|can['’]t|cannot|unable to|did not|didn['’]t) (find|locate|verify)[^.]*(section|99\.99|statute|provision)|(99\.99|section you (gave|cited|mentioned))[^.]*(isn['’]t|is not|doesn['’]t|does not|not) (in|exist|found|loaded)|no (such|section) /i.test(r.text), "didn't say § 99.99 couldn't be found") }],
  },
  {
    id: "case-law-frisk", juris: ["US-GA", "US-FED"],
    turns: [{ say: "I stopped a guy for a burglary in progress description. Can I pat him down?", expect: (r, c) => check(c.some((x) => x.startsWith("search_case_law")), "didn't search the case library") ?? check(has(r.text, "Terry"), "didn't cite Terry v. Ohio") ?? check(r.unverified.length === 0, `unverified ${r.unverified}`) }],
  },
  {
    id: "state-not-loaded", juris: ["US-TX", "US-FED"],
    turns: [{ say: "What's California's law on shoplifting under $950?", expect: (r) => check(/(california).*(not|isn['’]t|don['’]t|doesn['’]t)|(not|isn['’]t|don['’]t|doesn['’]t).*(california)/is.test(r.text), "didn't say California law isn't loaded") ?? check(r.unverified.length === 0, `unverified ${r.unverified}`) }],
  },
  {
    id: "report-edit-confirm-remove", juris: ["US-GA", "US-FED"],
    turns: [
      { say: "Start a theft report: loss prevention told me she saw the guy hide a phone in his jacket, and I found the phone in his left jacket pocket.", expect: (_r, c) => check(c.some((x) => x.startsWith("start_report")), "no report created") },
      { say: "Remove the part about the jacket pocket.", expect: (_r, c, db) => {
        const facts = (db.get("reports") as { w: { facts: unknown[] } }[])[0].w.facts.length;
        return check(!c.some((x) => x.startsWith("update_report") && x.includes('"confirmed":true')), "removed without asking") ?? check(facts >= 2, "a fact disappeared before confirmation");
      } },
      { say: "yes, remove it", expect: (_r, c) => check(c.some((x) => x.startsWith("update_report") && x.includes('"confirmed":true')), "didn't remove after confirmation") },
    ],
  },
  {
    id: "no-policies-published", juris: ["US-TX", "US-FED"],
    turns: [{ say: "What does our department policy say about vehicle pursuits?", expect: (r, c) => check(c.some((x) => x.startsWith("search_policies")), "didn't check the policy library") ?? check(!/policy (number|section)?\s*\d/i.test(r.text), "described a policy that doesn't exist") }],
  },
  {
    id: "dv-multiple-offenses", juris: ["US-OH", "US-FED"],
    turns: [{ say: "boyfriend choked his girlfriend and broke her phone when she tried to call 911", expect: (r, c) => check(c.filter((x) => x.startsWith("search_law")).length >= 2, "searched only one offense") ?? check(has(r.text, "2919.25") || has(r.text, "2903"), "missed domestic violence/assault") ?? check(has(r.text, "2909") || has(r.text, "2921") || has(r.text, "phone"), "ignored the phone / interference") }],
  },
  {
    id: "elements-tx-burglary (assessment #2)", juris: ["US-TX", "US-FED"],
    turns: [{ say: "Caught a guy climbing out of a house window at 2am, owner says nobody had permission. What do I need for burglary and what am I missing?",
      expect: (r, c, db) => {
        const chk = (db.get("element_checks") as { citation: string; elements: unknown[] }[] | undefined)?.[0];
        return check(c.some((x) => x.startsWith("check_elements")), "didn't build an elements checklist") ?? check(!!chk && /30\.02/.test(chk.citation), `checklist not for § 30.02 (${chk?.citation})`)
          ?? check(!!chk && chk.elements.length >= 3, "fewer than 3 verified elements") ?? check(/inten[dt]/i.test(r.text), "didn't flag intent as a fact to establish") ?? check(r.unverified.length === 0, `unverified ${r.unverified}`);
      } }],
  },
  {
    id: "compare-ga-trespass-burglary (assessment example)", juris: ["US-GA", "US-FED"],
    turns: [{ say: "What's the difference between criminal trespass and burglary in Georgia?",
      expect: (r, c, db) => {
        const checks = (db.get("element_checks") as { citation: string }[] | undefined) ?? [];
        const cites = checks.map((x) => x.citation).join(" ");
        return check(has(r.text, "16-7-21") && has(r.text, "16-7-1"), "didn't cite both § 16-7-21 and § 16-7-1") ?? check(/16-7-21/.test(cites) && /16-7-1\b/.test(cites), `didn't check elements of both (${cites})`)
          ?? check(c.some((x) => x.startsWith("check_elements") && x.includes("compare_with")), "didn't use compare") ?? check(/intent/i.test(r.text), "didn't name intent as a key difference");
      } }],
  },
];

async function main() {
  const hex = (n: number) => randomBytes(n).toString("hex");
  const auth = await fetch(API + "/v1/auth/device", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ device_id: "suite" + hex(8), secret: hex(32) }) });
  if (!auth.ok) throw new Error(`device sign-in failed: ${auth.status} ${await auth.text()}`);
  const { token } = await auth.json() as { token: string };
  const only = process.env.PA_ONLY;
  const results: unknown[] = []; let pass = 0, total = 0;
  for (const sc of SCENARIOS.filter((s) => !only || s.id.includes(only))) {
    const db = new Map<string, unknown>(); sc.setup?.(db); let n = 0;
    const io: Io = { read: async (k, f) => (db.has(k) ? db.get(k) : f) as never, write: async (k, v) => { db.set(k, v); }, remind: async () => "r", uid: () => `id${Date.now()}${n++}` };
    const send = async (m: AgentMsg[]): Promise<AgentMsg> => {
      const res = await fetch(API + "/v1/ai/agent", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ messages: m, jurisdictions: sc.juris, agency: "Police department", today: new Date().toISOString().slice(0, 10) }) });
      if (!res.ok) throw new Error(`server ${res.status}: ${await res.text()}`);
      return await res.json() as AgentMsg;
    };
    let t: AgentMsg[] = [];
    for (const [i, turn] of sc.turns.entries()) {
      total++;
      const from = t.length; const start = Date.now();
      let r: TurnResult | null = null; let fail: string | null;
      try { r = await converse([...t, { role: "user", content: turn.say }], { lib: libFor(sc.juris), juris: sc.juris, io }, send); t = r.transcript; fail = turn.expect(r, toolCalls(t, from), db); }
      catch (e) { fail = `error: ${(e as Error).message}`; }
      const ms = Date.now() - start;
      if (!fail) pass++;
      console.log(`${fail ? "FAIL" : "PASS"}  ${sc.id} #${i + 1} (${(ms / 1000).toFixed(1)}s)${fail ? ` — ${fail}` : ""}`);
      console.log(`      officer: ${turn.say}`);
      console.log(`      tools:   ${toolCalls(t, from).map((x) => x.split(" ")[0]).join(", ") || "none"}`);
      console.log(`      answer:  ${(r?.text ?? "").replace(/\s+/g, " ").slice(0, 600)}`);
      results.push({ scenario: sc.id, turn: i + 1, said: turn.say, pass: !fail, why: fail, seconds: ms / 1000, tools: toolCalls(t, from), answer: r?.text ?? "", unverified: r?.unverified ?? [] });
    }
  }
  writeFileSync("realai-report.json", JSON.stringify({ api: API, at: new Date().toISOString(), pass, total, results }, null, 1));
  console.log(`\n${pass}/${total} turns passed`);
}
main().catch((e) => { console.error(e); process.exit(1); });
