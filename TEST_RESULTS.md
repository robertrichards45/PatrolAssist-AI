# Test Results

## 2026-11-27, v0.3.0

| Suite | Command | Result |
|---|---|---|
| Backend | `cd backend && pytest -q` | 36 passed |
| Phone logic | `cd mobile && npm test` | 21 passed |
| Typecheck | `cd mobile && npm run typecheck` | clean |
| iOS JS bundle | `expo export --platform ios` | 3.4 MB Hermes bundle |
| iOS native project | `expo prebuild --platform ios` | generated; camera, photos and Face ID usage strings present |
| Migrations | `alembic upgrade head && alembic check` | clean; upgrade of a database with existing users verified |
| MCPD isolation | `sh scripts/check_mcpd_isolation.sh` | OK |

Covered by tests: MCPD guard; 58-jurisdiction registry; versioning and as-of-date; USLM/plain-text adapters; change detection → review → publish → phone sync (only changes since the last sync); editorial vs substantive; rejected changes not re-queued; dependency flagging; failure backoff and stale marking; auth; AI fabrication flags and tier limits; assistant citations; admin protection and review flow; agency packs; learning (style, SRS, mastery, muting, ranking); narrative attribution; inspector; scenarios reachable; calculators; phone law library merge/history.

Also covered in v0.3.0: U.S. Code release adapter (current-release discovery, UCMJ range), seeded monitors, bulk publish, ranked search with synonyms (server and phone), departments/roles/packs/policies, TOTP against RFC 6238 vectors, MFA login, push batching per device, RevenueCat tier changes, department-required report items.

Not tested: physical devices, real AI providers, live official websites (blocked from this workspace), real push delivery, in-app purchase.
