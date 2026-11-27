# Deployment (Railway): PatrolAssist's own infrastructure only

Never reuse the MCPD project, database or variables. The app refuses to start if pointed at them.

1. Create a **new** Railway project named `patrolassist-ai`, with a PostgreSQL database. This adds a paid resource, so it needs owner approval.
2. Add two services from this repo, both with root directory `backend`:
   - **web**: `uvicorn app.main:create_app --factory --host 0.0.0.0 --port $PORT`
   - **worker**: `python -m app.worker` (the law monitoring engine)
3. Variables for both services:

| Variable | Value |
|---|---|
| `PATROLASSIST_DATABASE_URL` | the new Postgres URL |
| `PATROLASSIST_ADMIN_TOKEN` | a long random secret (owner portal sign-in) |
| `PATROLASSIST_ANTHROPIC_API_KEY` or `PATROLASSIST_OPENAI_API_KEY` | enables AI writing and the assistant (web only) |
| `PATROLASSIST_ANTHROPIC_MODEL` / `PATROLASSIST_OPENAI_MODEL` | optional model override |
| `PATROLASSIST_REVENUECAT_WEBHOOK_SECRET` | shared secret for the RevenueCat webhook (`/v1/billing/revenuecat`) |

Railway runs `python -m alembic upgrade head` (the Procfile `release` step) before each deploy.

4. Open `https://<web-domain>/admin/login`. The worker immediately checks the pre-loaded U.S. Code monitors (Titles 18 and 21, and the UCMJ). Review the first import in **Review queue → Verify & publish all**, then mark the `uscode` source **verified** so future changes publish automatically.
5. Add state sources and monitors one state at a time (see `CONTINUOUS_INTELLIGENCE_ENGINE.md`).
6. In the app: Settings → Server → enter the web URL → Create account.

Subscriptions: tiers and daily AI limits are enforced server-side (`TIERS` in `models.py`). RevenueCat entitlements `officer_pro` and `professional` set the tier via the webhook. Adding the RevenueCat SDK and App Store products to the app is the remaining step.
