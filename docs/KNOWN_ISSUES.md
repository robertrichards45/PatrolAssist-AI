# PatrolAssist AI — Known Issues & Evidence Gaps

- **MCPD Provenance Clearance (Release Gate):** `mobile/src/core/mcpd/` (`corpus.json`, `tables.json`, `engine.ts`, `difflib.ts`) contains ported MCPD search logic/reference entries. Per `ORIGINAL_MCPD_PROTECTION.md` and Directive §4, owner/agency IP clearance or independent replacement is required before commercial distribution.
- **Nationwide State Coverage (36 states + DC + territories):** Only 14 states + `US-FED` + `US-MIL` have built-in verified law packs; remaining jurisdictions are honestly marked `not_yet_integrated`.
- **Physical Device & Foldable Verification:** Latest builds (including voice AI, enterprise UI, and diagnostics) have not yet been verified on physical iPhone / iPhone Duo / Android hardware.
- **Commercial IAP Wiring:** Server webhook and `mobile/src/billing.ts` are ready, but `react-native-purchases` SDK and App Store Connect paid products are not activated pending owner pricing approval.
- **Qualified Legal Review:** Plain-language summaries, educational lesson cards, and legal disclaimers require qualified legal review before commercial launch.
- **On-Device OCR & Encrypted DB:** `scanner.tsx` provides image capture, crop/rotate, PDF export, and on-device manual transcribed notes (no cloud/native OCR); local AsyncStorage/file store is not SQLCipher-encrypted.
- **Sandbox Network Restriction:** Current local execution environment blocks outbound `github.com` pushes; local commits after `316beb6` must be pushed from a networked shell.
