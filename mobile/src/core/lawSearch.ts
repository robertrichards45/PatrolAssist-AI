/**
 * Law Lookup search, the way the MCPD website does it: the officer's words are matched first against
 * curated offense entries (title, plain summary, elements, keywords, scenario triggers, examples) with the
 * website's engine (./mcpd/engine), then the full official code fills in anything else.
 *
 * Curated entries:
 * - Georgia, UCMJ, federal and MCLB Albany base orders: the website's own entries (./mcpd/corpus.json), unchanged.
 * - Every other state: one entry per section mapped to a call type (offenses.json), with the call type's
 *   everyday phrasings as keywords and the defining sentence of the official text as the summary.
 */
import CORPUS from "./mcpd/corpus.json";
import OFF from "./offenses.json";
import { Entry, Match, correctSpelling, searchEntries } from "./mcpd/engine";
import { keySentence, offenseLevels } from "./lawText";
import { LawEntry, LawLibrary, searchLocal } from "./lawSync";

const WEB = CORPUS as unknown as Entry[];
const OFFX = OFF as unknown as { concepts: Record<string, { aliases: string[] }>; states: Record<string, Record<string, string[]>> };

// Georgia's shipped official text includes § 16-9-33, but the older MCPD reference
// corpus omitted it. Keep this app-side supplement separate so the website parity
// corpus and its regression scores remain unchanged.
const APP_GA: Entry[] = [{
  source: "GEORGIA", code: "OCGA 16-9-33", title: "Financial Transaction Card Fraud",
  summary: "Using a financial transaction card or card information with intent to defraud an issuer, provider, cardholder, or another person.",
  elements: [
    "The accused used or attempted to use a financial transaction card or card information.",
    "The use was for obtaining money, goods, services, or another thing of value.",
    "The accused acted with the intent to defraud an issuer, provider, cardholder, or another person.",
  ],
  required_elements: [
    "The accused used or attempted to use a financial transaction card or card information.",
    "The use was for obtaining money, goods, services, or another thing of value.",
    "The accused acted with the intent to defraud an issuer, provider, cardholder, or another person.",
  ],
  keywords: ["credit card fraud", "debit card fraud", "financial transaction card fraud", "fraudulent use of a credit card", "used someone else's credit card", "unauthorized card use"],
  official_text_available: true,
}];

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

/** Curated entries for the officer's jurisdictions. Base orders come with Georgia + military (MCLB Albany). */
export function curatedCorpus(lib: LawLibrary, juris: string[]): Entry[] {
  const key = [...juris].sort().join(",");
  if (cache && cache.lib === lib && cache.key === key) return cache.corpus;
  const out: Entry[] = [];
  const want = new Set(juris.map((j) => SOURCE_FOR[j]).filter(Boolean));
  if (juris.includes("US-GA") && juris.includes("US-MIL")) want.add("BASE_ORDER");
  for (const e of [...WEB, ...(juris.includes("US-GA") ? APP_GA : [])]) if (want.has(e.source)) out.push({ ...e, jurisdiction: e.source === "UCMJ" ? "US-MIL" : e.source === "FEDERAL_USC" ? "US-FED" : "US-GA", cite: packCitation(e) ?? undefined });
  for (const j of juris) {
    if (SOURCE_FOR[j]) continue;
    const map = OFFX.states[j]; if (!map) continue;
    const byCite = new Map<string, { concepts: string[] }>();
    for (const [concept, cites] of Object.entries(map)) for (const c of cites) {
      const x = byCite.get(c) ?? { concepts: [] }; x.concepts.push(concept); byCite.set(c, x);
    }
    for (const [c, { concepts }] of byCite) {
      const le = lib.entries[`${j}|${c}`]; if (!le) continue;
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

export type Found = { entry: LawEntry | null; curated?: Match; key: string };

/**
 * Results in display order: curated matches (with confidence, summary, elements) first, then the rest of
 * the official code. A curated entry without official text in the packs (base orders) is still shown.
 */
export function searchLaw(lib: LawLibrary, q: string, juris: string[]): Found[] {
  if (!q.trim()) return [];
  // Georgia and military officers get the website's engine exactly as it runs there. Other states use the
  // call-type search, which tests better on their codes (see test/lawSearch.test.ts); the website's
  // spelling and shorthand fixes are applied to their queries too.
  const engine = juris.includes("US-GA") || juris.includes("US-MIL");
  if (!engine) return searchLocal(lib, fixSpelling(q), juris).map((e) => ({ entry: e, key: `${e.current.jurisdiction}|${e.current.citation}` }));
  const corpus = curatedCorpus(lib, juris);
  const curated = corpus.length ? searchEntries(corpus, q) : [];
  const out: Found[] = []; const seen = new Set<string>();
  for (const m of curated) {
    const key = m.entry.cite ?? `${m.entry.source}|${m.entry.code}`;
    if (seen.has(key)) continue; seen.add(key);
    out.push({ entry: m.entry.cite ? lib.entries[m.entry.cite] ?? null : null, curated: m, key });
  }
  for (const e of searchLocal(lib, fixSpelling(q), juris)) {
    const key = `${e.current.jurisdiction}|${e.current.citation}`;
    if (seen.has(key)) continue; seen.add(key);
    out.push({ entry: e, key });
  }
  return out;
}

/** The website's misspelling and shorthand fixes ("posession", "marjauana", "dv", "dwi"), keeping the officer's other words. */
export function fixSpelling(q: string): string {
  return correctSpelling(q);
}
