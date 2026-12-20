# Store submission kit

Everything needed to fill in App Store Connect and the Google Play Console.
Answers are based on what the code actually does (see PRIVACY.md). Update this file when that changes.

## Name, subtitle, category
- **Name:** PatrolAssist AI
- **Subtitle (30 chars):** Law lookup and reports, offline
- **Category:** Reference (primary), Productivity (secondary)
- **Age rating:** 17+ (Apple) / Teen or Mature (Google), because statutes and training scenarios describe violence, drugs and weapons. No user-generated content is shared between users.

## Promotional text (170 chars)
Official state and federal law on your phone, searchable with no signal, plus report writing, statements and training built for patrol.

## Description
PatrolAssist AI is a field partner for law enforcement officers.

LOOK UP THE LAW, EVEN WITH NO SIGNAL
Official statute text is built into the app: the U.S. Code's criminal and drug laws, the UCMJ, and state codes for Arizona, Colorado, Florida, Michigan, Minnesota, Missouri, North Carolina, Ohio, Pennsylvania, Texas, Virginia, Washington and Wisconsin, with more states coming. Search by citation or by the words you use on patrol ("dui", "resisting", "assault on a female") and read the exact text, with its source and date.

WRITE BETTER REPORTS
Enter the facts. PatrolAssist builds a structured narrative from what you wrote, checks it for missing information and unclear wording, and exports a PDF. It never adds facts you didn't enter.

STATEMENTS, DIAGRAMS, SCANS AND FORMS
Take signed statements that lock once signed, sketch crash and scene diagrams, scan documents to PDF, and fill in property, evidence and inventory forms.

TRAINING THAT ADAPTS TO YOU
Scenarios aim at your weakest areas, and lesson cards on key court decisions come back right before you'd forget them.

BUILT FOR EVERY AGENCY
Municipal, sheriff, state and highway patrol, federal, military, DoD civilian, tribal, campus and conservation officers. Wording and incident types follow your agency.

PRIVATE BY DESIGN
Your work stays on your phone. No ads, no tracking, no analytics. Statements are never sent to an AI service.

PatrolAssist is a reference tool. It isn't legal advice and doesn't replace your agency's policies, your supervisor or legal counsel.

## Keywords (Apple, 100 chars)
police,law enforcement,statutes,penal code,report writing,deputy,sheriff,patrol,officer,traffic law

## Support and privacy URLs
- Privacy policy: https://api-production-1d4f4369.up.railway.app/privacy (also in `PRIVACY.md`)
- Terms & disclaimers: https://api-production-1d4f4369.up.railway.app/terms
- Support URL: https://github.com/robertrichards45/PatrolAssist-AI/issues

## App Privacy (Apple "nutrition label")
Because the app connects to the PatrolAssist server (`https://api-production-1d4f4369.up.railway.app`) for optional AI Assistant, AI Law Lookup analysis, Case Law search, and Feedback:
- **Identifiers -> Device ID**: Linked to you (anonymous random device ID for rate limiting), **App Functionality** only, no tracking.
- **User Content -> Other User Content**: AI Assistant prompts, optional AI Law Lookup descriptions, narrative polish requests, and feedback, **App Functionality** only, no tracking.
- **Contact Info -> Email Address** (optional, only if user creates a server account): **App Functionality** only, no tracking.
- No data is used for tracking, advertising, or third-party analytics.

## Google Play data safety
- Does the app collect or share user data? **No** (as shipped, with no server connected)
- Is data encrypted in transit? **Yes** (HTTPS to any server the user connects)
- Can users request data deletion? **Yes**: in-app "Delete all data on this phone", and "Delete my account" for server accounts
- Revisit together with the Apple label if a server is enabled for store users.

## Permissions and why
| Permission | Why |
|---|---|
| Camera | Scanning documents the officer chooses to capture |
| Photos | Picking an existing photo of a document to scan |
| Face ID | Optional app lock |
| Notifications | Law-change, policy and qualification reminders |

## Notes for the App Review team
- No sign-in is required. Every feature works offline on first launch.
- Choose any agency type, a state such as Texas, and a role. Then open "Look up a law" and search "robbery".
- Server features (accounts, department policies, AI) are optional and off unless an agency connects its own server.
- Statements start in practice mode and are marked as practice on the PDF until the officer confirms their agency approved real use.

## Screenshots needed
6.9" iPhone (1320 x 2868), 6.5" iPhone (1284 x 2778), 13" iPad (2064 x 2752), Android phone and 7"/10" tablets.
Suggested set: Home with the law plate; Law Lookup reading a statute; Assistant answering with citations; Report Writer review; Training; unfolded two-pane Law Lookup.
