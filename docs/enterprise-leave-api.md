# Leave category API pilot

The application factory accepts `enable_leave_catalog=True` for explicit test/pilot construction. Default app construction does not mount these endpoints. No production environment, deployment or billing changes are included.

- GET /v1/orgs/{org_id}/leave-categories?as_of=YYYY-MM-DD: current effective categories, current membership required.
- POST /v1/orgs/{org_id}/leave-categories/{code}: administrator-only, strict request fields, version conflict checks and same-transaction audit.
- GET /v1/orgs/{org_id}/leave-categories/{code}/history?after_version=0&limit=50: administrator-only paged version history.
- Private no-store responses. User identity comes from the existing bearer token, never a request body.
- Pilot publication date uses UTC. Agency timezone, production opt-in/approval, PostgreSQL concurrency, organization lifecycle and retention requirements still require verification. This is configuration only, not employee leave balances or entitlements.

AI-specific tests remain deferred. Use fictional data only. Do not mark an entire master requirement complete from this partial integration.
