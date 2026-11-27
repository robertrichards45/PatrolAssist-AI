# Known Limitations (v0.2.0)

- **No law content yet.** The engine that keeps law current is built and tested, but no state's official sources have been registered. Each state needs its sources added in the owner portal, plus an adapter if its format is new. Until then Law Lookup is empty for that state and says so.
- **AI features need a server** with an Anthropic or OpenAI key. Without one, report writing works fully offline from the officer's facts, and the assistant can still open any tool.
- **Not yet run on a physical iPhone.** Verified: TypeScript, 19 phone-logic tests, iOS bundle (3.3 MB), iOS native project generation. The IPA comes from the GitHub build (`IPHONE_SETUP.md`).
- Law search is keyword plus exact citation. Semantic search is not built.
- Voice input uses the iPhone keyboard's dictation microphone. There is no always-listening mode, by design.
- Statements run in demonstration mode. Real criminal-justice data needs agency authorisation and CJIS review. No CJIS, accreditation or government-approval claims are made.
- Lesson cards and scenario feedback are educational summaries awaiting qualified review. They are not accreditation.
- Remote push (APNs), Apple/Google billing, MFA, document scanning and the department policy library are not built.
- The server uses `create_all`. Add Alembic migrations before the first production database.
