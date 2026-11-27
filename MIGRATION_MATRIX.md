# Migration Matrix — MCPD → PatrolAssist AI

Audited at MCPD `main` @ `8eab1dfd`. Classifications follow the directive §3. No code has been copied yet. Every row is a plan, pending the ownership check in `ORIGINAL_MCPD_PROTECTION.md`.

**Legend.** **Reuse-mod**: port the logic with changes. **Rewrite**: use MCPD only as a behaviour reference and implement fresh. **Exclude**: never migrate.

| MCPD source | Size (lines) | What it actually is | MCPD coupling | Decision | Notes for the rewrite |
|---|---:|---|---|---|---|
| `app/services/legal_lookup.py` | 3,685 | Hand-tuned search over **86 Georgia summaries** (`georgia_codes.json`) plus UCMJ articles hard-coded in Python. Rich `LegalEntry` schema (elements, triggers, contexts, lesser-included offences) and tokenizer, intent detection and misspelling handling. | High: 385 Georgia/MCLB/base-order references; no official text; no versions or effective dates | **Rewrite** | The *schema ideas* and query-intent heuristics are valuable and feed the Phase 2 search ranker. The data cannot be reused because it is summaries, not official text, so it fails the "official source" rule. |
| `app/services/legal_ingestion.py` | 1,000 | Parses uploaded JSON, CSV, XLSX, XML, PDF and DOCX into legal entries; GovInfo/federal payload ingestion; optional AI enrichment. | Medium: imports `ask_openai` directly | **Reuse-mod** | Good starting point for format adapters. It must write through `backend/app/legal.py::ingest_official_text` (versioned and checksummed), and AI enrichment may only fill `plain_language_summary` with review status `unreviewed`. |
| `app/services/ai_client.py` | 420 | OpenAI Responses and TTS wrapper with cooldown, secret redaction and friendly errors. | Low | **Reuse-mod** | Wrap behind a provider-independent interface (OpenAI, Anthropic, Gemini). Keep the redaction logic. The key stays server-side only. |
| `app/services/call_type_rules.py` + `_v2.py` | 521 | Rule engine: call type plus circumstances → required paperwork. | Medium: MCPD form names | **Reuse-mod** | The engine is generic. Rules become per-jurisdiction and per-agency data, with "generic recommendation" kept separate from "agency requirement". |
| `app/services/mobile_incident_documents.py` | 662 | Narrative draft from incident state, voluntary statement builder, packet PDF. | Medium: MCPD form field maps | **Rewrite** | Reuse the factual-attribution pattern (role-based sentences, no invented facts). Drop the NAVMC/OPNAV field maps. |
| `app/services/forms_pdf_renderer.py` | 1,534 | AcroForm and XFA PDF filler. | Low | **Reuse-mod** | Generic and valuable for the Forms Library. Templates must come from public official forms only. |
| `app/routes/sentinel.py` | 344 | Report Inspector (`_report_review`, element matrix) and FTO evaluator. Keyword heuristics. | Medium: `Form`, `Report`, `TrainingRoster` models | **Rewrite** | The rubric idea carries over. The new inspector scores completeness, clarity, chronology and consistency only, never legal sufficiency (directive §17). |
| `app/static/js/narrative_5w_tool.js` | 321 | Browser 5W form → narrative. | Low (DOM) | **Rewrite** | Becomes a native React Native screen. Add attribution tags (observed, reported, estimate, unknown). |
| `app/static/js/accident_reconstruction.js` | 819 | Canvas crash-diagram editor. | Low (DOM/canvas) | **Rewrite** | Native editor using `react-native-skia` or SVG. Port the object catalogue and undo/redo model. |
| `app/static/js/voice_assistant.js` | 283 | Web speech UI for the assistant. | Low | **Rewrite** | Use native speech APIs. Tap-to-talk only. |
| `app/routes/assistant.py` | 630 | Assistant endpoints, plus a Watch Commander console, counselling and award text, and an officer file store. | High: watch-commander and personnel features | **Rewrite** (assistant) / **Exclude** (WC, personnel) | Only `assistant_ask`/`speak` behaviour is relevant. |
| `app/routes/mobile.py` | 2,213 | Mobile incident workflow, domestic packet, statements, email delivery. | High: 20+ MCPD models, roles, SMTP | **Rewrite** | Reference for the Incident Documentation Navigator flow (§20). |
| `app/routes/legal.py` | 1,715 | Legal UI and API, query logging, AI hints, tuning cases. | High | **Rewrite** | The tuning-case idea becomes the Phase 2 search evaluation set. Do not migrate the logged queries. |
| `app/routes/fto_program.py`, `scenario_lab*.py`, `scenario_instructor.py` | 1,694 | FTO program and scenario simulator (live, instructor, replay). 40+ test files. | High | **Rewrite** (Phase 5) | The most mature MCPD subsystem. Port the scenario state engine design. Scenarios must be fictional and linked to verified sources. |
| `app/routes/qual_tracker.py` | 304 | Qualification tracker. | Medium | **Rewrite** | Simple. Per-user, configurable reminders at 90/60/30/14/7 days. |
| `app/routes/forms.py`, `reference.py`, `reports.py` | 5,176 | Department forms manager, references, reports. | High | **Rewrite** selectively | Reference only. |
| `app/routes/bodycam.py` | 343 | Body-cam tools. | — | **Exclude** | Directive §34. |
| `app/data/legal/georgia_codes.json` | 86 entries | Summaries plus elements and punishments. | — | **Exclude as data** | Can serve as a test oracle for Georgia search quality once official O.C.G.A. text is ingested. |
| `app/data/orders`, `handbook`, `uploads` | — | Base orders and memos, handbook, uploads. | — | **Exclude** | Directive §2 and §34. |
| CLEOC desktop, CAC auth, truck gate, armory, WC console, RFI, dispatch, credit centre, website builder | — | — | — | **Exclude** | Directive §34. These remain only in MCPD. |
| `app/tests/` (71 files) | — | Pytest suite. | High | Reference | Use the stress-matrix *patterns* (`test_legal_lookup_stress_matrix.py`) for the new legal search tests. |
