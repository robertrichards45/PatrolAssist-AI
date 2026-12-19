# PatrolAssist AI — Development Register

The single place any developer or AI session reads first to see what is done, how it was checked, and what's next. Requirements come from the owner's Master Development Directive (Dec 19, 2026). Update this file at the end of every batch.

**Status words** (never inflate them):
- **Implemented:** code exists.
- **Tested:** automated tests pass (mocked AI counts only here).
- **Real-AI tested:** exercised against the live server and OpenAI.
- **Device-verified:** confirmed by the owner on a real phone.
- **Production-ready:** device-verified, legally reviewed where needed, safe for outside users.

## Where things live

| Thing | Location |
|---|---|
| Code | github.com/robertrichards45/PatrolAssist-AI, branch `live-calls` (not yet merged to `main`; `main` only carries the TestFlight workflow) |
| Server | Railway project `patrolassist-ai`, service `api`, https://api-production-1d4f4369.up.railway.app (deploys automatically from `live-calls`), Postgres in the same project |
| AI | OpenAI via `PATROLASSIST_OPENAI_API_KEY` on the Railway `api` service; model `PATROLASSIST_OPENAI_MODEL` (currently `gpt-6.2-sol`, upgraded 2026-12-19 at the owner's request; $2/$10 per 1M tokens, about gpt-4o's price), reasoning effort `PATROLASSIST_OPENAI_REASONING` (default `low`). Both changeable on Railway without an app release. The server calls OpenAI's Responses API (GPT-6 models only allow function tools with reasoning there) |
| TestFlight | App Store Connect app 6848663819, group "PatrolAssist Internal". GitHub Actions > TestFlight > Run workflow (branch `live-calls`). Secrets: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8, APPLE_TEAM_ID |
| Original MCPD | Read-only reference. Never modify (see CLAUDE.md) |

## TestFlight builds

| Build | Date | Contents | Status |
|---|---|---|---|
| 1.1.0 (1001) | 2026-12-19 | Live Calls, plain-language law search, conversational agent, quiet device sign-in | Installed by owner on iPhone Duo (iOS 27.3). Apple warning ITMS-90725: built with iOS 26.5 SDK; Xcode 27 required from April 2027 (workflow now picks the newest Xcode, but GitHub's `macos-26` runner tops out at Xcode 26.6. **Action before April 2027:** switch `runs-on` to the first runner image with Xcode 27, e.g. `macos-27`) |
| 1.1.0 (1002) | 2026-12-19 | + citation verification, case-law tool, DUI/traffic-stop report types, cleaner tool search results | Uploaded 01:32 (Xcode 26.6). Apple processing; then appears in TestFlight for the internal group |

## Directive status

| § | Requirement | Status | Evidence / notes |
|---|---|---|---|
| 3 | PatrolAssist branding; no MCPD/MCLB/installation references | Implemented, tested | Base orders removed from search and UI; regression test drops MCLB-only cases. Onboarding already asks state(s), agency type, role |
| 4 | Conversational AI: informal language, follow-ups, corrections, multi-requests, actions | Implemented, real-AI tested (partly) | Directive's DUI scenario run live (see Test log). Corrections are applied and the law is re-read. Gaps: verbose follow-ups, "potential" framing slips, "nothing missing" overconfidence |
| 5 | Unified AI with app tools; verified action results; confirmation before consequential actions | Implemented, tested | One agent (server relay + phone tools): search_law, read_law, show_law, search_case_law, start_report, incident_checklist, add_note, list_qualifications, start_training, open_tool. Tools return confirmed results. **Todo:** confirmation step before any external/destructive action (none of today's tools send or delete anything) |
| 6 | Nationwide Law Lookup; incident descriptions → offenses | Partial | Packs: federal, UCMJ, AZ CO FL GA MI MN MO NC OH PA TX VA WA WI (14 states). 36 states + DC + territories not yet integrated. Plain-language: fresh held-out set 17/25 top-3 without AI; AI interpretation added (Law Lookup + agent). Per-result elements/missing-facts only in AI answers |
| 7 | Citation verification, no fabrication | Implemented, tested | Phone checks every statute/case the AI cites against tool results; one automatic retry; unsupported citations removed and flagged (`unverifiedCitations` in mobile/src/core/agentCore.ts). **Todo:** repealed/amended detection exists in law sync; freshness indicator shown in Law Lookup; qualified legal review before commercial launch (owner) |
| 8 | Constitutional and case law | Partial | 19 Supreme Court / UCMJ decisions in the case library (educational summaries, pending legal review). Needs expansion and binding vs persuasive labeling beyond SCOTUS |
| 9 | Conversational report writing | Partial | Agent creates report drafts from conversation facts with attribution; returns still-needed items. Gaps: model invented a fact source once; editing an existing report by conversation not built; revision history not built |
| 10 | Live Calls | Implemented, tested | 8 free-response calls with live events and FTO debrief (scoring is rubric-based, not AI). Categories still missing: missing persons, mental-health crisis, welfare check, community, supervisor decisions. AI-driven dynamic calls not built |
| 11 | Department policy integration | Partial (pre-existing) | Department Edition: versioned policy library per org, invite codes, roles. Conversational policy Q&A not wired into the agent yet |
| 12 | Premium UI | Pre-existing | Not re-assessed this batch |
| 13 | Voice | Partial | Keyboard dictation and read-aloud. True voice conversation not built |
| 14 | Offline | Implemented (pre-existing) | Law packs, reports, notes offline; assistant falls back to on-phone law search with an explicit "no connection" message |
| 15 | Security | Partial | Face ID, TOTP, scrypt, tokens, rate limits, device sign-in rate-limited, keys server-only. No CJIS claim; synthetic data only |
| 16 | AI cost controls | Partial | Per-user daily AI limit (free tier 40/day during testing), one charge per question, failed calls not charged. **Todo:** owner spend dashboard, global budget cutoff, caching |
| 18 | Diagnostics | Not started | |
| 19 | Real-AI conversational test suite | Started | tools-eval/realai-tools.ts harness + Test log below. Needs an automated runner (blocked: this workspace can't reach the server directly) |
| 20 | TestFlight | Done for build 1001 | See builds table |

## Test log (actual results)

**2026-12-19, automated:** mobile 73/73, backend 190/190 (including the AI tests CI normally skips, with fake providers). GitHub CI green on `live-calls`.

**2026-12-19, real-AI (live server, gpt-4o, phone's real tools, Georgia profile)**, directive §4 scenario. Tool outputs were shuttled by hand between the browser and the tool harness; in round 2 the long official-text excerpts were shortened while pasting.
1. "Stopped a guy for swerving, smelled alcohol": the AI searched GA for DUI and open container on its own; gave § 40-6-391 and § 40-6-253 as potential offenses with related and missing facts. Citations correct.
2. "Open beer in the center console": updated the open-container facts. Said "missing facts: none" (overconfident).
3. "Actually the beer belonged to the passenger": first run moved the fact to the passenger but didn't check the statute. **After the fix:** it called read_law on § 40-6-253 and correctly concluded only the possessor can be charged ((b)(3)), so the passenger, not the driver. Still repeated the full analysis, said the charge "applies" (should be "potential"), and called nothing missing.
4. "Start my report with everything I told you" (first run): start_report was called and the report created with 3 facts. Faults: picked "suspicious" (no DUI type existed; added since), and **invented a source** ("reported by passenger"). Didn't ask for missing facts. Instructions and the tool result were changed to fix both; not re-run yet.

**Live Law Lookup AI interpretation:** "took a car for a test drive and never came back" (FL) → AI named 4 offenses; phone search then found Fla. Stat. § 812.014 and § 812.155. (Missed without AI.)

**2026-12-19 02:20, model upgrade to gpt-6.2-sol: same scenario re-run (correction and report steps):**
- Correction: called read_law on § 40-6-253 itself, then answered with only what changed. The passenger is the *potential* violator; the driver is deemed to possess only when alone; document how you learned whose beer it was; it also noted the alcohol odor's source is unclear for DUI. ~2–4 s per step. All three gpt-4o faults gone.
- "Start my report": start_report with incident type `dui`, the traffic stop as an action, the beer's ownership marked `unknown` (no invented source), then four follow-up questions (where/when, how you learned whose beer, odor source and driver observations, tests and outcome).
- Law Lookup interpret: "he swallowed a baggie when I walked up" (TX) → tampering with physical evidence + possession; "test drive, never came back" (FL) → grand theft / unauthorized use / theft by fraud. Polish with AI: grammar fixed, no facts added, 0 unsupported tokens.

## Open decisions for the owner

1. ~~AI model~~: done, upgraded to gpt-6.2-sol (see Test log). `gpt-6.3-astra` is available at 4× the price if needed.
2. **MCPD site fix:** one line (`psycopg[binary]` in MCPD's requirements.txt). Auto mode blocked the change because the project rules protect MCPD. Needs the owner's explicit approval.
3. **Merging `live-calls` into `main`** when the owner is happy with TestFlight testing.

## Next batch (priority order)

1. Re-run the §4 scenario on the new build/server; then automate real-AI runs (needs a runner that can reach the server, e.g. a GitHub Action calling the live API with a test device account).
2. Confirmation flow for consequential actions; conversational editing of an existing report (add/correct facts) with revision history.
3. Agent access to the department policy library (with policy vs statute labeling) and saved notes.
4. Law coverage: next states by officer population (CA, NY, IL, NJ, TN, IN, MA…), each from its official publisher with checksums.
5. Owner AI-spend dashboard and global budget cutoff.
6. Live Calls: missing persons, mental-health crisis, welfare check.
