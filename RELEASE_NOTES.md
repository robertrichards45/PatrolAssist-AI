# 1.3.0

- **California.** 8,336 sections from the Legislature's own database: the full Penal Code, the Vehicle Code's patrol divisions (licenses, rules of the road, DUI, evading, vehicle theft, hit and run, equipment, insurance), controlled substances, alcohol offenses, juvenile custody and 5150 holds, and domestic violence orders. Everyday searches ("stole a car", "ran from police", "had weed") lead with the right California section. California sections have no official headings, so each shows its chapter's heading. About 260 sections were amended effective January 1, 2027 and the Legislature's file only has the new text; those show it with a notice until that date.
- **Builds fixed.** TestFlight builds stopped on Dec 20 when Apple's certificate limit was reached. Builds now sign at upload with Apple's cloud signing and no longer create a certificate each time.
- **"Not the right law?"** under Law Lookup results sends the search words and results to the developers so the search can learn new wording.
- Law Lookup: credit/debit card fraud for every state, plain words for fleeing, no more car-theft searches landing on vehicle burglary, and unrelated filler trimmed after a clear match.

# 1.2.0

- **Elements checklist.** Ask what an offense requires, what's missing, or the difference between two offenses. The Assistant breaks the statute into its elements, each quoting the official text (checked word for word on the phone; anything that doesn't match is dropped), marks which facts cover each element, and lists the facts still to get. Two offenses show side by side. Also from any law page: "Check elements".
- **Real case law.** Case law searches published opinions from the U.S. Supreme Court, the officer's state appellate courts and federal circuit (CourtListener), with a link to each full opinion, plus the built-in Supreme Court cards. The Assistant can still only cite cases a search returned.
- **Policy manual import.** Supervisors can import a PDF or Word policy manual. It's split into separate policies by heading, in the department's exact words, for review before publishing.

- **Professional look.** One navy base, steel-gray panels, flat icon plates in muted tool colors, amber only for the main action. The cartoon night scene, glossy rainbow tiles and red light-bar glow are gone. Tool headers are one navy style with the tool's color on the edge.
- **iPhone Duo.** Built with Xcode 27 and the iOS 27.1 SDK so the app fills both screens (closed and open) instead of running at a fixed size in the middle. Closed: single column. Open: two-column cards and three-column tools; list-and-detail side by side only on wider screens (open and sideways, or iPad), so the open portrait screen isn't cramped.

# PatrolAssist AI 1.1.0

## Live Calls (new)
- Free-response field training brought over from the earlier training website and rewritten for any agency: type or say what you'd do, and the call reacts. Witnesses leave, drivers reach, consent gets withdrawn.
- 8 calls: refusal to leave, property damage, shoplifting, escalating traffic stop, medical assist, crash, domestic, search authority. Risk, backup, complaint and use-of-force flags, plus an FTO-style after-action review that feeds your training scores.

## Law Lookup understands everyday descriptions
- "Swerving and smelled like beer", "pulled his arm away when I tried to cuff him" and "80 in a 55" now find the right section.
- 8 new call types in every state pack: arson, unlawful restraint, evidence tampering, hindering, escape, bribery, impersonation, theft of service.
- Georgia uses the same plain-language layer as every other state.
- Federal sections no longer outrank your state's law unless the question is federal.

## TestFlight
- New GitHub workflow uploads signed builds to TestFlight without a Mac (see TESTFLIGHT.md).

# PatrolAssist AI 1.0.0

The first complete release: everything an officer needs on shift works on the phone, with or without signal.

## Law built into the app
- Federal: U.S. Code criminal and drug laws, and the UCMJ.
- 13 states: Arizona, Colorado, Florida, Michigan, Minnesota, Missouri, North Carolina, Ohio, Pennsylvania, Texas, Virginia, Washington and Wisconsin. Each comes from the state's own official publisher, with its source and date on every section.
- Search by citation or by the words used on patrol ("dui", "resisting", "retail theft", "OFP violation"); every common name is checked against the official text before release.
- Only the officer's own jurisdictions are loaded, so the app stays fast.

## Tools
- Report Writer: facts to a narrative in the agency's wording, review before marking final, signed PDF.
- Incident Guide, Statements (practice mode until the agency authorizes real use), Crash and scene diagrams, Training and qualifications, Forms, Field notebook, Document scanner, Calculators, Assistant (answers from the laws on the phone when there's no signal).
- Works at the largest text sizes, in dark and daylight modes, and on tablets and foldables.

## Ready for the stores
- Store listing, captioned screenshots for every required size, privacy policy and support pages, Apple privacy manifest.

## Still needs Robert before submission
See ROADMAP.md: Apple Developer and Google Play accounts, turning on GitHub Pages for the privacy URL, hosting for live law updates and accounts, prices, AI key and RevenueCat.
