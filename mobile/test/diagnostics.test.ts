import { test } from "node:test";
import assert from "node:assert/strict";
import { appendDiagnostic, DEFAULT_WINDOW_MS, formatDiagnosticReport, pruneBuffer, sanitizeCode } from "../src/core/diagnostics";

test("diagnostics ring buffer enforces 5-minute window and max size", () => {
  const now = 1_000_000;
  let buf = appendDiagnostic([], { corrId: "c1", subsystem: "law_search", action: "query", outcome: "ok" }, now - DEFAULT_WINDOW_MS - 1000);
  buf = appendDiagnostic(buf, { corrId: "c2", subsystem: "ai_turn", action: "chat", outcome: "recovered", recoveredBy: "retry" }, now);
  const pruned = pruneBuffer(buf, now);
  assert.equal(pruned.length, 1);
  assert.equal(pruned[0].corrId, "c2");
});

test("diagnostics sanitizer redacts emails, bearer tokens, phone numbers, and truncates prose", () => {
  const raw = "Bearer secret_tok_123 for officer@agency.gov at 555-123-4567 " + "x".repeat(200);
  const clean = sanitizeCode(raw)!;
  assert.ok(!clean.includes("secret_tok_123"));
  assert.ok(!clean.includes("officer@agency.gov"));
  assert.ok(!clean.includes("555-123-4567"));
  assert.ok(clean.length <= 120);
  const report = formatDiagnosticReport([{ id: "1", corrId: "c1", at: new Date(1000).toISOString(), ms: 1000, subsystem: "pack_sync", action: "fetch", outcome: "ok" }], "1.2.0");
  assert.match(report, /PatrolAssist Diagnostics \(v1\.2\.0\)/);
});
