/**
 * Client for the PatrolAssist server. The server address is set in Settings; with
 * no server the app runs fully offline (everything except AI and law updates).
 * AI keys live only on the server — never in the app.
 */
import { readKey, K } from "./store";
import type { LawVersion } from "./core/lawSync";

export type Settings = { serverUrl: string; token: string; biometricLock: boolean; person: "first" | "third"; timeFormat: "24h" | "12h"; officerName: string; trainingLevel: 1 | 2 | 3; notificationsOn: boolean };
export const DEFAULT_SETTINGS: Settings = { serverUrl: "", token: "", biometricLock: false, person: "first", timeFormat: "24h", officerName: "", trainingLevel: 1, notificationsOn: true };

export class OfflineError extends Error { constructor() { super("No server is configured. Add one in Settings → Server to use this feature."); } }

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const s = { ...DEFAULT_SETTINGS, ...(await readKey<Partial<Settings>>(K.settings, {})) };
  if (!s.serverUrl) throw new OfflineError();
  const res = await fetch(s.serverUrl.replace(/\/$/, "") + path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(s.token ? { Authorization: `Bearer ${s.token}` } : {}), ...(init.headers ?? {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { detail?: string }).detail ?? `Server error ${res.status}`);
  return body as T;
}

export const api = {
  health: () => call<{ status: string }>("/v1/health"),
  register: (email: string, password: string) => call<{ token: string }>("/v1/auth/register", { method: "POST", body: JSON.stringify({ email, password }) }),
  login: (email: string, password: string) => call<{ token: string }>("/v1/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  lawChanges: (jurisdictions: string[], since: string | null) =>
    call<{ versions: LawVersion[]; server_time: string }>(`/v1/legal/changes?${jurisdictions.map((j) => `jurisdiction=${encodeURIComponent(j)}`).join("&")}${since ? `&since=${encodeURIComponent(since)}` : ""}`),
  updates: (jurisdictions: string[]) => call<{ updates: { id: number; headline: string; category: string; jurisdiction: string; published_at: string; effective_date: string | null; summary: string; source_url: string; verification: string }[] }>(`/v1/updates?${jurisdictions.map((j) => `jurisdiction=${encodeURIComponent(j)}`).join("&")}`),
  coverage: () => call<{ jurisdictions: { code: string; coverage_status: string; verified_records: number }[] }>("/v1/coverage"),
  aiReport: (facts: string, draft: string, person: string, terms: Record<string, string>) =>
    call<{ text: string; unsupported: { token: string; kind: string }[] }>("/v1/ai/report", { method: "POST", body: JSON.stringify({ facts, draft, person, terms }) }),
  aiAssistant: (messages: { role: "user" | "assistant"; content: string }[], jurisdictions: string[], agency: string) =>
    call<{ text: string; citations: { citation: string; jurisdiction: string; url: string; verified_at: string | null }[] }>("/v1/ai/assistant", { method: "POST", body: JSON.stringify({ messages, jurisdictions, agency }) }),
  feedback: (category: string, message: string) => call<{ id: number }>("/v1/feedback", { method: "POST", body: JSON.stringify({ category, message }) }),
  packs: () => call<{ packs: unknown[] }>("/v1/content/packs"),
};
