/**
 * Client for the PatrolAssist server. The server address is set in Settings; with
 * no server the app runs fully offline (everything except AI and law updates).
 * AI keys live only on the server — never in the app.
 */
import * as Crypto from "expo-crypto";
import { File, Paths } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { readKey, K } from "./store";
import type { DiagnosticSubsystem } from "./core/diagnostics";
import { recordDiagnosticEvent, setIncidentReporter, withClientRecovery } from "./diagnosticSink";

/** PatrolAssist's own server. Used when the officer hasn't set another one in Settings, Server. */
export const DEFAULT_SERVER = "https://api-production-1d4f4369.up.railway.app";
import type { LawVersion } from "./core/lawSync";

export type AccentKey = "steel" | "slate" | "amber" | "green";
export type Settings = {
  serverUrl: string; token: string; biometricLock: boolean; person: "first" | "third"; timeFormat: "24h" | "12h";
  officerName: string; callSign?: string; trainingLevel: 1 | 2 | 3; notificationsOn: boolean;
  theme?: "system" | "dark" | "light"; aiDetail?: "concise" | "detailed";
  accent?: AccentKey; density?: "comfortable" | "compact"; textScale?: "default" | "large";
  hapticsOn?: boolean; reduceMotion?: boolean; homeTools?: string[]; defaultTab?: "home" | "laws" | "assistant" | "tools"; autoSpeak?: boolean; continuousVoice?: boolean; voice?: "onyx" | "nova" | "alloy" | "echo" | "sage";
};
export const DEFAULT_SETTINGS: Settings = {
  serverUrl: "", token: "", biometricLock: false, person: "first", timeFormat: "24h",
  officerName: "", trainingLevel: 1, notificationsOn: true,
  theme: "system", aiDetail: "concise", accent: "steel", density: "comfortable", textScale: "default",
  hapticsOn: true, reduceMotion: false,
  homeTools: ["law", "assistant", "reports", "scanner", "incidents", "notebook"],
  defaultTab: "home",
};

export type Policy = { number: string; title: string; category: string; version: number; text: string; effective_date: string | null; change_note: string; published_at: string; status: string; changed_since: boolean; history: { version: number; published_at: string; change_note: string; status: string }[] };

export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
export type CaseHit = { case: string; case_name: string; citation: string; court: string; court_id: string; date: string; url: string; excerpt: string };
export type AgentMsg = { role: "user" | "assistant" | "tool"; content: string; tool_calls?: ToolCall[]; tool_call_id?: string };

export class OfflineError extends Error { constructor() { super("No server is connected. This feature turns on when your agency connects one in Settings, then Server."); } }

/** The server couldn't be reached (no signal, server down, or it took too long). */
export class NetworkError extends Error { constructor(timedOut = false) { super(timedOut ? "The server took too long to answer. Check your signal and try again." : "Can't reach the server. Check your signal and try again. Saved work and the built-in laws still work."); } }

// Reachability, as seen by the last server call. The app shows a banner while it's false.
let reachable = true;
const listeners = new Set<(ok: boolean) => void>();
function setReachable(ok: boolean) { if (ok !== reachable) { reachable = ok; listeners.forEach((f) => f(ok)); } }
export function onReachability(f: (ok: boolean) => void): () => void { listeners.add(f); f(reachable); return () => { listeners.delete(f); }; }

function detailText(body: unknown, status: number): string {
  const d = (body as { detail?: unknown })?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => (x as { msg?: string })?.msg).filter(Boolean).join("; ") || "The server didn't accept that.";
  if (status === 401) return "You're signed out. Sign in again in Settings, then Server.";
  if (status === 403) return "Your account doesn't have access to that.";
  if (status === 404) return "The server doesn't have that. It may need an update.";
  if (status === 429) return "Too many requests. Wait a minute and try again.";
  if (status >= 500) return `The server had a problem (${status}). Try again in a minute.`;
  return `The server answered with an error (${status}).`;
}

// ---- Quiet device sign-in: a phone with no account still gets a free-tier session, so AI works out of the box. ----
const DEV_ID = "pa_device_id", DEV_SECRET = "pa_device_secret", DEV_TOKEN = "pa_device_token";
const secure = {
  get: (k: string) => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.getItem(k) ?? null) : SecureStore.getItemAsync(k)),
  set: (k: string, v: string) => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.setItem(k, v)) : SecureStore.setItemAsync(k, v)),
  del: (k: string) => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.removeItem(k)) : SecureStore.deleteItemAsync(k)),
};
const hex = (n: number) => Array.from(Crypto.getRandomBytes(n), (b) => b.toString(16).padStart(2, "0")).join("");
let deviceTokenPromise: Promise<string> | null = null;
async function deviceToken(server: string, fresh = false): Promise<string> {
  if (!fresh) { const t = await secure.get(DEV_TOKEN); if (t) return t; }
  let id = await secure.get(DEV_ID), secret = await secure.get(DEV_SECRET);
  if (!id || !secret) { id = hex(12); secret = hex(32); await secure.set(DEV_ID, id); await secure.set(DEV_SECRET, secret); }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  let res: Response;
  try {
    res = await fetch(server + "/v1/auth/device", { method: "POST", signal: ctl.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ device_id: id, secret }) });
  } finally {
    clearTimeout(timer);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(detailText(body, res.status));
  await secure.set(DEV_TOKEN, (body as { token: string }).token);
  return (body as { token: string }).token;
}

async function call<T>(path: string, init: RequestInit = {}, timeoutMs = 20000, retried = false): Promise<T> {
  const s = { ...DEFAULT_SETTINGS, ...(await readKey<Partial<Settings>>(K.settings, {})) };
  s.serverUrl = (s.serverUrl || DEFAULT_SERVER).replace(/\/$/, "");
  const usingDevice = !s.token && !path.startsWith("/v1/auth/");
  if (usingDevice) {
    try { s.token = await (deviceTokenPromise ??= deviceToken(s.serverUrl).finally(() => { deviceTokenPromise = null; })); }
    catch { setReachable(false); throw new NetworkError(false); }
  }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(s.serverUrl.replace(/\/$/, "") + path, {
      ...init,
      signal: ctl.signal,
      headers: { ...(init.body instanceof FormData ? {} : { "Content-Type": "application/json" }), ...(s.token ? { Authorization: `Bearer ${s.token}` } : {}), ...(init.headers ?? {}) },
    });
  } catch {
    setReachable(false);
    throw new NetworkError(ctl.signal.aborted);
  } finally {
    clearTimeout(timer);
  }
  setReachable(true);
  const body = await res.json().catch(() => ({}));
  if (res.status === 401 && usingDevice && !retried) {
    // Device session expired: get a new one with the same device secret and retry once.
    await secure.del(DEV_TOKEN);
    return call<T>(path, init, timeoutMs, true);
  }
  if (!res.ok) throw new Error(detailText(body, res.status));
  return body as T;
}

async function recover<T>(subsystem: DiagnosticSubsystem, action: string, run: () => Promise<T>, maxRetries = 1): Promise<T> {
  const res = await withClientRecovery({ subsystem, action, maxRetries, run });
  if (res.ok && res.value !== undefined) return res.value;
  throw new Error(res.errorCode || `${action}_failed`);
}

export const api = {
  health: () => call<{ status: string }>("/v1/health"),
  register: (email: string, password: string) => call<{ token: string }>("/v1/auth/register", { method: "POST", body: JSON.stringify({ email, password }) }),
  login: (email: string, password: string, code?: string) => call<{ token: string }>("/v1/auth/login", { method: "POST", body: JSON.stringify({ email, password, code: code || undefined }) }),
  logout: () => call<{ logged_out: boolean }>("/v1/auth/logout", { method: "POST" }),
  changePassword: (current_password: string, new_password: string) => call<{ updated: boolean }>("/v1/auth/password", { method: "POST", body: JSON.stringify({ current_password, new_password }) }),
  deleteAccount: () => call<{ deleted: boolean }>("/v1/me", { method: "DELETE" }),
  me: () => call<{ id: number; email: string; tier: string; tier_source: string; mfa_enabled: boolean; ai_limit_per_day: number; ai_used_today: number; features?: Record<string, boolean> }>("/v1/me"),
  restoreBilling: () => recover("billing_event", "restore_billing", () => call<{ tier: string; tier_source: string; ai_limit_per_day: number; features: Record<string, boolean> }>("/v1/billing/restore", { method: "POST" })),
  mfaSetup: () => call<{ secret: string; otpauth_uri: string }>("/v1/auth/mfa/setup", { method: "POST" }),
  mfaEnable: (code: string) => call<{ mfa_enabled: boolean }>("/v1/auth/mfa/enable", { method: "POST", body: JSON.stringify({ code }) }),
  mfaDisable: (code: string) => call<{ mfa_enabled: boolean }>("/v1/auth/mfa/disable", { method: "POST", body: JSON.stringify({ code }) }),
  lawChanges: (jurisdictions: string[], since: string | null) =>
    recover("pack_sync", "law_changes", () => call<{ versions: LawVersion[]; server_time: string }>(`/v1/legal/changes?${jurisdictions.map((j) => `jurisdiction=${encodeURIComponent(j)}`).join("&")}${since ? `&since=${encodeURIComponent(since)}` : ""}`)),
  updates: (jurisdictions: string[]) => recover("pack_sync", "updates", () => call<{ updates: { id: number; headline: string; category: string; jurisdiction: string; published_at: string; effective_date: string | null; summary: string; source_url: string; verification: string }[] }>(`/v1/updates?${jurisdictions.map((j) => `jurisdiction=${encodeURIComponent(j)}`).join("&")}`)),
  coverage: () => call<{ jurisdictions: { code: string; coverage_status: string; verified_records: number }[] }>("/v1/coverage"),
  aiReport: (facts: string, draft: string, person: string, terms: Record<string, string>) =>
    recover("report_action", "ai_report", () => call<{ text: string; unsupported: { token: string; kind: string }[] }>("/v1/ai/report", { method: "POST", body: JSON.stringify({ facts, draft, person, terms }) }, 60000)),
  aiAgent: (messages: AgentMsg[], jurisdictions: string[], agency: string, today: string) =>
    recover("ai_turn", "ai_agent", () => call<AgentMsg>("/v1/ai/agent", { method: "POST", body: JSON.stringify({ messages, jurisdictions, agency, today }) }, 90000)),
  caseLaw: (query: string, jurisdictions: string[]) =>
    recover("law_search", "caselaw_search", () => call<{ configured: boolean; results: CaseHit[] }>("/v1/caselaw/search", { method: "POST", body: JSON.stringify({ query, jurisdictions }) }, 25000)),
  aiInterpret: (query: string, jurisdictions: string[]) =>
    recover("law_search", "ai_interpret", () => call<{ understood: string; searches: string[] }>("/v1/ai/interpret", { method: "POST", body: JSON.stringify({ query, jurisdictions }) }, 25000)),
  aiTranscribe: (uri: string, mimeType = "audio/m4a") => {
    const form = new FormData();
    form.append("file", { uri, name: "speech.m4a", type: mimeType } as unknown as Blob);
    return recover("voice_input", "ai_transcribe", () => call<{ text: string }>("/v1/ai/transcribe", { method: "POST", body: form }, 45000), 0);
  },
  aiSpeak: (text: string, voice = "onyx"): Promise<string> => recover("voice_output", "ai_speak", async () => {
    const s = { ...DEFAULT_SETTINGS, ...(await readKey<Partial<Settings>>(K.settings, {})) };
    const server = (s.serverUrl || DEFAULT_SERVER).replace(/\/$/, "");
    let token = s.token;
    if (!token) token = await (deviceTokenPromise ??= deviceToken(server).finally(() => { deviceTokenPromise = null; }));
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 30000);
    try {
      const res = await fetch(`${server}/v1/ai/speak`, {
        method: "POST",
        signal: ctl.signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ text: text.slice(0, 4000), voice }),
      });
      if (!res.ok) throw new Error(detailText(await res.json().catch(() => ({})), res.status));
      const buf = new Uint8Array(await res.arrayBuffer());
      const out = new File(Paths.cache, `pa-tts-${Date.now()}.mp3`);
      out.write(buf);
      return out.uri;
    } finally {
      clearTimeout(timer);
    }
  }),
  aiAssistant: (messages: { role: "user" | "assistant"; content: string }[], jurisdictions: string[], agency: string) =>
    recover("ai_turn", "ai_assistant", () => call<{ text: string; citations: { citation: string; jurisdiction: string; url: string; verified_at: string | null }[] }>("/v1/ai/assistant", { method: "POST", body: JSON.stringify({ messages, jurisdictions, agency }) }, 60000)),
  reportIncident: (payload: { subsystem: DiagnosticSubsystem; action: string; code: string; severity: "P0" | "P1" | "P2" | "P3"; recovery_action: string; app_version: string }) =>
    call<{ id: number; status: string; occurrences: number; reopened: boolean }>("/v1/diagnostics/incidents", { method: "POST", body: JSON.stringify(payload) }),
  feedback: (category: string, message: string) => call<{ id: number }>("/v1/feedback", { method: "POST", body: JSON.stringify({ category, message }) }),
  orgsMine: () => call<{ orgs: { id: number; name: string; agency_type: string; role: string; pack: Record<string, unknown> }[] }>("/v1/orgs/mine"),
  orgJoin: (code: string) => call<{ id: number; name: string }>("/v1/orgs/join", { method: "POST", body: JSON.stringify({ code }) }),
  orgCreate: (name: string, agency_type: string) => call<{ id: number; name: string; invite_code: string }>("/v1/orgs", { method: "POST", body: JSON.stringify({ name, agency_type }) }),
  orgLeave: (id: number) => call<{ left: boolean }>(`/v1/orgs/${id}/leave`, { method: "POST" }),
  policies: (orgId: number, since: string | null) => call<{ server_time: string; policies: Policy[] }>(`/v1/orgs/${orgId}/policies${since ? `?since=${encodeURIComponent(since)}` : ""}`),
  /** Upload a policy manual (PDF, Word, text); the server splits it into drafts and publishes nothing. */
  importPolicies: (orgId: number, file: { uri: string; name: string; mimeType?: string | null }) => {
    const form = new FormData();
    form.append("file", { uri: file.uri, name: file.name, type: file.mimeType || "application/octet-stream" } as unknown as Blob);
    return call<{ drafts: { number: string; title: string; text: string }[] }>(`/v1/orgs/${orgId}/policies/import`, { method: "POST", body: form }, 120000);
  },
  publishPolicy: (orgId: number, p: { number: string; title: string; category: string; text: string; effective_date?: string | null; change_note: string }) =>
    call<{ version: number }>(`/v1/orgs/${orgId}/policies`, { method: "POST", body: JSON.stringify(p) }),
  registerPush: (token: string, jurisdictions: string[]) => call<{ ok: boolean }>("/v1/push/register", { method: "POST", body: JSON.stringify({ token, jurisdictions }) }),
  packs: () => call<{ packs: unknown[] }>("/v1/content/packs"),
};

setIncidentReporter((payload) => api.reportIncident(payload));
void recordDiagnosticEvent;
