import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { validateOnlinePackWithRollback } from "../src/core/lawOnline";
import { recoverDrafts, runWithRecovery, verifyAndRollbackPack } from "../src/core/recovery";

describe("autonomous recovery & self-repair", () => {
  it("retries transient failure and records recovered outcome", async () => {
    let calls = 0;
    const res = await runWithRecovery({
      subsystem: "ai_turn",
      action: "chat_turn",
      corrId: "c1",
      events: [],
      maxRetries: 2,
      baseDelayMs: 0,
      run: async () => {
        calls++;
        if (calls < 2) throw new Error("timeout_504");
        return "ok-reply";
      },
    });
    assert.equal(res.ok, true);
    assert.equal(res.value, "ok-reply");
    assert.equal(res.attempts, 2);
    assert.equal(res.recoveredBy, "retry_1");
    assert.equal(res.events.at(-1)?.outcome, "recovered");
  });

  it("falls back gracefully after exhausting bounded retries", async () => {
    const res = await runWithRecovery({
      subsystem: "law_search",
      action: "remote_lookup",
      corrId: "c2",
      events: [],
      maxRetries: 1,
      baseDelayMs: 0,
      run: async () => {
        throw new Error("network_down");
      },
      fallback: () => ["offline-pack-hit"],
    });
    assert.equal(res.ok, true);
    assert.equal(res.degraded, true);
    assert.deepEqual(res.value, ["offline-pack-hit"]);
    assert.equal(res.events.at(-1)?.outcome, "degraded");
    assert.equal(res.events.at(-1)?.recoveredBy, "fallback");
  });

  it("rolls back law pack when integrity falls below 90%", () => {
    const prev = { version: "2026.1", items: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], expectedCount: 10 };
    const bad = { version: "2026.2", items: [1, 2, 3], expectedCount: 10 };
    const out = verifyAndRollbackPack({ candidate: bad, previous: prev, corrId: "c3", events: [] });
    assert.equal(out.rolledBack, true);
    assert.equal(out.active?.version, "2026.1");
    assert.equal(out.events.at(-1)?.outcome, "recovered");
    assert.equal(out.events.at(-1)?.recoveredBy, "rollback_2026.1");
  });

  it("recovers non-empty drafts and handles corrupt draft JSON safely", () => {
    const raw = JSON.stringify([
      { id: "d1", kind: "report", updatedAt: "2026-12-20T00:00:00Z", content: "Observed vehicle." },
      { id: "d2", kind: "note", updatedAt: "2026-12-20T00:00:00Z", content: "   " },
    ]);
    const ok = recoverDrafts({ rawJson: raw, corrId: "c4", events: [] });
    assert.equal(ok.recoveredCount, 1);
    assert.equal(ok.drafts[0].id, "d1");
    assert.equal(ok.events.at(-1)?.outcome, "recovered");

    const bad = recoverDrafts({ rawJson: "{corrupt", corrId: "c5", events: [] });
    assert.equal(bad.recoveredCount, 0);
    assert.equal(bad.events.at(-1)?.outcome, "error");
  });

  it("fails closed and rolls back even at 100% count when critical/corrupt/unauthorized gates fail", () => {
    const prev = {
      version: "2026.1",
      items: [{ citation: "O.C.G.A. § 16-8-2", jurisdiction: "US-GA", version: 1, official_text: "Theft", legal_status: "in_effect" }],
      expectedCount: 1,
    };
    const emptyText = {
      version: "2026.2",
      items: [{ citation: "O.C.G.A. § 16-8-2", jurisdiction: "US-GA", version: 2, official_text: "   ", legal_status: "in_effect" }],
      expectedCount: 1,
    };
    const r1 = verifyAndRollbackPack({ candidate: emptyText, previous: prev, corrId: "c6", events: [] });
    assert.equal(r1.rolledBack, true);
    assert.equal(r1.defect, "empty_statute_text");
    assert.equal(r1.active?.version, "2026.1");

    const unauth = { version: "2026.3", items: prev.items, expectedCount: 1, authorized: false };
    const r2 = verifyAndRollbackPack({ candidate: unauth, previous: prev, corrId: "c7", events: [] });
    assert.equal(r2.rolledBack, true);
    assert.equal(r2.defect, "unauthorized_source");

    const missingCrit = verifyAndRollbackPack({
      candidate: prev,
      previous: prev,
      corrId: "c8",
      events: [],
      criticalCitations: ["O.C.G.A. § 40-6-391"],
    });
    assert.equal(missingCrit.rolledBack, true);
    assert.equal(missingCrit.defect, "missing_critical_O.C.G.A. § 40-6-391");
  });

  it("validates online packs with rollback on manifest mismatch", () => {
    const res = validateOnlinePackWithRollback({
      pack: { pack: "ga", built_at: "2026-12-20", versions: [] },
      id: "ga",
      entry: { built_at: "2026-12-20", versions: 5, bytes: 100, publisher: "GA", path: "ga.json" },
      previous: { version: "2026-12-10", items: [], expectedCount: 0 },
      events: [],
    });
    assert.equal(res.valid, false);
    assert.equal(res.rolledBack, true);
    assert.equal(res.pack, null);
    assert.equal(res.events.at(-1)?.outcome, "recovered");
  });
});
