# Development Progress

## Session 1 — 2026-11-27 (Phase 0 complete, Phase 1 foundation started)

**Done**
- Read-only audit of MCPD `main` @ `8eab1dfd`. Outputs: `ORIGINAL_MCPD_PROTECTION.md`, `MIGRATION_MATRIX.md`, `FEATURE_MATRIX.md`, `ARCHITECTURE_ASSESSMENT.md`.
- Independent project with its own git history (no MCPD history).
- Isolation safeguards: startup guard, pre-push hook, CI isolation check, `.gitignore`, regression tests.
- Backend (FastAPI): 58-jurisdiction registry, federal source candidates, versioned legal records with checksum, verification, as-of-date and future-effective handling, audit log, honest coverage API, verified-only search. **16/16 tests pass.**
- Mobile (Expo SDK 58): onboarding (agency, multiple jurisdictions, role) stored in SecureStore; five-tab shell; dark/light theme. `tsc` is clean, and the Android release bundle exports successfully.

**Stopping point.** Phase 1 is not finished. The next session should start with:

1. **Owner:** create the private GitHub repo `robertrichards45/PatrolAssist-AI` and push this project to it (see README). This session could not create repositories.
2. Add Alembic migrations and replace `create_all`.
3. Authentication (owner chooses the provider; see `ARCHITECTURE_ASSESSMENT.md` "Still open") and wire the mobile app to the API.
4. Phase 2, first real integration: **federal US Code** via the OLRC bulk XML (verify terms first). Then pick the first state (Georgia, since the owner works there) and write its source adapter and verification.
5. Write the remaining §41 docs as each area gets built. Do not create empty placeholders.

**Blocked on owner**
- Commercialisation and IP clearance for any MCPD-derived code (see protection doc).
- Choice of auth provider; approval of Railway spend for staging.

## Session 1b — 2026-11-27 (iPhone build setup)

- iOS config: bundle ID `ai.patrolassist.app`, version 0.1.0 (build 1), app icon and splash, iPad support, export-compliance flag.
- `eas.json` profiles (preview, production with TestFlight auto-submit). npm scripts `build:ios:preview` and `build:ios:testflight`.
- Verified: `tsc` clean; iOS Hermes bundle (2.4 MB) and Android bundle export; `expo prebuild --platform ios` generates the Xcode project (native folders not committed, EAS regenerates them).
- Windows launchers `START_ON_IPHONE.cmd` and `START_ON_IPHONE_TUNNEL.cmd` for Expo Go testing. Guide: `IPHONE_SETUP.md`.
- **Needs owner:** Apple Developer Program ($99/yr) and an Expo account before the first TestFlight build.

## Session 2 — 2026-11-27 (v0.2.0: full feature build)

Owner asked to build everything, make it versatile for every agency type and able to learn, and to keep the law library changing as the law changes.

- **Phone:** report writer (5W → narrative → review → export), inspector, incident guide, law lookup with auto-sync and change alerts, assistant, training simulator, lessons with spaced repetition, qualifications, forms, diagrams, statements (demo), notebook, activity, calculators, settings (agency packs, server, Face ID lock, data export/delete, feedback).
- **Versatility and learning:** 11 agency packs plus importable department packs; on-device learning of writing style, review preferences, competencies, card memory and usage (`AGENCY_PACKS.md`).
- **Server:** accounts, AI gateway with fabrication guard and tier limits, Continuous Intelligence Engine (monitors, adapters, change detection, review/publish, dependency propagation, freshness), law-changes sync API, updates feed, feedback, owner portal, worker.
- **Tests:** backend 27/27, phone logic 19/19, typecheck clean, iOS bundle and prebuild OK.

**Next:** push to GitHub to get the IPA (owner). Register the first official sources: U.S. Code via `uslm_xml`, then Georgia. Deploy to Railway (owner approval). RevenueCat billing. Alembic.

## Session 3 — 2026-11-27 (v0.3.0)

- **Real law sources:** `uscode_release` adapter reads the official OLRC download page, finds the current release point, downloads the title XML and extracts sections. Pre-loaded monitors: Title 18, Title 21 (§§ 801–971) and Title 10 §§ 801–946 (UCMJ, under US-MIL). Bulk "verify & publish all" for first imports. UCMJ Article 31 lesson and scenario linked to 10 U.S.C. 831.
- **Search:** BM25 ranking with plain-language synonyms (shared JSON) on the server and the phone; exact citation always wins.
- **Migrations:** Alembic baseline plus a second revision (with defaults so existing users upgrade cleanly). Runs on deploy; CI checks models match migrations.
- **Department Edition:** organizations, invite codes, roles, department packs (wording and required report items enforced by the inspector), versioned policy library; phone Department and Policy Library screens, auto-sync and alerts.
- **Security, push, billing:** two-step sign-in (TOTP, RFC 6238 test vectors), push token registration plus batched Expo push for law and policy changes from the worker, RevenueCat webhook sets plan tier, plan and usage screen.
- **Scanner:** camera/photos → rotate, trim, reorder → multi-page PDF.
- **Tests:** backend 36, phone 21, typecheck clean, iOS bundle 3.4 MB, prebuild with camera/photo/Face ID permissions.

**Next:** GitHub repo → IPA (owner); Railway deploy (owner approval); first review of U.S. Code import; first state (Georgia) adapter and sources; RevenueCat SDK plus App Store products; OCR.

## Session 4 — 2026-11-27 (v0.4.0: foldables and Android)

- `useLayout()` and `TwoPane` in `mobile/src/ui.tsx`. Two panes when the window is at least 600 pt wide (unfolded iPhone Duo or Z Fold, iPad, landscape), split at the center with a fold-safe gutter. Single-column screens are capped at a 760 pt reading width.
- Two-pane screens: Report Writer, Law Lookup, Policy Library, Training scenario, Diagram editor (the canvas scales; drawing coordinates are unchanged, so diagrams and PDFs are identical folded or unfolded).
- Rotation unlocked (`orientation: default`). Android `resizeableActivity` defaults to on.
- Android APK workflow. Version 0.4.0 (iOS build 4, Android versionCode 4).
- Not verified on a physical foldable yet: first test is on an iPhone Duo.

## Session 5 — 2026-11-27 (v0.5.0: built-in laws and visual redesign)

- `backend/scripts/build_lawpack.py` runs in both app builds. It downloads the official U.S. Code (current release point) and writes `mobile/assets/law/us-code.lawpack`. The phone loads it on first launch (`src/lawPack.ts`). Placeholder pack committed; the CI step is `continue-on-error` so a site outage doesn't block the app build (check the step log).
- Federal law (US-FED) is always included in Law Lookup and assistant searches.
- Visual redesign: new palette, Ionicons, `Hero`/`Tile`/`Grid`/`Section`/`Badge` components, icon tab bar, Home dashboard, grouped tool tiles, branded onboarding.
- Next: state law sources (start with Georgia); confirm the real law pack size and loading time on a device.
