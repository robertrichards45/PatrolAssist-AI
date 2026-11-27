# CLAUDE.md — working rules for every AI development session

The product spec is `MASTER_SPECIFICATION.md` (the owner's V2.0 directive, verbatim). This file is the short version you must obey. Read `DEVELOPMENT_PROGRESS.md` first to see where the last session stopped.

## Non-negotiables

1. **Never touch the original MCPD project** (`robertrichards45/MCPD`): its repo, Railway services, database, domains or env vars. It is a read-only reference. Run `sh scripts/check_mcpd_isolation.sh` before every commit. See `ORIGINAL_MCPD_PROTECTION.md`.
2. **Never copy MCPD code or data in bulk.** Port one module at a time, record it in `MIGRATION_MATRIX.md`, and only after the owner confirms commercialisation rights.
3. **Law comes only from official sources.** Store official text with a checksum, version, effective date and source URL (`backend/app/legal.py::ingest_official_text`). AI text goes only in `plain_language_summary`, marked unreviewed. AI never creates a law, citation, charge, court decision or enforcement authority.
4. **Serve only verified versions.** Never show a bill as law. Respect effective dates. Keep every old version.
5. **No default jurisdiction.** Every legal query names its jurisdictions.
6. **Do not overstate coverage.** A state is "not_yet_integrated" until its sources are ingested and verified. Never claim CJIS compliance, government endorsement or accreditation.
7. **Synthetic data only.** Do not process real criminal justice information or witness statements until the owner confirms agency authorisation.
8. **Owner approval required** before: paid infrastructure, publishing to app stores, live billing, production deploys, destructive changes.
9. **Never fabricate test results.** Record actual output in `TEST_RESULTS.md`.

## Commands

```sh
# backend
cd backend && pip install -r requirements.txt && pytest -q
uvicorn app.main:create_app --factory --reload      # http://127.0.0.1:8000/docs

# mobile
cd mobile && npm install && npx tsc --noEmit
npx expo start                                     # scan the QR code with Expo Go on iPhone

# repo
git config core.hooksPath .githooks                # once per clone: blocks pushes to MCPD
sh scripts/check_mcpd_isolation.sh
sh scripts/sync_jurisdictions.sh                   # after editing backend/app/data/jurisdictions.json
```

## Layout

- `backend/app/guard.py`: MCPD isolation guard (startup)
- `backend/app/models.py`: jurisdictions, sources, versioned legal records, audit log
- `backend/app/legal.py`: ingest → verify → as-of lookup → search
- `backend/app/data/`: `jurisdictions.json` (58), `sources.json` (federal candidates)
- `mobile/app/`: Expo Router screens (`onboarding`, `(tabs)/home|tools|assistant|updates|profile`)
- `mobile/src/`: theme, profile (SecureStore), generated jurisdictions, UI primitives

## Where builds go

Every app build goes in the owner's **App Builds** folder: `Desktop\App Builds\PatrolAssist AI (iPhone)\PatrolAssist-AI-<version>.ipa` (one subfolder per app, e.g. `Alice (iPhone)`; installers in `App Builds\Installers`). Download the IPA from the GitHub Actions run with `gh run download` straight into that folder. Don't use Documents.

