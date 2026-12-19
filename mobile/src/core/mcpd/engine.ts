/**
 * The MCPD website's legal lookup (app/services/legal_lookup.py), ported line for line so the app
 * finds the same laws the website does for the same words. Staged pipeline: misspelling and shorthand
 * correction, query analysis (concepts, intents, source hints, clauses), candidate gating, field-weighted
 * scoring over curated entries, whole-statement relevance checks, clause and fallback passes,
 * "likely core reference" overlays, and confidence buckets.
 *
 * Python semantics kept on purpose: substring tests (`x in text`), banker's rounding, int() truncation,
 * difflib ratios, dict insertion order. Parity is checked against the website's own results in
 * test/mcpdEngine.test.ts.
 */
import T from "./tables.json";
import { ratio } from "./difflib";

export type Entry = {
  source: string; code: string; title: string; summary?: string; elements?: string[];
  plain_language_summary?: string; derived_summary?: string; notes?: string; enforcement_notes?: string; officer_notes?: string;
  required_elements?: string[]; keywords?: string[]; aliases?: string[]; derived_aliases?: string[]; synonyms?: string[]; derived_synonyms?: string[];
  narrative_triggers?: string[]; scenario_triggers?: string[]; derived_triggers?: string[]; examples?: string[]; derived_examples?: string[];
  conduct_verbs?: string[]; victim_context?: string[]; property_context?: string[]; injury_context?: string[]; relationship_context?: string[];
  location_context?: string[]; federal_context?: string[]; military_context?: string[]; traffic_context?: string[]; juvenile_context?: string[];
  drug_context?: string[]; jurisdiction_conditions?: string[]; category?: string; subcategory?: string; source_label?: string; source_group?: string;
  official_text?: string; official_citation?: string; official_punishment_text?: string; official_text_available?: boolean;
  source_reference?: string; source_reference_url?: string; parser_confidence?: number; enrichment_confidence?: number; citation_requires_verification?: boolean;
  minimum_punishment?: string; maximum_punishment?: string;
  /** App additions: where to open the official text, and which jurisdiction the entry belongs to. */
  jurisdiction?: string; cite?: string;
};

export type Match = { entry: Entry; score: number; reasons: string[]; matchedTerms: string[]; confidence: number; warning: string; certainty: "strong" | "probable" | "possible" };

const TB = T as unknown as {
  SYNONYM_MAP: Record<string, string[]>; STOPWORDS: string[]; AMBIGUOUS_TERMS: string[]; MISSPELLING_MAP: Record<string, string>; SHORTHAND_MAP: Record<string, string>;
  PHRASE_ALIASES: Record<string, string[]>; SEARCH_FIELD_WEIGHTS: Record<string, number>; CONCEPT_TERMS: Record<string, string[]>; CONCEPT_EXPANSIONS: Record<string, string[]>;
  SOURCE_HINT_TERMS: Record<string, string[]>; SOURCE_DISPLAY_LABELS: Record<string, string>;
};
const STOP = new Set(TB.STOPWORDS);
const AMBIG = new Set(TB.AMBIGUOUS_TERMS);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const L = <X>(a?: X[]) => a ?? [];

/** Python round() (round half to even). */
function pyRound(x: number) { const f = Math.floor(x), d = x - f; if (d > 0.5) return f + 1; if (d < 0.5) return f; return f % 2 === 0 ? f : f + 1; }
const pyInt = (x: number) => Math.trunc(x);

function ordered(values: Iterable<string>): string[] {
  const out: string[] = []; const seen = new Set<string>();
  for (const v of values) { const n = String(v ?? "").trim(); if (!n || seen.has(n)) continue; seen.add(n); out.push(n); }
  return out;
}

const SHORT = Object.entries(TB.SHORTHAND_MAP).map(([s, e]) => [new RegExp(`\\b${esc(s)}\\b`, "g"), e] as const);
const normCache = new Map<string, string>();
export function normalize(value: string): string {
  const key = value ?? "";
  const hit = normCache.get(key); if (hit !== undefined) return hit;
  let text = key.toLowerCase().replace(/-/g, " ").replace(/\//g, " ");
  text = text.replace(/[^a-z0-9\s]/g, " ");
  for (const [re, e] of SHORT) text = text.replace(re, e);
  const out = text.split(/\s+/).filter(Boolean).join(" ");
  if (normCache.size > 20000) normCache.clear();
  normCache.set(key, out);
  return out;
}
const MIS = Object.entries(TB.MISSPELLING_MAP).map(([w, c]) => [new RegExp(`\\b${esc(w)}\\b`, "g"), c] as const);
export function correctSpelling(value: string): string {
  let text = correct(value);
  for (const [re, e] of SHORT) text = text.replace(re, e);
  return text;
}
function correct(value: string): string {
  let text = (value ?? "").trim().toLowerCase();
  if (!text) return text;
  for (const [re, c] of MIS) text = text.replace(re, c);
  return text;
}

export function stem(term: string): string {
  const t = (term ?? "").trim().toLowerCase();
  if (t.length <= 4) return t;
  for (const suf of ["ing", "edly", "ed", "ly", "es", "s"]) if (t.endsWith(suf) && t.length - suf.length >= 3) return t.slice(0, -suf.length);
  return t;
}

const tokCache = new Map<string, string[]>();
export function tokenize(value: string): string[] {
  const hit = tokCache.get(value); if (hit) return hit;
  const raw = normalize(value).match(/[a-z0-9]+/g) ?? [];
  const out: string[] = []; const seen = new Set<string>();
  for (const t of raw) {
    if (STOP.has(t) || /^\d+$/.test(t)) continue;
    const s = stem(t);
    if (!s || STOP.has(s)) continue;
    if (!seen.has(s)) { out.push(s); seen.add(s); }
  }
  if (tokCache.size > 20000) tokCache.clear();
  tokCache.set(value, out);
  return out;
}

const anyIn = (text: string, needles: string[]) => needles.some((n) => text.includes(n));

function queryIntents(query: string): Set<string> {
  const q = normalize(query); const i = new Set<string>();
  if (anyIn(q, ["dui", "drunk", "impaired", "alcohol", "traffic", "speed", "lane", "stop sign", "red light", "vehicle"])) i.add("traffic");
  if (anyIn(q, ["drug", "narcotic", "marijuana", "weed", "meth", "cocaine", "fentanyl", "pill", "prescription"])) i.add("drug");
  if (anyIn(q, ["assault", "battery", "pushed", "slapped", "hit", "fight", "struck", "choked"])) i.add("assault");
  if (anyIn(q, ["domestic", "spouse", "wife", "husband", "boyfriend", "girlfriend", "dating partner", "family violence"])) i.add("domestic");
  if (anyIn(q, ["trespass", "entered", "broke into", "burglary", "unlawful entry"])) i.add("entry");
  if (anyIn(q, ["theft", "stole", "shoplift", "robbery", "wallet", "property taken"])) i.add("theft");
  if (anyIn(q, ["threat", "harass", "text message", "stalking", "terroristic", "protective order"])) i.add("threat");
  if (anyIn(q, ["order", "lawful command", "refused command", "awol", "barracks", "marine", "service member", "ucmj"])) i.add("military");
  if (anyIn(q, ["federal", "usc", "interstate", "government property", "federal facility", "wire fraud", "identity theft"])) i.add("federal");
  return i;
}

function entryIntents(e: Entry): Set<string> {
  const text = normalize([e.code, e.title, e.summary ?? "", e.category ?? "", e.subcategory ?? "", L(e.keywords).join(" "), L(e.aliases).join(" "), L(e.narrative_triggers).join(" "),
    L(e.conduct_verbs).join(" "), L(e.traffic_context).join(" "), L(e.drug_context).join(" "), L(e.military_context).join(" "), L(e.federal_context).join(" ")].join(" "));
  const i = new Set<string>();
  if (anyIn(text, ["dui", "traffic", "speed", "lane", "stop sign", "vehicle", "driving"])) i.add("traffic");
  if (anyIn(text, ["drug", "controlled substance", "narcotic", "marijuana", "meth", "cocaine", "prescription"])) i.add("drug");
  if (anyIn(text, ["assault", "battery", "struck", "physical harm", "violent injury"])) i.add("assault");
  if (anyIn(text, ["domestic", "family violence", "spouse", "dating partner"])) i.add("domestic");
  if (anyIn(text, ["trespass", "burglary", "entry", "entered", "without authority"])) i.add("entry");
  if (anyIn(text, ["theft", "shoplifting", "robbery", "larceny", "stolen"])) i.add("theft");
  if (anyIn(text, ["threat", "harass", "stalking", "terroristic", "protective order"])) i.add("threat");
  if (e.source === "UCMJ" || anyIn(text, ["article", "lawful order", "command", "awol", "barracks", "service member"])) i.add("military");
  if (e.source === "FEDERAL_USC" || anyIn(text, ["usc", "interstate", "federal", "government property", "federal facility"])) i.add("federal");
  return i;
}

function phraseWindows(tokens: string[], min = 2, max = 4): string[] {
  const out: string[] = [];
  for (let size = min; size <= Math.min(max, tokens.length); size++)
    for (let s = 0; s <= tokens.length - size; s++) { const p = tokens.slice(s, s + size).join(" ").trim(); if (p && !STOP.has(p)) out.push(p); }
  return ordered(out);
}
const contextTokens = (text: string) => ordered(tokenize(text).filter((t) => !AMBIG.has(t) && t.length >= 4));

const CONCEPT_NORM = Object.entries(TB.CONCEPT_TERMS).map(([c, trig]) => [c, trig.map(normalize), new Set(trig.flatMap((t) => tokenize(t)).map(stem))] as const);
function detectConcepts(text: string, tokens: string[]): string[] {
  const ts = new Set(tokens); const out: string[] = [];
  for (const [c, trig, stems] of CONCEPT_NORM) {
    if (trig.some((t) => text.includes(t))) { out.push(c); continue; }
    for (const s of stems) if (ts.has(s)) { out.push(c); break; }
  }
  return ordered(out);
}

function scenarioSignals(query: string): string[] {
  const n = normalize(query); const s: string[] = [];
  if (anyIn(n, ["truck", "driving", "road", "traffic", "speed", "plate", "tag", "lane", "signal", "red light", "stop sign", "dui", "reckless"])) s.push("GEORGIA");
  if (anyIn(n, ["article", "awol", "superior", "nco", "order", "duty", "military", "commissioned"])) s.push("UCMJ");
  if (anyIn(n, ["mclb", "mclb albany", "base traffic", "installation traffic", "base order", "on base", "barracks"])) s.push("GEORGIA", "BASE_ORDER");
  if (anyIn(n, ["domestic violence", "family violence", "wife", "husband", "girlfriend", "boyfriend", "spouse", "dating partner"])) s.push("GEORGIA");
  if (anyIn(n, ["sex in public", "public sex", "public indecency", "indecent exposure", "lewd conduct"])) s.push("GEORGIA");
  if (anyIn(n, ["rape", "sexual assault", "sexual battery", "nonconsensual", "forcible rape", "forced sex"])) s.push("GEORGIA", "UCMJ");
  if (anyIn(n, ["marine", "soldier", "airman", "sailor", "service member", "military", "on base", "barracks"])) s.push("UCMJ");
  if (anyIn(n, ["article 112a", "wrongful use", "wrongful possession", "introduced drugs on base", "high on duty", "drunk on duty"])) s.push("UCMJ");
  if (anyIn(n, ["federal", "usc", "u s code", "government property", "federal property", "prohibited person firearm"])) s.push("FEDERAL_USC");
  return [...new Set(s)];
}

const HINTS = Object.entries(TB.SOURCE_HINT_TERMS).map(([h, t]) => [h, t.map(normalize)] as const);
function querySourceHints(nq: string, source: string, concepts: string[]): string[] {
  const h: string[] = [];
  if (["GEORGIA", "UCMJ", "BASE_ORDER", "FEDERAL_USC"].includes(source)) h.push(source);
  h.push(...scenarioSignals(nq));
  for (const [hint, trig] of HINTS) if (trig.some((t) => nq.includes(t))) h.push(hint);
  const cs = new Set(concepts);
  if (cs.has("federal_installation") || cs.has("government_property")) h.push("FEDERAL_USC", "BASE_ORDER");
  if (cs.has("lawful_order") || cs.has("military_status")) h.push("UCMJ");
  if (cs.has("traffic")) h.push("GEORGIA");
  if (cs.has("domestic_violence")) h.push("GEORGIA", "UCMJ");
  return ordered(h);
}

function expandTerms(terms: string[]): string[] {
  const out: string[] = []; const seen = new Set<string>();
  for (const term of terms) {
    const n = normalize(term);
    if (!n || STOP.has(n)) continue;
    if (!seen.has(n)) { out.push(n); seen.add(n); }
    for (const syn of TB.SYNONYM_MAP[n] ?? []) { const s = normalize(syn); if (s && !seen.has(s) && !STOP.has(s)) { out.push(s); seen.add(s); } }
  }
  return out;
}
function expandPhraseAliases(query: string): string[] {
  const n = normalize(query); const out: string[] = [];
  for (const [p, vals] of Object.entries(TB.PHRASE_ALIASES)) if (n.includes(p)) out.push(...vals.map(normalize).filter(Boolean));
  return out;
}
function articleNumber(q: string): string {
  const m = q.match(/\barticle\s+(\d+[a-z]?)\b/); if (m) return m[1].toLowerCase();
  const p = q.trim().match(/^(\d+[a-z]?)$/); return p ? p[1].toLowerCase() : "";
}
const ocgaCode = (q: string) => (q.match(/\b(\d{1,2}-\d-\d{1,3}(?:\.\d+)?)\b/)?.[1] ?? "").toLowerCase();
const ocgaPrefix = (q: string) => { const raw = (q ?? "").toLowerCase().replace(/ocga/g, " ").trim(); return (raw.match(/\b(\d{1,2}(?:-\d{1,2}){1,3}(?:\.\d+)?)\b/)?.[1] ?? "").toLowerCase(); };

function splitClauses(query: string): string[] {
  const text = (query ?? "").trim(); if (!text) return [];
  const lowered = ` ${text.toLowerCase()} `;
  if (![" and ", " then ", " while ", " after ", ";", ","].some((t) => lowered.includes(t))) return [];
  const parts = text.split(/\b(?:and then|then|while|after|and)\b|[;,]/i);
  const clean: string[] = []; const seen = new Set<string>();
  for (const part of parts) {
    const clause = (part ?? "").trim().split(/\s+/).filter(Boolean).join(" ");
    if (clause.length < 6) continue;
    const k = clause.toLowerCase(); if (seen.has(k)) continue; seen.add(k); clean.push(clause);
  }
  return clean.slice(0, 5);
}

type Analysis = {
  original: string; corrected: string; nq: string; source: string; tokens: string[]; phrases: string[]; expandedTerms: string[]; expandedPhrases: string[];
  concepts: string[]; sourceHints: string[]; contextTerms: string[]; conductTerms: string[]; clauses: string[]; intents: string[];
  article: string; ocgaCode: string; ocgaPrefix: string; stage: string;
};
const CONDUCT = new Set(["enter", "entry", "trespass", "refus", "obey", "disobey", "threat", "stalk", "steal", "theft", "shoplift", "push", "slap", "grab", "struck", "fight", "possess", "distribut", "carry", "damag"]);

function analyze(query: string, source = "ALL", stage = "primary"): Analysis {
  const corrected = correct(query);
  const nq = normalize(corrected);
  const tokens = ordered(tokenize(nq));
  const basePhrases = [...phraseWindows(tokens), ...expandPhraseAliases(nq)];
  const clauses = splitClauses(corrected);
  const clauseTokens = clauses.map((c) => tokenize(normalize(c)));
  const concepts = detectConcepts(nq, tokens);
  const intents = [...queryIntents(nq)];
  const expandedTerms = expandTerms([...tokens, ...clauseTokens.flat()]);
  const expandedPhrases = [...basePhrases];
  for (const c of concepts) for (const item of TB.CONCEPT_EXPANSIONS[c] ?? []) { const n = normalize(item); if (n.includes(" ")) expandedPhrases.push(n); else expandedTerms.push(n); }
  if (stage !== "primary") {
    for (const cl of clauses) { const n = normalize(cl); if (n) expandedPhrases.push(n); }
    for (const c of concepts) expandedTerms.push(...tokenize((TB.CONCEPT_EXPANSIONS[c] ?? []).join(" ")));
  }
  const sourceHints = querySourceHints(nq, source, concepts);
  const contextTerms = contextTokens(expandedTerms.join(" ") + " " + expandedPhrases.join(" "));
  return {
    original: query, corrected, nq, source, tokens, phrases: ordered(basePhrases), expandedTerms: ordered(expandedTerms), expandedPhrases: ordered(expandedPhrases),
    concepts: ordered(concepts), sourceHints, contextTerms: ordered(contextTerms), conductTerms: ordered(contextTerms.filter((t) => CONDUCT.has(t))),
    clauses: ordered(clauses.map(normalize)), intents: ordered(intents), article: articleNumber(nq), ocgaCode: ocgaCode(corrected), ocgaPrefix: ocgaPrefix(corrected), stage,
  };
}

type Profile = { entry: Entry; fieldTexts: Record<string, string>; fieldTokens: Record<string, Set<string>>; all: Set<string>; concepts: Set<string>; hints: Set<string>; quality: number; intents: Set<string>; blob: string; body: string; bodyTokens: Set<string> };

function profileHints(e: Entry, blob: string): Set<string> {
  const h = [e.source];
  for (const [hint, trig] of HINTS) { if (hint === e.source) h.push(hint); if (trig.some((t) => blob.includes(t))) h.push(hint); }
  if (e.source === "FEDERAL_USC" && (blob.includes("installation") || blob.includes("federal property"))) h.push("BASE_ORDER");
  if (e.source === "BASE_ORDER" && (blob.includes("traffic") || blob.includes("installation"))) h.push("GEORGIA");
  return new Set(ordered(h));
}

const profiles = new WeakMap<Entry, Profile>();
function profile(e: Entry): Profile {
  const hit = profiles.get(e); if (hit) return hit;
  const fieldTexts: Record<string, string> = {
    code: normalize(e.code), title: normalize(e.title),
    summary: normalize([e.summary ?? "", e.plain_language_summary ?? "", e.derived_summary ?? "", e.notes ?? "", e.enforcement_notes ?? "", e.officer_notes ?? ""].join(" ")),
    elements: normalize((L(e.required_elements).length ? L(e.required_elements) : L(e.elements)).join(" ")),
    keywords: normalize(L(e.keywords).join(" ")),
    aliases: normalize([...L(e.aliases), ...L(e.derived_aliases)].join(" ")),
    synonyms: normalize([...L(e.synonyms), ...L(e.derived_synonyms)].join(" ")),
    narrative_triggers: normalize([...L(e.narrative_triggers), ...L(e.scenario_triggers), ...L(e.derived_triggers)].join(" ")),
    examples: normalize([...L(e.examples), ...L(e.derived_examples)].join(" ")),
    context: normalize([...L(e.conduct_verbs), ...L(e.victim_context), ...L(e.property_context), ...L(e.injury_context), ...L(e.relationship_context), ...L(e.location_context),
      ...L(e.federal_context), ...L(e.military_context), ...L(e.traffic_context), ...L(e.juvenile_context), ...L(e.drug_context), ...L(e.jurisdiction_conditions)].join(" ")),
    category: normalize([e.category ?? "", e.subcategory ?? "", e.source_label ?? "", e.source_group ?? ""].join(" ")),
    official_text: normalize([e.official_text ?? "", e.official_citation ?? "", e.official_punishment_text ?? ""].join(" ")),
  };
  const fieldTokens: Record<string, Set<string>> = {};
  for (const [k, v] of Object.entries(fieldTexts)) if (v) fieldTokens[k] = new Set(tokenize(v));
  const all = new Set<string>(); for (const s of Object.values(fieldTokens)) for (const t of s) all.add(t);
  const blob = Object.values(fieldTexts).join(" ");
  let q = 1.0;
  if (e.official_text_available) q += 0.08;
  if (e.source_reference || e.source_reference_url) q += 0.05;
  if (e.parser_confidence) q += Math.min(0.08, Math.max(0, e.parser_confidence * 0.1));
  if (e.enrichment_confidence) q += Math.min(0.04, Math.max(0, e.enrichment_confidence * 0.05));
  if (e.citation_requires_verification) q -= 0.06;
  const body = ["summary", "elements", "context", "category", "official_text", "examples"].map((n) => fieldTexts[n]).filter(Boolean).join(" ");
  const p: Profile = { entry: e, fieldTexts, fieldTokens, all, concepts: new Set(detectConcepts(blob, [...all])), hints: profileHints(e, blob), quality: Math.max(0.75, q), intents: entryIntents(e), blob, body, bodyTokens: new Set(tokenize(body)) };
  profiles.set(e, p);
  return p;
}

function fuzzyOverlap(queryTerms: string[], cand: Set<string>): [number, string[]] {
  let score = 0; const labels: string[] = [];
  for (const q of queryTerms) {
    if (q.length < 5) continue;
    let best = 0, bestTerm = "";
    for (const c of cand) { if (Math.abs(c.length - q.length) > 3) continue; const r = ratio(q, c); if (r > best) { best = r; bestTerm = c; } }
    if (best >= 0.86) { score += 5; labels.push(bestTerm); }
  }
  return [score, labels];
}

const inter = (a: Iterable<string>, b: Set<string>) => { const o = new Set<string>(); for (const x of a) if (b.has(x)) o.add(x); return o; };

function gate(p: Profile, a: Analysis, strict: boolean): boolean {
  if (a.source !== "ALL" && p.entry.source !== a.source) return false;
  if (!a.nq) return true;
  if (a.ocgaCode && (p.fieldTexts.code ?? "").includes(a.ocgaCode)) return true;
  if (a.ocgaPrefix && (p.fieldTexts.code ?? "").includes(a.ocgaPrefix)) return true;
  if (a.article && (p.fieldTexts.code ?? "").includes(`article ${a.article}`)) return true;
  const base = inter(a.tokens, p.all), exp = inter(a.expandedTerms, p.all), con = inter(a.concepts, p.concepts);
  const phrase = [...a.phrases, ...a.expandedPhrases].some((ph) => ph && p.blob.includes(ph));
  if (phrase || con.size) return true;
  if (base.size >= 2) return true;
  if (exp.size && !strict) return true;
  return fuzzyOverlap(a.tokens, p.all)[0] >= (strict ? 10 : 5);
}

function fullDocRelevance(p: Profile, a: Analysis): [number, string[], string[], number] {
  if (!p.bodyTokens.size) return [0, [], [], 0];
  const qt = new Set([...a.tokens, ...a.contextTerms, ...a.expandedTerms].filter((t) => t.length >= 3 && !STOP.has(t) && !AMBIG.has(t)));
  if (!qt.size) return [0, [], [], 0];
  const overlap = inter(qt, p.bodyTokens);
  const coverage = overlap.size / Math.max(1, qt.size);
  let score = Math.min(34, coverage * 38);
  if (overlap.size) score += Math.min(18, overlap.size * 2.5);
  const hits: string[] = [];
  for (const ph of [...a.phrases, ...a.expandedPhrases]) { if (!ph || ph.length < 6) continue; if (p.body.includes(ph)) hits.push(ph); }
  if (hits.length) score += Math.min(24, 12 + hits.length * 4);
  const off = inter(a.tokens, p.fieldTokens.official_text ?? new Set());
  if (off.size) score += Math.min(14, 4 + off.size * 2);
  const reasons: string[] = [];
  if (coverage >= 0.34 || hits.length || off.size) reasons.push("reviewed full statute/order text");
  if (off.size) reasons.push("matched official text");
  if (hits.length) reasons.push(`matched body phrase: ${hits[0]}`);
  return [score, reasons, [...new Set([...overlap, ...off])].sort().slice(0, 10), coverage];
}

const NEG = "(?:no|not|none|never|without|nobody|noone|no one|did not|does not|was not|were not|is not|isnt|wasnt|werent)";
function negates(nq: string, pattern: string): boolean {
  const t = normalize(nq);
  return new RegExp(`\\b${NEG}\\b(?:\\s+\\w+){0,5}\\s+(?:${pattern})\\b`).test(t) || new RegExp(`\\b(?:${pattern})\\b(?:\\s+\\w+){0,4}\\s+\\b${NEG}\\b`).test(t);
}

function scoreProfile(p: Profile, a: Analysis, strict: boolean): [number, string[], string[]] {
  const e = p.entry;
  let score = 0; const reasons: string[] = []; const matched: string[] = [];
  const code = p.fieldTexts.code ?? "", title = p.fieldTexts.title ?? "", summary = p.fieldTexts.summary ?? "", all = p.blob;
  const nk = L(e.keywords).filter(Boolean).map(normalize), na = L(e.aliases).filter(Boolean).map(normalize), ns = L(e.synonyms).filter(Boolean).map(normalize), nt = L(e.narrative_triggers).filter(Boolean).map(normalize);
  const exactKeyword = nk.some((x) => a.nq === x);
  const exactAlias = [...na, ...ns, ...nt].some((x) => a.nq === x);
  const statement = a.tokens.filter((t) => !STOP.has(t)).length >= 4 || a.nq.split(" ").filter(Boolean).length >= 6;
  const titleLed = !!(a.nq && title && a.nq !== title && a.nq.includes(title));
  const drugQ = a.concepts.includes("controlled_substance") || /\bdrug\b|\bdrugs\b|\bnarcotic\b|\bmarijuana\b|\bweed\b|\bcannabis\b|\bcocaine\b|\bmeth\b|\bfentanyl\b/.test(a.nq);
  const sanitationQ = /public defecation|defecat\w+|poop\w+|feces|urinat\w+|peeing|public indecency|indecent exposure|lewd conduct/.test(a.nq);
  let entryQ = /trespass|unauthorized entr|unlawful entr|without permission|barred from (?:base|installation)|reenter(?:ed)?|returned to (?:base|installation)|ordered not to return|told not to return|refus\w+ to leave|remain\w+ after|debarred|barment/.test(a.nq) || (a.nq.includes("restricted area") && !drugQ);
  let damageQ = /damag|destroy|destruction|vandal|graffiti|break|broke|smash/.test(a.nq);
  const orderQ = /lawful order|lawful command|direct order|disobey|refus\w+ command|article 92|regulation/.test(a.nq);
  if (negates(a.nq, "barred|barment|debarred|ordered|warned|warning|return|reenter|trespass")) entryQ = false;
  if (negates(a.nq, "damage|damaged|damaging|destroy|destruction|vandal|graffiti|broke|broken|smash|smashed")) damageQ = false;
  const negTheft = negates(a.nq, "shoplifting|theft|steal|stole|stolen|larceny|take|took|property");

  if (a.ocgaCode && code.includes(a.ocgaCode)) { score += 96; reasons.push("matched citation"); }
  else if (a.ocgaPrefix && code.includes(a.ocgaPrefix)) { score += 76; reasons.push("matched citation prefix"); }
  if (a.article && code.includes(`article ${a.article}`)) { score += 92; reasons.push("matched article number"); }
  if (a.nq === code) { score += 102; reasons.push("matched exact citation"); }
  if (a.nq && a.nq === title) { score += 78; reasons.push("matched exact title"); }
  else if (a.nq && title.includes(a.nq)) { score += 36; reasons.push("matched title phrase"); }
  else if (titleLed) { score += 46; reasons.push("matched title-led query"); }
  if (exactKeyword) { score += statement ? 22 : 84; reasons.push("matched exact keyword"); }
  if (exactAlias) { score += statement ? 24 : 52; reasons.push("matched exact alias"); }

  const [fts, ftr, ftt, ftc] = fullDocRelevance(p, a);
  if (fts) { score += fts; reasons.push(...ftr); matched.push(...ftt); }
  const keywordOnly = (exactKeyword || nk.some((x) => !!a.nq && x.includes(a.nq))) && ftc < 0.18 && a.nq !== title && a.nq !== code && !(a.ocgaCode || a.ocgaPrefix || a.article);
  if (keywordOnly) { score -= strict ? 30 : 18; reasons.push("keyword-only weak match"); }

  const toks = new Set(a.tokens);
  const expOnly = a.expandedTerms.filter((t) => !toks.has(t));
  for (const [field, ft] of Object.entries(p.fieldTokens)) {
    const ov = inter(toks, ft);
    if (ov.size) {
      let w = TB.SEARCH_FIELD_WEIGHTS[field] ?? 8;
      if (statement && ["keywords", "aliases", "synonyms", "narrative_triggers"].includes(field)) w = Math.max(3, pyInt(w * 0.35));
      score += ov.size * w;
      matched.push(...[...ov].sort());
      if (["keywords", "aliases", "narrative_triggers"].includes(field)) reasons.push("matched scenario triggers");
      else if (["title", "summary", "elements"].includes(field)) reasons.push(`matched ${field}`);
    }
    const eo = inter(expOnly, ft);
    if (eo.size) score += eo.size * Math.max(3, (TB.SEARCH_FIELD_WEIGHTS[field] ?? 8) * 0.45);
  }

  const phraseHits: string[] = [];
  for (const ph of [...a.phrases, ...a.expandedPhrases]) { if (!ph || ph.length < 5) continue; if (all.includes(ph)) phraseHits.push(ph); }
  if (phraseHits.length) { score += Math.min(42, 16 + phraseHits.length * 5); reasons.push(`matched phrase: ${phraseHits[0]}`); }

  const conceptOv = ordered([...inter(a.concepts, p.concepts)]);
  if (conceptOv.length) { score += 18 * conceptOv.length; reasons.push(...conceptOv.slice(0, 2).map((c) => `matched concept: ${c.replace(/_/g, " ")}`)); }

  const intentOv = inter(a.intents, p.intents);
  if (intentOv.size) { score += 12 + intentOv.size * 4; reasons.push("matched offense context"); }
  else if (a.intents.length && strict) score -= 10;

  const srcOv = inter(a.sourceHints, p.hints);
  if (srcOv.size) {
    score += 12 + 4 * srcOv.size;
    const best = srcOv.has(e.source) ? e.source : [...srcOv][0];
    reasons.push(`matched jurisdiction: ${TB.SOURCE_DISPLAY_LABELS[best] ?? best}`);
  } else if (a.sourceHints.length && strict) {
    if (a.sourceHints.includes("FEDERAL_USC") && !["FEDERAL_USC", "BASE_ORDER"].includes(e.source)) score -= 18;
    else if (a.sourceHints.includes("UCMJ") && e.source === "GEORGIA") score -= 14;
    else if (a.sourceHints.includes("GEORGIA") && e.source === "FEDERAL_USC") score -= 10;
  }

  const ctxOv = inter(a.contextTerms, p.fieldTokens.context ?? new Set());
  if (ctxOv.size) { score += Math.min(18, 5 + ctxOv.size * 3); reasons.push("matched context clues"); }
  const condOv = inter(a.conductTerms, p.all);
  if (condOv.size) { score += Math.min(14, 4 + condOv.size * 3); reasons.push("matched conduct"); }

  const tokOv = inter(a.tokens, p.all);
  if (tokOv.size) {
    const cov = tokOv.size / Math.max(1, toks.size);
    score += cov * 18;
    if (cov >= 0.55) reasons.push("matched broad scenario details");
    else if (cov < 0.2) score -= 8;
  }
  const [fz, fzt] = fuzzyOverlap(a.tokens, p.all);
  if (fz) { score += fz; matched.push(...fzt); }

  const cands = [title, summary, p.fieldTexts.examples ?? "", p.fieldTexts.narrative_triggers ?? ""].filter(Boolean);
  const bestSim = cands.length ? Math.max(...cands.map((c) => ratio(a.nq, c))) : 0;
  if (bestSim >= 0.72) { score += 14; reasons.push("matched similar scenario wording"); }
  else if (bestSim >= 0.58) score += 7;

  score *= p.quality;
  if (reasons.includes("matched exact title")) score += 44;
  if (reasons.includes("matched exact keyword")) score += statement ? 8 : 38;
  if (reasons.includes("matched exact alias")) score += statement ? 6 : 20;
  if (reasons.includes("matched title-led query")) score += 60;

  const weak = tokOv.size + phraseHits.length + conceptOv.length;
  if (weak <= 1 && bestSim < 0.58 && !srcOv.size) score -= strict ? 18 : 10;
  if (a.stage === "primary" && a.tokens.length && tokOv.size === 0 && !phraseHits.length && !conceptOv.length) score -= 22;
  const semantic = ftr.length > 0 || phraseHits.length > 0 || conceptOv.length > 0 || intentOv.size > 0 || ctxOv.size > 0 || condOv.size > 0 || ftc >= 0.22
    || reasons.includes("matched exact title") || reasons.includes("matched title-led query") || !!(a.ocgaCode || a.ocgaPrefix || a.article);
  if (statement && !semantic) {
    if (exactKeyword || exactAlias || reasons.includes("matched scenario triggers")) { score -= strict ? 72 : 48; reasons.push("keyword-only weak match"); }
    else { score -= strict ? 34 : 20; reasons.push("insufficient whole-statement alignment"); }
  } else if (statement && ftc < 0.16 && (exactKeyword || exactAlias) && !(conceptOv.length || intentOv.size || ctxOv.size || condOv.size)) {
    score -= 28; reasons.push("keyword-only weak match");
  }
  if (drugQ && e.code === "18 USC 1382" && !entryQ) { score -= 40; reasons.push("location context only; primary conduct is controlled substance"); }
  if (sanitationQ) {
    if (e.code === "18 USC 1382" && !entryQ) { score -= 130; reasons.push("location context only; primary conduct is public sanitation/indecency"); }
    if (e.code === "18 USC 1361" && !damageQ) { score -= 72; reasons.push("suppressed property-damage path; no damage facts described"); }
    if (["OCGA 16-8-14", "OCGA 16-8-2", "OCGA 16-8-7", "18 USC 641", "18 USC 1708", "Article 121"].includes(e.code) && negTheft) { score -= 110; reasons.push("suppressed theft path; statement negates theft/shoplifting facts"); }
    if (e.code === "Article 92" && !orderQ) { score -= 64; reasons.push("suppressed order/regulation path; no order facts described"); }
    if (e.source === "BASE_ORDER" && /traffic|speed|seat belt|cell phone|texting|vehicle/.test(title) && !/vehicle|traffic|driv|road|lane|speed|crash|parking|seat belt|cell phone|texting/.test(a.nq)) {
      score -= 90; reasons.push("suppressed traffic-order path; no traffic facts described");
    }
  }
  return [score, ordered(reasons).slice(0, 6), ordered(matched).slice(0, 10)];
}

type Raw = { entry: Entry; score: number; reasons: string[]; matchedTerms: string[] };

function reasonPriority(r: Raw): number {
  const s = new Set(r.reasons); let p = 0;
  if (s.has("matched exact citation")) p += 120; if (s.has("matched citation")) p += 80; if (s.has("matched article number")) p += 76;
  if (s.has("matched exact title")) p += 56; if (s.has("matched title-led query")) p += 28; if (s.has("matched exact keyword")) p += 36; if (s.has("matched exact alias")) p += 18;
  return p;
}
const cmpStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const sortKey = (a: Raw, b: Raw) => b.score - a.score || reasonPriority(b) - reasonPriority(a) || cmpStr(a.entry.source, b.entry.source) || cmpStr(a.entry.code, b.entry.code);

function runPass(corpus: Entry[], query: string, source: string, strict: boolean, stage = "primary"): [Analysis, Raw[]] {
  const a = analyze(query, source, stage);
  const pool = corpus.filter((e) => source === "ALL" || e.source === source);
  if (!a.nq) return [a, pool.slice(0, 12).map((entry) => ({ entry, score: 1, reasons: ["Reference list"], matchedTerms: [] }))];
  const ps = pool.map(profile);
  let cands = ps.filter((p) => gate(p, a, strict));
  if (!cands.length && stage === "fallback") cands = ps;
  const out: Raw[] = [];
  for (const p of cands) {
    const [raw, reasons, terms] = scoreProfile(p, a, strict);
    if (raw <= (stage === "fallback" ? 36 : 28)) continue;
    if (!reasons.length && strict) continue;
    out.push({ entry: p.entry, score: pyRound(raw), reasons, matchedTerms: terms });
  }
  out.sort(sortKey);
  return [a, out];
}

function mergePasses(groups: Raw[][]): Raw[] {
  const m = new Map<string, Raw>();
  for (const g of groups) g.forEach((item, rank) => {
    const boost = Math.max(0, 8 - rank);
    const ex = m.get(item.entry.code);
    if (!ex || item.score + boost > ex.score)
      m.set(item.entry.code, { entry: item.entry, score: ex ? item.score + boost : item.score, reasons: ordered([...(ex?.reasons ?? []), ...item.reasons]), matchedTerms: ordered([...(ex?.matchedTerms ?? []), ...item.matchedTerms]) });
  });
  return [...m.values()].sort(sortKey);
}

function requiredCodes(a: Analysis, corpus: Entry[], source: string): string[] {
  const n = a.nq; const r: string[] = [];
  if (a.article) r.push(`Article ${a.article.toUpperCase()}`);
  if (/aggravated sexual battery|sexual battery/.test(n)) r.push("OCGA 16-6-22");
  if (/rape|forced sex|sexual assault|sexual battery|nonconsensual/.test(n)) r.push("OCGA 16-6-1", "Article 120");
  if (/public defecation|defecat\w+ in public|poop\w+ in (?:public|the street|street)|poop\w+.*(?:road|sidewalk|street|public)/.test(n)) r.push("OCGA 16-11-39", "OCGA 16-6-8");
  if (/\bdui\b|intoxicat|impaired|drunk|refus\w+.*(?:breath|blood|test)|implied consent|less safe|weav/.test(n)) {
    r.push("OCGA 40-6-391");
    if (/refus\w+.*(?:breath|blood|test)|implied consent/.test(n)) r.push("OCGA 40-5-67.1", "OCGA 40-6-392");
    if (n.includes("weav")) r.push("OCGA 40-6-48");
    if (["base", "mclb", "installation", "on base"].some((t) => n.includes(t))) r.push("MCLBAO 5560.9G CH3-11", "MCLBAO 5560.9G CH6");
  }
  if (/\b\d{1,3}\s*(?:in|\/)\s*(?:a\s*)?\d{1,3}\b/.test(n)) r.push("OCGA 40-6-181");
  if (/stop sign|red light|traffic control/.test(n)) r.push("OCGA 40-6-20", "OCGA 40-6-72");
  if (n.includes("prescription") && n.includes("pill") && !n.includes("forg") && !n.includes("fake prescription")) r.push("OCGA 16-13-30", "OCGA 16-13-58");
  if (/\bmarijuana\b|\bweed\b|\bcannabis\b/.test(n)) r.push("OCGA 16-13-75", "OCGA 16-13-30");
  if (/\bhigh on duty\b|drunk on duty|incapacitated for duty/.test(n)) r.push("Article 112", "Article 112a");
  if (/homeowner|home owner|vehicle was taken|car stolen|vehicle stolen|taken overnight/.test(n)) r.push("OCGA 16-8-2");
  if (/\b(?:car|auto|motor vehicle|vehicle) theft\b|\bstolen (?:car|vehicle)\b|\b(?:car|vehicle) was taken\b|\b(?:car|vehicle) taken\b/.test(n) && !/recovered|found|received|possess/.test(n)) r.push("OCGA 16-8-2");
  if (/credit card|debit card|financial transaction card|card fraud|fraudulent use of (?:a )?(?:credit|debit|financial transaction) card|unauthorized card use/.test(n)) {
    r.push("OCGA 16-9-33");
    if (/stolen|theft|took|retained/.test(n)) r.push("OCGA 16-9-31");
    if (/forged|fake|altered/.test(n)) r.push("OCGA 16-9-32");
  }
  if (/shoplifting|shoplift|retail theft|merchandise from store|from px/.test(n) && !negates(n, "shoplifting|shoplift|retail|theft|steal|stole|stolen|merchandise|property")) r.push("OCGA 16-8-14", "OCGA 16-8-2");
  if (/\bpushed\b|\bslapped\b|\bgrabbed\b|\bshoved\b|\bhit\b/.test(n)) {
    r.push("OCGA 16-5-23", "OCGA 16-5-20");
    if (["spouse", "wife", "husband", "domestic", "family violence"].some((t) => n.includes(t))) r.push("OCGA 16-5-23.1");
  }
  if (/lawful order|lawful command|direct order|disobeyed order|refused command/.test(n)) r.push("Article 92", "Article 91");
  if (/false name|fake id|false identification|identity theft|stolen ids?/.test(n) && (n.includes("identity theft") || n.includes("stolen id") || n.includes("fake id"))) r.push("18 USC 1028");
  if (/government property/.test(n) && !negates(n, "government|property|steal|stole|stolen|damage|damaged")) r.push("18 USC 641");
  const drugQ = /\bdrug\b|\bdrugs\b|\bnarcotic\b|\bmarijuana\b|\bweed\b|\bcannabis\b|\bcocaine\b|\bmeth\b|\bfentanyl\b/.test(n);
  let entryQ = /trespass|federal installation|military installation|unauthorized entr|unlawful entr|without permission|barred from base|barred from installation|reenter(?:ed)?|returned to (?:base|installation)|ordered not to return|told not to return|refus\w+ to leave|remain\w+ after|debarred|barment/.test(n) || (n.includes("restricted area") && !drugQ);
  if (negates(n, "barred|barment|debarred|ordered|warned|warning|return|reenter|trespass")) entryQ = false;
  if (entryQ) r.push("18 USC 1382");
  if (["GEORGIA", "UCMJ", "BASE_ORDER", "FEDERAL_USC"].includes(source)) {
    const have = new Set(corpus.filter((e) => e.source === source).map((e) => e.code));
    return ordered(r.filter((c) => have.has(c)));
  }
  return ordered(r);
}

function forbiddenCodes(a: Analysis): string[] {
  const n = a.nq; const f: string[] = [];
  if (n.includes("prescription") && n.includes("pill") && !n.includes("forg") && !n.includes("fake prescription")) f.push("OCGA 16-13-37", "OCGA 16-13-33", "OCGA 16-13-33.1");
  if (n.includes("control") && n.includes("substance") && !n.includes("forg")) f.push("OCGA 16-13-37");
  if (/public defecation|defecat\w+|poop\w+|feces|urinat\w+|peeing|public indecency|indecent exposure|lewd conduct/.test(n)) {
    const dmgNeg = negates(n, "damage|damaged|damaging|destroy|destruction|vandal|graffiti|broke|broken|smash|smashed");
    if (!/damag|destroy|destruction|vandal|graffiti|break|broke|smash/.test(n) || dmgNeg) f.push("18 USC 1361");
    if (dmgNeg) f.push("Article 108", "OCGA 16-7-1", "OCGA 40-6-271");
    if (!/steal|stole|stolen|theft|larceny|take|took|government property/.test(n)) f.push("18 USC 641");
    if (negates(n, "shoplifting|theft|steal|stole|stolen|larceny|take|took|property")) f.push("OCGA 16-8-14", "OCGA 16-8-2", "OCGA 16-8-7", "18 USC 641", "18 USC 1708", "Article 121");
    if (!/lawful order|lawful command|direct order|disobey|refus\w+ command|article 92|regulation|ordered not to/.test(n)) f.push("Article 92");
    if (!/trespass|unauthorized entr|unlawful entr|barred|debarred|barment|returned to base|told not to return|ordered not to return|refus\w+ to leave|remain\w+ after/.test(n) || negates(n, "barred|barment|debarred|ordered|warned|warning|return|reenter|trespass")) f.push("18 USC 1382");
    if (!/drug|drugs|narcotic|marijuana|weed|cannabis|cocaine|meth|fentanyl/.test(n)) f.push("OCGA 16-13-30.2");
    if (!/vehicle|traffic|driv|driver|car|truck|crash|collision|parking|speed|seat belt|cell phone|texting/.test(n)) f.push("MCLBAO 5560.9G CH3-11", "MCLBAO 5560.9G CH6", "MCLBAO 5560.9G CH3-16/17");
  }
  return ordered(f);
}

function overlays(corpus: Entry[], results: Raw[], a: Analysis, source: string): Raw[] {
  const sanitation = /public defecation|defecat\w+|poop\w+|feces|urinat\w+|peeing|public indecency|indecent exposure|lewd conduct/.test(a.nq);
  const forbidden = new Set(forbiddenCodes(a));
  if (forbidden.size) results = results.filter((r) => !forbidden.has(r.entry.code));
  const focus = (list: Raw[]) => list.filter((r) => ["OCGA 16-11-39", "OCGA 16-6-8"].includes(r.entry.code) || /disorderly|indecenc|indecent|nuisance|sanitation|lewd/i.test(`${r.entry.title} ${r.entry.summary ?? ""}`));
  const req = requiredCodes(a, corpus, source);
  if (!req.length) { if (sanitation) { const f = focus(results); if (f.length) return f; } return results; }
  const by = new Map(results.map((r) => [r.entry.code, r]));
  const pool = new Map(corpus.filter((e) => source === "ALL" || e.source === source).map((e) => [e.code, e]));
  const seed = results.length ? results[0].score : 72;
  req.forEach((code, i) => {
    const ex = by.get(code);
    if (ex) { by.set(code, { ...ex, score: Math.max(ex.score, 56, seed - Math.min(i * 3, 12)), reasons: ordered([...ex.reasons, "matched likely core reference path"]) }); return; }
    const entry = pool.get(code); if (!entry) return;
    by.set(code, { entry, score: Math.max(56, seed - Math.min(i * 4, 16)), reasons: ["matched likely core reference path"], matchedTerms: [] });
  });
  const merged = [...by.values()].sort(sortKey);
  if (sanitation) { const f = focus(merged); if (f.length) return f; }
  return merged;
}

function isStatement(query: string) { const t = tokenize(normalize(query)).filter((x) => !STOP.has(x)); return t.length >= 4 || String(query ?? "").split(/\s+/).filter(Boolean).length >= 6; }
const SEMANTIC = ["reviewed full statute/order text", "matched official text", "matched body phrase", "matched summary", "matched elements", "matched context", "matched context clues", "matched conduct",
  "matched broad scenario details", "matched concept:", "matched offense context", "matched phrase:", "matched similar scenario wording", "matched likely core reference path", "required result"];
function keywordOnlyResult(query: string, r: Raw): boolean {
  if (!isStatement(query)) return false;
  if (r.reasons.some((x) => SEMANTIC.some((m) => x.startsWith(m)))) return false;
  if (r.reasons.some((x) => ["matched exact citation", "matched citation", "matched citation prefix", "matched article number", "matched exact title", "matched title-led query"].includes(x))) return false;
  return r.reasons.some((x) => ["matched exact keyword", "matched scenario triggers", "keyword-only weak match", "matched exact alias"].includes(x));
}
function confidence(score: number, top: number) {
  if (top <= 0) return 0;
  const rel = pyInt((score / top) * 100), abs = Math.max(0, Math.min(99, pyInt(score * 0.85)));
  return Math.max(0, Math.min(99, pyInt(rel * 0.65 + abs * 0.35)));
}
const bucket = (c: number): Match["certainty"] => (c >= 85 ? "strong" : c >= 60 ? "probable" : "possible");
function warning(e: Entry, conf: number) {
  const w: string[] = [];
  if (conf < 45) w.push("Possible match - verify final charge selection.");
  if (e.source === "BASE_ORDER" && !e.source_reference) w.push("MCLB Albany order source not yet loaded.");
  if (e.citation_requires_verification) w.push("Citation requires verification.");
  return w.join(" ");
}
function finalize(query: string, raw: Raw[]): Match[] {
  if (!raw.length) return [];
  const qt = new Set(tokenize(normalize(query)));
  const top = raw[0].score;
  return raw.map((r) => {
    const e = r.entry;
    const et = new Set(tokenize(normalize([e.code, e.title, e.summary ?? "", L(e.elements).join(" "), L(e.keywords).join(" "), L(e.aliases).join(" "), L(e.synonyms).join(" "), L(e.narrative_triggers).join(" "),
      L(e.derived_aliases).join(" "), L(e.derived_synonyms).join(" "), L(e.derived_triggers).join(" ")].join(" "))));
    let conf = confidence(r.score, top);
    const ko = keywordOnlyResult(query, r);
    if (ko) conf = Math.min(conf, 48);
    let warn = warning(e, conf);
    if (ko) warn = ("Keyword-only result suppressed from strong ranking. Read the full facts and verify. " + warn).trim();
    return { entry: e, score: r.score, reasons: r.reasons, matchedTerms: [...inter(qt, et)].sort().slice(0, 10), confidence: conf, warning: warn, certainty: bucket(conf) };
  });
}

/** The website's search_entries(query, source, strict_gating), over the given corpus. */
export function searchEntries(corpus: Entry[], query: string, source = "ALL", strict = true): Match[] {
  source = (source || "ALL").toUpperCase();
  const [a, primary] = runPass(corpus, query, source, strict, "primary");
  const groups: Raw[][] = [primary];
  if (a.clauses.length) {
    const cg: Raw[][] = [];
    for (const cl of a.clauses.slice(0, 4)) { const [, r] = runPass(corpus, cl, source, false, "fallback"); if (r.length) cg.push(r.slice(0, 4)); }
    if (cg.length) groups.push(...cg);
  }
  if (!primary.length || (primary.length === 1 && primary[0].score < 90)) { const [, fb] = runPass(corpus, query, source, false, "fallback"); if (fb.length) groups.push(fb); }
  const merged = overlays(corpus, mergePasses(groups), a, source);
  if (!merged.length) return [];
  const top = merged[0].score;
  const floor = a.ocgaCode || a.ocgaPrefix || a.article ? 22 : Math.max(40, pyInt(top * (strict ? 0.52 : 0.45)));
  let filtered = merged.filter((r) => r.score >= floor || r.reasons.includes("matched exact citation") || r.reasons.includes("matched citation") || r.reasons.includes("matched article number"));
  const statement = isStatement(query);
  if (statement) {
    const sf = filtered.filter((r) => !keywordOnlyResult(query, r) && !r.reasons.includes("insufficient whole-statement alignment"));
    filtered = sf.length ? sf : [];
  }
  if (!filtered.length) filtered = merged.slice(0, 6).filter((r) => r.score >= 38 && (!statement || !keywordOnlyResult(query, r)) && (!statement || !r.reasons.includes("insufficient whole-statement alignment")));
  const fin = finalize(query, filtered.slice(0, 18));
  if (!fin.length) return [];
  if (fin[0].certainty === "possible" && strict) {
    const relaxed = searchEntries(corpus, query, source, false);
    if (relaxed.length && relaxed[0].confidence > fin[0].confidence) return relaxed;
  }
  return fin;
}
