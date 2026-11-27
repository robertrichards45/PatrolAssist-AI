# Test Results

## 2026-11-27, v0.2.0

| Suite | Command | Result |
|---|---|---|
| Backend | `cd backend && pytest -q` | 27 passed |
| Phone logic | `cd mobile && npm test` | 19 passed |
| Typecheck | `cd mobile && npm run typecheck` | clean |
| iOS JS bundle | `expo export --platform ios` | 3.3 MB Hermes bundle |
| iOS native project | `expo prebuild --platform ios` | generated; Face ID usage string present |
| MCPD isolation | `sh scripts/check_mcpd_isolation.sh` | OK |

Covered by tests: MCPD guard; 58-jurisdiction registry; versioning and as-of-date; USLM/plain-text adapters; change detection → review → publish → phone sync (only changes since the last sync); editorial vs substantive; rejected changes not re-queued; dependency flagging; failure backoff and stale marking; auth; AI fabrication flags and tier limits; assistant citations; admin protection and review flow; agency packs; learning (style, SRS, mastery, muting, ranking); narrative attribution; inspector; scenarios reachable; calculators; phone law library merge/history.

Not tested: physical devices, real AI providers, real state sources, push notifications.
