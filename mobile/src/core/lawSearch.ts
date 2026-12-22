/**
 * Law Lookup search, the way the MCPD website does it: the officer's words are matched first against
 * curated offense entries (title, plain summary, elements, keywords, scenario triggers, examples) with the
 * website's engine (./mcpd/engine), then the full official code fills in anything else.
 *
 * Curated entries:
 * - Georgia, UCMJ and federal: the website's own reference entries (./mcpd/corpus.json). Its installation base orders are excluded.
 * - Every other state: one entry per section mapped to a call type (offenses.json), with the call type's
 *   everyday phrasings as keywords and the defining sentence of the official text as the summary.
 */
import CORPUS from "./mcpd/corpus.json";
import OFF from "./offenses.json";
import { Entry, Match, correctSpelling, searchEntries } from "./mcpd/engine";
import { keySentence, offenseLevels } from "./lawText";
import { callTypeHits, FEDERAL_CUE, LawEntry, LawLibrary, searchLocal } from "./lawSync";
import { matchConcepts, stem, titlePattern, words } from "./offenses";

const WEB = CORPUS as unknown as Entry[];
const OFFX = OFF as unknown as { concepts: Record<string, { aliases: string[] }>; states: Record<string, Record<string, string[]>> };

/** Where a website entry's official text lives in the law packs. */
export function packCitation(e: Entry): string | null {
  let m = e.code.match(/^OCGA (\S+)$/);
  if (m) return `US-GA|O.C.G.A. § ${m[1]}`;
  m = e.code.match(/^Article (\d+)([a-z]?)$/i);
  if (m) return `US-MIL|10 U.S.C. ${800 + Number(m[1])}${m[2].toLowerCase()}`;
  m = e.code.match(/^(\d+) USC (\d+[A-Za-z]?)/);
  if (m) return `US-FED|${m[1]} U.S.C. ${m[2]}`;
  return e.cite ?? null;
}

const SOURCE_FOR: Record<string, string> = { "US-GA": "GEORGIA", "US-MIL": "UCMJ", "US-FED": "FEDERAL_USC" };

let cache: { lib: LawLibrary; key: string; corpus: Entry[] } | null = null;

/** Curated entries for the officer's jurisdictions. */
export function curatedCorpus(lib: LawLibrary, juris: string[]): Entry[] {
  const key = [...juris].sort().join(",");
  if (cache && cache.lib === lib && cache.key === key) return cache.corpus;
  const out: Entry[] = [];
  const want = new Set(juris.map((j) => SOURCE_FOR[j]).filter(Boolean));
  // Installation base orders from the earlier single-base website are never shown: PatrolAssist serves every agency.
  for (const e of WEB) if (want.has(e.source)) out.push({ ...e, jurisdiction: e.source === "UCMJ" ? "US-MIL" : e.source === "FEDERAL_USC" ? "US-FED" : "US-GA", cite: packCitation(e) ?? undefined });
  // Index a verified pack entry missing from the older Georgia reference corpus.
  const card = lib.entries["US-GA|O.C.G.A. § 16-9-33"];
  if (juris.includes("US-GA") && card?.current.legal_status === "in_effect") {
    out.push({source: "GEORGIA", jurisdiction: "US-GA", cite: "US-GA|O.C.G.A. § 16-9-33", code: "OCGA 16-9-33", title: card.current.title, summary: keySentence(card.current.official_text, 400) ?? "", keywords: OFFX.concepts["card fraud"]?.aliases ?? [], official_text_available: true});
  }
  for (const j of juris) {
    if (SOURCE_FOR[j]) continue;
    const map = OFFX.states[j]; if (!map) continue;
    const byCite = new Map<string, { concepts: string[] }>();
    for (const [concept, cites] of Object.entries(map)) for (const c of cites) {
      const x = byCite.get(c) ?? { concepts: [] }; x.concepts.push(concept); byCite.set(c, x);
    }
    for (const [c, { concepts }] of byCite) {
      const le = lib.entries[`${j}|${c}`]; if (!le || le.current.legal_status !== "in_effect") continue;
      const text = le.current.official_text;
      const kw = [...new Set(concepts.flatMap((k) => [k, ...(OFFX.concepts[k]?.aliases ?? [])]))];
      const levels = offenseLevels(text);
      out.push({
        // "GEORGIA" is the engine's slot for "the state code"; the app shows the real jurisdiction.
        source: "GEORGIA", jurisdiction: j, cite: `${j}|${c}`, code: c, title: le.current.title || c,
        summary: keySentence(text, 400) ?? "", keywords: kw, category: concepts.join(" "),
        official_text: text.slice(0, 1500), official_text_available: true,
        maximum_punishment: levels.join(", "),
      });
    }
  }
  cache = { lib, key, corpus: out };
  return out;
}

export type Found = { entry: LawEntry | null; curated?: Match; key: string; provenance?: "official_primary_pack" | "mcpd_reference_corpus_pending_clearance" };

let mcpdCorpusEnabled = true;
export function setMcpdCorpusEnabled(enabled: boolean) { mcpdCorpusEnabled = enabled; }
export function isMcpdCorpusEnabled(): boolean { return mcpdCorpusEnabled; }

/**
 * Results in display order: curated matches (with confidence, summary, elements) first, then the rest of
 * the official code. A curated entry without official text in the packs (base orders) is still shown.
 */
export function searchLaw(lib: LawLibrary, q: string, juris: string[], opts?: { allowMcpdCorpus?: boolean }): Found[] {
  if (!q.trim()) return [];
  const allowMcpd = opts?.allowMcpdCorpus ?? mcpdCorpusEnabled;
  // Georgia and military officers get the website's engine exactly as it runs there. Other states use the
  // call-type search, which tests better on their codes (see test/lawSearch.test.ts); the website's
  // spelling and shorthand fixes are applied to their queries too.
  const engine = allowMcpd && (juris.includes("US-GA") || juris.includes("US-MIL"));
  if (!engine) return searchLocal(lib, fixSpelling(q), juris).map((e) => ({ entry: e, key: `${e.current.jurisdiction}|${e.current.citation}`, provenance: "official_primary_pack" }));
  const corpus = curatedCorpus(lib, juris);
  const curated = corpus.length ? searchEntries(corpus, q) : [];
  const out: Found[] = []; const seen = new Set<string>();
  // When the query clearly names a call type, results after its sections must relate to it: a title that fits the
  // call type, or shares a specific word with the query. Federal sections only when the query is federal.
  const pinned = callTypeHits(q, juris).pins;
  const strong = pinned.some((p) => p.strong);
  const titles = matchConcepts(q).map((m) => titlePattern(m.concept)).filter((t): t is RegExp => !!t);
  const GENERIC = new Set(["public", "person", "someon", "peopl", "place", "thing", "car", "vehicl", "hous", "home", "guy", "man", "woman", "kid", "said", "told", "got", "had", "took", "use", "used"]);
  const specific = words(q).map(stem).filter((w) => w.length > 2 && !GENERIC.has(w));
  // Installation officers enforce federal law every day, so a military profile keeps federal results.
  const fedOk = juris.includes("US-MIL") || FEDERAL_CUE.test(q);
  const isFed = (key: string) => key.startsWith("US-FED|") || key.startsWith("FEDERAL|");
  const curatedOk = (key: string) => !strong || fedOk || !isFed(key);
  const relevant = (key: string, title: string) => {
    if (!strong) return true;
    if (isFed(key) && !fedOk) return false;
    if (titles.some((t) => t.test(title))) return true;
    const tw = new Set(words(title).map(stem));
    return specific.some((w) => tw.has(w));
  };
  // Everyday descriptions ("swerving and smelled like beer", "pulled his arm away") name a call type. When they do,
  // the state's sections for it lead, as they do for every other state; the website engine's matches follow.
  const byKey = new Map(curated.map((m) => [m.entry.cite ?? `${m.entry.source}|${m.entry.code}`, m]));
  for (const p of pinned.slice(0, 4)) {
    const entry = lib.entries[p.key]; if (!entry || entry.current.legal_status !== "in_effect" || seen.has(p.key)) continue;
    seen.add(p.key); out.push({ entry, curated: byKey.get(p.key), key: p.key });
  }
  for (const m of curated) {
    const key = m.entry.cite ?? `${m.entry.source}|${m.entry.code}`;
    const entry = m.entry.cite ? lib.entries[m.entry.cite] ?? null : null;
    if (seen.has(key) || !curatedOk(key) || (entry && entry.current.legal_status !== "in_effect")) continue; seen.add(key);
    out.push({ entry, curated: m, key });
  }
  for (const e of searchLocal(lib, fixSpelling(q), juris)) {
    const key = `${e.current.jurisdiction}|${e.current.citation}`;
    if (seen.has(key) || !relevant(key, e.current.title)) continue; seen.add(key);
    out.push({ entry: e, key });
  }
  return prioritizeObservedReferences(lib, q, juris, out);
}

/** Directly described backing/fixture collisions surface the relevant reference texts first.
 * This is search relevance only, not an assertion of a violation or its elements. */
export function prioritizeObservedReferences(lib: LawLibrary, q: string, juris: string[], results: Found[]): Found[] {
  if (!juris.includes("US-GA") || !/\b(?:back(?:ed|ing|s)?|revers(?:ed|ing|e))\s+(?:in\s*to|into|against|over)\s+(?:(?:a|the|an)\s+)?(?:utility\s+|light\s+|telephone\s+)?(?:pole|post|fixture|sign)\b/i.test(q)) return results;
  const keys = ["US-GA|O.C.G.A. § 40-6-240", "US-GA|O.C.G.A. § 40-6-272"];
  const head: Found[] = [];
  for (const key of keys) {
    const entry = lib.entries[key];
    if (entry?.current.legal_status === "in_effect") head.push(results.find(f => f.key === key) ?? {entry, key});
  }
  return [...head, ...results.filter(f => !head.some(h => h.key === f.key))];
}

/** The website's misspelling and shorthand fixes ("posession", "marjauana", "dv", "dwi"), keeping the officer's other words. */
export function fixSpelling(q: string): string {
  return correctSpelling(q);
}
