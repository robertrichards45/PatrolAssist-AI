/**
 * Fabrication guard: flags any number, time, proper name or plate/ID-like token
 * in a draft (AI-written or edited) that does not appear in the officer's source
 * notes. Used before any report can be exported.
 */
export type Unsupported = { token: string; kind: "number" | "time" | "name" | "identifier" };

const STOP_NAMES = new Set(["I", "On", "At", "The", "A", "An", "He", "She", "They", "It", "We", "His", "Her", "Their", "Persons", "Disposition",
  "According", "Officer", "Deputy", "Trooper", "Agent", "Sergeant", "Approximately", "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
  "Sunday", "AM", "PM", "This", "That", "After", "Before", "When", "While", "Upon", "During", "Then", "There", "Unknown", "Military", "Police", "Report"]);

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function unsupportedTokens(draft: string, sources: string[]): Unsupported[] {
  const src = sources.join(" \n ");
  const srcNorm = norm(src);
  const srcDigits = new Set((src.match(/\d+/g) ?? []).map((d) => String(Number(d))));
  const out: Unsupported[] = [];
  const seen = new Set<string>();
  const push = (token: string, kind: Unsupported["kind"]) => { const k = kind + token; if (!seen.has(k)) { seen.add(k); out.push({ token, kind }); } };

  for (const m of draft.matchAll(/\b[A-Z0-9]*\d[A-Z0-9]*[A-Z][A-Z0-9]*\b|\b[A-Z]+\d[A-Z0-9]*\b/g)) {
    if (!srcNorm.includes(norm(m[0]))) push(m[0], "identifier");
  }
  for (const m of draft.matchAll(/\b\d{1,2}:\d{2}\b|\b\d{4}\s*hours\b/gi)) {
    const digits = m[0].match(/\d+/g)!.map((d) => String(Number(d)));
    const hhmm = m[0].replace(/\D/g, "");
    if (!digits.every((d) => srcDigits.has(d)) && !srcNorm.includes(hhmm)) push(m[0], "time");
  }
  for (const m of draft.matchAll(/\b\d+(\.\d+)?\b/g)) {
    const d = String(Number(m[0]));
    if (!srcDigits.has(d) && !srcNorm.includes(m[0].replace(".", ""))) push(m[0], "number");
  }
  for (const m of draft.matchAll(/\b[A-Z][a-z]{1,}(?:\s+[A-Z][a-z]{1,})*\b/g)) {
    const parts = m[0].split(/\s+/).filter((p) => !STOP_NAMES.has(p));
    for (const p of parts) if (!srcNorm.includes(norm(p))) push(p, "name");
  }
  return out;
}
