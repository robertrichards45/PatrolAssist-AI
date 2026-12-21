# PatrolAssist AI — Durable Project Memory

Updated 2026-12-20 on `live-calls` (`robertrichards45/PatrolAssist-AI`).

## Identity and Owner Intent
PatrolAssist AI is an independent, commercial law-enforcement field reference and productivity application for iOS and Android, strictly isolated from `robertrichards45/MCPD`. It provides verified statutory lookup, natural conversational & voice AI assistance, full functional app control, report writing, and field tools while never fabricating law or replacing agency policy, supervisors, or legal counsel.

## Architecture & Key Paths
- **Backend:** `backend/app/` (FastAPI, SQLAlchemy, Alembic, PostgreSQL on Railway `https://api-production-1d4f4369.up.railway.app`).
- **Mobile:** `mobile/app/` & `mobile/src/` (Expo SDK 58, React Native, TypeScript, Expo Router, `expo-audio`, 15 bundled `.lawpack` files).
- **Permanent Records (`docs/`):** `PROJECT_MEMORY.md`, `MASTER_REQUIREMENTS.md`, `CURRENT_STATUS.md`, `DEVELOPMENT_BACKLOG.md`, `DECISION_HISTORY.md`, `KNOWN_ISSUES.md`, `RELEASE_READINESS.md`.
- **Supporting Docs:** `EXECUTION_CHECKPOINT.md`, `OPERATIONS_RUNBOOK.md`, `MCPD_MIGRATION_AUDIT.md`, `COMMERCIAL_PRICING_PROPOSAL.md`, `STORE_LISTING.md`.

Future sessions must read `CLAUDE.md`, `AGENTS.md`, `EXECUTION_CHECKPOINT.md`, and `docs/CURRENT_STATUS.md` before making changes. Never commit secrets, credentials, or real criminal-justice data.
