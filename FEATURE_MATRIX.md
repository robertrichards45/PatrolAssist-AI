# Feature Matrix

Status is as of the end of the Phase 0/1 bootstrap session. ✅ means built and tested. 🟡 means scaffolded. ⬜ means not started.

| Feature (directive §) | MCPD maturity (audited) | PatrolAssist status | Phase |
|---|---|---|---|
| Original MCPD protection (§2) | — | ✅ Guard, pre-push hook, CI isolation check, tests | 0 |
| Jurisdiction registry, 50 states + DC + 5 territories + federal + military (§5) | Georgia, federal and UCMJ only | ✅ Backend registry (58 jurisdictions) with API and mobile picker | 1–2 |
| Authoritative source registry (§7) | Ad hoc URLs | 🟡 9 federal sources registered as `candidate`. **No state sources yet.** Each must be verified before ingestion. | 2 |
| Versioned legal records with effective dates (§6, §10) | None (unversioned summaries) | ✅ Model, checksum dedupe, verify step, as-of-date lookup, future-effective handling, audit log | 2 |
| Legal search (§6) | Mature heuristic search (Georgia) | 🟡 Verified-only keyword and citation search. Hybrid full-text and semantic search not started. | 2 |
| Coverage dashboard (§29) | — | ✅ `/v1/coverage` API (counts only, no invented %). Mobile shows "Not yet integrated". | 2 |
| Officer onboarding (§15) | MCPD accounts | ✅ Agency type, multiple jurisdictions (primary + additional), role, stored in secure storage | 1 |
| App shell: Home, Tools, Assistant, Updates, Profile (§30) | Mobile web | ✅ Expo Router, dark/light themes, large touch targets. Unbuilt tools are labelled "In development" and are not tappable. | 1 |
| Authentication / MFA / biometric lock (§33) | CAC + Flask-Login | ⬜ | 1b |
| Continuous Intelligence Engine (§8–12) | Manual ingestion | ⬜ | 3 |
| Intelligence Center and notifications (§13–14) | — | ⬜ | 3 |
| AI Report Writer (§16) | Narrative Creator | ⬜ | 4 |
| Report Quality Inspector (§17) | Sentinel inspector (heuristic) | ⬜ | 4 |
| 5W Builder (§18) | Web tool | ⬜ | 4 |
| AI Assistant, RAG over verified sources (§19) | OpenAI assistant | ⬜ | 4 |
| Incident Documentation Navigator (§20) | Paperwork navigator + call-type rules | ⬜ | 4 |
| Forms Library (§21) | Mature (MCPD forms) | ⬜ | 4 |
| Qualification tracker (§26) | Basic | ⬜ | 4 |
| FTO Simulator (§24) | Most mature subsystem | ⬜ | 5 |
| Accident diagrams (§22) | Canvas editor | ⬜ | 5 |
| Digital statements, demo mode (§23) | Statement builder | ⬜ | 5 |
| Offline packs (§28) | — | ⬜ | 5 |
| Subscriptions (§35) | — | ⬜ | 6 |
| Owner admin portal (§36) | — | ⬜ | 6 |
| Software maintenance automation (§31) | — | 🟡 CI workflow only | 7 |
