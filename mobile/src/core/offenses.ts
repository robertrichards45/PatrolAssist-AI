/**
 * Call-type layer of law search. Officers type what happened ("hit and run", "drunk driver",
 * "car break in"), not statute wording. This maps those phrasings to call types, and each
 * call type to the sections that govern it in each state. Matching is word-based and stemmed,
 * so word order, plurals and filler words ("what's the law on…") don't matter.
 */
import DATA from "./offenses.json";

type Concept = { aliases: string[]; title: string; patterns?: string[] };
const CONCEPTS = (DATA as unknown as { concepts: Record<string, Concept> }).concepts;
const STATES = (DATA as unknown as { states: Record<string, Record<string, string[]>> }).states;

// Words that carry no meaning about which law is wanted.
const FILLER = new Set(("a an the of to in on for or and is are was were be been what whats how when where who which can could " +
  "would should do does did i me my we our you your he she they them his her their it its this that there law laws statute statutes " +
  "code section charge charges charged charging penalty penalties offense offence crime criminal violation violate violating " +
  "someone somebody person guy man woman suspect subject driver individual people about with by at from into as if s t " +
  "state rule rules arrest arrested arresting cite citation ticket texas florida north south carolina virginia washington arizona ohio colorado pennsylvania missouri michigan wisconsin minnesota federal").split(" "));
// Words kept even though they are short or look like filler, because they name an offense.
const KEEP = new Set(["dui", "dwi", "owi", "ovi", "oui", "dv", "mip", "bac", "thc", "id", "b", "e", "run", "hit", "pot", "gun"]);

export function stem(w: string): string {
  for (const suf of ["ings", "ing", "ies", "ed", "es", "s", "e"]) {
    if (w.length - suf.length >= 3 && w.endsWith(suf)) return suf === "ies" ? w.slice(0, -3) + "y" : w.slice(0, -suf.length);
  }
  return w;
}

const GRAMMAR = new Set("a an the of to in on for or and is are was were be what whats how when where who which can could would should do does did i me my we you it this that".split(" "));

export function words(q: string): string[] {
  const raw = q.toLowerCase().replace(/&/g, " ").replace(/['’]s\b/g, "").match(/[a-z0-9]+/g) ?? [];
  const kept = raw.filter((w) => KEEP.has(w) || !FILLER.has(w));
  // "When can I arrest?" is all filler words; fall back to the non-grammar words so it still means something.
  return (kept.length ? kept : raw.filter((w) => !GRAMMAR.has(w))).map(stem);
}

type Alias = { concept: string; w: string[] };
let aliasList: Alias[] | null = null;
function aliases(): Alias[] {
  if (!aliasList) aliasList = Object.entries(CONCEPTS).flatMap(([concept, c]) => c.aliases.map((a) => ({ concept, w: [...new Set(words(a))] }))).filter((a) => a.w.length);
  return aliasList;
}

export type ConceptMatch = { concept: string; covered: number; coverage: number };

/**
 * Call types the query names, best first. An alias matches when all its words are in the query;
 * `coverage` is the share of the query's meaningful words it explains (1 = the query is just that call type).
 */
export function matchConcepts(q: string): ConceptMatch[] {
  const qw = new Set(words(q));
  if (!qw.size) return [];
  const best = new Map<string, number>(), seen = new Map<string, Set<string>>();
  // Shapes words can't capture: "80 in a 55", "20 over".
  for (const [concept, c] of Object.entries(CONCEPTS)) {
    if (!c.patterns?.some((p) => new RegExp(p, "i").test(q))) continue;
    best.set(concept, 2); seen.set(concept, new Set([...qw].filter((w) => /^\d+$/.test(w) || w === "mph" || w === "over")));
  }
  for (const a of aliases()) {
    if (!a.w.every((w) => qw.has(w))) continue;
    best.set(a.concept, Math.max(best.get(a.concept) ?? 0, a.w.length));
    const s = seen.get(a.concept) ?? new Set<string>(); a.w.forEach((w) => s.add(w)); seen.set(a.concept, s);
  }
  // Ties go to the call type that explains more of the query ("boyfriend choked girlfriend" -> domestic, not just choking).
  const out = [...best].map(([concept, covered]) => ({ concept, covered, coverage: Math.max(covered, seen.get(concept)!.size) / qw.size, words: seen.get(concept)!.size }))
    .sort((a, b) => b.covered - a.covered || b.words - a.words);
  // Drop a call type whose words are all part of a better match ("hit" inside "hit and run").
  const lead = out.length ? seen.get(out[0].concept)! : new Set<string>();
  const kept = out.filter((m, i) => i === 0 || ![...seen.get(m.concept)!].every((w) => lead.has(w)) || m.covered === out[0].covered)
    .map(({ concept, covered, coverage }) => ({ concept, covered, coverage }));
  // A longer alias wins ("hit and run" over "hit"); weaker partial matches are dropped.
  return kept.filter((m, i) => i === 0 || m.covered >= kept[0].covered - 1 || m.coverage >= 0.5);
}

/** Sections a state maps to a call type (may be empty if the state's map doesn't cover it). */
export function sectionsFor(jurisdiction: string, concept: string): string[] {
  return STATES[jurisdiction]?.[concept] ?? [];
}

/** Title pattern for a call type — used for states without a curated map, or sections added by a later law update. */
export function titlePattern(concept: string): RegExp | null {
  const t = CONCEPTS[concept]?.title;
  return t ? new RegExp(t, "i") : null;
}

export const mappedStates = () => Object.keys(STATES);
export const conceptNames = () => Object.keys(CONCEPTS);
