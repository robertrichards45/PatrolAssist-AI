/**
 * Deterministic narrative builder. It only rearranges and phrases what the
 * officer entered — it never adds facts, names, times, or justifications.
 */
import type { Terms } from "./agency";
import { applyStyle, StyleProfile } from "./learning";

export type Attribution = "observed" | "reported" | "document" | "estimate" | "unknown";

export type Fact = {
  id: string;
  text: string;          // what happened, in the officer's words
  attribution: Attribution;
  source?: string;       // who said it (reported) or which document (document)
  time?: string;         // "HH:MM" 24h, optional
};

export type Person = { id: string; role: string; name: string; details?: string };

export type FiveW = {
  incidentType: string;
  date: string;          // YYYY-MM-DD
  location: string;
  caseNumber?: string;
  who: Person[];
  facts: Fact[];
  why?: string;          // only if known — stated as reported/unknown, never inferred
  actions: string[];     // actions the officer took
  disposition: string;
};

export type NarrativeOptions = { person: "first" | "third"; timeFormat: "24h" | "12h"; terms: Terms; officerName?: string; style?: StyleProfile };

export function missingFields(w: FiveW): string[] {
  const m: string[] = [];
  if (!w.date) m.push("When: date");
  if (!w.location.trim()) m.push("Where: location");
  if (w.who.length === 0) m.push("Who: at least one person (use 'Unknown' if not identified)");
  if (w.facts.length === 0) m.push("What: at least one fact");
  if (!w.disposition.trim()) m.push("Disposition");
  if (w.facts.some((f) => f.attribution === "reported" && !f.source?.trim())) m.push("Source for each reported statement");
  return m;
}

export function formatTime(t: string | undefined, fmt: "24h" | "12h"): string {
  if (!t || !/^\d{1,2}:\d{2}$/.test(t)) return "";
  const [h, m] = t.split(":").map(Number);
  if (fmt === "24h") return `${String(h).padStart(2, "0")}${String(m).padStart(2, "0")} hours`;
  const ap = h >= 12 ? "PM" : "AM"; const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${ap}`;
}

const sentence = (s: string) => {
  const t = s.trim(); if (!t) return "";
  const c = t[0].toUpperCase() + t.slice(1);
  return /[.!?]$/.test(c) ? c : c + ".";
};
/** Words safe to lowercase mid-sentence. Anything else (names, "I", EMS, street names) keeps its capital. */
const COMMON = new Set(["a", "an", "the", "he", "she", "they", "it", "his", "her", "hers", "their", "its", "there", "this", "that", "these", "those", "some", "several", "both", "each", "all", "no", "none", "one", "two", "three", "someone", "somebody", "nobody", "everyone", "we", "our", "my", "as", "after", "before", "during", "when", "while", "upon", "on", "in", "at", "about", "approximately", "multiple", "another", "other", "neither", "either", "if", "once", "then", "later", "earlier"]);
const lowerFirst = (s: string) => {
  const w = s.match(/^[A-Za-z]+/)?.[0];
  return w && COMMON.has(w.toLowerCase()) && (w.length === 1 || w !== w.toUpperCase()) ? s[0].toLowerCase() + s.slice(1) : s;
};
/** Facts the officer already wrote as a full sentence about themself or about dispatch information. */
const FIRST_PERSON = /^(i|i'm|i've|i'd|we|my partner and i)\b/i;
const RECEIVED = /^(dispatch|the dispatcher|communications|radio|cad|the call(er)?|911)\b/i;
const capFirst = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const stripEnd = (s: string) => s.trim().replace(/[.!?]+$/, "");

export function buildNarrative(w: FiveW, o: NarrativeOptions): string {
  const me = o.person === "first" ? "I" : (o.officerName ? `${o.terms.officer} ${o.officerName}` : `the reporting ${o.terms.officer.toLowerCase()}`);
  const Me = me[0].toUpperCase() + me.slice(1);
  const lines: string[] = [];
  const date = w.date ? new Date(w.date + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "[date not recorded]";
  lines.push(sentence(`On ${date}, ${me} responded to ${w.location.trim() || "[location not recorded]"} regarding ${w.incidentType.replace(/_/g, " ")}`));

  if (w.who.length) {
    lines.push(sentence(`Persons involved: ${w.who.map((p) => `${p.name.trim() || "Unknown"} (${p.role}${p.details ? `, ${p.details}` : ""})`).join("; ")}`));
  }

  const timed = [...w.facts].sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));
  for (const f of timed) {
    const at = formatTime(f.time, o.timeFormat);
    const pre = at ? `At approximately ${at}, ` : "";
    const body = stripEnd(f.text);
    switch (f.attribution) {
      case "observed":
        if (FIRST_PERSON.test(body)) {
          const own = o.person === "third" ? body.replace(/^i\b/i, me) : body.replace(/^i\b/, "I"); // third person: "I arrived" -> "Officer Ruiz arrived"
          lines.push(sentence(`${pre}${pre ? own : capFirst(own)}`));
        }
        else if (RECEIVED.test(body)) lines.push(sentence(`${pre}${pre ? body[0].toLowerCase() + body.slice(1) : capFirst(body)}`));
        else lines.push(sentence(`${pre}${pre ? me : Me} observed ${lowerFirst(body)}`));
        break;
      case "reported": lines.push(sentence(`${pre}${f.source?.trim() || "[source not recorded]"} stated ${lowerFirst(body)}`)); break;
      case "document": lines.push(sentence(`${pre}According to ${f.source?.trim() || "[document not recorded]"}, ${lowerFirst(body)}`)); break;
      case "estimate": lines.push(sentence(`${pre}${pre ? me : Me} estimated ${lowerFirst(body)}`)); break;
      case "unknown": lines.push(sentence(`${pre}It is unknown ${lowerFirst(body)}`)); break;
    }
  }
  if (w.why?.trim()) lines.push(sentence(`The reason for the incident, as reported, was ${lowerFirst(stripEnd(w.why))}`));
  for (const a of w.actions.filter((x) => x.trim())) lines.push(sentence(`${Me} ${lowerFirst(stripEnd(a).replace(/^i\s+/i, ""))}`));
  lines.push(sentence(`Disposition: ${w.disposition.trim() || "[not recorded]"}`));

  const text = lines.join(" ");
  return o.style ? applyStyle(text, o.style) : text;
}
