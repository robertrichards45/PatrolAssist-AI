# Known Limitations (v0.3.0)

- **Law content arrives after deployment.** Federal (Titles 18 and 21) and military (UCMJ) monitors are pre-loaded and run as soon as the server is deployed. The first import lands in your review queue. **No state sources are registered yet.** Each state needs its sources added in the owner portal, plus an adapter if its format is new. Until then Law Lookup is empty for that state and says so.
- **AI features need a server** with an Anthropic or OpenAI key. Without one, report writing works fully offline from the officer's facts, and the assistant can still open any tool.
- **Not yet run on a physical iPhone.** Verified: TypeScript, 19 phone-logic tests, iOS bundle (3.3 MB), iOS native project generation. The IPA comes from the GitHub build (`IPHONE_SETUP.md`).
- Law search is keyword plus exact citation. Semantic search is not built.
- Voice input uses the iPhone keyboard's dictation microphone. There is no always-listening mode, by design.
- Statements run in demonstration mode. Real criminal-justice data needs agency authorisation and CJIS review. No CJIS, accreditation or government-approval claims are made.
- Lesson cards and scenario feedback are educational summaries awaiting qualified review. They are not accreditation.
- Remote push only works in App Store/TestFlight builds with an Expo project ID. Sideloaded builds rely on the on-open check.
- In-app purchase (the RevenueCat SDK and App Store products) isn't wired. The server side is ready.
- The scanner doesn't extract text (no OCR).
- The U.S. Code adapter is tested against sample files in the official format. It hasn't been run against the live site from here (outbound access is blocked in this workspace); its first real run happens on your server.

## Built-in law pack (v0.5.1)
- The app ships with 1,698 official U.S. Code sections (Title 18, Title 21 ch. 13, and UCMJ Title 10 §§801–946), release point 119-142, current through Public Law 119-142. Newer amendments arrive through the server's change feed once the backend is deployed; until then the pack is what's on the phone.
- 75 repealed and 5 transferred/renumbered sections are kept and labeled so old citations still resolve.
- State law, Georgia first, is not in the pack yet.
- uscode.house.gov moved its download page from /download/download.shtml to /download.html (Nov 2026). Monitors and the builder now use the new page.
