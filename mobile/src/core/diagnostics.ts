/**
 * Unified privacy-minimized Black Box & diagnostics ring buffer (Part V §20).
 * Retains only technical correlation IDs, subsystem, expected/actual state, timestamps,
 * and recovery outcome for a configurable 5-minute window. Never stores report prose,
 * incident narratives, names, locations, credentials, or raw audio.
 */

export type DiagnosticSubsystem =
  | "law_search"
  | "ai_turn"
  | "voice_input"
  | "voice_output"
  | "report_action"
  | "pack_sync"
  | "auth_event"
  | "billing_event"
  | "crash_recovery";

export type DiagnosticOutcome = "ok" | "recovered" | "degraded" | "cancelled" | "error";

export type DiagnosticEvent = {
  id: string;
  corrId: string;
  at: string;
  ms: number;
  subsystem: DiagnosticSubsystem;
  action: string;
  outcome: DiagnosticOutcome;
  code?: string;
  recoveredBy?: string;
};

export const DEFAULT_WINDOW_MS = 5 * 60 * 1000;
export const MAX_EVENTS = 100;

/** Strip emails, tokens, and numeric identifiers; cap length so prose cannot leak. */
export function sanitizeCode(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  return raw
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[email]")
    .replace(/\bBearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
    .replace(/\b\d{3}[-.\s]?\d{2,3}[-.\s]?\d{4}\b/g, "[num]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120) || undefined;
}

export function pruneBuffer(
  events: DiagnosticEvent[],
  nowMs = Date.now(),
  windowMs = DEFAULT_WINDOW_MS,
  maxEvents = MAX_EVENTS,
): DiagnosticEvent[] {
  const cutoff = nowMs - windowMs;
  return events.filter((e) => e.ms >= cutoff).slice(-maxEvents);
}

export function appendDiagnostic(
  events: DiagnosticEvent[],
  input: {
    corrId: string;
    subsystem: DiagnosticSubsystem;
    action: string;
    outcome: DiagnosticOutcome;
    code?: string;
    recoveredBy?: string;
  },
  nowMs = Date.now(),
): DiagnosticEvent[] {
  try {
    const next: DiagnosticEvent = {
      id: `${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
      corrId: sanitizeCode(input.corrId) || "corr",
      at: new Date(nowMs).toISOString(),
      ms: nowMs,
      subsystem: input.subsystem,
      action: sanitizeCode(input.action) || "action",
      outcome: input.outcome,
      ...(input.code ? { code: sanitizeCode(input.code) } : {}),
      ...(input.recoveredBy ? { recoveredBy: sanitizeCode(input.recoveredBy) } : {}),
    };
    return pruneBuffer([...events, next], nowMs);
  } catch {
    return events;
  }
}

export function formatDiagnosticReport(events: DiagnosticEvent[], appVersion: string): string {
  const pruned = pruneBuffer(events);
  const lines = [
    `PatrolAssist Diagnostics (v${appVersion})`,
    `Window: last 5 minutes | Events: ${pruned.length}`,
    ...pruned.map((e) => `${e.at} [${e.subsystem}] ${e.action} -> ${e.outcome}${e.code ? ` (${e.code})` : ""}${e.recoveredBy ? ` [recovered: ${e.recoveredBy}]` : ""} #${e.corrId}`),
  ];
  return lines.join("\n");
}
