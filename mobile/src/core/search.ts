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

export type Doc = { citation: string; title: string; text: string };

export function rank(query: string, docs: Doc[], k1 = 1.4, b = 0.75): { score: number; index: number }[] {
  const qn = query.trim().toLowerCase().replace(/§/g, "").replace(/\s+/g, " ");
  const q = expandQuery(query).map(stem);
  const toks = docs.map((d) => [...Array(3).fill(tok(d.title).map(stem)).flat(), ...tok(d.text).map(stem), ...tok(d.citation).map(stem)]);
  const n = docs.length || 1;
  const avg = toks.reduce((s, t) => s + t.length, 0) / n || 1;
  const df = new Map<string, number>();
  for (const t of toks) for (const term of new Set(t)) df.set(term, (df.get(term) ?? 0) + 1);
  const out: { score: number; index: number }[] = [];
  docs.forEach((d, i) => {
    const c = d.citation.toLowerCase().replace(/§/g, "").trim();
    if (qn && (qn === c || qn.replace(/ /g, "") === c.replace(/ /g, ""))) return out.push({ score: 1000, index: i });
    const tf = new Map<string, number>();
    for (const term of toks[i]) tf.set(term, (tf.get(term) ?? 0) + 1);
    let score = 0;
    for (const term of q) {
      const f = tf.get(term) ?? 0; if (!f) continue;
      const dft = df.get(term)!;
      score += Math.log(1 + (n - dft + 0.5) / (dft + 0.5)) * (f * (k1 + 1)) / (f + k1 * (1 - b + (b * toks[i].length) / avg));
    }
    if (score > 0) out.push({ score, index: i });
  });
  return out.sort((a, b2) => b2.score - a.score);
}
