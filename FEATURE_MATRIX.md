# Feature Matrix (v0.2.0)

✅ means built and covered by automated tests or a successful build. 🟡 means built but needs owner setup or content before it does anything. ⬜ means not built.

| Feature (directive §) | Status | Notes |
|---|---|---|
| MCPD protection (§2) | ✅ | Guard, pre-push hook, CI isolation check |
| All 50 states + DC + territories + federal + military registry (§5) | ✅ | 58 jurisdictions; multiple per officer |
| Agency versatility (§15) | ✅ | 11 built-in agency packs plus importable department packs (`AGENCY_PACKS.md`) |
| On-device learning | ✅ | Writing style, review checks, training mastery, spaced repetition, usage ranking |
| Versioned legal records, effective dates, law on an incident date (§6, §10) | ✅ | Server and phone |
| **Law library that changes as the law changes (§8–11)** | ✅ engine / 🟡 content | Monitors, adapters, change detection, review queue, auto-publish for verified sources, backoff and stale detection, dependency flagging, phone auto-sync and notifications. **Each state's sources still have to be registered** (see below). |
| Law Lookup (§6) | ✅ | Offline library, changes tab, version history, as-of-date, officer's own references |
| Report Writer + 5W (§16, §18) | ✅ | Attributed facts, deterministic narrative, agency wording, AI polish (server), fabrication guard, officer confirmation, PDF |
| Report Quality Inspector (§17) | ✅ | 6 categories; no legal-sufficiency scoring; learns dismissals and required items |
| Incident Documentation Navigator (§20) | ✅ | 13 incident types; agency items; learned ordering |
| AI Assistant (§19) | ✅ | Offline tool routing; server RAG over verified law with citations; read-aloud; tap-to-talk via keyboard dictation |
| FTO Simulator (§24) | ✅ | 8 fictional branching scenarios, 7 competencies, adaptive selection, after-action review |
| Professional Education (§25) | ✅ | 23 cards (Supreme Court + report writing) with spaced repetition; marked pending expert review |
| Qualifications (§26) | ✅ | Reminders at 90/60/30/14/7 days; renewal history |
| Forms Library (§21) | ✅ | 5 generic templates, form builder, JSON import, signatures, PDF, version notice |
| Accident diagrams (§22) | ✅ | Drag, rotate, labels, measured vs estimate, undo/redo, PDF |
| Digital statements (§23) | ✅ demo | Verbatim vs summary, signatures, locked plus amendments, PDF; demo mode only |
| Shift notebook, calendar reminders, activity tracker, calculators (§27) | ✅ | |
| Intelligence Center / Updates (§13) | ✅ | Server feed plus law-change alerts |
| Notifications (§14) | ✅ local | Law changes, qualifications, dated notes. Remote push (APNs) is not wired. |
| Security (§33) | ✅ partial | Face ID lock, scrypt passwords, tokens, rate limiting, data export/delete, AI keys server-only. ⬜ MFA, encrypted on-device database |
| Owner administration portal (§36) | ✅ | Dashboard, coverage, monitors, review queue, sources, feedback, audit log |
| Feedback engine (§32) | ✅ | In-app → portal triage |
| Subscriptions (§35) | 🟡 | Tiers and AI limits enforced. ⬜ Apple/Google billing (RevenueCat) |
| Offline packs (§28) | ✅ | Library cached on the phone with a freshness warning |
| Software maintenance (§31) | 🟡 | CI tests, typecheck, isolation check, iOS build. ⬜ dependency bot, error monitoring |
| Document scanner / OCR (§27) | ⬜ | |
| Policy library for departments (§27) | ⬜ | Officers can add their own references in Law Lookup meanwhile |
