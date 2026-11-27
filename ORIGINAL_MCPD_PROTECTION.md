# Original MCPD Protection

The original MCPD Assistance website is a **read-only reference**. PatrolAssist AI shares no code history, database, hosting, credentials or deployment with it.

## Baseline recorded at project start (Phase 0)

| Item | Value |
|---|---|
| Repository | `github.com/robertrichards45/MCPD` |
| Visibility | **Public** |
| Default branch | `main` |
| Commit SHA audited | `8eab1dfd20952d1098ec4ffc20affffccf99f372` |
| Last commit | 2026-09-17, "Fix Scenario Lab light-card contrast" |
| Size / files | 636 MB working tree, 8,794 tracked files |
| Licence file | None present |
| Access used | Anonymous, shallow, read-only clone. No push credentials were requested or used for MCPD. |

The audit looked only at `main`. Other branches (such as `power-platform-rebuild`) were not inspected and nothing was migrated from them.

## Safeguards in this repository

| Safeguard | Where | What it does |
|---|---|---|
| Startup guard | `backend/app/guard.py` | The API refuses to start if `DATABASE_URL`, `PATROLASSIST_DATABASE_URL` or `PATROLASSIST_API_BASE_URL` points at the MCPD repo, MCPD hosts or a database named `mcpd`, or if `MCPD_DATABASE_URL` is set. |
| Own config namespace | `backend/app/db.py`, `.env.example` | PatrolAssist reads only `PATROLASSIST_*` variables, so a copied MCPD `.env` has no effect. |
| Pre-push hook | `.githooks/pre-push` | Blocks any push to `robertrichards45/MCPD`. Enable it once per clone with `git config core.hooksPath .githooks`. |
| Isolation check | `scripts/check_mcpd_isolation.sh` (also runs in CI) | Fails if a git remote points at MCPD, if MCPD hosts appear in config, or if cookie files, databases, `.env`, CAC certificates, truck-gate logs or tunnel configs get tracked. |
| Regression tests | `backend/tests/test_foundation.py` | Proves the guard blocks MCPD targets and still allows PatrolAssist targets. |
| `.gitignore` | repo root | Ignores cookies, `*.db`, `.env`, logs and keys by default. |

## Migration rule

Code moves from MCPD only by **selective re-implementation**, one module at a time, recorded in `MIGRATION_MATRIX.md`. There is no fork, no `git subtree`, and no bulk copy. Never migrate any of the following:

- Officer accounts, personnel data, operational records, BOLOs, query logs (`app/data/legal/legal_query_log.jsonl` has 14,283 entries)
- Marine Corps / installation orders, memos and handbook material (`app/data/orders`, `app/data/handbook`)
- Agency-specific forms whose redistribution rights are unclear
- Cookies, sessions, SQLite files, logs, tunnel configs, the CAC certificate chain, built executables

## Ownership and commercialisation (owner action required)

MCPD was built in connection with your federal employment and has no licence file. Before any MCPD-derived logic ships in a paid product, confirm with your agency's ethics or legal office that you hold the rights to commercialise it. Until that's confirmed, the default in `MIGRATION_MATRIX.md` is to rewrite each module independently against public sources, not to copy MCPD code.

## Things noticed in the public MCPD repo (not changed)

Nothing in MCPD was modified. You may want to clean these up yourself:

- 8 cookie files at the repo root. All are empty Netscape headers with no session values.
- `tmp_cloudflared_config_snapshot.txt` exposes a Cloudflare tunnel ID, the local credentials path, and that the tunnel serves `vetassistance.org`. No credential contents are included.
- 14,283 legal-search queries and 1,616 search-failure records are public under `app/data/legal/`.
- Run logs, 13 test SQLite databases in `tmp/`, a built CLEOC desktop executable, and vendored Python packages (`.deps314`).
- `app/data/uploads/reports/` holds 770 files. These are 33-byte stress-test stubs, not real reports.
- No live API keys or database passwords were found by pattern scan. This is a pattern scan only, not a guarantee.
