# Feature Matrix (v0.5.0)

✅ means built and covered by automated tests or a successful build. 🟡 means built but needs owner setup or content before it does anything. ⬜ means not built.

| Feature (directive §) | Status | Notes |
|---|---|---|
| MCPD protection (§2) | ✅ | Guard, pre-push hook, CI isolation check |
| All 50 states + DC + territories + federal + military registry (§5) | ✅ | 58 jurisdictions; multiple per officer |
| Agency versatility (§15) | ✅ | 11 built-in agency packs plus importable department packs (`AGENCY_PACKS.md`) |
| On-device learning | ✅ | Writing style, review checks, training mastery, spaced repetition, usage ranking |
| Versioned legal records, effective dates, law on an incident date (§6, §10) | ✅ | Server and phone |
| **Law library that changes as the law changes (§8–11)** | ✅ engine / 🟡 content | Monitors, adapters, change detection, review queue (with bulk publish for first imports), auto-publish for verified sources, backoff/stale, dependency flagging, phone auto-sync and notifications. **Federal and military monitors are pre-loaded**: U.S. Code Title 18, Title 21 (Controlled Substances Act) and Title 10 ch. 47 (UCMJ), from the current official release point. The first import needs your review. **State sources still have to be added.** |
| Built-in law pack | ✅ | Every iPhone/Android build downloads official U.S. Code text (Title 18, Controlled Substances Act §§ 801–971, UCMJ) from uscode.house.gov at the current release point and ships it inside the app — works offline with no server. Federal law always searchable. State law not yet included. |
| Visual design | ✅ | Icon tab bar, gradient Home with stats and quick tiles, tool tiles grouped by purpose, accent cards, badges, branded onboarding |
| Law Lookup (§6) | ✅ | Ranked search (BM25 + plain-language synonyms like "DUI" and "lying"), offline library, changes tab, version history, as-of-date, officer's own references |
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
| Notifications (§14) | ✅ | Local: law/policy changes on open, qualifications, dated notes. Server push: batched per device for law and policy changes via the Expo push service (needs an Expo project ID and App Store/TestFlight build — sideloaded builds can't receive remote push). |
| Security (§33) | ✅ | Face ID lock, two-step sign-in (authenticator codes, RFC 6238), scrypt passwords, tokens, rate limiting, data export/delete, AI keys server-only. ⬜ Encrypted on-device database |
| Owner administration portal (§36) | ✅ | Dashboard, coverage, monitors, review queue, sources, feedback, audit log |
| Feedback engine (§32) | ✅ | In-app → portal triage |
| Subscriptions (§35) | 🟡 | Tiers, AI limits, plan/usage screen, RevenueCat webhook sets tiers. ⬜ In-app purchase SDK and App Store products (needs your developer accounts) |
| Offline packs (§28) | ✅ | Library cached on the phone with a freshness warning |
| Software maintenance (§31) | 🟡 | CI tests, typecheck, isolation check, migration check, iOS build. ⬜ dependency bot, error monitoring |
| Database migrations | ✅ | Alembic, run automatically on deploy (`release` step) |
| Department Edition (§35, §27 policy library) | ✅ | Departments with invite codes, roles (member/supervisor/admin), department wording pack and required report items pushed to members, versioned policy library with change notes and rescind |
| Foldables, tablets & landscape | ✅ | iPhone Duo, Galaxy Z Fold, iPad: two-pane layouts when unfolded (Report Writer facts \| narrative/review/export; Law Lookup list \| official text; Policies list \| policy; Training scenario \| FTO feedback; Diagram canvas \| tools), split at the center with a 32-pt gutter so nothing sits on the hinge; live fold/unfold without losing work; rotation enabled; diagram canvas scales to the screen |
| Android build | ✅ | GitHub Actions APK build (`ANDROID_SETUP.md`) |
| Document scanner (§27) | ✅ | Camera or photos, rotate, trim, reorder, multi-page PDF. ⬜ OCR text extraction |
