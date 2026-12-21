# PatrolAssist AI — Original MCPD Website Migration Audit

> **Reference Repository:** `robertrichards45/MCPD` (read-only audit of `app/routes/` and `app/services/`).
> **Target Application:** `robertrichards45/PatrolAssist-AI` (`live-calls`).

## Classification Summary

| MCPD Source | Category / Feature | Status | PatrolAssist Equivalent & Notes |
|---|---|---|---|
| `routes/legal.py`, `services/legal_lookup.py` | Law Lookup, Georgia/UCMJ/Federal search, synonyms | **Fully migrated and verified** | `mobile/src/core/lawSearch.ts`, `lawSync.ts`, `offenses.json`, `mcpd/engine.ts`, `backend/app/legal.py` + expanded to 14 states + repealed-law filter |
| `services/legal_ingestion.py` | Official law ingestion & updates | **Replaced by equivalent or superior functionality** | `backend/app/adapters.py`, `adapters_states.py`, `monitor.py`, `.github/workflows/law-update.yml` |
| `routes/assistant.py`, `services/ai_client.py`, `static/js/voice_assistant.js` | Conversational AI + Whisper Voice Input + OpenAI TTS | **Fully migrated and verified** | `backend/app/ai.py` (`/v1/ai/agent`, `/v1/ai/transcribe`, `/v1/ai/speak`), `mobile/app/(tabs)/assistant.tsx`, `mobile/src/core/agentCore.ts` (expanded with full app-control tools + continuous voice mode) |
| `routes/assistant_operations.py` | Assistant operational actions | **Fully migrated and verified** | `mobile/src/core/agentCore.ts` (`start_report`, `update_report`, `add_note`, `bookmark_law`, `add_qualification`, `calculate`, `update_setting`, `search_documents`, `open_tool`) |
| `routes/reports.py`, `routes/sentinel.py`, `services/mobile_incident_documents.py` | 5W Report Writer, Quality Inspector, PDF export | **Fully migrated and verified** | `mobile/app/reports/[id].tsx`, `core/narrative.ts`, `core/inspector.ts`, `core/fabrication.ts` |
| `services/call_type_rules.py`, `call_type_rules_v2.py`, `routes/mobile.py` | Incident Documentation Navigator | **Fully migrated and verified** | `mobile/app/incidents.tsx`, `mobile/src/core/incidents.ts` |
| `routes/reconstruction.py`, `services/reconstruction_packet.py`, `static/js/accident_reconstruction.js` | Accident & Scene Diagrams + PDF | **Fully migrated and verified** | `mobile/app/diagram.tsx`, `mobile/src/core/ink.ts` (Apple Pencil pressure + palm rejection) |
| `routes/forms.py`, `services/forms_pdf_renderer.py`, `services/mobile_form_catalog.py` | Forms Library & PDF | **Fully migrated and verified** | `mobile/app/forms.tsx` |
| `routes/fto_program.py`, `scenario_*.py` | FTO Simulator & Live Calls | **Fully migrated and verified** | `mobile/app/training/`, `core/scenarios.ts`, `core/liveCalls.ts` (11 live calls) |
| `routes/qual_tracker.py` | Qualifications & Expiration Reminders | **Fully migrated and verified** | `mobile/app/quals.tsx` |
| `routes/scenario_notebook.py`, `routes/reference.py` | Shift Notebook & Personal References | **Fully migrated and verified** | `mobile/app/notebook.tsx`, `mobile/app/law.tsx` (My references + bookmarks) |
| `routes/notifications.py`, `announcements.py` | Updates & Push Notifications | **Fully migrated and verified** | `mobile/app/(tabs)/updates.tsx`, `backend/app/push.py` |
| `routes/auth.py`, `admin.py` | Auth, MFA, Owner Admin Portal | **Fully migrated and verified** | `backend/app/main.py`, `security.py`, `totp.py`, `admin.py` |
| `routes/orders.py`, `services/orders_ingestion.py`, `HANDBOOK_MAPPING.md` | Installation base orders & MCLB handbook | **Intentionally excluded** | MCLB Albany / Marine Corps base-specific orders excluded per `ORIGINAL_MCPD_PROTECTION.md` & `CLAUDE.md`; replaced by generic `Policy Library` (`mobile/app/policies.tsx`) |
| `routes/watch_commander.py`, `bodycam.py`, `bolo.py`, `cleo_api.py`, `credit_center.py`, `credit_simulator.py`, `truck_gate_*`, `armory_import.py`, `vehicle_inspection_*` | Base-specific CLEOC / Watch Commander / Gate / Armory / Bodycam / BOLO tools | **Intentionally excluded** | Base-specific operational systems for MCLB Albany excluded from PatrolAssist commercial product scope |
