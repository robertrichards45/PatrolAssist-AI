/**
 * Phone-side law library sync. The server publishes verified versions; the phone
 * keeps an offline copy per jurisdiction, pulls changes since its last sync, keeps
 * every prior version it has seen (for "law on the incident date"), and flags what
 * changed so the officer sees it. Officers' own references are kept separately and
 * always labeled as user-added.
 */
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

export function searchLocal(lib: LawLibrary, q: string, jurisdictions: string[]): LawEntry[] {
  const terms = q.toLowerCase().split(/\W+/).filter((t) => t.length > 1);
  if (!terms.length) return [];
  return Object.values(lib.entries)
    .filter((e) => jurisdictions.includes(e.current.jurisdiction))
    .map((e) => {
      const hay = `${e.current.citation} ${e.current.title} ${e.current.official_text}`.toLowerCase();
      const exact = e.current.citation.toLowerCase() === q.trim().toLowerCase() ? 100 : 0;
      return { e, s: exact + terms.filter((t) => hay.includes(t)).length };
    })
    .filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.e);
}
