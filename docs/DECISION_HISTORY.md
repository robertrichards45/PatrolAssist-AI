# PatrolAssist AI — Decision History

- **MCPD Isolation (Phase 0):** PatrolAssist AI is strictly separate from `robertrichards45/MCPD`; MCPD remains read-only, enforced by `backend/app/guard.py`, `.githooks/pre-push`, and `scripts/check_mcpd_isolation.sh`.
- **Official Legal Sources Only:** Statutes are ingested with checksum, source URL, effective date, and version history. Ordinary search excludes `repealed` and `superseded` statutes while preserving exact citation lookups.
- **Enterprise Visual Direction:** Adopted Midnight Navy (`#0A101C`), Deep Charcoal (`#141D2B`), Slate (`#1C2737`), and Steel Blue (`#3978B8`) with subtle gradients/depth, docked 5-tab navigation (`Home`, `Laws`, `Assistant`, `Tools`, `Profile`), and full user customization.
- **Voice & App Control Architecture:** Added server-side OpenAI Whisper (`/v1/ai/transcribe`) and `tts-1` (`/v1/ai/speak`) with continuous hands-free mode, tap-to-interrupt, `AppState` audio recovery, and validated `agentCore.ts` functional tools.
- **Public Compliance Endpoints:** Added `GET /privacy` and `GET /terms` on `https://api-production-1d4f4369.up.railway.app` so Store listing URLs resolve `200 OK` without depending on unmerged GitHub Pages.
- **Provisional Commercial Model:** Preserved working free beta experience while implementing server-authoritative `TIER_FEATURES`, `/v1/billing/restore`, and expanded RevenueCat webhook lifecycle (`REVOCATION`, `CANCELLATION`, `BILLING_ISSUE`, `EXPIRATION`) pending owner pricing approval (`COMMERCIAL_PRICING_PROPOSAL.md`).
- **Privacy-Minimized Black Box:** Implemented a 5-minute client diagnostic ring buffer (`mobile/src/core/diagnostics.ts`) with automated PII/token redaction.
