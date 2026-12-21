# PatrolAssist AI — Development Backlog

## Ready / Actionable Software Items
- **Nationwide Law Expansion (36 remaining states + DC + territories):** Add official legislative source adapters in `backend/app/adapters_states.py` and call-type mappings in `mobile/src/core/offenses.json` (starting with CA, NY, IL, NJ per `DEVELOPMENT_REGISTER.md` plan; requires networked GitHub runner to fetch state HTML/XML).
- **On-Device OCR (optional enhancement):** Integrate native Apple Vision / ML Kit OCR for `scanner.tsx` if required beyond on-device manual transcribed notes.
- **Encrypted On-Device Storage (optional hardening):** Evaluate SQLCipher / encrypted local store for reports and notes if agency-authorized real CJI mode is enabled in a future release.

## Owner / External Action Items
1. **Git Push & TestFlight Verification:** Push local commits (`abe7420`, `1aaef31`, and diagnostics batch) to `origin/live-calls` from a networked shell and verify the TestFlight build in App Store Connect (`6848663819`).
2. **MCPD Provenance / IP Clearance:** Confirm commercialization rights for `mobile/src/core/mcpd/*` (`corpus.json`, `tables.json`, `engine.ts`) or authorize independent replacement.
3. **Physical-Device Acceptance:** Execute `PHYSICAL_DEVICE_ACCEPTANCE.md` on iPhone / iPhone Duo.
4. **Commercial Pricing & StoreKit Activation:** Approve `COMMERCIAL_PRICING_PROPOSAL.md`, create App Store Connect IAP products, install `react-native-purchases`, and set `EXPO_PUBLIC_REVENUECAT_IOS_KEY` (or confirm free launch).
5. **App Store Connect Submission:** Upload 6.9" / 6.5" iPhone and 13" iPad screenshots, update App Privacy nutrition label per `STORE_LISTING.md`, and authorize merging PR #9 and submitting for App Review.
