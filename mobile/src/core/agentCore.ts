/**
 * Conversational AI that takes action. The server relays the conversation to the model; the model asks for
 * tools; the PHONE runs them (law search over the official text stored here, the officer's own reports, notes and
 * qualifications) and sends the results back. So law answers are always grounded in the official text on the phone,
 * and nothing about the officer's reports or notes is stored on the server.
 */
import type { AgentMsg, CaseHit, ToolCall } from "../api";
import { guideFor, INCIDENT_GUIDES } from "./incidents";
import { CARDS } from "./lessons";
import { LIVE_CALLS } from "./liveCalls";
import { daysBetween, feetPerSecond, feetToMeters, hoursText, kphToMph, minutesBetween, mphToKph, overtime } from "./calculators";
import { LawEntry, LawLibrary, UserReference } from "./lawSync";
import { searchLaw } from "./lawSearch";
import { offenseLevels } from "./lawText";
import { Attribution, Fact, FiveW } from "./narrative";
import { newReport, Report } from "../reports";
import { toolById } from "../tools";

/** Storage and reminders, injected so this logic runs (and is tested) without the phone's native modules. */
export type Io = {
  read: <T>(key: string, fallback: T) => Promise<T>; write: <T>(key: string, v: T) => Promise<void>; remind: (dateIso: string, title: string, body: string) => Promise<string | null>; uid: () => string;
  /** Published court decisions from the server (CourtListener). Optional: offline or unconfigured, the built-in cards are used. */
  caseLaw?: (query: string, jurisdictions: string[]) => Promise<{ configured: boolean; results: CaseHit[] }>;
};
/** What a court's decision means for an officer in these jurisdictions, by court. */
function authorityOf(courtId: string): string {
  if (courtId === "scotus") return "U.S. Supreme Court: binding on every U.S. court on federal constitutional questions. A state can give more protection under its own constitution or statutes.";
  if (/^ca\d+$|^cadc$/.test(courtId)) return "Federal court of appeals: binding on federal courts in its circuit on federal questions; state courts often follow it but aren't bound.";
  if (courtId === "armfor") return "Court of Appeals for the Armed Forces: binding in military courts.";
  if (/app|ctapp|super|commw|distct/.test(courtId)) return "State intermediate appeals court: generally followed in that state unless the state's highest court says otherwise.";
  return "State highest court: binding in that state on state law.";
}
const KEYS = { reports: "reports", notes: "notebook", quals: "qualifications", policies: "policy_library", checks: "element_checks", settings: "settings" } as const;

/** One offense broken into its elements: each element quotes the official text, checked word for word on the phone. */
export type ElementStatus = "met" | "not_shown" | "contradicted" | "unclear";
export type ElementCheck = {
  id: string; at: string; key: string; citation: string; title: string; jurisdiction: string;
  elements: { element: string; quote: string; status: ElementStatus; facts: string }[];
  missing: string[]; exceptions: { text: string; quote: string }[]; rejected: string[];
};
/** Normalize for quote matching: case, whitespace, curly quotes, dashes. */
export const normText = (t: string) => t.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/\s+/g, " ").trim();
/** True when every part of `quote` (split at ellipses) appears in the official text, in order, and the quote has substance. */
export function quoteInText(quote: string, official: string): boolean {
  const parts = normText(quote).replace(/^["'\s]+|["'\s]+$/g, "").split(/\s*(?:\.\.\.|\u2026)\s*/).filter(Boolean);
  if (!parts.length || parts.join(" ").length < 8) return false;
  const text = normText(official);
  let from = 0;
  for (const p of parts) { const i = text.indexOf(p, from); if (i < 0) return false; from = i + p.length; }
  return true;
}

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
      // Keep the top two matches, then only further sections whose titles contain the query's words, so the model
      // isn't handed unrelated laws that merely contain a search word ("garbage containers" for "open container").
      const STOP = new Set(["the", "and", "for", "with", "from", "under", "law", "laws", "statute", "offense", "crime"]);
      const qw = (str(args.query).toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => !STOP.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, ""));
      const overlap = (title: string) => { const t = title.toLowerCase(); return qw.length ? qw.filter((w) => t.includes(w)).length / qw.length : 0; };
      const hits = searchLaw(ctx.lib, str(args.query), juris).map((f) => f.entry).filter((e): e is LawEntry => !!e)
        .filter((e, i) => i < 2 || overlap(e.current.title) >= (qw.length <= 2 ? 1 : 0.67)).slice(0, 5);
      if (!hits.length) return { result: { found: 0, note: "No matching sections in the law library on this phone. Try other words." } };
      return {
        result: hits.map((e) => ({ citation: e.current.citation, jurisdiction: e.current.jurisdiction, title: e.current.title, offense_levels: offenseLevels(e.current.official_text), effective: e.current.effective_date, official_text_start: e.current.official_text.slice(0, 1200) })),
        laws: hits.map(card),
      };
    }
    case "search_case_law": {
      const topic = str(args.topic);
      const words = topic.toLowerCase().match(/[a-z]{3,}/g) ?? [];
      const cards = CARDS.filter((c) => c.cite).map((c) => {
        const hay = `${c.front} ${c.back} ${c.cite} ${c.deck}`.toLowerCase();
        return { c, n: words.filter((w) => hay.includes(w)).length };
      }).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 3)
        .map(({ c }) => ({ case: c.cite, holding: c.back, question: c.front, authority: c.cite!.includes("U.S.") ? authorityOf("scotus") : "Military authority (UCMJ).", source: "PatrolAssist case card", review_status: "Educational summary pending qualified legal review." }));
      let online: Record<string, string>[] = []; let note = "";
      if (ctx.io.caseLaw) {
        try {
          const r = await ctx.io.caseLaw(topic, ctx.juris);
          if (r.configured) online = r.results.map((h) => ({ case: h.case, court: h.court, date: h.date, excerpt_from_opinion: h.excerpt, link: h.url, authority: authorityOf(h.court_id), source: "CourtListener (published opinion)" }));
          else note = "Only the app's built-in case cards are available right now.";
        } catch { note = "The online case law search didn't answer (offline?). Only the built-in case cards were searched."; }
      }
      const hits = [...online.slice(0, 5), ...cards.filter((c) => !online.some((o) => o.case.toLowerCase().startsWith(String(c.case).split(",")[0].toLowerCase())))];
      if (!hits.length) return { result: { found: 0, note: `No decision found on this topic. Don't cite one. ${note}`.trim() } };
      return { result: { decisions: hits, how_to_use: "Cite only these cases, by the name given. Opinion excerpts are search snippets, not holdings: describe what a case decided only from a case card's holding or a clear excerpt, and point the officer to the link for the full opinion. Prefer U.S. Supreme Court and the officer's own state courts.", ...(note ? { note } : {}) } };
    }
    case "read_law": {
      const e = findByCitation(ctx.lib, ctx.juris, str(args.citation));
      return e ? { result: { citation: e.current.citation, title: e.current.title, official_text: e.current.official_text.slice(0, 9000), source: e.current.official_source_url }, laws: [card(e)] } : { result: { error: "That citation isn't in the law library on this phone." } };
    }
    case "check_elements": {
      const e = findByCitation(ctx.lib, ctx.juris, str(args.citation));
      if (!e) return { result: { error: "That citation isn't in the law library on this phone. Find it with search_law first." } };
      const official = e.current.official_text;
      const STATUS: ElementStatus[] = ["met", "not_shown", "contradicted", "unclear"];
      const given = (Array.isArray(args.elements) ? (args.elements as Record<string, unknown>[]) : []).map((x) => ({
        element: str(x.element).trim(), quote: str(x.quote).trim(),
        status: (STATUS.includes(str(x.status) as ElementStatus) ? str(x.status) : "unclear") as ElementStatus, facts: str(x.facts).trim(),
      })).filter((x) => x.element);
      const elements = given.filter((x) => quoteInText(x.quote, official));
      const rejected = given.filter((x) => !elements.includes(x)).map((x) => x.element);
      if (!elements.length) return { result: { error: "None of the element quotes match the official text word for word. Call read_law and quote the statute exactly (use ... between separate parts)." } };
      const exceptions = (Array.isArray(args.exceptions) ? (args.exceptions as Record<string, unknown>[]) : [])
        .map((x) => ({ text: str(x.text).trim(), quote: str(x.quote).trim() })).filter((x) => x.text && quoteInText(x.quote, official));
      const check: ElementCheck = {
        id: ctx.io.uid(), at: new Date().toISOString(), key: `${e.current.jurisdiction}|${e.current.citation}`, citation: e.current.citation, title: e.current.title,
        jurisdiction: e.current.jurisdiction, elements, missing: (Array.isArray(args.missing_facts) ? (args.missing_facts as unknown[]).map(str).filter(Boolean) : []).slice(0, 12), exceptions, rejected,
      };
      const prev = await ctx.io.read<ElementCheck[]>(KEYS.checks, []);
      await ctx.io.write(KEYS.checks, [check, ...prev].slice(0, 12));
      // Comparing: show this check next to the most recent check of the offense it's compared with.
      const other = str(args.compare_with) ? prev.find((p) => p.citation.toLowerCase() === str(args.compare_with).trim().toLowerCase()) : undefined;
      const ids = other ? `${other.id},${check.id}` : check.id;
      return {
        result: {
          citation: check.citation, elements_checked: elements.length,
          met: elements.filter((x) => x.status === "met").map((x) => x.element),
          not_shown: elements.filter((x) => x.status === "not_shown" || x.status === "unclear").map((x) => x.element),
          contradicted: elements.filter((x) => x.status === "contradicted").map((x) => x.element),
          ...(rejected.length ? { dropped: rejected, dropped_reason: "These quotes weren't found word for word in the official text, so they aren't shown. Re-read with read_law and call again if they matter." } : {}),
          next: "The checklist is on the officer's screen. Answer in a few lines: which elements the facts cover, which are missing, and the facts to get. It's a potential offense, not a charging decision.",
        },
        effect: { label: other ? "Compare elements" : "Open elements checklist", href: "/elements", params: { ids } },
        laws: [card(e)],
      };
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
      const guide = guideFor(type);
      return { result: { created: true, report_id: r.id, incident_type: type, facts_saved: r.w.facts.map((f) => `${f.text} [${f.attribution}${f.source ? `, ${f.source}` : ""}]`), still_needed: guide?.items.map((i) => i.text) ?? [], next: "Tell the officer the report is started, then ask about the most important still_needed items they haven't given. The officer reviews and edits every fact before the narrative is final." }, effect: { label: "Open the report", href: "/reports/[id]", params: { id: r.id }, go: true } };
    }
    case "list_reports": {
      const all = await ctx.io.read<Report[]>(KEYS.reports, []);
      return { result: all.length ? all.slice(0, 10).map((r) => ({ report_id: r.id, incident_type: r.w.incidentType, date: r.w.date, location: r.w.location, facts: r.w.facts.length, status: r.status, updated: r.updatedAt })) : { none: "No reports on this phone yet." } };
    }
    case "read_report": {
      const r = (await ctx.io.read<Report[]>(KEYS.reports, [])).find((x) => x.id === str(args.report_id));
      if (!r) return { result: { error: "No report with that id. Use list_reports." } };
      return { result: { report_id: r.id, status: r.status, incident_type: r.w.incidentType, date: r.w.date, location: r.w.location, case_number: r.w.caseNumber ?? "", people: r.w.who, facts: r.w.facts.map((f) => ({ fact_id: f.id, text: f.text, attribution: f.attribution, source: f.source ?? "", time: f.time ?? "" })), actions: r.w.actions.map((text, index) => ({ index, text })), disposition: r.w.disposition, narrative_written: !!r.narrative.trim(), assistant_changes: r.revisions?.length ?? 0 } };
    }
    case "update_report": {
      const all = await ctx.io.read<Report[]>(KEYS.reports, []);
      const i = all.findIndex((x) => x.id === str(args.report_id));
      if (i < 0) return { result: { error: "No report with that id. Use list_reports." } };
      const r = all[i];
      if (r.status === "final") return { result: { error: "This report is marked final and locked. The officer has to reopen it in Report Writer to change it." } };
      const remove = Array.isArray(args.remove_fact_ids) ? (args.remove_fact_ids as unknown[]).map(str) : [];
      const actEdits = (Array.isArray(args.replace_actions) ? (args.replace_actions as Record<string, unknown>[]) : [])
        .map((a) => ({ index: Number(a.index), text: str(a.text).trim() })).filter((a) => Number.isInteger(a.index) && a.index >= 0 && a.index < r.w.actions.length);
      const actRemovals = actEdits.filter((a) => !a.text);
      if ((remove.length || actRemovals.length) && args.confirmed !== true) {
        // Removing facts or actions loses the officer's information: the officer confirms first.
        return { result: { needs_confirmation: true, would_remove: [...r.w.facts.filter((f) => remove.includes(f.id)).map((f) => f.text), ...actRemovals.map((a) => `action: ${r.w.actions[a.index]}`)], next: "Ask the officer to confirm removing these. Only after they say yes, call update_report again with confirmed: true." } };
      }
      const before: FiveW = JSON.parse(JSON.stringify(r.w));
      const w = r.w; const changes: string[] = [];
      const att = (v: unknown, d: Attribution): Attribution => (["observed", "reported", "document", "estimate", "unknown"].includes(str(v)) ? (v as Attribution) : d);
      for (const f of Array.isArray(args.correct_facts) ? (args.correct_facts as Record<string, unknown>[]) : []) {
        const cur = w.facts.find((x) => x.id === str(f.fact_id)); if (!cur) continue;
        const old = cur.text; const was = JSON.stringify(cur);
        if (str(f.text)) cur.text = str(f.text);
        if (f.attribution !== undefined) cur.attribution = att(f.attribution, cur.attribution);
        if (f.source !== undefined && (str(f.source) || undefined) !== cur.source) cur.source = str(f.source) || undefined;
        if (/^\d{2}:\d{2}$/.test(str(f.time))) cur.time = str(f.time);
        if (JSON.stringify(cur) !== was) changes.push(old === cur.text ? `updated details of "${cur.text}"` : `corrected "${old}" to "${cur.text}"`);
      }
      if (remove.length) { const gone = w.facts.filter((f) => remove.includes(f.id)); w.facts = w.facts.filter((f) => !remove.includes(f.id)); gone.forEach((f) => changes.push(`removed "${f.text}"`)); }
      for (const f of Array.isArray(args.add_facts) ? (args.add_facts as Record<string, unknown>[]) : []) {
        if (!str(f.text)) continue;
        const nf: Fact = { id: ctx.io.uid(), text: str(f.text), attribution: att(f.attribution, "unknown"), source: str(f.source) || undefined, time: /^\d{2}:\d{2}$/.test(str(f.time)) ? str(f.time) : undefined };
        w.facts.push(nf); changes.push(`added "${nf.text}"`);
      }
      for (const a of actEdits.filter((x) => x.text && x.text !== w.actions[x.index])) { changes.push(`reworded action "${w.actions[a.index]}" to "${a.text}"`); w.actions[a.index] = a.text; }
      if (actRemovals.length) { const drop = new Set(actRemovals.map((a) => a.index)); w.actions.filter((_, k) => drop.has(k)).forEach((a) => changes.push(`removed action "${a}"`)); w.actions = w.actions.filter((_, k) => !drop.has(k)); }
      for (const a of Array.isArray(args.add_actions) ? (args.add_actions as unknown[]).map(str).filter(Boolean) : []) { w.actions.push(a); changes.push(`added action "${a}"`); }
      // Models often resend fields they didn't mean to change; only real changes count.
      if (str(args.location) && str(args.location) !== w.location) { w.location = str(args.location); changes.push(`location set to "${w.location}"`); }
      if (str(args.case_number) && str(args.case_number) !== (w.caseNumber ?? "")) { w.caseNumber = str(args.case_number); changes.push(`case number set to "${w.caseNumber}"`); }
      if (str(args.disposition) && str(args.disposition) !== w.disposition) { w.disposition = str(args.disposition); changes.push(`disposition set to "${w.disposition}"`); }
      if (!changes.length) return { result: { updated: false, note: "Nothing to change." } };
      const summary = changes.join("; ");
      all[i] = { ...r, w, updatedAt: new Date().toISOString(), reviewedByOfficer: false, revisions: [...(r.revisions ?? []), { at: new Date().toISOString(), summary, before }].slice(-30) };
      await ctx.io.write(KEYS.reports, all);
      return { result: { updated: true, changes, facts_now: w.facts.map((f) => `${f.text} [${f.attribution}${f.source ? `, ${f.source}` : ""}]`), note: "Saved. The narrative needs rebuilding and the officer's review before it's final. The officer can undo this change." }, effect: { label: "Open the report", href: "/reports/[id]", params: { id: r.id } } };
    }
    case "undo_report_change": {
      const all = await ctx.io.read<Report[]>(KEYS.reports, []);
      const i = all.findIndex((x) => x.id === str(args.report_id));
      const r = all[i];
      if (!r) return { result: { error: "No report with that id." } };
      const last = r.revisions?.at(-1);
      if (!last) return { result: { error: "No assistant changes to undo on this report." } };
      if (r.status === "final") return { result: { error: "This report is final and locked." } };
      all[i] = { ...r, w: last.before, updatedAt: new Date().toISOString(), reviewedByOfficer: false, revisions: r.revisions!.slice(0, -1) };
      await ctx.io.write(KEYS.reports, all);
      return { result: { undone: last.summary } };
    }
    case "search_policies": {
      const lib = await ctx.io.read<{ policies: { number: string; title: string; text: string; version: number; effective_date: string | null; status: string; category: string }[] }>(KEYS.policies, { policies: [] });
      if (!lib.policies.length) return { result: { found: 0, note: "No department policies on this phone. The officer's department publishes them through the Department screen. Don't describe any policy." } };
      const words = (str(args.query).toLowerCase().match(/[a-z0-9]{3,}/g) ?? []);
      const scored = lib.policies.map((p) => {
        const paras = p.text.split(/\n\s*\n|\n(?=\d+(?:\.\d+)*\s)/);
        const best = paras.map((t) => ({ t, n: words.filter((w) => t.toLowerCase().includes(w)).length })).sort((a, b) => b.n - a.n)[0];
        const n = words.filter((w) => `${p.number} ${p.title} ${p.category}`.toLowerCase().includes(w)).length * 2 + (best?.n ?? 0);
        return { p, n, excerpt: (best?.t ?? p.text).slice(0, 900) };
      }).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 3);
      if (!scored.length) return { result: { found: 0, note: "No matching department policy. Don't describe one." } };
      return { result: scored.map(({ p, excerpt }) => ({ policy: `${p.number} ${p.title}`, kind: "Department policy: an agency rule, not law", version: p.version, effective: p.effective_date, status: p.status, excerpt })) };
    }
    case "search_notes": {
      const notes = await ctx.io.read<{ at: string; category: string; text: string; dueDate?: string }[]>(KEYS.notes, []);
      const words = (str(args.query).toLowerCase().match(/[a-z0-9]{3,}/g) ?? []);
      const hits = notes.filter((n) => n.text && words.some((w) => n.text.toLowerCase().includes(w) || n.category.toLowerCase().includes(w))).slice(0, 8);
      return { result: hits.length ? hits.map((n) => ({ date: n.at.slice(0, 10), category: n.category, text: n.text.slice(0, 500), due: n.dueDate ?? "" })) : { found: 0 } };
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
    case "add_qualification": {
      const qName = str(args.name), expires = str(args.expires);
      if (!qName || !/^\d{4}-\d{2}-\d{2}$/.test(expires)) return { result: { error: "Provide qualification name and YYYY-MM-DD expiration date." } };
      const completed = /^\d{4}-\d{2}-\d{2}$/.test(str(args.completed)) ? str(args.completed) : new Date().toISOString().slice(0, 10);
      const quals = await ctx.io.read<{ id: string; name: string; completed: string; expires: string }[]>(KEYS.quals, []);
      await ctx.io.write(KEYS.quals, [{ id: ctx.io.uid(), name: qName, completed, expires }, ...quals]);
      return { result: { saved: true, name: qName, expires }, effect: { label: "Open qualifications", href: "/quals" } };
    }
    case "bookmark_law": {
      const hit = findByCitation(ctx.lib, ctx.juris, str(args.citation));
      if (!hit) return { result: { error: "That citation wasn't found in the phone's verified law library." } };
      const refs = await ctx.io.read<UserReference[]>("user_refs", []);
      const exists = refs.some((r) => r.jurisdiction === hit.current.jurisdiction && r.citation === hit.current.citation);
      if (!exists) {
        await ctx.io.write("user_refs", [{
          id: ctx.io.uid(), jurisdiction: hit.current.jurisdiction, citation: hit.current.citation,
          title: hit.current.title, notes: str(args.notes) || hit.current.summary || "", sourceUrl: hit.current.official_source_url, addedAt: new Date().toISOString(),
        }, ...refs]);
      }
      return { result: { bookmarked: true, citation: hit.current.citation, title: hit.current.title }, effect: { label: "Open bookmarks", href: "/law" } };
    }
    case "list_bookmarks": {
      const refs = await ctx.io.read<UserReference[]>("user_refs", []);
      return { result: refs.length ? refs.slice(0, 20).map((r) => ({ citation: r.citation, jurisdiction: r.jurisdiction, title: r.title })) : { none: "No bookmarked references yet." }, effect: { label: "Open bookmarks", href: "/law" } };
    }
    case "calculate": {
      const kind = str(args.kind), a = str(args.a), b = str(args.b), c = str(args.c);
      try {
        if (kind === "shift_length") return { result: { shift_length: hoursText(minutesBetween(a, b)) }, effect: { label: "Open calculators", href: "/calc" } };
        if (kind === "overtime") return { result: overtime(Number(a), Number(b || 40), Number(c || 0)), effect: { label: "Open calculators", href: "/calc" } };
        if (kind === "days_between") return { result: { days: daysBetween(a, b || new Date().toISOString().slice(0, 10)) }, effect: { label: "Open calculators", href: "/calc" } };
        if (kind === "mph_to_kph") return { result: { mph: Number(a), kph: mphToKph(Number(a)) } };
        if (kind === "kph_to_mph") return { result: { kph: Number(a), mph: kphToMph(Number(a)) } };
        if (kind === "feet_per_second") return { result: { mph: Number(a), feet_per_second: feetPerSecond(Number(a)) } };
        if (kind === "feet_to_meters") return { result: { feet: Number(a), meters: feetToMeters(Number(a)) } };
        return { result: { error: "Unsupported calculation kind." } };
      } catch (e) {
        return { result: { error: (e as Error).message } };
      }
    }
    case "update_setting": {
      const k = str(args.key), v = str(args.value);
      const ALLOWED: Record<string, string[]> = {
        theme: ["system", "dark", "light"], accent: ["steel", "slate", "amber", "green"],
        density: ["comfortable", "compact"], textScale: ["default", "large"],
        aiDetail: ["concise", "detailed"], person: ["first", "third"], timeFormat: ["24h", "12h"],
        autoSpeak: ["true", "false"], voice: ["onyx", "nova", "alloy", "echo", "sage"],
      };
      if (!ALLOWED[k]?.includes(v)) return { result: { error: `Invalid setting or value. Allowed for ${k}: ${ALLOWED[k]?.join(", ") ?? "none"}` } };
      const cur = await ctx.io.read<Record<string, unknown>>(KEYS.settings, {});
      const parsed: unknown = k === "autoSpeak" ? v === "true" : v;
      await ctx.io.write(KEYS.settings, { ...cur, [k]: parsed });
      return { result: { updated: true, key: k, value: parsed }, effect: { label: "Open settings", href: "/settings" } };
    }
    case "search_documents": {
      const ql = str(args.query).toLowerCase();
      if (!ql) return { result: { error: "Provide a search query." } };
      const [reports, notes, refs, scans] = await Promise.all([
        ctx.io.read<Report[]>(KEYS.reports, []),
        ctx.io.read<{ id: string; category: string; text: string; dueDate?: string }[]>(KEYS.notes, []),
        ctx.io.read<UserReference[]>("user_refs", []),
        ctx.io.read<{ id: string; title: string; notes?: string }[]>("scans", []),
      ]);
      return {
        result: {
          reports: reports.filter((r) => `${r.w.incidentType} ${r.w.location} ${r.narrative}`.toLowerCase().includes(ql)).slice(0, 5).map((r) => ({ id: r.id, type: r.w.incidentType, location: r.w.location, status: r.status })),
          notes: notes.filter((n) => `${n.category} ${n.text}`.toLowerCase().includes(ql)).slice(0, 5).map((n) => ({ category: n.category, text: n.text, dueDate: n.dueDate })),
          bookmarks: refs.filter((r) => `${r.citation} ${r.title} ${r.notes}`.toLowerCase().includes(ql)).slice(0, 5).map((r) => ({ citation: r.citation, title: r.title })),
          scans: scans.filter((s) => `${s.title} ${s.notes ?? ""}`.toLowerCase().includes(ql)).slice(0, 5).map((s) => ({ id: s.id, title: s.title })),
        },
      };
    }
    case "start_statement": {
      const mode = str(args.mode) === "verbatim" ? "verbatim" : "summary";
      const list = await ctx.io.read<Record<string, unknown>[]>("statements", []);
      const st = { id: ctx.io.uid(), mode, witnessName: str(args.witness_name), summary: str(args.summary), createdAt: new Date().toISOString(), practice: true, locked: false };
      await ctx.io.write("statements", [st, ...list]);
      return { result: { created: true, practice_mode: true, mode }, effect: { label: "Open statements", href: "/statements", go: true } };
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

export type TurnResult = { text: string; transcript: AgentMsg[]; laws: LawCard[]; effects: Effect[]; unverified: string[] };

// ---------- Citation verification ----------
// The model may only cite what a tool returned in this conversation. Anything else is caught here.
const STATUTE = /(?:§+\s*|\bsection\s+)(\d[\w.:\-]*\w)|\b(\d+)\s*U\.?\s?S\.?\s?C\.?\s*(?:§+\s*)?(\d+[a-z]?)|\bArticle\s+(\d+[a-z]?)\b|\bO\.C\.G\.A\.?\s*(?:§+\s*)?(\d+-\d+-\d+(?:\.\d+)?)/gi;
const CASE = /\b([A-Z][A-Za-z.'&]+(?:\s(?:of\s)?[A-Z][A-Za-z.'&]+){0,3})\s+v\.\s+([A-Z][A-Za-z.'&]+(?:\s[A-Z][A-Za-z.'&]+){0,3})/g;

/** Every citation and case a tool returned anywhere in the conversation. */
export function groundedSources(transcript: AgentMsg[]): string[] {
  const out: string[] = [];
  for (const m of transcript) {
    if (m.role !== "tool") continue;
    for (const hit of m.content.matchAll(/"(?:citation|case|shown|policy)":"([^"]+)"/g)) out.push(hit[1]);
  }
  return out;
}

/** Citations or case names in `text` that no tool returned. */
export function unverifiedCitations(text: string, sources: string[]): string[] {
  const src = sources.map((x) => x.toLowerCase());
  const bad = new Set<string>();
  for (const m of text.matchAll(STATUTE)) {
    const sec = (m[1] ?? m[3] ?? m[4] ?? m[5] ?? "").toLowerCase().replace(/[.,;:]+$/, "");
    if (!sec) continue;
    const title = m[2];
    const ok = src.some((x) => {
      if (title) return new RegExp(`\\b${title}\\s*u\\.?s\\.?c\\.?\\s*§?\\s*${sec}\\b`).test(x);
      if (m[4]) return new RegExp(`10 u\\.s\\.c\\. ${800 + parseInt(sec, 10)}${sec.replace(/^\d+/, "")}\\b`).test(x) || x.includes(`article ${sec}`);
      return x.endsWith(` ${sec}`) || x.endsWith(`§ ${sec}`) || x.includes(`§ ${sec} `) || x.endsWith(`art. ${sec}`);
    });
    if (!ok) bad.add(m[0].trim());
  }
  for (const m of text.matchAll(CASE)) {
    const party = m[1].split(/\s+/).pop()!.toLowerCase();
    const other = m[2].split(/\s+/)[0].toLowerCase();
    if (!src.some((x) => x.includes(" v. ") && x.includes(party) && x.includes(other))) bad.add(m[0].trim());
  }
  return [...bad];
}

/**
 * One officer message, answered: the model may call tools several times before it replies.
 * Before the answer is shown, every citation in it is checked against what the tools returned. One automatic
 * retry asks the model to fix or drop an unsupported citation; anything still unsupported is removed and flagged.
 * `send` is the server call (injectable for tests).
 */
export async function converse(transcript: AgentMsg[], ctx: Ctx, send: (m: AgentMsg[]) => Promise<AgentMsg>): Promise<TurnResult> {
  let t = [...transcript];
  const laws = new Map<string, LawCard>(); const effects: Effect[] = [];
  let retried = false;
  for (let step = 0; step < 9; step++) {
    const reply = await send(t.slice(-40));
    const calls: ToolCall[] = reply.tool_calls ?? [];
    t = [...t, { role: "assistant", content: reply.content ?? "", ...(calls.length ? { tool_calls: calls } : {}) }];
    if (!calls.length) {
      let text = reply.content ?? "";
      let bad = unverifiedCitations(text, groundedSources(t));
      if (bad.length && !retried) {
        retried = true;
        t = [...t, { role: "user", content: `[Automatic check by the PatrolAssist app, not the officer] Your last answer cites ${bad.join("; ")}, which no search_law, read_law or search_case_law result in this conversation contains. Look it up with the tools, or rewrite the answer without it. Don't mention this check.` }];
        continue;
      }
      for (const b of bad) text = text.split(b).join("[citation removed: not found in the verified library]");
      if (bad.length) text += "\n\nNote: I removed a citation I couldn't verify against the official text on this phone.";
      const all = [...laws.values()];
      const cited = all.filter((l) => text.includes(l.citation));
      return { text, transcript: t, laws: cited, effects, unverified: bad };
    }
    for (const c of calls) {
      const out = await runTool(c.function.name, parse(c.function.arguments), ctx).catch((e: Error) => ({ result: { error: e.message } }) as ToolOutcome);
      out.laws?.forEach((l) => laws.set(l.key, l));
      if (out.effect) effects.push(out.effect);
      t = [...t, { role: "tool", tool_call_id: c.id, content: JSON.stringify(out.result) }];
    }
  }
  return { text: "I took too many steps on that one. Ask me again, a bit more specifically.", transcript: t, laws: [...laws.values()].slice(0, 3), effects, unverified: [] };
}
