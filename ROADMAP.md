# PatrolAssist AI — road to "complete"

This file is the finish line. Each work session picks the first unchecked item it can do,
does it, ships a build to `Desktop\App Builds`, ticks it here, and moves on. Items marked
**[needs Robert]** need his decision, account or money, so they are listed but skipped until he answers.

"Complete" = an officer in a covered state can install the app, set it up in two minutes,
and use every tool on shift with no dead ends, no placeholder screens, a consistent premium
look, and law that stays current. It is ready to submit to the App Store and Play Store.

## 1. Premium look ("dash light" identity)
- [x] Design tokens: blue-slate cab, warm ink, amber for the one primary action, concrete daylight mode
- [x] Barlow / Barlow Condensed (highway-sign letterforms) bundled and applied app-wide
- [x] Shared UI kit restyled: hairline panels, radius by role, status dots, plates, haptics
- [x] Home: amber "Look up a law" plate as the single bold element; figures; quiet tool tiles
- [x] Law Lookup: search first, collapsible library details, reading layout for statutes, suggested searches
- [x] App icon, Android adaptive/monochrome icon, splash in the new identity
- [x] Screen-by-screen pass, round 1 (all 20 screens screenshotted; fixed badge overlap, red zero bars, error-styled "no server" states, meaningless "New" badges, old "→"/"★" glyphs)
- [ ] Screen-by-screen pass, round 2: Report editor in depth, Diagram editor, Scanner capture, Training scenario, landscape and unfolded (two-pane) layouts
- [x] Empty states that say what to do next, on every list screen
- [ ] Motion: one deliberate moment only (law-plate press, report finalize confirmation); respect Reduce Motion
- [ ] Accessibility pass: Dynamic Type up to XXL, VoiceOver labels, 44-pt targets, contrast ≥ 4.5:1 in both modes

## 2. Law coverage
- [x] U.S. Code (Title 18, CSA, UCMJ) · Texas · Florida · North Carolina
- [ ] More states with official open sources, about two per session. Candidates: Virginia, Ohio, Pennsylvania, Arizona, Colorado, Washington, Michigan, Tennessee, Indiana, Missouri. Georgia needs a license (see KNOWN_LIMITATIONS)
- [ ] Per-state "common searches" tuned to each state's statute wording
- [x] Assistant answers cite built-in sections (offline retrieval from the law pack, verbatim excerpts, tap to open)

## 3. Finish every tool (no demo labels, no dead ends)
- [x] Statements: practice mode by default with an explicit "my agency approved it" switch; signing time recorded; PDF marked PRACTICE until approved
- [ ] Report Writer: end-to-end check (facts, narrative, inspector, review, PDF, share)
- [ ] Training: scenario and lesson content audit for all 11 agency types
- [x] Settings / Profile: change agency, jurisdictions or role with current choices prefilled; new state laws load when saved
- [ ] Offline banner and graceful errors on every network call

## 4. Store readiness
- [ ] Privacy manifest (iOS), data-safety answers (Play), privacy policy page
- [x] Crash-safe screens (error boundary with "Try again" and a confirmed "Reset app data")
- [ ] Store screenshots generated from the real app (6.7", 6.1", iPad, Fold)
- [ ] Version 1.0.0 build
- [ ] **[needs Robert]** Apple Developer Program ($99/yr) for TestFlight and App Store submission
- [ ] **[needs Robert]** Google Play Console ($25 once)
- [ ] **[needs Robert]** Backend hosting for live law updates, accounts and Department Edition (Railway, about $5–20/month). Until then laws update with each app release
- [ ] **[needs Robert]** Confirm subscription prices (shown as proposed: Officer Pro $9.99/mo, Professional $14.99/mo)
- [ ] **[needs Robert]** AI provider key for the Assistant's online mode; RevenueCat for subscriptions

## How the work continues
A scheduled task wakes this chat after each work session with "Continue the roadmap".
Robert can type **stop** at any time to end it, or give new priorities and they go to the top.
