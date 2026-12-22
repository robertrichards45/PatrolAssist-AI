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
| 1.1.0 (1002) | 2026-12-19 | + citation verification, case-law tool, DUI/traffic-stop report types, cleaner tool search results | Uploaded 01:32 (Xcode 26.6) |
| 1.1.0 (1003) | 2026-12-19 | + edit reports by conversation (revisions, undo, confirm before removing), department policy and notes search for the AI | Uploaded 02:57 |
| 1.1.0 (1004) | 2026-12-19 | + 3 Live Calls (welfare check, mental-health crisis, missing child), AI can reword/remove report actions | Uploaded 04:05 |

## Directive status

| § | Requirement | Status | Evidence / notes |
|---|---|---|---|
| 3 | PatrolAssist branding; no MCPD/MCLB/installation references | Implemented, tested | Base orders removed from search and UI; regression test drops MCLB-only cases. Onboarding already asks state(s), agency type, role |
| 4 | Conversational AI: informal language, follow-ups, corrections, multi-requests, actions | Implemented, real-AI tested (partly) | Directive's DUI scenario run live (see Test log). Corrections are applied and the law is re-read. Gaps: verbose follow-ups, "potential" framing slips, "nothing missing" overconfidence |
| 5 | Unified AI with app tools; verified action results; confirmation before consequential actions | Implemented, real-AI tested | One agent (server relay + phone tools): search_law, read_law, show_law, search_case_law, start_report, list_reports, read_report, update_report, undo_report_change, search_policies, search_notes, incident_checklist, add_note, list_qualifications, start_training, open_tool. Tools return confirmed results. Removing report facts needs the officer's yes (enforced in the tool, not just the prompt); real-AI test: the model asked before removing and passed confirmed only after "yes" |
| 6 | Nationwide Law Lookup; incident descriptions → offenses | Partial | Packs: federal, UCMJ, AZ CO FL GA MI MN MO NC OH PA TX VA WA WI (14 states). 36 states + DC + territories not yet integrated. Plain-language: fresh held-out set 17/25 top-3 without AI; AI interpretation added (Law Lookup + agent). Per-result elements/missing-facts only in AI answers |
| 7 | Citation verification, no fabrication | Implemented, tested | Phone checks every statute/case the AI cites against tool results; one automatic retry; unsupported citations removed and flagged (`unverifiedCitations` in mobile/src/core/agentCore.ts). **Todo:** repealed/amended detection exists in law sync; freshness indicator shown in Law Lookup; qualified legal review before commercial launch (owner) |
| 8 | Constitutional and case law | Partial | 19 Supreme Court / UCMJ decisions in the case library (educational summaries, pending legal review). Needs expansion and binding vs persuasive labeling beyond SCOTUS |
| 9 | Conversational report writing | Implemented, real-AI tested | Create from conversation (no invented sources on gpt-6.2-sol); edit an existing draft by conversation (correct/add/remove facts, actions, location, case number, disposition); every assistant change saved as a revision with Undo in Report Writer; final reports locked. Gaps: department report formats; supervisor review flow |
| 10 | Live Calls | Implemented, tested | 11 free-response calls with live events and FTO debrief (rubric-based scoring, not AI): refusal to leave, property damage, shoplifting, escalating traffic stop, medical assist, crash, domestic, search authority, welfare check (emergency-aid entry), mental-health crisis (knife event), missing child (time-pressure event). Still missing: community interaction, supervisor decisions, report-writing drills; AI-driven dynamic calls; randomized circumstances |
| 11 | Department policy integration | Implemented, tested (mocked) | Department Edition: versioned policy library per org, invite codes, roles, data separated by org on the server. The agent's search_policies tool answers from the policies on the phone, labeled "department policy, not law", with number/version/effective date. Not yet real-AI tested (no department set up) |
| 12 | Premium UI | Pre-existing | Not re-assessed this batch |
| 13 | Voice | Partial | Keyboard dictation and read-aloud. True voice conversation not built |
| 14 | Offline | Implemented (pre-existing) | Law packs, reports, notes offline; assistant falls back to on-phone law search with an explicit "no connection" message |
| 15 | Security | Partial | Face ID, TOTP, scrypt, tokens, rate limits, device sign-in rate-limited, keys server-only. No CJIS claim; synthetic data only |
| 16 | AI cost controls | Implemented, tested | Per-user daily limit (free 40/day during testing); one charge per question; failed calls not charged; daily token use per model recorded; estimated $ on the owner dashboard (/admin); daily budget cutoff `PATROLASSIST_AI_DAILY_BUDGET_USD` (default $10) pauses AI with a clear message. Owner portal needs `PATROLASSIST_ADMIN_TOKEN` set on Railway by the owner. Todo: caching, per-department usage |
| 18 | Diagnostics | Not started | |
| 19 | Real-AI conversational test suite | Implemented, running | `mobile/tools-eval/realai-suite.ts` + GitHub Actions "Real-AI suite" (manual run; input `only` filters scenarios). 9 scenarios / 14 turns: directive §4 DUI chain, plain-words resisting (TX), test-drive theft (FL), nonexistent-section trap, Terry frisk (case library), state not loaded, report edit with confirm-before-remove, no policies published, DV with multiple offenses (OH). Report artifact `realai-report.json`. Todo: latency/cost per conversation in the report; more states and Live Calls |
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

**2026-12-19 02:35, real-AI report editing (gpt-6.2-sol, new conversation):** "Add to my DUI report that he refused the breath test at 0125. And the beer wasn't in the console, it was in the passenger's cupholder." → list_reports → read_report → update_report (correct fact by id, add refusal at 01:25, no invented source) → "Saved… You can undo." Then "Take out the line about the beer belonging to the passenger" → it asked for confirmation first; on "yes" it called update_report with the right fact id and confirmed:true. It resent the unchanged location (fixed: unchanged values are ignored).

**2026-12-19 03:35–03:50, Real-AI suite (GitHub Actions, live server, gpt-6.2-sol):** run 1: 11/14. Faults: DUI first turn asked a question without naming DUI or searching; the trap didn't say § 99.99 doesn't exist (it answered with the real jaywalking statutes instead); and one test bug (curly apostrophe). Also found: update_report couldn't edit actions. Fixed instructions and the tool. Run 2: 13/14; the remaining "failure" was a test-pattern bug (the answer correctly said "I couldn't find the Penal Code section you gave"), fixed in the suite. Typical turn 2–9 s; the DV scenario took 12 s with 4 law searches (it found Ohio strangulation § 2903.18 and advised EMS first).

## Open decisions for the owner

1. ~~AI model~~: done, upgraded to gpt-6.2-sol (see Test log). `gpt-6.3-astra` is available at 4× the price if needed.
2. **MCPD site fix:** one line (`psycopg[binary]` in MCPD's requirements.txt). Auto mode blocked the change because the project rules protect MCPD. Needs the owner's explicit approval.
3. **Merging `live-calls` into `main`** when the owner is happy with TestFlight testing.
4. **Owner portal access:** set `PATROLASSIST_ADMIN_TOKEN` (a long random secret) on the Railway `api` service to open https://api-production-1d4f4369.up.railway.app/admin (AI spending, users, law monitors). It's a secret, so the owner sets it.

## State law coverage plan

How a state gets added (same pipeline as the 14 existing packs): an adapter in `backend/app/adapters_states.py` that reads the state's **official** publisher, a pack in the `Law updates` workflow matrix, a monitor entry, and call-type mappings in `mobile/src/core/offenses.json`. Every section carries its source URL, retrieval/effective date and checksum.

Constraints found so far:
- This development workspace can't reach state websites. Adapters must be written against pages fetched on GitHub's machines (add a small "probe source" workflow that prints a page's HTML into the log), then tested there.
- Some states publish their free online code only through a vendor site whose terms forbid reproduction (Georgia's LexisNexis copy is one; that's why Georgia uses the State's own release files via Public.Resource.Org). Check each state's terms before writing an adapter.
- Priority by number of officers: CA, NY, IL, NJ, TN, IN, MA, MD, LA, SC, AL, KY, OR, OK, CT, UT, IA, NV, AR, MS, KS, NM, NE, ID, WV, HI, NH, ME, MT, RI, DE, SD, ND, AK, VT, WY, DC. **To check per state:** official source, format (HTML, XML, bulk download, API), reuse terms. New York's official Open Legislation API needs a free API key the owner would have to request.

## Next batch (priority order)

1. Automate the real-AI conversation suite (GitHub Action calling the live API with a test device account, running the phone tools in Node).
2. Owner feedback from TestFlight builds 1002/1003 on a real phone.
3. Law coverage (see plan above): probe-source workflow, then California and Illinois adapters.
4. Live Calls: missing persons, mental-health crisis, welfare check.

## 2026-12-19 batch 4: professional look + iPhone Duo
- Implemented: design system restyle (theme palette, Glyph, ActionCard, Button, Glow, Home header, DutyCard, LawHero, ToolHero, MiniAction); SPLIT_MIN=840 for list/detail; TestFlight runner moved to `xcode-27` (iOS 27.1 SDK).
- Tested: typecheck, 79 mobile tests, 194 backend tests; web-render screenshots at Duo closed (466x678 pt) and open (626x890 pt) sizes, dark and light.
- Not verified: on a real iPhone Duo; first Xcode 27 CI build.
- Blocked: MCPD psycopg fix (auto mode denied the push to robertrichards45/MCPD; needs owner).
- Build 1005 (1.2.0): built on xcode-27 runner (Xcode 27.3, iOS 27.3 SDK) and uploaded to TestFlight 2026-12-19 ~06:00 ET. Run 50477494118.

## 2026-12-19 batch 5: the assessment's top gaps
- Implemented: check_elements tool + Elements screen (quotes verified against official text, compare two offenses); case law via CourtListener (backend /v1/caselaw/search, court lists for loaded states, 24h cache, fallback to cards); policy manual import (PDF/DOCX/TXT split by headings, preview, batch publish); Department card restyle.
- Tested: 82 mobile tests, 201 backend tests (mocked CourtListener responses; synthetic manual).
- Not verified: CourtListener live (needs owner's free API token in PATROLASSIST_COURTLISTENER_TOKEN on Railway); policy import from a real phone; new real-AI scenarios (elements, compare) pending run.
- Decision for owner/legal review: CourtListener is a nonprofit repository of court opinions, not an official court site; results are labeled with source and link to the full opinion.
- Real-AI suite run (gpt-6.2-sol, live server f83f2c9): 15/16 turns. Elements (TX burglary) and compare (GA trespass vs burglary) both built verified checklists; the one FAIL was a test regex (answer said "intended"), fixed.
- Build 1006 (1.2.0): elements checklist, case law, policy import, expo-document-picker. Built on xcode-27 and uploaded 2026-12-19 ~07:00 ET. Run 50482177916.
- Case law courts for all 50 states + DC + military (backend/app/data/courtlistener_courts.json): state ids from CourtListener's court list (jurisdictions S/SA, no end date), fetched 2026-12-19; federal ids and armfor checked against CourtListener's courts API. Test asserts every mapped id is in the verified list. Server-only change.
- 2026-12-19 evening: CourtListener live-verified on the server (GA query returned GA Supreme Court + Court of Appeals decisions). Law lookup: card fraud call type (14 states, citations checked; CO § 18-5-703 caught as repealed), fleeing plain words, vehicle-burglary alias collision with car theft removed, relevance gate drops unrelated/federal filler after a strong call-type match. Evals: TX 42/45 top-1, multistate 33/41, held-out 15/25 (no regressions).
- 2026-12-19 release-prep batch: Fixed `lawSearch.ts` curated `US-FED|` filtering regression (`lawSearch.test.ts` 3/3 pass; full mobile 82/82 pass, `tsc` clean). Added `AbortController` timeout to device registration in `api.ts`. Built in-app Help Center (`mobile/app/help.tsx`) and Terms & Disclaimers (`mobile/app/terms.tsx`), linked from Profile. Updated `plan.tsx` to remove unapproved/unwired IAP prices; added Apple subscription note to `settings.tsx` account deletion dialog. Added live HTML `/privacy` and `/terms` endpoints in `backend/app/main.py` (`203 passed` in pytest) and updated `PRIVACY.md` and `STORE_LISTING.md` to accurately disclose `DEFAULT_SERVER`, device IDs, OpenAI, and CourtListener.
- 2026-12-19 final verification & commercial prep batch: Ran live Real-AI suite against production (`16/16` turns passed). Added user customization (Dark/Light/System theme in `theme.ts` + `settings.tsx`, AI detail preference, Law Lookup search history in `law.tsx`, military installation jurisdiction distinction card). Added on-device transcribed notes to `scanner.tsx` and CJIS warning to Report Writer (`reports/[id].tsx`). Added StoreKit/RevenueCat prep (`mobile/src/billing.ts`, `COMMERCIAL_PRICING_PROPOSAL.md`, expanded `/v1/billing/revenuecat` lifecycle + `/v1/billing/restore` + `TIER_FEATURES` in `main.py`, tested in `test_security_push_billing.py`). Backend `203 passed`, mobile `82 passed`, `tsc` clean.
- 2026-12-19 enterprise UX & law accuracy batch: Completed enterprise visual overhaul across `theme.ts`, `ui.tsx`, `premium.tsx`, `_layout.tsx` (docked 5-tab bar), `home.tsx`, `onboarding.tsx`, and `assistant.tsx`. Added dashboard tool reordering/hiding, default startup tab (`index.tsx`), text scaling, haptics/reduce-motion toggles, and customization reset in `settings.tsx`. Added pull-to-refresh and one-tap statute bookmarking in `law.tsx`. Fixed `lawSync.ts` to exclude repealed/superseded statutes from plain-language/keyword searches while preserving exact citation lookups. Added `mobile/test/lawRoles.test.ts` covering all 7 officer roles (`87/87` mobile tests pass, `tsc` clean).
- 2026-12-19 final conversational AI & migration batch: Completed `MCPD_MIGRATION_AUDIT.md` (read-only source comparison of `robertrichards45/MCPD`). Added visual depth gradients/accents (`premium.tsx`, `home.tsx` with Search Bar Mic), OpenAI Whisper `/v1/ai/transcribe` + OpenAI `tts-1` `/v1/ai/speak` (`ai.py`, `main.py`), continuous hands-free voice mode, tap-to-interrupt speaking, voice selection (`onyx`, `nova`, `alloy`, `echo`, `sage`), and `AppState` audio recovery (`assistant.tsx`, `settings.tsx`). Expanded `agentCore.ts` and `AGENT_TOOLS` with full functional app control (`bookmark_law`, `list_bookmarks`, `add_qualification`, `calculate`, `update_setting`, `search_documents`, `start_statement`). Verified: backend `204 passed`, mobile `91 passed` (`tsc` clean).

## 2026-12-21/22 batch 6: builds, search feedback, California
- TestFlight fixed without deleting anything: archive unsigned, sign at upload (cloud-managed distribution). Auto mode blocked revoking development certificates; not needed. Build 1016 succeeded.
- Merged 18 commits from other sessions (voice, app control, diagnostics, enterprise UX) with my law lookup filter; all tests pass (104 mobile, 211 backend).
- Law lookup "Not the right law?" -> feedback category search_miss (owner /admin/feedback).
- California pack: ca_codes adapter on the Legislative Counsel bulk zip (leginfo pages block automation via Cloudflare; not bypassed). 8,336 sections; 71 call types mapped and checked against the pack. 262 sections only have 2027-01-01 text in the database: shown with a notice. Rebuild after Jan 1. NOTE: scheduled law updates run main's workflow, which doesn't build ca yet; CA refreshes only via manual runs on live-calls until live-calls is merged to main.
- Probe source workflow and law-staging branch for reviewing single-pack builds.
- Known: scheduled law updates on Dec 17/21 had wi timeouts and mi cancelled (time limit); others published.
- Build 1017 (1.3.0, California + build fix + search feedback) uploaded 2026-12-22 ~05:30 ET.
- 2026-12-22 automation: scheduled workflows on main now check out live-calls (law updates Mon/Thu 08:23 UTC incl. California, time limit 345 min; nightly CI 07:17 UTC; weekly real-AI suite Mon 09:41 UTC; hourly Server health opening/closing a 'Server down' issue). Health check verified. A full published law update was started from live-calls to prove the path. California's Jan 1 amendments clear automatically on the Thu Jan 1 run.
