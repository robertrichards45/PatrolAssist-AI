/**
 * Autonomous client-side self-repair and recovery primitives (Part V §20–21).
 * - Bounded retry with optional fallback for transient network/AI/voice failures.
 * - Law-pack integrity verification (>=90% threshold) with automatic rollback.
 * - Crash-safe draft recovery with privacy-minimized diagnostic event emission.
 */
import { appendDiagnostic, DiagnosticEvent, DiagnosticSubsystem } from "./diagnostics";

export type RecoveryResult<T> = {
  ok: boolean;
  value?: T;
  degraded: boolean;
  attempts: number;
  recoveredBy?: string;
  errorCode?: string;
  events: DiagnosticEvent[];
};

export async function runWithRecovery<T>(opts: {
  subsystem: DiagnosticSubsystem;
  action: string;
  corrId: string;
  events: DiagnosticEvent[];
  maxRetries?: number;
  baseDelayMs?: number;
  run: () => Promise<T>;
  fallback?: () => Promise<T> | T;
  sleep?: (ms: number) => Promise<void>;
}): Promise<RecoveryResult<T>> {
  const maxRetries = Math.max(0, Math.min(opts.maxRetries ?? 2, 4));
  const baseDelayMs = opts.baseDelayMs ?? 25;
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  let events = opts.events;
  let lastErr = "unknown_error";
  let attempts = 0;

  for (let i = 0; i <= maxRetries; i++) {
    attempts++;
    try {
      const value = await opts.run();
      if (i > 0) {
        events = appendDiagnostic(events, {
          corrId: opts.corrId,
          subsystem: opts.subsystem,
          action: opts.action,
          outcome: "recovered",
          recoveredBy: `retry_${i}`,
        });
      }
      return { ok: true, value, degraded: false, attempts, recoveredBy: i > 0 ? `retry_${i}` : undefined, events };
    } catch (e) {
      lastErr = (e as Error)?.message || String(e) || "error";
      if (i < maxRetries && baseDelayMs > 0) {
        await sleep(baseDelayMs * (i + 1));
      }
    }
  }

  if (opts.fallback) {
    try {
      const value = await opts.fallback();
      events = appendDiagnostic(events, {
        corrId: opts.corrId,
        subsystem: opts.subsystem,
        action: opts.action,
        outcome: "degraded",
        code: lastErr,
        recoveredBy: "fallback",
      });
      return { ok: true, value, degraded: true, attempts, recoveredBy: "fallback", errorCode: lastErr, events };
    } catch (fe) {
      lastErr = (fe as Error)?.message || lastErr;
    }
  }

  events = appendDiagnostic(events, {
    corrId: opts.corrId,
    subsystem: opts.subsystem,
    action: opts.action,
    outcome: "error",
    code: lastErr,
  });
  return { ok: false, degraded: true, attempts, errorCode: lastErr, events };
}

export type LawPackSnapshot<T = unknown> = {
  version: string;
  items: T[];
  expectedCount: number;
  checksumOk?: boolean;
  authorized?: boolean;
};

const ALLOWED_STATUSES = new Set([
  "in_effect",
  "repealed",
  "superseded",
  "suspended",
  "enjoined",
  "future_effective",
]);

function hasCriticalDefect<T>(items: T[], criticalCitations?: string[]): string | null {
  const seen = new Set<string>();
  for (const raw of items) {
    if (!raw || typeof raw !== "object") return "corrupt_item";
    const obj = raw as Record<string, unknown>;
    if ("citation" in obj && "official_text" in obj) {
      const cite = String(obj.citation ?? "").trim();
      const text = String(obj.official_text ?? "").trim();
      const status = String(obj.legal_status ?? "").trim();
      if (!cite || !text) return "empty_statute_text";
      if (status && !ALLOWED_STATUSES.has(status)) return `invalid_status_${status}`;
      seen.add(cite);
    }
  }
  if (criticalCitations?.length) {
    for (const req of criticalCitations) {
      if (!seen.has(req)) return `missing_critical_${req}`;
    }
  }
  return null;
}

export function verifyAndRollbackPack<T>(opts: {
  candidate: LawPackSnapshot<T>;
  previous?: LawPackSnapshot<T> | null;
  corrId: string;
  events: DiagnosticEvent[];
  minIntegrityRatio?: number;
  criticalCitations?: string[];
}): {
  active: LawPackSnapshot<T> | null;
  rolledBack: boolean;
  integrityRatio: number;
  defect?: string;
  events: DiagnosticEvent[];
} {
  const minRatio = opts.minIntegrityRatio ?? 0.9;
  const expected = Math.max(1, opts.candidate.expectedCount);
  const ratio = opts.candidate.items.length / expected;
  const defect =
    opts.candidate.authorized === false
      ? "unauthorized_source"
      : opts.candidate.checksumOk === false
        ? "checksum_mismatch"
        : ratio < minRatio
          ? `integrity_${Math.round(ratio * 100)}pct`
          : hasCriticalDefect(opts.candidate.items, opts.criticalCitations);

  if (!defect) {
    return {
      active: opts.candidate,
      rolledBack: false,
      integrityRatio: ratio,
      events: appendDiagnostic(opts.events, {
        corrId: opts.corrId,
        subsystem: "pack_sync",
        action: `verify_${opts.candidate.version}`,
        outcome: "ok",
      }),
    };
  }

  if (opts.previous) {
    return {
      active: opts.previous,
      rolledBack: true,
      integrityRatio: ratio,
      defect,
      events: appendDiagnostic(opts.events, {
        corrId: opts.corrId,
        subsystem: "pack_sync",
        action: `verify_${opts.candidate.version}`,
        outcome: "recovered",
        code: defect,
        recoveredBy: `rollback_${opts.previous.version}`,
      }),
    };
  }

  return {
    active: null,
    rolledBack: false,
    integrityRatio: ratio,
    defect,
    events: appendDiagnostic(opts.events, {
      corrId: opts.corrId,
      subsystem: "pack_sync",
      action: `verify_${opts.candidate.version}`,
      outcome: "error",
      code: defect,
    }),
  };
}

export type RecoverableDraft = {
  id: string;
  kind: "report" | "statement" | "note";
  updatedAt: string;
  content: string;
};

export function recoverDrafts(opts: {
  rawJson: string | null | undefined;
  corrId: string;
  events: DiagnosticEvent[];
}): { drafts: RecoverableDraft[]; recoveredCount: number; events: DiagnosticEvent[] } {
  if (!opts.rawJson || !opts.rawJson.trim()) {
    return { drafts: [], recoveredCount: 0, events: opts.events };
  }
  try {
    const parsed = JSON.parse(opts.rawJson);
    if (!Array.isArray(parsed)) throw new Error("invalid_draft_store");
    const drafts: RecoverableDraft[] = parsed.filter(
      (d): d is RecoverableDraft =>
        Boolean(d && typeof d.id === "string" && typeof d.content === "string" && d.content.trim().length > 0),
    );
    const events =
      drafts.length > 0
        ? appendDiagnostic(opts.events, {
            corrId: opts.corrId,
            subsystem: "crash_recovery",
            action: "restore_drafts",
            outcome: "recovered",
            recoveredBy: `drafts_${drafts.length}`,
          })
        : opts.events;
    return { drafts, recoveredCount: drafts.length, events };
  } catch (e) {
    return {
      drafts: [],
      recoveredCount: 0,
      events: appendDiagnostic(opts.events, {
        corrId: opts.corrId,
        subsystem: "crash_recovery",
        action: "restore_drafts",
        outcome: "error",
        code: (e as Error)?.message || "corrupt_draft_store",
      }),
    };
  }
}
