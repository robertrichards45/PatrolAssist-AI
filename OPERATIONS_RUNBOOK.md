# PatrolAssist AI — Production Operations & Recovery Runbook

## 1. Architecture & Endpoints
- **Repository:** `https://github.com/robertrichards45/PatrolAssist-AI` (`main` + `live-calls`)
- **Production API:** `https://api-production-1d4f4369.up.railway.app` (Railway project `patrolassist-ai`, `api` + `worker` services + PostgreSQL)
- **Public Compliance URLs:** `/privacy` (`200 HTML`), `/terms` (`200 HTML`), `/v1/health` (`200 {"status":"ok"}`)
- **Owner Portal:** `https://api-production-1d4f4369.up.railway.app/admin/login` (protected by `PATROLASSIST_ADMIN_TOKEN`)

## 2. Deployment & Rollback
- **Standard Deploy:** Push/merge to `live-calls`; Railway runs `python -m alembic upgrade head` (`backend/Procfile` `release` step) then starts `uvicorn app.main:create_app --factory --host 0.0.0.0 --port $PORT`.
- **Emergency Rollback:**
  1. In Railway Dashboard → `api` service → **Deployments**, click **Redeploy** on the previous known-good deployment.
  2. If a database migration must be reverted, run `python -m alembic downgrade -1` against `PATROLASSIST_DATABASE_URL` before redeploying.
  3. Never point `PATROLASSIST_DATABASE_URL` at any MCPD database (`backend/app/guard.py` enforces this at startup).

## 3. Database Management & Backups
- **Migrations:** `cd backend && python -m alembic upgrade head && python -m alembic check`
- **Backups:** Enable automated daily PostgreSQL snapshots in Railway. Before major schema changes, take a manual `pg_dump "$PATROLASSIST_DATABASE_URL" > backup-$(date +%F).sql` and verify restoration into a staging database.
- **Account Deletion:** `DELETE /v1/me` removes `SessionToken`, `AIUsage`, `Membership`, `PushToken`, and `User`, anonymizes `Feedback.user_id = None`, and commits atomically.

## 4. Legal-Content Maintenance
- **Automated Updates:** `.github/workflows/law-update.yml` runs Mondays and Thursdays, downloading official state/federal sources to the `law-data` branch.
- **Safety Gate:** Packs with `<90%` section count or `>5%` missing sections are automatically rejected; phones retain the last verified pack.
- **Owner Review:** Check GitHub Actions `Law updates` summaries and `/admin` review queue for held title changes or failed source checks.

## 5. AI Provider & Cost Controls
- **Provider:** OpenAI Responses API (`PATROLASSIST_OPENAI_API_KEY`, `PATROLASSIST_OPENAI_MODEL` = `gpt-6.2-sol`, `PATROLASSIST_OPENAI_REASONING` = `low`), plus Whisper (`whisper-1` via `/v1/ai/transcribe`) and TTS (`tts-1` via `/v1/ai/speak`).
- **Spending Safeguards:**
  - `PATROLASSIST_AI_DAILY_BUDGET_USD` (default `$10/day`) pauses all AI endpoints with HTTP 503 when reached; offline Law Lookup, Report Writer, Scanner, and Training continue working normally.
  - Per-user daily limits enforced via `TIERS` in `backend/app/models.py`.
  - View daily token usage and estimated USD cost in `/admin`.

## 6. Subscription Management
- **Webhook:** `POST /v1/billing/revenuecat` authenticated with `PATROLASSIST_REVENUECAT_WEBHOOK_SECRET`.
- **Lifecycle:** Handles `INITIAL_PURCHASE`, `RENEWAL`, `PRODUCT_CHANGE`, `UNCANCELLATION`, `SUBSCRIPTION_EXTENDED`, `CANCELLATION`, `BILLING_ISSUE`, `SUBSCRIPTION_PAUSED`, `EXPIRATION`, and `REVOCATION`.
- **Client Restore:** `POST /v1/billing/restore` returns server-verified entitlements.

## 7. Incident Response
1. **API Down / 502:** Check `/v1/health`, Railway `api` logs, and Postgres connectivity.
2. **AI Outage / Budget Reached:** Verify OpenAI status and `/admin` daily spend; offline features remain unaffected.
3. **Security Incident:** Rotate `PATROLASSIST_ADMIN_TOKEN`, `PATROLASSIST_OPENAI_API_KEY`, or `PATROLASSIST_REVENUECAT_WEBHOOK_SECRET` immediately in Railway Variables and inspect `/admin` audit logs.
