/**
 * Runtime diagnostics sink & recovery bridge.
 * Persists privacy-minimized Black Box events to K.diagnosticsRing and reports
 * deduplicated error/degraded incidents to /v1/diagnostics/incidents when online.
 */
import Constants from "expo-constants";
import { appendDiagnostic, DiagnosticEvent, DiagnosticOutcome, DiagnosticSubsystem } from "./core/diagnostics";
import { RecoveryResult, runWithRecovery } from "./core/recovery";
import { K, readKey, writeKey } from "./store";

export type IncidentReporter = (payload: {
  subsystem: DiagnosticSubsystem;
  action: string;
  code: string;
  severity: "P0" | "P1" | "P2" | "P3";
  recovery_action: string;
  app_version: string;
}) => Promise<unknown>;

let reporter: IncidentReporter | null = null;

export function setIncidentReporter(fn: IncidentReporter | null) {
  reporter = fn;
}

export async function recordDiagnosticEvents(nextEvents: DiagnosticEvent[]): Promise<void> {
  try {
    const existing = await readKey<DiagnosticEvent[]>(K.diagnosticsRing, []);
    let merged = existing;
    const seen = new Set(existing.map((e) => e.id));
    for (const ev of nextEvents) {
      if (!seen.has(ev.id)) {
        merged = appendDiagnostic(merged, ev, ev.ms);
      }
    }
    await writeKey(K.diagnosticsRing, merged);
    const appVersion = Constants.expoConfig?.version ?? "1.2.0";
    for (const ev of nextEvents) {
      if ((ev.outcome === "error" || ev.outcome === "degraded") && reporter) {
        void reporter({
          subsystem: ev.subsystem,
          action: ev.action,
          code: ev.code ?? ev.outcome,
          severity: ev.outcome === "error" ? "P2" : "P3",
          recovery_action: ev.recoveredBy ?? "",
          app_version: appVersion,
        }).catch(() => undefined);
      }
    }
  } catch {
    // Diagnostics must never crash caller workflows.
  }
}

export async function recordDiagnosticEvent(input: {
  corrId: string;
  subsystem: DiagnosticSubsystem;
  action: string;
  outcome: DiagnosticOutcome;
  code?: string;
  recoveredBy?: string;
}): Promise<void> {
  const events = appendDiagnostic([], input);
  await recordDiagnosticEvents(events);
}

export async function withClientRecovery<T>(opts: {
  subsystem: DiagnosticSubsystem;
  action: string;
  corrId?: string;
  maxRetries?: number;
  baseDelayMs?: number;
  run: () => Promise<T>;
  fallback?: () => Promise<T> | T;
}): Promise<RecoveryResult<T>> {
  const res = await runWithRecovery({
    subsystem: opts.subsystem,
    action: opts.action,
    corrId: opts.corrId ?? `${opts.subsystem}-${Date.now().toString(36)}`,
    events: [],
    maxRetries: opts.maxRetries ?? 1,
    baseDelayMs: opts.baseDelayMs ?? 150,
    run: opts.run,
    fallback: opts.fallback,
  });
  await recordDiagnosticEvents(res.events);
  return res;
}
