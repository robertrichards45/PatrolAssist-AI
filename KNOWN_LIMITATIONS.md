# Known Limitations (current build)

- **No legal content yet.** All 58 jurisdictions are `not_yet_integrated`. Law Lookup returns nothing until official sources are ingested and verified. This is intentional.
- Only 9 federal sources are registered, all as `candidate`. No state, territory or military source has been registered or verified.
- Search is keyword plus exact citation. Hybrid full-text and semantic search is planned for Phase 2.
- No authentication. The API is development-only and must not be exposed publicly.
- The schema uses `create_all`. Alembic migrations must be added before any shared database exists.
- The mobile app is not connected to the API yet. Onboarding is stored on-device only.
- Not yet run on a physical iPhone. Verified: TypeScript check, iOS and Android release bundles, and iOS native project generation (`expo prebuild`). A TestFlight build needs your Apple Developer account (see `IPHONE_SETUP.md`).
- All tool screens except onboarding and Profile are labelled "In development" and are not interactive.
- No CJIS, accreditation or government-approval claims are made or implied.
