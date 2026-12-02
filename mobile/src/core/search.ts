/** Ranked search (BM25 + plain-language synonyms + exact citation), same as the server's legal.py. */
import SYN from "./search_synonyms.json";
import PLAIN from "./plain_terms.json";

const STOP = new Set(("the a an of to in on for or and is are was were be been it its what how when where who can could would should will " +
  "i me my we our you your he him his she her they them their someone somebody guy man woman person people this that these those there " +
  "law laws statute about does do did doesn didn won t s don with by from at as into after while just still keeps keep got get gets told " +
  "tell said says say so then than very really some any all").split(" "));
const tok = (s: string) => s.toLowerCase().match(/[a-z0-9]+/g) ?? [];
const stem = (t: string) => { for (const suf of ["ing", "ies", "es", "ed", "s"]) if (t.length > suf.length + 3 && t.endsWith(suf)) return t.slice(0, -suf.length); return t; };

// Plain-language rules (plain_terms.json): everyday phrases, matched by word stem, add the words statutes use.
type Rule = { keys: string[][]; terms: string[] };
const RULES: Rule[] = (PLAIN as unknown as { rules: [string[], string[]][] }).rules.map(([k, t]) => ({ keys: k.map((p) => tok(p).map(stem)), terms: t }));
const hasSeq = (hay: string[], needle: string[]) => {
  if (!needle.length || needle.length > hay.length) return false;
  for (let i = 0; i + needle.length <= hay.length; i++) if (needle.every((w, j) => hay[i + j] === w)) return true;
  return false;
};

/** Phrases from the officer's words that the statute wording should contain (for the title phrase boost and expansion). */
function plainMatches(q: string): string[] {
  const lower = q.toLowerCase();
  const out: string[] = [];
  for (const [k, syns] of Object.entries(SYN as Record<string, string[] | string>)) {
    if (k.startsWith("_") || !Array.isArray(syns)) continue;
    if (new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(lower)) out.push(...syns);
  }
  const qs = tok(lower).map(stem);
  for (const r of RULES) if (r.keys.some((k) => hasSeq(qs, k))) out.push(...r.terms);
  return out;
}

/** Query terms with weights: the officer's own words count fully, words added from plain-language rules a bit less. */
export function weightedTerms(q: string): Map<string, number> {
  const w = new Map<string, number>();
  for (const t of tok(q.toLowerCase())) if (!STOP.has(t)) w.set(stem(t), 1);
  for (const p of plainMatches(q)) for (const t of tok(p)) if (!STOP.has(t)) { const s = stem(t); if (!w.has(s)) w.set(s, 0.7); }
  return w;
}

export function expandQuery(q: string): string[] {
  return [...weightedTerms(q).keys()];
}

function phrasesFor(q: string): string[] {
  const out: string[] = [];
  const own = tok(q.toLowerCase()).filter((t) => !STOP.has(t));
  if (own.length >= 2) out.push(` ${own.join(" ")} `);
  for (const p of plainMatches(q)) { const t = tok(p); if (t.length >= 2) out.push(` ${t.join(" ")} `); }
  return out;
}

export let OFFENSE_LIFT = Number(globalThis.process?.env?.OFFENSE_LIFT ?? 1.25);

export type Doc = { citation: string; title: string; text: string };

/** Inverted index, built once per document set and reused for every query (fast on phones with thousands of sections). */
export type SearchIndex = {
  n: number; avg: number; lens: Uint32Array; citations: string[]; titles: string[];
  offense: Uint8Array; // 1 when the section defines a crime ("commits an offense", "is guilty of")
  postings: Map<string, number[]>; // term -> [docIndex, termFrequency, docIndex, termFrequency, ...]
};

const normCite = (c: string) => c.toLowerCase().replace(/§/g, "").replace(/\s+/g, " ").trim();

// Wording that marks a section as defining a crime. Officers searching "assault" usually want the offense,
// not the procedure, fee or license-plate sections that merely mention it.
const OFFENSE = /\b(commits? (an|the) (offense|crime)|commits? (a|an) (class|misdemeanor|felony)|is guilty of|shall be guilty|guilty of a (misdemeanor|felony|class)|is a (class [a-z0-9]+ )?(misdemeanor|felony) of)\b/i;

export function buildIndex(docs: Doc[]): SearchIndex {
  const postings = new Map<string, number[]>();
  const lens = new Uint32Array(docs.length);
  let total = 0;
  docs.forEach((d, i) => {
    const tf = new Map<string, number>();
    let len = 0;
    const add = (t: string, w: number) => { const s = stem(t); tf.set(s, (tf.get(s) ?? 0) + w); len += w; };
    for (const t of tok(d.title)) add(t, 3); // title words count three times
    for (const t of tok(d.text)) add(t, 1);
    for (const t of tok(d.citation)) add(t, 1);
    lens[i] = len; total += len;
    for (const [term, f] of tf) { const p = postings.get(term); if (p) p.push(i, f); else postings.set(term, [i, f]); }
  });
  const offense = new Uint8Array(docs.length);
  docs.forEach((d, i) => { if (OFFENSE.test(d.text.slice(0, 1500))) offense[i] = 1; });
  return { n: docs.length || 1, avg: total / (docs.length || 1) || 1, lens, citations: docs.map((d) => normCite(d.citation)), titles: docs.map((d) => ` ${tok(d.title).join(" ")} `), postings, offense };
}

export function rankIndexed(query: string, ix: SearchIndex, k1 = 1.4, b = 0.75): { score: number; index: number }[] {
  const scores = new Map<number, number>();
  for (const [term, wt] of weightedTerms(query)) {
    const p = ix.postings.get(term); if (!p) continue;
    const dft = p.length / 2;
    const idf = Math.log(1 + (ix.n - dft + 0.5) / (dft + 0.5));
    for (let j = 0; j < p.length; j += 2) {
      const doc = p[j], f = p[j + 1];
      scores.set(doc, (scores.get(doc) ?? 0) + wt * idf * (f * (k1 + 1)) / (f + k1 * (1 - b + (b * ix.lens[doc]) / ix.avg)));
    }
  }
  // Phrase boost: the officer's words, or a plain-language synonym phrase ("dui" -> "driving under the influence"), in a section's title.
  const phrases = phrasesFor(query);
  if (phrases.length) for (const [doc, sc] of scores) if (phrases.some((p) => ix.titles[doc].includes(p))) scores.set(doc, sc * 1.6 + 2);
  // Crime-defining sections, and short titles that contain every word searched ("Aggravated Assault" for "assault"),
  // are what an officer usually means.
  const qWords = tok(query).filter((t) => !STOP.has(t)).map(stem);
  // Officers describing what happened want the section that makes it a crime, not definitions or procedure.
  for (const [doc, sc] of scores) {
    const t = ix.titles[doc];
    if (/^ definitions?( |$)| definitions? $/.test(t)) scores.set(doc, sc * 0.6);
    else if (ix.offense[doc]) scores.set(doc, sc * OFFENSE_LIFT);
  }
  for (const [doc, sc] of scores) {
    const tw = ix.titles[doc].trim().split(" ").filter(Boolean);
    const inTitle = qWords.some((w) => tw.map(stem).includes(w));
    let m = ix.offense[doc] && inTitle ? 1.35 : 1;
    if (qWords.length && tw.length <= qWords.length + 2 && qWords.every((w) => tw.map(stem).includes(w))) m *= 1.3;
    if (m > 1) scores.set(doc, sc * m);
  }
  // A section titled exactly what was searched ("robbery" -> "Robbery") is almost always the one wanted.
  const exactTitle = ` ${tok(query).join(" ")} `;
  if (exactTitle.trim()) for (const [doc, sc] of scores) if (ix.titles[doc] === exactTitle) scores.set(doc, sc * 2 + 4);
  const qn = normCite(query);
  if (qn) {
    const exact = ix.citations.findIndex((c) => c === qn || c.replace(/ /g, "") === qn.replace(/ /g, ""));
    if (exact >= 0) scores.set(exact, 1000); // exact citation always first
  }
  return [...scores].map(([index, score]) => ({ score, index })).sort((a, c) => c.score - a.score);
}

/** One-off ranking (builds a throwaway index). Prefer buildIndex + rankIndexed for repeated searches. */
export function rank(query: string, docs: Doc[], k1 = 1.4, b = 0.75): { score: number; index: number }[] {
  return rankIndexed(query, buildIndex(docs), k1, b);
}
