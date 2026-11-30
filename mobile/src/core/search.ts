/** Ranked search (BM25 + plain-language synonyms + exact citation), same as the server's legal.py. */
import SYN from "./search_synonyms.json";

const STOP = new Set(["the", "a", "an", "of", "to", "in", "on", "for", "or", "and", "is", "what", "how", "when", "can", "i", "my", "law", "laws", "about", "does", "do", "with", "by", "be", "it"]);
const tok = (s: string) => s.toLowerCase().match(/[a-z0-9]+/g) ?? [];
const stem = (t: string) => { for (const suf of ["ing", "ies", "es", "ed", "s"]) if (t.length > suf.length + 3 && t.endsWith(suf)) return t.slice(0, -suf.length); return t; };

export function expandQuery(q: string): string[] {
  const lower = q.toLowerCase();
  const terms = tok(lower).filter((t) => !STOP.has(t));
  const extra: string[] = [];
  for (const [k, syns] of Object.entries(SYN as Record<string, string[] | string>)) {
    if (k.startsWith("_") || !Array.isArray(syns)) continue;
    if (new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(lower)) for (const p of syns) extra.push(...tok(p).filter((t) => !STOP.has(t)));
  }
  return [...new Set([...terms, ...extra])];
}

function phrasesFor(q: string): string[] {
  const lower = q.toLowerCase();
  const out: string[] = [];
  const own = tok(lower).filter((t) => !STOP.has(t));
  if (own.length >= 2) out.push(` ${own.join(" ")} `);
  for (const [k, syns] of Object.entries(SYN as Record<string, string[] | string>)) {
    if (k.startsWith("_") || !Array.isArray(syns)) continue;
    if (new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(lower)) for (const p of syns) { const t = tok(p); if (t.length >= 2) out.push(` ${t.join(" ")} `); }
  }
  return out;
}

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
  for (const term of new Set(expandQuery(query).map(stem))) {
    const p = ix.postings.get(term); if (!p) continue;
    const dft = p.length / 2;
    const idf = Math.log(1 + (ix.n - dft + 0.5) / (dft + 0.5));
    for (let j = 0; j < p.length; j += 2) {
      const doc = p[j], f = p[j + 1];
      scores.set(doc, (scores.get(doc) ?? 0) + idf * (f * (k1 + 1)) / (f + k1 * (1 - b + (b * ix.lens[doc]) / ix.avg)));
    }
  }
  // Phrase boost: the officer's words, or a plain-language synonym phrase ("dui" -> "driving under the influence"), in a section's title.
  const phrases = phrasesFor(query);
  if (phrases.length) for (const [doc, sc] of scores) if (phrases.some((p) => ix.titles[doc].includes(p))) scores.set(doc, sc * 1.6 + 2);
  // Crime-defining sections, and short titles that contain every word searched ("Aggravated Assault" for "assault"),
  // are what an officer usually means.
  const qWords = tok(query).map(stem);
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
