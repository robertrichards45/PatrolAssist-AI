# Known Limitations (v0.3.0)

- **Law content arrives after deployment.** Federal (Titles 18 and 21) and military (UCMJ) monitors are pre-loaded and run as soon as the server is deployed. The first import lands in your review queue. **No state sources are registered yet.** Each state needs its sources added in the owner portal, plus an adapter if its format is new. Until then Law Lookup is empty for that state and says so.
- **AI features need a server** with an Anthropic or OpenAI key. Without one, report writing works fully offline from the officer's facts, and the assistant can still open any tool.
- **Not yet run on a physical iPhone.** Verified: TypeScript, 19 phone-logic tests, iOS bundle (3.3 MB), iOS native project generation. The IPA comes from the GitHub build (`IPHONE_SETUP.md`).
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
- uscode.house.gov moved its download page from /download/download.shtml to /download.html (Nov 2026). Monitors and the builder now use the new page.

## Texas law pack (v0.6.0)
- 6,148 official Texas sections from the Texas Legislative Council: the full Penal Code and Code of Criminal Procedure, Transportation Code Title 7 (vehicles and traffic), Health & Safety Code chs. 161 and 481–486 (controlled substances, dangerous drugs, inhalants, tobacco), the full Alcoholic Beverage Code, and Family Code chs. 71–88 and 261 (family violence, protective orders, child-abuse reporting). Each code shows the date the Council last updated it.
- The pack loads only for officers whose profile includes Texas.
- Sections Texas prints in two versions (different effective dates) are kept together, each labeled with its "Text of section …" note. Session-law history lines are left out.
- One section, Code of Criminal Procedure art. 38.435, has no heading link in the Council's file and is skipped.

## Georgia
- Included from Public.Resource.Org's republication of the State's own release files (release 86, November 2022): Title 16 (crimes), Title 40 chs. 1, 2, 5, 6, 8, Title 17 chs. 4–7, Title 19 ch. 13 and Title 42 ch. 1, 1,556 sections. Statute text is public domain (Georgia v. Public.Resource.Org, 2020). The State's free LexisNexis copy forbids reproduction, so this is the newest copy the app may carry. Laws passed after November 2022 are missing; every Georgia section shows its release date. The weekly update picks up any newer release automatically.
- Georgia, military and federal searches use the MCPD website's legal lookup engine, ported line for line with its 121 department reference entries (82 Georgia, 19 UCMJ, 16 U.S. Code, 4 MCLB Albany base orders). On all 648 searches from the website's log and test suite, the app returns the same results in the same order. Base orders show only when the profile includes Georgia and Military.

## Phone storage and search
- The offline law library is kept in its own file on the phone, not in AsyncStorage (Android caps a single entry at about 2 MB). Each version is stored once.
- Search uses an index built once per library: about 0.5 s on a laptop for 7,800 sections, likely 1–3 s on a phone the first time, then milliseconds per search.

## Florida and North Carolina law packs (v0.7.0)
- **Florida:** 1,943 sections from the 2026 Florida Statutes (flsenate.gov): Title XLVI (Crimes, chs. 775–896); criminal procedure chs. 900–903, 907, 914, 918, 925, 933, 934, 939; traffic chs. 316, 318, 320, 322, 324; alcohol ch. 562; domestic relations and domestic violence ch. 741. The monitor reads the Senate's edition index, so it moves to the 2027 Statutes when they're published. Only the printed Florida Statutes are official.
- **North Carolina:** 3,170 sections, current through S.L. 2026-40 (ncleg.gov): Chapter 14 Criminal Law, 15A Criminal Procedure Act, 20 Motor Vehicles, 90 Art. 5 Controlled Substances Act, 18B Alcoholic Beverages, 50B Domestic Violence, 19A Animals. 680 repealed/recodified entries are kept and labeled. The ncleg.gov copy is marked "not official"; the printed General Statutes are.
- Session-law history is stripped from the text. Two-version sections ("Effective until …" / "Effective …") are kept together, as with Texas.
- All four packs together are about 25 MB inside the app. Each officer loads only the U.S. Code plus their own states.

## Washington and Virginia law packs (v0.8.3)
- **Washington:** 1,137 sections from the Revised Code of Washington (app.leg.wa.gov): Title 9A Criminal Code, and the patrol chapters 9.41 firearms, 10.31 arrest, 10.99 domestic violence, 7.105 protection orders, 46.61 rules of the road, 46.20 licenses, 46.16A registration, 46.52 collisions, 69.50 controlled substances, 66.44 alcohol.
- **Virginia:** 3,061 sections from the Code of Virginia web services (law.lis.virginia.gov): Title 18.2 Crimes, Title 19.2 Criminal Procedure, Title 46.2 chs. 1, 3, 6, 8, 10 (motor vehicles), Title 4.1 chs. 3 and 11 (alcohol and cannabis). Placeholder sections (Reserved, Not in effect, Defeated at referendum, Expired, Repealed) are kept and marked not in effect. Virginia's web service returns one section per request, so a full rebuild takes about an hour.
- Both packs show the retrieval date because neither publisher gives a "current through" date per download.
- **Arizona:** the adapter and monitors are done; the pack ships in the next release.
- GitHub's Mac build machines are sometimes unavailable ("job was not acquired"); the iPhone build then fails without a code problem and the next push rebuilds it.

## Ohio law pack (v0.8.4)

- **Ohio:** 1,965 sections from codes.ohio.gov (Ohio Legislative Service Commission): all of Title 29 Crimes and Procedure (1,154 sections), plus chapters 4511 traffic laws, 4507 driver licenses, 4510 suspensions, 4503 registration, 4549 motor vehicle crimes and 4301 liquor control. Each section carries its own effective date from the Revised Code page. Authenticated PDFs are on codes.ohio.gov; the app's text is for reference.
- Ohio's adult-use cannabis law (Chapter 3780) is not in the pack yet.

## Arizona law pack (v0.8.5)

- **Arizona:** 1,336 sections from azleg.gov: Title 13 Criminal Code (984 sections, including drug offenses, domestic violence and arrest), Title 28 §§ 28-601 to 28-1599 traffic and DUI (333), and Title 4 §§ 4-241 to 4-251 alcohol unlawful acts and minors (19). Arizona's site gives an update date per section; the release point is the newest of them.

## Colorado law pack (v0.8.6)

- **Colorado:** 1,419 sections from the Office of Legislative Legal Services' 2026 title printouts (olls.info): all of Title 18 Criminal Code, Title 42 article 2 (driver licenses) and article 4 (traffic regulation, DUI) plus the 42-1-102 definitions, Title 16 article 3 (arrest), and 44-3-901 (liquor unlawful acts). Effective dates come from each section's "Source" history. Case annotations are not included.
- OLLS labels these printouts uncertified; the official edition is the printed C.R.S. (hosted online by LexisNexis). OLLS publishes a new set each year, so the source URL changes each year (crs<year>-title-<n>.htm).

## Pennsylvania law pack (v0.8.7)

- **Pennsylvania:** 1,036 sections of the Pennsylvania Consolidated Statutes from palegis.us (Legislative Reference Bureau): all of Title 18 Crimes and Offenses (729), Title 75 Vehicles chapters 1, 15, 31, 33, 35, 37 and 38 including DUI (259), Title 23 chapter 61 Protection From Abuse (31), and Title 42 chapter 89 municipal police jurisdiction (17). Effective dates come from each section's history line ("eff. 60 days" is counted from the enactment date).
- Not included: laws that are not part of the Consolidated Statutes, notably the Controlled Substance, Drug, Device and Cosmetic Act (35 P.S. § 780-101 et seq.) and the Liquor Code (47 P.S.). They are on palegis.us as unconsolidated statutes in a different format.
- One section courts have held unconstitutional (18 Pa.C.S. § 3935) is shown with that status.

## States not yet available

- **Tennessee:** like Georgia, the official Tennessee Code is published online only through LexisNexis, under terms that don't allow copying it into an app.
- **Indiana:** the Indiana Code is free on iga.in.gov, but the site serves it only through an API that needs a key from the Indiana General Assembly. It can be added once a key is issued.

## Missouri law pack (v0.8.8)

- **Missouri:** 907 sections of the Revised Statutes of Missouri from revisor.mo.gov: criminal chapters 565 (offenses against the person), 566, 568, 569, 570, 571, 574, 575, 577 (DWI and public safety) and 579 (controlled substances), chapter 455 (orders of protection), chapter 544 (arrest), and chapters 302 (driver licenses), 304 (traffic) and 311 (liquor control).
- Missouri publishes delayed-effective versions next to the current ones (several 2026 amendments take effect July 1, 2027). The pack keeps the version in effect on the day it was built; the newer versions arrive with a later pack once they take effect.

## Michigan law pack (v0.8.8)

- **Michigan:** 1,609 sections of the Michigan Compiled Laws from legislature.mi.gov: the Penal Code (Act 328 of 1931, 878 sections), the Vehicle Code's definitions, licensing, rules of the road (including OWI, 257.625) and penalties (549), arrest in the Code of Criminal Procedure (57), Public Health Code article 7 controlled substances (118), Liquor Control Code minors and unlawful acts (4), and personal protection orders (3). Each section's effective date comes from its history line.
- Michigan catchlines can run several hundred characters; the app shows the first clauses and ends with "…". The full text is unchanged.
- Not included yet: the Michigan Regulation and Taxation of Marihuana Act (Initiated Law 1 of 2018).

## Wisconsin law pack (v0.8.9)

- **Wisconsin:** 813 sections of the Wisconsin Statutes from docs.legis.wisconsin.gov: the Criminal Code (chapters 939–948), controlled substances (961), arrest and search (968), driver licenses (343), rules of the road including OWI (346), alcohol beverages (125) and restraining orders (813).
- The 2025 recodification (2025 Wis. Act 24) moved the battery offenses, for example battery is now s. 940.60 instead of s. 940.19. The app uses the current numbers.
- Court annotations are not included, and Wisconsin's pages don't give a per-section effective date, so Wisconsin sections show the date the text was retrieved.

## Minnesota law pack (v0.9.0)

- **Minnesota:** 1,026 sections of the 2026 Minnesota Statutes from revisor.mn.gov: the Criminal Code (609), controlled substances (152), weapons (624), arrest (629), the Domestic Abuse Act (518B), DWI (169A), traffic regulations (169), driver licenses (171) and liquor (340A). The site gives the edition year rather than per-section effective dates.

## Apple Pencil
- Pencil pressure and palm rejection use the touch force iOS reports (above zero for Apple Pencil, zero for a finger or palm on iPad). On older iPhones with 3D Touch a finger also reports force, so palm rejection never ignores a finger there.
- Pencil hover, barrel roll and squeeze aren't used.

## Law search and automatic law updates (v1.0.16)
- **Search by call type.** 56 call types (DUI, hit and run, domestic, car break-in, ...) with about 1,000 everyday phrasings map to the governing sections in each of the 13 states with built-in law. On the test set (2,286 alias queries plus 1,772 phrasings written separately) the right statute comes up first 95-100% of the time; it was 38% before. `mobile/test/offenses.test.ts` fails the build if that drops.
- Call types are curated per state in `mobile/data/offense-maps/`. Some sections officers need are not in the packs yet because their chapters aren't downloaded (listed in `GAPS.txt`), e.g. Missouri insurance (303.025) and animal cruelty (ch. 578), Wisconsin seat belt (347.48), Minnesota cannabis (ch. 342). For those, search falls back to the statute's own wording.
- **Automatic updates.** `.github/workflows/law-update.yml` re-downloads every pack from the official publishers on Mondays and Thursdays, numbers changed sections, and publishes them to the `law-data` branch. Phones check every 12 hours when online and install newer packs in the background; amended sections appear on Law Lookup's Changes tab with the earlier version kept. A pack whose download comes back short (under 90% of the previous sections, or more than 5% missing) is not published, and phones keep the previous one.
- A section missing from a download is kept as it was (missing usually means a parsing hiccup, not a repeal); repeals arrive through the publisher's own "Repealed" text. A section whose title changes is held at its previous version for review, since a new title usually means the page was misread. Spacing-only differences are not counted as changes. Both are listed in the run summary.
- If an official site blocks GitHub's servers, that pack stays at its last published date; the run summary shows which pack failed.
