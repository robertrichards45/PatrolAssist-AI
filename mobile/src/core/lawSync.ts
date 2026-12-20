/**
 * Phone-side law library sync. The server publishes verified versions; the phone
 * keeps an offline copy per jurisdiction, pulls changes since its last sync, keeps
 * every prior version it has seen (for "law on the incident date"), and flags what
 * changed so the officer sees it. Officers' own references are kept separately and
 * always labeled as user-added.
 */
import { buildIndex, rankIndexed, SearchIndex } from "./search";
import COMMON from "./common_names.json";
import { matchConcepts, sectionsFor, titlePattern, words } from "./offenses";

export type LawVersion = {
  citation: string; jurisdiction: string; title: string; version: number; official_text: string;
  legal_status: string; effective_date: string | null; official_source_url: string; verified_at: string | null;
  summary?: string | null;
};
export type LawEntry = { current: LawVersion; history: LawVersion[]; changedAt?: string; reviewed?: boolean };
export type LawLibrary = { jurisdictions: string[]; lastSync: string | null; entries: Record<string, LawEntry> };
export type UserReference = { id: string; jurisdiction: string; citation: string; title: string; notes: string; sourceUrl: string; addedAt: string };

export const emptyLibrary = (jurisdictions: string[] = []): LawLibrary => ({ jurisdictions, lastSync: null, entries: {} });
export const key = (v: { jurisdiction: string; citation: string }) => `${v.jurisdiction}|${v.citation}`;

/** Merge a batch of published versions into the library. Returns the new library and what changed. */
export function applyUpdates(lib: LawLibrary, updates: LawVersion[], now = new Date().toISOString()) {
  const entries = { ...lib.entries };
  const added: string[] = [], changed: string[] = [];
  for (const u of updates) {
    const k = key(u); const cur = entries[k];
    if (!cur) { entries[k] = { current: u, history: [u] }; added.push(k); continue; }
    if (cur.history.some((h) => h.version === u.version)) continue;
    const history = [...cur.history, u].sort((a, b) => a.version - b.version);
    const latest = history[history.length - 1];
    entries[k] = { current: latest, history, changedAt: now, reviewed: false };
    changed.push(k);
  }
  return { library: { ...lib, entries, lastSync: now }, added, changed };
}

/** Version in force on a date (e.g. the incident date). */
export function versionOn(e: LawEntry, date: string): LawVersion | null {
  const ok = e.history.filter((v) => ["in_effect", "repealed", "superseded", "suspended", "enjoined", "future_effective"].includes(v.legal_status) && (!v.effective_date || v.effective_date <= date));
  return ok.length ? ok[ok.length - 1] : null;
}

/** Days since the last successful sync; null = never synced. Used for the freshness warning. */
export function staleDays(lib: LawLibrary, now = Date.now()): number | null {
  return lib.lastSync ? Math.floor((now - Date.parse(lib.lastSync)) / 86400000) : null;
}

let cached: { lib: LawLibrary; juris: string; entries: LawEntry[]; index: SearchIndex; pos: Map<string, number> } | null = null;

export const FEDERAL_CUE = /\b(federal|feds?|u\.?\s?s\.?\s?c|usc|united states|interstate|across state lines|mail|postal|national park|indian country|tribal|military|base|installation|ucmj|bank robbery|immigration|customs|border|aircraft|airplane|flight|counterfeit (money|bills|currency)|title (18|21|10))\b/i;

export function searchLocal(lib: LawLibrary, q: string, jurisdictions: string[]): LawEntry[] {
  if (!q.trim()) return [];
  const juris = [...jurisdictions].sort().join(",");
  if (!cached || cached.lib !== lib || cached.juris !== juris) {
    // The library object changes only when laws are added/updated, so the index is built once and reused per query.
    const entries = Object.values(lib.entries).filter((e) => jurisdictions.includes(e.current.jurisdiction) && e.current.legal_status !== "introduced");
    cached = { lib, juris, entries, pos: new Map(entries.map((e, i) => [key(e.current), i])), index: buildIndex(entries.map((e) => ({ citation: e.current.citation, title: e.current.title, text: e.current.official_text }))) };
  }
  const { entries, index, pos } = cached;
  // The officer's primary jurisdiction (listed first) gets a modest lift, so state law isn't buried under similarly worded federal law.
  const primary = jurisdictions[0];
  // Federal law is always searchable, but a state officer describing a street crime means state law. Federal
  // sections (maritime, military bases, Indian country) stay below state law unless the query is plainly federal.
  const hasState = jurisdictions.some((j) => j !== "US-FED" && j !== "US-MIL");
  const fedDown = hasState && !FEDERAL_CUE.test(q) ? 0.5 : 1;
  const ranked = rankIndexed(q, index)
    .filter((r) => {
      const st = entries[r.index].current.legal_status;
      return r.score >= 1000 || (st !== "repealed" && st !== "superseded");
    })
    .map((r) => {
      if (r.score >= 1000) return r;
      const j = entries[r.index].current.jurisdiction;
      return { ...r, score: r.score * (j === primary ? 1.3 : 1) * (j === "US-FED" ? fedDown : 1) };
    });
  // Call types ("hit and run", "drunk driver") pin the sections officers mean, right after an exact citation.
  const { pins, boosts } = callTypeHits(q, jurisdictions);
  if (boosts.length) {
    for (const r of ranked) {
      const e = entries[r.index].current;
      if (r.score < 1000 && boosts.some((b) => b.jurisdiction === e.jurisdiction && b.title.test(e.title))) r.score *= 1.8;
    }
  }
  // A bare section number ("49.04", "§ 316.193") finds that section in the officer's jurisdictions.
  const num = q.trim().replace(/^§+\s*/, "");
  if (/^\d[\w.:-]*$/.test(num) && /[.\-:]/.test(num)) {
    entries.forEach((e, i) => {
      if (!e.current.citation.endsWith(` ${num}`)) return;
      const hit = ranked.find((r) => r.index === i);
      if (hit) hit.score = Math.max(hit.score, 1000); else ranked.push({ index: i, score: 1000 });
    });
  }
  // Sections whose title contains every word of the query ("insurance fraud") are the specific thing asked for;
  // they stay above a call type that only explains part of the query.
  const qWords = words(q);
  const titled = new Set(qWords.length >= 2 ? ranked.slice(0, 60).filter((r) => { const tw = new Set(words(entries[r.index].current.title)); return qWords.every((w) => tw.has(w)); }).map((r) => r.index) : []);
  const top = Math.max(1, ...ranked.filter((r) => r.score < 1000).map((r) => r.score));
  for (const r of ranked) if (titled.has(r.index) && r.score < 1000) r.score = Math.max(r.score, top * 1.1);
  pins.forEach((p, n) => {
    const i = pos.get(p.key); if (i === undefined) return; // section not in this library (e.g. not downloaded yet)
    // A query that is just the call type pins it on top; a call type mentioned among other words lifts it near the top.
    const score = p.strong ? 950 - n : top * 1.05 - n * 0.01; // below a full title match (top * 1.1)
    const hit = ranked.find((r) => r.index === i);
    if (hit) { if (hit.score < 1000) hit.score = Math.max(hit.score, score); } else ranked.push({ index: i, score });
  });
  return ranked.sort((a, b) => b.score - a.score).map((r) => entries[r.index]);
}

const wordSet = (t: string) => new Set(words(t));

/**
 * Sections pinned by the query's call type, best first: curated call-type maps (offenses.json) plus
 * per-state common names (common_names.json). For a state or call type with no curated sections,
 * returns a title pattern to lift matching sections instead.
 */
export function callTypeHits(q: string, jurisdictions: string[]) {
  const qw = wordSet(q);
  const groups: { covered: number; strong: boolean; keys: string[] }[] = [];
  const boosts: { jurisdiction: string; title: RegExp }[] = [];
  for (const m of matchConcepts(q)) {
    // Strong: the query is essentially this call type. A lone generic word in a longer query ("insurance fraud") is only a hint.
    const strong = m.coverage >= 0.5 && (m.covered >= 2 || words(q).length === 1);
    for (const j of jurisdictions) {
      const cites = sectionsFor(j, m.concept);
      if (cites.length) groups.push({ covered: m.covered, strong, keys: cites.map((c) => `${j}|${c}`) });
      else if (strong) { const t = titlePattern(m.concept); if (t) boosts.push({ jurisdiction: j, title: t }); }
    }
  }
  for (const j of jurisdictions) {
    const table = (COMMON as Record<string, Record<string, string[]> | string>)[j];
    if (!table || typeof table === "string") continue;
    for (const [names, cites] of Object.entries(table)) {
      const covered = Math.max(0, ...names.split("|").map((a) => { const w = [...wordSet(a)]; return w.length && w.every((x) => qw.has(x)) ? w.length : 0; }));
      if (covered) groups.push({ covered: covered + 0.5, strong: covered / Math.max(1, qw.size) >= 0.5, keys: cites.map((c) => `${j}|${c}`) });
    }
  }
  groups.sort((a, b) => b.covered - a.covered || Number(b.strong) - Number(a.strong));
  const seen = new Set<string>(); const pins: { key: string; strong: boolean }[] = [];
  for (const g of groups) for (const key of g.keys) if (!seen.has(key)) { seen.add(key); pins.push({ key, strong: g.strong }); }
  return { pins, boosts };
}

/** Pinned section keys for a query (kept for callers that only need the list). */
export function commonNameHits(q: string, jurisdictions: string[]): string[] {
  return callTypeHits(q, jurisdictions).pins.map((p) => p.key);
}
