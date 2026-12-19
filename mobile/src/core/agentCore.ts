/**
 * Conversational AI that takes action. The server relays the conversation to the model; the model asks for
 * tools; the PHONE runs them (law search over the official text stored here, the officer's own reports, notes and
 * qualifications) and sends the results back. So law answers are always grounded in the official text on the phone,
 * and nothing about the officer's reports or notes is stored on the server.
 */
import type { AgentMsg, ToolCall } from "../api";
import { guideFor, INCIDENT_GUIDES } from "./incidents";
import { LIVE_CALLS } from "./liveCalls";
import { LawEntry, LawLibrary } from "./lawSync";
import { searchLaw } from "./lawSearch";
import { offenseLevels } from "./lawText";
import { Attribution } from "./narrative";
import { newReport, Report } from "../reports";
import { toolById } from "../tools";

/** Storage and reminders, injected so this logic runs (and is tested) without the phone's native modules. */
export type Io = { read: <T>(key: string, fallback: T) => Promise<T>; write: <T>(key: string, v: T) => Promise<void>; remind: (dateIso: string, title: string, body: string) => Promise<string | null>; uid: () => string };
const KEYS = { reports: "reports", notes: "notebook", quals: "qualifications" } as const;

export type LawCard = { key: string; citation: string; title: string; jurisdiction: string; excerpt: string };
export type Effect = { label: string; href: string; params?: Record<string, string>; go?: boolean };
export type ToolOutcome = { result: unknown; effect?: Effect; laws?: LawCard[] };
export type Ctx = { lib: LawLibrary; juris: string[]; io: Io };

const excerpt = (t: string, n = 220) => (t.length <= n ? t : t.slice(0, t.lastIndexOf(" ", n)) + " …");
const card = (e: LawEntry): LawCard => ({ key: `${e.current.jurisdiction}|${e.current.citation}`, citation: e.current.citation, title: e.current.title, jurisdiction: e.current.jurisdiction, excerpt: excerpt(e.current.official_text) });
function findByCitation(lib: LawLibrary, juris: string[], citation: string): LawEntry | null {
  const c = citation.trim().toLowerCase().replace(/\s+/g, " ");
  for (const j of juris) { const e = lib.entries[`${j}|${citation.trim()}`]; if (e) return e; }
  return Object.values(lib.entries).find((e) => juris.includes(e.current.jurisdiction) && e.current.citation.toLowerCase() === c) ?? null;
}
const parse = (s: string): Record<string, unknown> => { try { return JSON.parse(s || "{}") as Record<string, unknown>; } catch { return {}; } };
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Run one tool the model asked for. Exported for tests. */
export async function runTool(name: string, args: Record<string, unknown>, ctx: Ctx): Promise<ToolOutcome> {
  switch (name) {
    case "search_law": {
      const j = str(args.jurisdiction);
      const juris = j && ctx.juris.includes(j) ? [j] : ctx.juris;
      const hits = searchLaw(ctx.lib, str(args.query), juris).map((f) => f.entry).filter((e): e is LawEntry => !!e).slice(0, 5);
      if (!hits.length) return { result: { found: 0, note: "No matching sections in the law library on this phone. Try other words." } };
      return {
        result: hits.map((e) => ({ citation: e.current.citation, jurisdiction: e.current.jurisdiction, title: e.current.title, offense_levels: offenseLevels(e.current.official_text), effective: e.current.effective_date, official_text_start: e.current.official_text.slice(0, 1200) })),
        laws: hits.map(card),
      };
    }
    case "read_law": {
      const e = findByCitation(ctx.lib, ctx.juris, str(args.citation));
      return e ? { result: { citation: e.current.citation, title: e.current.title, official_text: e.current.official_text.slice(0, 9000), source: e.current.official_source_url }, laws: [card(e)] } : { result: { error: "That citation isn't in the law library on this phone." } };
    }
    case "show_law": {
      const e = findByCitation(ctx.lib, ctx.juris, str(args.citation));
      if (!e) return { result: { error: "That citation isn't in the law library on this phone." } };
      const k = `${e.current.jurisdiction}|${e.current.citation}`;
      return { result: { shown: e.current.citation }, effect: { label: `Open ${e.current.citation}`, href: "/law", params: { cite: k }, go: true }, laws: [card(e)] };
    }
    case "start_report": {
      const type = INCIDENT_GUIDES.some((g) => g.id === args.incident_type) ? str(args.incident_type) : "supplemental";
      const r: Report = newReport(ctx.io.uid(), type);
      r.w.location = str(args.location);
      r.w.disposition = str(args.disposition);
      const facts = Array.isArray(args.facts) ? (args.facts as Record<string, unknown>[]) : [];
      r.w.facts = facts.filter((f) => str(f.text)).map((f) => ({ id: ctx.io.uid(), text: str(f.text), attribution: (["observed", "reported", "document", "estimate", "unknown"].includes(str(f.attribution)) ? f.attribution : "unknown") as Attribution, source: str(f.source) || undefined, time: /^\d{2}:\d{2}$/.test(str(f.time)) ? str(f.time) : undefined }));
      r.w.actions = Array.isArray(args.actions) ? (args.actions as unknown[]).map(str).filter(Boolean) : [];
      const all = await ctx.io.read<Report[]>(KEYS.reports, []);
      await ctx.io.write(KEYS.reports, [r, ...all]);
      return { result: { created: true, report_id: r.id, facts: r.w.facts.length, note: "The officer reviews and edits every fact before the narrative is final." }, effect: { label: "Open the report", href: "/reports/[id]", params: { id: r.id }, go: true } };
    }
    case "incident_checklist": {
      const g = guideFor(str(args.incident_type)) ?? INCIDENT_GUIDES.find((x) => x.label.toLowerCase().includes(str(args.incident_type).toLowerCase()));
      return g ? { result: { incident: g.label, document: g.items.map((i) => i.text), report_tips: g.reportTips }, effect: { label: "Open incident guide", href: "/incidents" } } : { result: { error: "No guide for that type.", types: INCIDENT_GUIDES.map((x) => x.id) } };
    }
    case "add_note": {
      const text = str(args.text); if (!text) return { result: { error: "Empty note." } };
      const due = /^\d{4}-\d{2}-\d{2}$/.test(str(args.due_date)) ? str(args.due_date) : undefined;
      const reminderId = due ? await ctx.io.remind(due, "PatrolAssist reminder", text) : null;
      const notes = await ctx.io.read<{ id: string }[]>(KEYS.notes, []);
      await ctx.io.write(KEYS.notes, [{ id: ctx.io.uid(), at: new Date().toISOString(), category: str(args.category) || "General", text, favorite: false, dueDate: due, reminderId }, ...notes]);
      return { result: { saved: true, reminder: due ? (reminderId ? `9:00 AM on ${due}` : "not set (date passed or notifications off)") : "none" }, effect: { label: "Open notebook", href: "/notebook" } };
    }
    case "list_qualifications": {
      const quals = await ctx.io.read<{ name: string; expires: string; completed: string }[]>(KEYS.quals, []);
      return { result: quals.length ? quals.map((q) => ({ name: q.name, completed: q.completed, expires: q.expires })) : { none: "No qualifications recorded yet." }, effect: { label: "Open qualifications", href: "/quals" } };
    }
    case "start_training": {
      const id = str(args.live_call);
      const call = LIVE_CALLS.find((c) => c.id === id);
      return call ? { result: { started: call.title }, effect: { label: `Start ${call.title}`, href: "/training/live", params: { id }, go: true } } : { result: { opened: "training" }, effect: { label: "Open training", href: "/training", go: true } };
    }
    case "open_tool": {
      const t = toolById(str(args.tool));
      return t ? { result: { opened: t.title }, effect: { label: `Open ${t.title}`, href: t.href, go: true } } : { result: { error: "Unknown tool." } };
    }
    default:
      return { result: { error: `Unknown tool ${name}` } };
  }
}

export type TurnResult = { text: string; transcript: AgentMsg[]; laws: LawCard[]; effects: Effect[] };

/**
 * One officer message, answered: the model may call tools several times before it replies.
 * `send` is the server call (injectable for tests).
 */
export async function converse(transcript: AgentMsg[], ctx: Ctx, send: (m: AgentMsg[]) => Promise<AgentMsg>): Promise<TurnResult> {
  let t = [...transcript];
  const laws = new Map<string, LawCard>(); const effects: Effect[] = [];
  for (let step = 0; step < 8; step++) {
    const reply = await send(t.slice(-40));
    const calls: ToolCall[] = reply.tool_calls ?? [];
    t = [...t, { role: "assistant", content: reply.content ?? "", ...(calls.length ? { tool_calls: calls } : {}) }];
    if (!calls.length) {
      // Show the sections the answer actually cites (or, if it cites none by name, the ones it read).
      const all = [...laws.values()];
      const cited = all.filter((l) => reply.content.includes(l.citation));
      return { text: reply.content, transcript: t, laws: cited.length ? cited : [], effects };
    }
    for (const c of calls) {
      const out = await runTool(c.function.name, parse(c.function.arguments), ctx).catch((e: Error) => ({ result: { error: e.message } }) as ToolOutcome);
      out.laws?.forEach((l) => laws.set(l.key, l));
      if (out.effect) effects.push(out.effect);
      t = [...t, { role: "tool", tool_call_id: c.id, content: JSON.stringify(out.result) }];
    }
  }
  return { text: "I took too many steps on that one. Ask me again, a bit more specifically.", transcript: t, laws: [...laws.values()].slice(0, 3), effects };
}
