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
- [x] Unfolded/tablet layouts checked: two-pane Law Lookup, tool grid sizes columns to the screen
- [x] 1.0.15: iPad Home puts the four action cards in one row; tool grids size their columns to the page (four readable columns on iPad, no broken words)
- [x] 1.0.14: iPad diagram canvas takes 62% of the screen for Apple Pencil drawing; store screenshots refreshed (pencil skid marks in the diagram shot)
- [x] 1.0.13: handwritten notes in the shift notebook (Type / Handwrite, a ruled page for Apple Pencil or finger, optional title for search); Home's night scene drawn at the screen's real width so iPad shows the full skyline with the car centered
- [x] 1.0.12: new app icon, a gold police badge (shield, navy seal with star, PATROL ribbon) on the light-bar glow, with matching Android adaptive/monochrome icons, splash and favicon. Apple Pencil: signatures follow pencil pressure with smooth curves, palm rejection once the pencil is used ("Pencil only", tap to turn off), undo stroke, a bigger pad on iPad that matches the PDF exactly; diagrams take freehand ink (pencil draws, finger moves items; Draw toggle for finger), black or red, movable and in the PDF. iPad Scribble works in every text field.
- [x] 1.0.11: statement signing as one panel with numbered signature steps that tick off, and a green "Signed and locked" seal; Department screen with a blue department card, a large letter-spaced join-code field and separate Join / Set up cards
- [x] 1.0.10: large-text pass on the new design: at the biggest text sizes the duty card gives the shift clock its own row and Home's action cards go one per row, so nothing is cut off
- [x] 1.0.9: diagram editor with a color parts bin (vehicle, truck, roads, direction, sign, text, north) and icon undo/redo; incident guide header with the call type, a coverage ring and green checks; forms color-coded by category
- [x] 1.0.8: welcome screen opens on the night-patrol scene with the app name over the street; shift notebook notes as color-coded cards by type (court amber, training green, follow-up violet…) with a star and a confirm before delete
- [x] 1.0.7: My Activity as color stat tiles with one-tap +1 counters and readable month names; qualifications with expiry rings (green, amber, red) and a confirm before delete; report sign-off as an officer attestation with "Sign and mark final", a green "Signed and final" seal, and color Copy / Share PDF actions
- [x] 1.0.6: lessons as a study card (deck tag, large question); Updates tab gets the top glow; softer glow with a radial light-bar tint that never leaves an edge
- [x] Premium redesign (1.0.5): "Night watch" (dark) and "Daylight" looks following the phone setting; Home with a drawn night-patrol scene and flashing light bar, a gold-badge duty card with a real shift clock (Start/End shift, reports and lookups this shift, mastery rings), full-color action cards; tools color-coded by family; glossy icons; colored list icons; law pages with a full-color header and section-number watermark, "Ask about this law"; report header with key-detail progress; floating tab bar; amber gradient buttons
- [x] Premium pass 5 (1.0.4): report people and facts as a timeline with how-you-know-it icons, role quick-picks, press-and-hold to remove (with confirm); training scenarios with readable situation text, lettered choices, a verdict on each decision (Good call / Partly right / Rethink that) and a clear outcome
- [x] Premium pass 4 (1.0.3): setup choices as one grouped list with check circles; Assistant suggestions run on tap; statute text laid out like the printed code (indented subsections, highlighted markers) with a text-size control; version history you can tap to read that version; calculators one at a time with a large readout and plain-language input errors
- [x] Premium pass 3: segmented controls for Law Lookup and the report editor; law results as one clean list (title first, citation under it); "Still needed" as a checklist; search ranks crime-defining sections above procedure and fee sections
- [x] Premium pass 2: grouped lists (iOS-Settings style) for Profile, Settings, incident types, forms, scenarios, saved work; filters as one swipeable row; screen intros cut; no hollow zero figures or empty progress bars on a new install; Settings' technical parts under Advanced
- [x] Screen pass round 3: no quality score for an empty draft (was 83), Mark final disabled until the narrative is built and read, clearer diagram road buttons
- [x] Report Writer end-to-end with a realistic incident: fixed lowercased names ("stated hale"), "I observed i arrived", "observed dispatch advised", doubled "I I"; third person converts the officer's own "I"
- [x] Empty states that say what to do next, on every list screen
- [x] Motion: law-plate press, and a success haptic + settle-in confirmation when a report is final or a statement is signed; off with Reduce Motion
- [x] Contrast ≥ 4.5:1 for all text colors on all surfaces in both modes; text follows the phone's size setting (capped at 1.8x); 44-pt chip targets
- [x] Screen-reader pass: every tappable element has a role and label; decorative icon glyphs hidden from VoiceOver/TalkBack
- [x] Layouts at the largest accessibility text size: tool grid drops to one column, buttons and chips wrap instead of clipping (checked in a 1.8x preview; a real-phone check is still worth doing)

## 2. Law coverage
- [x] U.S. Code (Title 18, CSA, UCMJ), Texas, Florida, North Carolina
- [x] Washington: 1,137 sections (Title 9A Criminal Code + 10 patrol chapters), common names checked
- [x] Virginia: 3,061 sections (Titles 18.2, 19.2, 46.2 patrol chapters, 4.1 alcohol and cannabis), common names checked
- [x] Arizona: 1,336 sections (Title 13, Title 28 traffic and DUI, Title 4 alcohol), common names checked
- [x] Minnesota: 1,026 sections (Criminal Code, drugs, weapons, arrest, Domestic Abuse Act, DWI, traffic, licenses, liquor), common names checked
- [x] Wisconsin: 813 sections (Criminal Code, drugs, arrest, licenses, rules of the road incl. OWI, alcohol, restraining orders), common names checked
- [x] Michigan: 1,609 sections (Penal Code, Vehicle Code patrol parts incl. OWI, arrest, controlled substances, MIP, PPO), common names checked
- [x] Missouri: 907 sections (criminal chs. 565–579, protection orders, arrest, licenses, traffic, liquor), version in effect on build date
- [x] Pennsylvania: 1,036 sections (Title 18, Title 75 patrol chapters, PFA, police jurisdiction), common names checked
- [x] Colorado: 1,419 sections (Title 18, Title 42 arts. 2 and 4, Title 16 art. 3, 44-3-901), common names checked
- [x] Ohio: 1,965 sections (Title 29, traffic, licensing, registration, liquor chapters), common names checked
- [ ] After 1.0: more states as app updates. Next candidates: Indiana (needs an API key), Kentucky, Oregon. Georgia and Tennessee are Lexis-only (see KNOWN_LIMITATIONS)
- [x] Per-state "common searches" tuned to each state's statute wording
- [x] Common-name index (e.g. "marijuana possession" -> Fla. Stat. § 893.13), checked against the pack text by a test
- [x] Assistant answers cite built-in sections (offline retrieval from the law pack, verbatim excerpts, tap to open)

## 3. Finish every tool (no demo labels, no dead ends)
- [x] Statements: practice mode by default with an explicit "my agency approved it" switch; signing time recorded; PDF marked PRACTICE until approved
- [x] Training content audit: scenarios and lessons are agency-neutral ("your agency's policy"); military officers get Article 31 alongside Miranda
- [x] Settings / Profile: change agency, jurisdictions or role with current choices prefilled; new state laws load when saved
- [x] Offline banner and graceful errors on every network call (20 s timeout, 60 s for AI; plain-language errors for 401/403/404/429/5xx; "Can't reach the server" banner with Retry above the tab bar)

## 4. Store readiness
- [x] iOS privacy manifest (no tracking, no collected data, required-reason APIs declared)
- [x] Privacy policy (PRIVACY.md + in-app Privacy screen), written from what the code actually sends
- [x] In-app account deletion (App Store rule), and the server now removes memberships and push tokens with the account
- [x] Store submission kit (STORE_LISTING.md): listing text, keywords, Apple privacy label, Play data safety, permissions, review notes
- [ ] **[needs Robert]** Turn on GitHub Pages (repo Settings, Pages, branch `main`, folder `/docs`). The privacy and support pages are built in docs/; the policy URL will be https://robertrichards45.github.io/PatrolAssist-AI/privacy.html
- [x] Crash-safe screens (error boundary with "Try again" and a confirmed "Reset app data")
- [x] Store screenshots generated from the real app: iPhone 6.9" and 6.5", iPad 13", Android phone and 10" tablet, captioned (tools/store-screenshots; copies in App Builds)
- [x] Version 1.0.0 build (13 states + federal law, every tool finished, store screenshots and privacy pages ready)
- [ ] **[needs Robert]** Apple Developer Program ($99/yr) for TestFlight and App Store submission
- [ ] **[needs Robert]** Google Play Console ($25 once)
- [ ] **[needs Robert]** Backend hosting for live law updates, accounts and Department Edition (Railway, about $5–20/month). Until then laws update with each app release
- [ ] Paid plans: deferred. The app is free for now (Robert, Nov 30); the Plan screen is hidden.
- [ ] **[needs Robert]** Indiana: request a free Indiana General Assembly API key (iga.in.gov) so the Indiana Code can be added
- [ ] **[needs Robert]** AI provider key for the Assistant's online mode; RevenueCat for subscriptions

## How the work continues
A scheduled task wakes this chat after each work session with "Continue the roadmap".
Robert can type **stop** at any time to end it, or give new priorities and they go to the top.
