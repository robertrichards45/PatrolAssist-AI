# PatrolAssist AI — Master Development Directive V2.0

> Source: owner's V2.0 directive, preserved verbatim below. This is the product specification; CLAUDE.md holds the working rules.

PATROLASSIST AI
MASTER DEVELOPMENT DIRECTIVE V2.0
Nationwide Adaptive Law Enforcement Intelligence Platform
Working product name: PatrolAssist AI

Slogan: Your Partner on Every Shift.

Original source repository:
https://github.com/robertrichards45/MCPD

New independent repository:
https://github.com/robertrichards45/PatrolAssist-AI

1. EXECUTIVE MISSION
Create a commercially viable, production-quality, nationwide law enforcement mobile application by selectively adapting and substantially improving the existing MCPD Assistance platform.

The application must support civilian, military, federal, state, county, municipal, tribal, campus, and other law enforcement organizations throughout the United States.

This application must not be limited to Georgia law, Marine Corps Police Department procedures, or any individual agency.

The objective is to create an intelligent, continuously evolving law enforcement companion that remains relevant as laws, court decisions, policing standards, technology, documentation requirements, training requirements, and professional practices change.

The application must combine:

Nationwide legal research.

Artificial intelligence.

Professional report writing.

Documentation quality assurance.

Interactive training.

Professional development.

Officer productivity.

Jurisdiction-specific references.

Continuous content monitoring.

Automated update discovery.

Verified knowledge management.

Personalized professional assistance.

The application must remain useful throughout an officer's entire career.

Do not build a static reference application.

Build an adaptive law enforcement platform with a sustainable mechanism for continuously researching, verifying, updating, and improving its content.

2. ABSOLUTE PROTECTION OF THE ORIGINAL MCPD BUILD
This is the highest-priority development restriction.

The original MCPD Assistance website must remain operational, independent, and unchanged.

Treat the original MCPD repository as a READ-ONLY development reference.

DO NOT:

Modify the original repository.

Commit changes to the original repository.

Push changes to the original repository.

Delete original files.

Rename original files.

Modify original environment variables.

Change original hosting.

Change original domains.

Change original databases.

Modify existing Railway deployments.

Modify current authentication.

Change current API credentials.

Trigger original deployment workflows.

Modify existing MCPD functionality.

Connect the new application to the original production database.

Transfer existing officer information.

Transfer existing operational records.

Transfer internal government information.

Replace or overwrite the original website.

Before beginning development:

Identify the original repository's default branch.

Record its current commit SHA.

Record relevant repository metadata.

Establish read-only access.

Create an independent local development directory.

Create an independent private GitHub repository.

Verify that Git remotes point exclusively to the new repository for write operations.

New local directory:

PatrolAssist-AI

New private GitHub repository:

robertrichards45/PatrolAssist-AI

If the new repository already exists, audit it before proceeding.

Do not indiscriminately fork or duplicate the entire original repository.

Selectively migrate authorized reusable source code into a clean project with independent Git history.

Exclude:

Credentials.

Cookie files.

Session files.

Database files.

Sensitive logs.

Personnel records.

Internal operational records.

Restricted government documents.

Government-specific infrastructure configurations.

Existing production assets containing sensitive information.

Verify commercialization and intellectual property rights before reusing material associated with government employment. Independently implement replacements when authorization is unclear.

Create automated safeguards that prevent accidental connections to or modifications of the original MCPD environment.

Document these safeguards in:

ORIGINAL_MCPD_PROTECTION.md

3. ORIGINAL REPOSITORY AUDIT
Perform a comprehensive read-only assessment of the existing MCPD repository.

Inspect all relevant:

Backend routes.

Database models.

AI integrations.

Legal search engines.

Mobile workflows.

JavaScript modules.

Report generation tools.

Report inspection tools.

Training simulators.

Forms engines.

Authentication services.

Qualification trackers.

Accident diagram tools.

Documentation.

Automated tests.

Pay particular attention to:

app/routes/mobile.py

app/routes/legal.py

app/routes/assistant.py

app/routes/assistant_operations.py

app/routes/sentinel.py

app/routes/reports.py

app/routes/bodycam.py

app/routes/forms.py

app/routes/reference.py

app/routes/fto_program.py

app/routes/qual_tracker.py

app/routes/scenario_lab.py

app/routes/scenario_lab_live.py

app/routes/scenario_instructor.py

app/services/legal_lookup.py

app/services/legal_ingestion.py

app/services/ai_client.py

app/services/call_type_rules.py

app/services/call_type_rules_v2.py

app/services/mobile_incident_documents.py

app/services/forms_pdf_renderer.py

app/static/js/narrative_5w_tool.js

app/static/js/accident_reconstruction.js

app/static/js/voice_assistant.js

app/templates/mobile_home.html

Determine which functionality is:

Fully implemented.

Partially implemented.

Experimental.

Dependent on MCPD infrastructure.

Reusable without modification.

Reusable with modification.

Better independently rewritten.

Unsuitable for commercial distribution.

Do not assume functionality works merely because its source files exist.

Create:

MIGRATION_MATRIX.md

FEATURE_MATRIX.md

ARCHITECTURE_ASSESSMENT.md

4. TECHNOLOGY ARCHITECTURE
Mobile application
Use:

React Native.

Expo.

TypeScript.

Expo Router.

Native iOS compatibility.

Native Android compatibility.

Tablet support.

Responsive and accessible layouts.

Dark and light themes.

Secure native storage.

Do not simply wrap the original website in a WebView.

Build a genuine mobile application.

Backend
Use an appropriate modern Python backend, preferably FastAPI or a modular Flask REST API.

Include:

PostgreSQL.

SQLAlchemy.

Database migrations.

Versioned APIs.

Structured request validation.

Secure authentication.

Background workers.

Scheduled processing.

Search indexing.

Document processing.

Object storage.

Automated API documentation.

Continuous intelligence infrastructure
Implement separate services for:

Source monitoring.

Legal ingestion.

Regulatory monitoring.

Judicial decision monitoring.

Professional standards monitoring.

Content verification.

Change detection.

Dependency analysis.

Notification processing.

Knowledge indexing.

Content version management.

Software maintenance monitoring.

Use a durable background job queue with retry handling and failure recovery.

Prefer open-source and cost-efficient components where financially appropriate.

Hosting
Create independent infrastructure suitable for Railway.

Separate:

Development.

Staging.

Production.

Background monitoring workers.

Database.

Document storage.

Never modify the original MCPD hosting environment.

Do not incur new paid infrastructure costs without owner approval.

5. NATIONWIDE JURISDICTION COVERAGE
The application must support every state in the United States.

Required states:

Alabama, Alaska, Arizona, Arkansas, California, Colorado, Connecticut, Delaware, Florida, Georgia, Hawaii, Idaho, Illinois, Indiana, Iowa, Kansas, Kentucky, Louisiana, Maine, Maryland, Massachusetts, Michigan, Minnesota, Mississippi, Missouri, Montana, Nebraska, Nevada, New Hampshire, New Jersey, New Mexico, New York, North Carolina, North Dakota, Ohio, Oklahoma, Oregon, Pennsylvania, Rhode Island, South Carolina, South Dakota, Tennessee, Texas, Utah, Vermont, Virginia, Washington, West Virginia, Wisconsin, and Wyoming.

Additional jurisdiction coverage:

Washington, D.C.

Puerto Rico.

Guam.

United States Virgin Islands.

American Samoa.

Northern Mariana Islands.

Federal jurisdiction.

Military jurisdiction.

Applicable overseas military jurisdiction.

Tribal jurisdictions where authoritative sources and permissions are available.

Municipal ordinances where available and verified.

County ordinances where available and verified.

Do not hardcode Georgia as the primary legal jurisdiction.

Use a jurisdiction-independent architecture.

Every jurisdiction must have its own source registry, content verification requirements, coverage assessment, and update schedule.

The long-term legal database must support the complete publicly available statutory codes of all 50 states, not exclusively criminal and traffic laws.

Prioritize enforcement-relevant content during initial development, while progressively expanding comprehensive coverage.

Do not represent incomplete jurisdictions as complete.

6. NATIONWIDE LEGAL INTELLIGENCE ENGINE
Substantially expand the existing MCPD legal lookup engine.

Support:

State statutory codes.

Criminal statutes.

Traffic statutes.

Civil statutes relevant to law enforcement.

State constitutions.

Administrative regulations.

Juvenile law.

Domestic violence law.

Property law.

Evidence-related statutes.

Search and seizure references.

Arrest and detention legal references.

Constitutional law.

Federal statutes.

Federal regulations.

United States Code.

Applicable UCMJ provisions.

Manual for Courts-Martial.

Military justice regulations.

Published judicial decisions.

Local ordinances.

Approved agency policies.

Create normalized legal records containing:

Unique identifier.

Jurisdiction.

Citation.

Title.

Chapter.

Section.

Official statutory text.

Definitions.

Plain-language explanation.

Elements of offenses where applicable.

Related statutes.

Applicable court decisions.

Jurisdiction limitations.

Effective date.

Enactment date.

Repeal date.

Amendment history.

Source authority.

Official source URL.

Last successful verification date.

Last source retrieval date.

Content checksum.

Version history.

Verification status.

Historical applicability.

Pending changes.

Allow searches by:

Natural language.

Citation.

Keywords.

Voice.

Jurisdiction.

Effective date.

Subject matter.

Legal category.

Official source.

Related references.

Implement a hybrid search system combining:

Exact citation matching.

Full-text search.

Semantic search.

Metadata filtering.

Jurisdiction filtering.

Verified source prioritization.

The system must distinguish relevant legal references from actual legal determinations.

Never allow AI to fabricate a law, criminal charge, legal citation, judicial decision, or enforcement authority.

7. AUTHORITATIVE SOURCE REGISTRY
Create a centralized registry of approved information sources.

The following are initial candidates. Verify their current official URLs, access methods, terms, completeness, licensing, and technical reliability before integration.

Federal legal sources
GovInfo: https://www.govinfo.gov/

GovInfo Developer Hub: https://www.govinfo.gov/developers

Congress.gov: https://www.congress.gov/

United States Code: https://uscode.house.gov/

Federal Register: https://www.federalregister.gov/

Electronic Code of Federal Regulations: https://www.ecfr.gov/

United States Supreme Court: https://www.supremecourt.gov/

United States Courts: https://www.uscourts.gov/

Department of Justice: https://www.justice.gov/

State legal sources
For every state, identify and register:

Official state legislative website.

Official statutory code publication.

Session laws.

Legislative bill tracking.

Governor's official publications.

State administrative register.

State administrative code.

State supreme court.

State appellate courts.

Attorney general publications.

State law enforcement standards authority.

State police training authority.

Official public safety agency.

Include separate sources for territories and other supported jurisdictions.

Military legal sources
Monitor applicable public and authorized resources from:

Department of Defense.

Joint Service Committee on Military Justice.

United States Court of Appeals for the Armed Forces.

Military appellate courts.

Military department publications.

Official UCMJ publications.

Manual for Courts-Martial publications.

Public DoD directives and instructions.

Official military law enforcement references.

Professional policing sources
Evaluate:

FBI.

FBI Criminal Justice Information Services.

Department of Justice.

Office of Community Oriented Policing Services.

Bureau of Justice Assistance.

National Institute of Justice.

National Highway Traffic Safety Administration.

State POST authorities and equivalents.

International Association of Chiefs of Police.

Commission on Accreditation for Law Enforcement Agencies.

Other authoritative professional organizations.

Respect licensing and redistribution restrictions.

Do not scrape restricted websites, bypass authentication, circumvent access controls, or redistribute proprietary materials without permission.

Source reliability hierarchy
Prioritize:

Official controlling legal authority.

Official government publications.

Official regulatory and certification authorities.

Authorized agency publications.

Recognized professional standards.

Credible secondary explanatory resources.

AI-generated text must never be treated as primary authority.

News reporting may identify developments for research but must not establish legal or policy conclusions by itself.

8. CONTINUOUS INTELLIGENCE AND UPDATE ENGINE
Create a permanent background service called:

PatrolAssist Continuous Intelligence Engine

This engine is central to the application's competitive advantage.

Its function is to monitor authoritative sources, detect changes, assess their potential effects, and maintain updated application knowledge.

The system must operate independently of whether an officer currently has the application open.

Monitor for:

Newly enacted state laws.

Changes to existing statutes.

Repealed laws.

Changes in effective dates.

Federal legislation.

Federal regulatory changes.

Supreme Court decisions.

Federal appellate decisions.

State supreme court decisions.

State appellate decisions.

Military justice changes.

Attorney general opinions.

Law enforcement certification changes.

Professional training requirements.

Published law enforcement standards.

Updated government forms.

Changes to documentation requirements.

Publicly released professional safety advisories.

Updated privacy requirements.

Updated information security requirements.

Changes to official reference materials.

Use:

Official APIs.

Webhooks where supported.

RSS feeds.

Bulk data downloads.

XML feeds.

JSON feeds.

Official sitemaps.

Permitted website monitoring.

Document checksum comparison.

Metadata comparison.

Scheduled retrieval.

Version comparison.

Controlled AI-assisted document analysis.

Never rely solely on an AI model's existing training knowledge for current information.

The legal and professional knowledge base must be retrieved from verified, versioned sources.

9. AUTOMATIC UPDATE SCHEDULE
Implement configurable monitoring schedules.

Recommended starting configuration:

Critical official alerts: event-driven where available, otherwise check hourly where permitted.

Court decisions: every four hours.

Federal legislative developments: every six hours.

State legislative developments: every six hours.

State and federal statutory publications: daily.

Regulatory publications: daily.

Certification requirements: weekly.

Policing standards: weekly.

Public forms: weekly.

Training reference materials: weekly.

Broken source links: weekly.

Comprehensive source integrity audit: monthly.

Knowledge base revalidation: monthly.

Software dependencies: weekly.

Security vulnerability monitoring: daily or event-driven.

Respect source rate limits, publication schedules, access restrictions, and infrastructure budgets.

Allow different schedules for different jurisdictions.

Record:

Last attempted check.

Last successful check.

Latest known version.

New content detection.

Pending verification.

Failed sources.

Error details.

Next scheduled check.

Use retries with exponential backoff.

Notify administrators when critical sources fail repeatedly.

Never silently substitute outdated or unverified content.

10. INTELLIGENT CHANGE DETECTION
When new information is detected:

Retrieve the official publication.

Authenticate or otherwise verify its source.

Identify the affected jurisdiction.

Identify the publication type.

Compare it against the existing version.

Detect substantive changes.

Distinguish editorial changes from substantive changes.

Identify enactment and effective dates.

Identify potentially affected subjects.

Determine whether related application content may require revision.

Generate a proposed change summary.

Attach official citations.

Assign a review status.

Update authoritative source records where automated validation permits.

Submit interpretive changes for appropriate review.

Publish verified updates.

Notify relevant users.

Retain previous versions.

Record the entire process in an audit log.

Distinguish:

Introduced legislation.

Pending legislation.

Passed legislation.

Enacted legislation.

Future-effective laws.

Currently effective laws.

Temporarily suspended laws.

Laws subject to injunctions.

Repealed laws.

Superseded regulations.

Never display a proposed bill as current law.

Do not assume the latest published version was applicable on an earlier incident date.

Support date-specific historical legal research.

11. APPLICATION-WIDE INTELLIGENT UPDATE PROPAGATION
Legal and professional updates must not be isolated to the Law Lookup module.

Create a dependency system connecting source records to every affected application feature.

Each content item should maintain references to its underlying authoritative sources.

Affected content may include:

Report templates.

Report inspection criteria.

Legal explanations.

Training scenarios.

Training rubrics.

Incident documentation guides.

Forms recommendations.

Qualification requirements.

AI Assistant knowledge.

Professional standards references.

Agency policy references.

Offline legal reference packs.

User notifications.

When an authoritative source changes, automatically identify dependent content.

Mark affected content as:

Current.

Update available.

Under review.

Future-effective change.

Stale.

Superseded.

Temporarily unavailable.

Archived.

Example:

If a state amends a statute, identify training scenarios, legal summaries, checklists, and templates that reference the amended statute.

Generate proposed revisions and submit them through the appropriate verification process.

Do not automatically rewrite historical reports or completed training records.

Preserve the exact versions used when those records were created.

If an update affects an unfinished document, notify the user and offer an appropriate updated template.

Never silently modify user-created content.

12. KNOWLEDGE REVIEW AND PUBLICATION GOVERNANCE
Build a risk-based verification workflow.

Low-risk updates
Examples:

Broken links.

Formatting corrections.

Verified publication metadata.

Updated official document URLs.

Allow controlled automated publication after validation.

Authoritative source updates
Examples:

Official statutory text.

Public regulations.

Published official forms.

Allow automated ingestion and publication of source text when provenance and integrity checks pass.

Interpretive or high-impact updates
Examples:

AI legal explanations.

Interpretation of court decisions.

Changes to law enforcement procedures.

Changes to training assessments.

Changes involving constitutional rights.

Changes to documentation requirements.

Changes affecting professional certification.

Require qualified human review before presenting these as validated professional guidance.

When legal review is incomplete, the system may publish the official source with a clear notice that interpretation is pending.

Provide:

Reviewer assignments.

Change comparisons.

Supporting sources.

Approval controls.

Rejection controls.

Publication scheduling.

Rollback.

Review history.

Content expiration.

Emergency withdrawal.

Correction notices.

AI must propose changes, not independently establish legal authority or agency policy.

13. LAW ENFORCEMENT UPDATE CENTER
Create a dedicated application area called:

Law Enforcement Intelligence Center

Display personalized professional updates based on the officer's selected jurisdictions and preferences.

Categories:

My State.

Federal Law.

Military Law.

Court Decisions.

Training Requirements.

Certifications.

Professional Standards.

Forms Updates.

Agency Policy Updates.

Security and Privacy.

Nationwide Developments.

Each update card should provide:

Headline.

Jurisdiction.

Update category.

Publication date.

Effective date.

Short explanation.

Official source.

Verification status.

Potentially affected application modules.

Previous and current versions when available.

Provide filters for:

State.

Agency type.

Professional role.

Subject matter.

Effective date.

Update category.

Saved interests.

Allow users to bookmark updates and mark them as reviewed.

Generate optional daily, weekly, and monthly professional briefings.

No sensational or speculative news presentation.

Clearly distinguish verified legal information from general professional news.

14. PERSONALIZED UPDATE NOTIFICATIONS
Implement native push notifications and in-app notifications.

Allow officers to subscribe to:

Their primary state.

Additional states.

Federal law.

Military law.

Court decisions.

Certification requirements.

Training updates.

Professional standards.

Official forms.

Approved agency policies.

Application feature changes.

Notification categories:

Critical verified update.

New law.

Upcoming effective date.

Legal amendment.

Court decision.

Training requirement change.

Certification expiration.

Form replacement.

Professional standards update.

Application maintenance.

Allow users to configure notification frequency.

Support:

Immediate alerts.

Daily digest.

Weekly digest.

Monthly digest.

Quiet hours.

Category preferences.

Jurisdiction preferences.

Prevent duplicate alerts and unnecessary notification spam.

Do not claim immediate detection when the source only supports periodic monitoring.

15. PERSONALIZED OFFICER ONBOARDING
Collect only necessary profile information.

Allow configuration of:

State.

Additional jurisdictions.

Agency type.

Professional role.

Rank.

Specialization.

Training interests.

Preferred report format.

Notification preferences.

Supported agency types:

Municipal police.

Sheriff's department.

State police.

Highway patrol.

Federal law enforcement.

Military police.

DoD civilian police.

Tribal law enforcement.

Campus police.

Conservation law enforcement.

Other authorized law enforcement.

Supported roles:

Recruit.

Officer.

Deputy.

Investigator.

Detective.

Corporal.

Sergeant.

Lieutenant.

Captain.

Field training officer.

Instructor.

Command staff.

Use selected settings to personalize legal references, training, reports, forms, and notifications.

Allow multiple jurisdiction profiles.

For example, an officer may use Georgia civilian law references and applicable federal or military references within the same application.

Do not determine actual enforcement authority solely from user settings or geographic location.

16. AI REPORT WRITER
Adapt and improve the original Narrative Creator.

Support:

Incident reports.

Supplemental reports.

Administrative reports.

Traffic accident narratives.

Property reports.

Found property reports.

Lost property reports.

Witness statement summaries.

Supervisor summaries.

Training reports.

Shift summaries.

Professional memorandums.

Input options:

Manual text.

Rough notes.

Bullet points.

Voice dictation.

Structured 5W input.

Existing draft narratives.

Approved, non-sensitive documents.

Features:

Grammar correction.

Spelling correction.

Chronological organization.

Professional formatting.

Custom agency templates.

First-person narratives.

Third-person narratives.

Timeline creation.

Contradiction detection.

Missing-information identification.

Before-and-after comparisons.

Version history.

PDF export.

Word export.

Clipboard export.

Approved secure sharing.

Integrate verified and current documentation guidance.

Report templates must be versioned and connected to relevant approved sources.

Never invent:

Facts.

Evidence.

Witnesses.

Statements.

Dates.

Times.

Locations.

Observations.

Legal justifications.

Probable cause.

Never insert information to make an officer's actions appear justified.

Preserve source notes and factual attribution.

Require user review and confirmation before final export.

17. AI REPORT QUALITY INSPECTOR
Adapt the existing Sentinel Report Inspector.

Check documentation for:

Missing dates.

Missing times.

Missing locations.

Incomplete timelines.

Undefined abbreviations.

Inconsistent terminology.

Contradictory statements.

Unclear attribution.

Unsupported factual assertions.

Missing dispositions.

Grammar.

Spelling.

Documentation completeness.

Provide a transparent quality assessment based on:

Completeness.

Clarity.

Chronology.

Consistency.

Professional presentation.

Documentation integrity.

Explain each deduction and recommended correction.

Allow individual acceptance or rejection of edits.

Update inspection criteria when verified documentation requirements change.

Do not score legal sufficiency, probable cause, individual dangerousness, employment suitability, or disciplinary responsibility.

Do not represent a report score as official legal or agency approval.

18. 5W BUILDER AND TIMELINE GENERATOR
Adapt the existing 5W Builder.

Guide users through:

Who.

What.

When.

Where.

Why, if known.

How.

Identify missing information without requiring users to speculate.

Support voice dictation.

Build chronological timelines.

Distinguish:

Direct observations.

Statements from others.

Documented facts.

Estimates.

Unknown information.

Transfer confirmed information into the Report Writer.

Preserve attribution and uncertainty throughout the process.

19. INTELLIGENT AI ASSISTANT
Develop a voice-enabled conversational assistant specifically designed for law enforcement productivity and professional references.

Capabilities:

Text conversation.

Voice conversation.

Speech-to-text.

Text-to-speech.

Multi-turn context.

Current legal reference research.

Approved policy searches.

Documentation assistance.

Report writing.

Professional terminology explanations.

Training assistance.

Certification tracking.

Application navigation.

Professional updates.

Personal productivity.

Use retrieval-augmented generation with verified knowledge sources.

When answering questions about current law or professional standards, retrieve the latest available applicable verified information.

Answers must include where relevant:

Official citation.

Jurisdiction.

Effective date.

Source link.

Last verification date.

Relevant limitations.

Any pending interpretation.

Allow the assistant to navigate to appropriate tools.

Support provider-independent AI integration.

Potential providers:

OpenAI.

Anthropic.

Google Gemini.

Future authorized enterprise AI services.

Approved local models where practical.

Never expose credentials in the mobile application.

Do not use unrestricted AI access to modify production code, legal interpretation, official reporting records, or agency policy.

The AI assistant must not:

Make autonomous enforcement decisions.

Provide individualized criminal-risk assessments.

Identify people through facial recognition.

Generate fabricated evidence.

Manufacture legal justification.

Replace dispatch.

Replace agency supervision.

Replace legal counsel.

Require explicit microphone activation.

Do not continuously record users or their surroundings.

20. INCIDENT DOCUMENTATION NAVIGATOR
Adapt the current Paperwork Navigator and mobile incident workflow.

Provide structured documentation assistance for:

Traffic accidents.

Property damage.

Lost property.

Found property.

Theft documentation.

Domestic incident documentation.

Assault documentation.

Welfare checks.

Administrative incidents.

Vehicle impound documentation.

Public assistance.

Supplemental reporting.

Allow users to:

Select an incident category.

Identify the applicable jurisdiction.

Record confirmed information.

Review suggested documentation.

Identify missing information.

Build a draft report.

Prepare an exportable packet.

Use configurable jurisdiction-specific documentation rules.

Distinguish generic recommendations from actual agency requirements.

Agency-specific mandatory paperwork must come from an authorized agency source.

Automatically identify potentially outdated checklists when their underlying references change.

21. FORMS LIBRARY
Develop a nationwide configurable forms architecture.

Support:

Generic professional forms.

Official publicly distributable state forms.

Official publicly distributable federal forms.

Authorized military forms.

User-created templates.

Authorized agency-specific forms.

Features:

Fillable PDFs.

Form preview.

Form search.

Form categories.

Favorite forms.

Version history.

Draft saving.

Signature fields.

PDF generation.

Document exports.

Approved secure sharing.

Track each form's:

Form number.

Issuing organization.

Publication date.

Revision date.

Effective date.

Official source.

Version.

Verification status.

Automatically monitor official forms sources.

When a revised form is published:

Verify the source.

Compare the new and previous versions.

Identify changed fields.

Update the form catalog.

Validate fillable field mappings.

Preserve previous versions.

Notify affected users.

Prevent accidental use of withdrawn forms where appropriate.

Do not silently alter existing completed forms.

Do not distribute restricted materials without authorization.

22. ACCIDENT DIAGRAM AND DOCUMENTATION TOOLS
Adapt suitable existing accident diagram functionality.

Build a native touchscreen diagram editor.

Include:

Vehicles.

Roads.

Intersections.

Lanes.

Traffic signs.

Traffic signals.

Road markings.

Buildings.

Directional arrows.

Compass.

Text annotations.

Measurement labels.

Configurable scale.

Undo.

Redo.

Zoom.

Pan.

PDF export.

Image export.

Distinguish measurements from estimates.

Monitor relevant official accident documentation standards and public reporting form changes.

Update templates through the verification process.

Do not represent diagrams as certified engineering reconstructions.

Advanced reconstruction calculations require independent validation before production release.

23. DIGITAL STATEMENTS
Develop an optional electronic statement workflow.

Include:

Written statements.

Dictated statements.

Transcription.

Statement review.

Date and time recording.

Signature capture.

Version history.

Amendment history.

Document export.

Preserve original wording.

Distinguish summaries from verbatim statements.

Do not automatically send real witness information to third-party AI providers.

Require consent, agency authorization, and appropriate safeguards before enabling real statement collection.

Provide synthetic demonstration mode until those requirements are satisfied.

24. DYNAMIC FIELD TRAINING SIMULATOR
Adapt and significantly expand the existing MCPD FTO Simulator.

Create an evolving professional training platform.

Training categories:

Constitutional principles.

State legal knowledge.

Federal legal knowledge.

Military legal references.

Professional ethics.

Report writing.

Documentation quality.

Professional communication.

De-escalation.

Community interactions.

Traffic documentation.

Administrative procedures.

Supervisor responsibilities.

Professional judgment.

Features:

Interactive fictional scenarios.

AI-generated fictional characters.

Branching conversations.

Scenario randomization.

Multiple difficulty levels.

Training objectives.

Documentation exercises.

Knowledge assessments.

Instructor feedback.

After-action reviews.

Progress tracking.

Training history.

Create distinct learning modes for:

Recruits.

Experienced officers.

Field training officers.

Supervisors.

Instructors.

Connect each training scenario to its supporting legal and professional sources.

When a law or professional standard changes, identify affected scenarios and assessment rubrics.

Generate proposed updates.

Require appropriate verification before publishing revised training content.

Allow the system to propose new fictional training scenarios based on verified professional developments.

Do not use real victims, suspects, or confidential incidents.

Do not represent application training as official accreditation unless independently obtained.

Preserve historical training results and scoring criteria.

25. CONTINUOUS PROFESSIONAL EDUCATION CENTER
Create an educational library that evolves alongside the profession.

Include:

Short legal lessons.

Professional reference explanations.

Constitutional law refreshers.

Documentation exercises.

Ethics training.

Communication training.

Professional standards updates.

Monthly knowledge assessments.

Continuing education references.

Optional personalized learning plans.

When verified legal developments occur, generate proposed microlearning lessons.

Example:

A new judicial decision is published. The system detects the decision, retrieves its official text, prepares a proposed explanation, identifies the relevant jurisdiction, and submits the educational content for review.

Once approved, the lesson becomes available to affected users.

Allow users to view:

Completed lessons.

Saved lessons.

New courses.

Recommended refresher subjects.

Unread professional developments.

Clearly identify educational content that has not been independently accredited.

26. QUALIFICATION AND CERTIFICATION TRACKER
Adapt the existing qualification tracker.

Support:

CPR.

First aid.

Driver training.

Continuing education.

State certification.

Professional development.

Instructor certification.

Annual training.

Agency-required qualifications.

Custom qualifications.

Record:

Certification name.

Issuing authority.

Completion date.

Expiration date.

Renewal requirements.

Supporting documents.

Completion history.

Source references.

Monitor applicable official POST and equivalent certification authorities.

Notify users when verified certification requirements change.

Allow configurable reminders at:

90 days.

60 days.

30 days.

14 days.

7 days.

Do not assume identical certification requirements across states or agencies.

Allow manual tracking when official automated sources are unavailable.

Clearly distinguish official renewal requirements from personal reminders.

27. ADDITIONAL OFFICER PRODUCTIVITY TOOLS
Develop the following after core functionality is stable.

Shift notebook
Authorized personal notes.

Timestamps.

Categories.

Search.

Favorites.

Secure exports.

Personal reminders.

Professional activity tracker
Authorized aggregate activity statistics.

Monthly summaries.

Annual summaries.

Custom categories.

Exportable performance documentation.

Do not collect unnecessary information about members of the public.

Document scanner
Camera capture.

Image cropping.

Rotation.

Image enhancement.

OCR.

PDF conversion.

Document organization.

Do not implement facial recognition or automated identity matching.

Court and administrative calendar
Court appearance reminders.

Training dates.

Administrative appointments.

Personal professional deadlines.

Professional calculators
Shift duration.

Overtime.

Time conversions.

Training hours.

Mileage.

Date calculations.

Unit conversions.

Keep calculations configurable where agency rules differ.

Policy library
Allow authorized users and organizations to maintain approved policy documents.

Include:

Version control.

Effective dates.

Source citations.

Document comparisons.

Search.

Approved policy notifications.

Never allow external general guidance to automatically override an agency's approved policy.

28. OFFLINE INTELLIGENCE
Provide useful functionality without network connectivity.

Support offline access to:

Downloaded verified legal reference packs.

Generic templates.

Approved checklists.

Synthetic training materials.

Accident diagrams.

Qualification reminders.

Approved local drafts.

Administrative productivity tools.

Allow users to download specific jurisdiction packs.

Every legal reference pack must contain:

Jurisdiction.

Version.

Last successful verification date.

Content manifest.

Integrity checksum.

Update availability.

Freshness warning.

When the device reconnects:

Check for updated packs.

Verify updates.

Download appropriate changes.

Preserve previous versions when required.

Synchronize authorized data safely.

Clearly warn users when offline reference information may be outdated.

Do not imply offline legal content is necessarily current.

29. LEGAL COVERAGE TRANSPARENCY
Create a nationwide jurisdiction coverage dashboard.

For each state and jurisdiction display:

Available legal categories.

Number of indexed records.

Number of verified records.

Source availability.

Last successful synchronization.

Last full verification.

Pending updates.

Missing coverage.

Current coverage status.

Supported coverage classifications:

Not yet integrated.

Source configured.

Initial ingestion.

Partial coverage.

Verification in progress.

Verified for listed categories.

Stale.

Temporarily unavailable.

Do not calculate coverage percentages unless the expected source inventory is known.

Do not misrepresent all 50 states as fully supported merely because the application provides a state selection menu.

Nationwide enforcement-relevant legal coverage is a primary product objective and must not be abandoned after Georgia is implemented.

30. APPLICATION DESIGN AND USER EXPERIENCE
Create a premium professional interface.

Design language:

Midnight navy.

Charcoal.

Steel gray.

Professional blue.

High-contrast typography.

Large touch targets.

Clear iconography.

Minimal clutter.

Accessible layouts.

Dark and light themes.

Main navigation:

Home.

Tools.

AI Assistant.

Updates.

Profile.

Home dashboard:

Personalized greeting.

Current jurisdiction.

Voice AI Assistant.

New legal developments.

Quick-access field tools.

Recent work.

Saved references.

Qualification reminders.

Training progress.

Offline status.

Favorites.

Allow dashboard customization.

Make Saved Work readily accessible from Home and Tools.

Prioritize one-handed usability and efficient navigation.

Do not encourage application interaction while driving or during situations requiring immediate attention.

Do not imitate official government branding or imply government endorsement.

All visible controls must function.

31. SELF-IMPROVING SOFTWARE MAINTENANCE SYSTEM
Create a separate software maintenance monitoring system.

Its purpose is to keep the application technically current as well as professionally current.

Monitor:

Security vulnerabilities.

Dependency updates.

Mobile operating system changes.

Expo compatibility.

React Native compatibility.

API deprecations.

AI provider model changes.

Database performance.

Application errors.

Broken source integrations.

App Store requirements.

Google Play requirements.

Accessibility issues.

User feedback.

Feature usage.

Infrastructure costs.

Implement:

Automated dependency scanning.

Secret scanning.

Static code analysis.

Automated tests.

Error monitoring.

Performance monitoring.

Staging deployments.

Proposed dependency update pull requests.

Regression testing.

Backup validation.

Release health monitoring.

Allow AI to propose:

Bug fixes.

Performance improvements.

Interface improvements.

Code refactoring.

Accessibility improvements.

New features based on verified user feedback.

Improvements to source ingestion.

AI-generated software changes must be tested and submitted through a controlled development workflow.

Do not allow an AI agent to independently rewrite and deploy production software without authorization.

Respect mobile app store restrictions on application updates.

Use server-side content updates for legal and training information where appropriate.

Use compliant application releases for native functionality changes.

32. FEATURE IMPROVEMENT AND USER FEEDBACK ENGINE
Create a structured feedback system.

Allow users to submit:

Feature requests.

Incorrect legal reference reports.

Broken source links.

Outdated information reports.

Incorrect form reports.

Training feedback.

Accessibility feedback.

Technical issues.

Automatically classify feedback.

Group duplicate requests.

Generate developer issue proposals.

Prioritize proposed improvements based on:

User impact.

Accuracy implications.

Security implications.

Accessibility.

Frequency.

Technical complexity.

Reliability.

Provide the application owner with an improvement backlog.

Do not automatically publish proposed features or unverified content.

Protect user privacy when analyzing feedback.

33. SECURITY AND DATA GOVERNANCE
Implement security from the beginning.

Required controls:

Secure authentication.

Multifactor authentication.

Biometric application locking.

Encryption in transit.

Encryption at rest.

Secure device credential storage.

Session expiration.

Rate limiting.

Role-based permissions.

Tenant isolation.

Least-privilege access.

Input validation.

Secure file processing.

Audit logs.

Data retention controls.

Account deletion.

Data export.

Dependency scanning.

Secret scanning.

Encrypted backups.

Recovery procedures.

Incident response documentation.

Create data classification controls.

Distinguish:

Public information.

Personal account information.

Sensitive personal information.

Agency-restricted information.

Criminal justice information.

Controlled government information.

Operational evidence.

The public individual-officer edition must default to fictional, synthetic, non-sensitive, or appropriately redacted information.

Do not enable real criminal justice record processing until applicable requirements and agency authorization have been independently established.

Do not send restricted information to unauthorized AI providers.

Do not advertise CJIS compliance, government approval, or official certification without independent verification.

Monitor applicable changes to:

Criminal justice information security requirements.

Privacy laws.

Mobile application privacy requirements.

AI provider data handling.

Data retention requirements.

Authorized agency security standards.

Create proposed security improvements when requirements change.

Require appropriate review before claiming compliance.

34. EXCLUDED MCPD-SPECIFIC FEATURES
Do not migrate the following into the initial commercial application:

CLEOC desktop replica.

CAC authentication.

Marine Corps installation management.

Truck Gate management.

Armory management.

MCPD Watch Commander administrative console.

RFI management.

Internal dispatch systems.

Existing personnel databases.

Existing officer accounts.

Existing operational records.

Restricted Marine Corps orders.

Credit Center.

Credit Simulator.

Website Builder.

Existing BOLO databases.

Body camera recording and evidence management.

Criminal justice database integrations.

These remain exclusively in the original MCPD environment.

The original website must remain unaffected.

35. SUBSCRIPTION AND COMMERCIAL STRUCTURE
Prepare a configurable freemium model.

All prices are provisional.

Free — $0
Basic nationwide legal references.

Basic documentation templates.

Basic legal update notifications.

Limited AI assistance.

Basic certification tracking.

Officer Pro — $9.99 monthly
Expanded AI Report Writer.

Report Quality Inspector.

Voice AI Assistant.

Expanded legal research.

Personalized legal update briefings.

Custom templates.

Offline reference packs.

Expanded productivity tools.

Professional — $14.99 monthly
Everything in Officer Pro.

Interactive FTO Simulator.

Advanced training.

Accident diagrams.

Expanded AI usage.

Advanced exports.

Expanded professional education.

Advanced qualification tracking.

Department Edition — Custom pricing
Future organizational features:

Agency subscriptions.

Authorized policy libraries.

Custom forms.

Supervisor tools.

Training administration.

Organization-specific notifications.

Approved team workflows.

Centralized account administration.

Do not restrict access to urgent correction notices or safety-critical updates for previously downloaded content based on subscription status.

Implement:

Subscription entitlements.

Usage limits.

Subscription restoration.

Receipt validation.

Upgrades.

Downgrades.

Cancellation.

Subscription management.

Evaluate RevenueCat or equivalent subscription infrastructure.

Comply with applicable Apple and Google billing requirements.

Use Stripe for eligible web transactions.

Use sandbox billing during development.

Do not activate live billing without owner approval.

36. OWNER ADMINISTRATION PORTAL
Create an independent secure web-based dashboard.

The owner must be able to manage and monitor the entire application from one location.

Business dashboard
Display:

Total registered users.

Active users.

Paid subscribers.

Revenue.

Monthly recurring revenue.

Subscription cancellations.

AI operating costs.

Hosting costs.

Feature usage.

Platform health.

Nationwide legal dashboard
Display:

All supported jurisdictions.

Jurisdiction coverage.

Verified legal records.

Pending legal updates.

Newly enacted laws.

Effective-date alerts.

Source failures.

Stale references.

Legal verification backlog.

Continuous intelligence dashboard
Display:

Background monitoring status.

Active monitoring sources.

Scheduled jobs.

Completed jobs.

Failed jobs.

New documents detected.

Changes identified.

Pending reviews.

Published updates.

Affected modules.

System-wide content freshness.

Content management
Allow authorized administrators to:

Register sources.

Disable unreliable sources.

Review changes.

Compare document versions.

Approve updates within their authority.

Assign qualified reviewers.

Correct inaccurate content.

Withdraw content.

Restore prior versions.

Manage training content.

Manage generic templates.

Configure update schedules.

Development dashboard
Display:

Open software issues.

Security alerts.

Dependency updates.

Application errors.

User requests.

Proposed feature improvements.

Automated test results.

Release history.

Administrators should not have unrestricted access to private officer documentation.

Implement appropriately separated roles and audit trails.

37. CONTENT FRESHNESS HEALTH SYSTEM
Create measurable freshness indicators across the application.

Track:

Time since last successful source retrieval.

Expected source update frequency.

Outstanding critical updates.

Failed monitoring jobs.

Unverified changes.

Stale dependent content.

Broken citations.

Outdated offline packs.

Unreviewed training revisions.

Unreviewed legal interpretations.

Display freshness status where relevant.

Do not treat a successful website connection as proof that all information has been verified.

Create administrative alerts when freshness thresholds are exceeded.

Allow different thresholds for different sources.

A failed monitoring service must never falsely report that the underlying information is current.

Maintain a public-facing status notice for significant content availability problems.

38. REQUIRED DATABASE ARCHITECTURE
Design a normalized and extensible schema.

Include tables or equivalent models for:

Users.

Profiles.

Jurisdictions.

Agency configurations.

User jurisdiction preferences.

Source authorities.

Source monitoring configurations.

Source retrieval jobs.

Retrieved documents.

Document versions.

Legal records.

Legal record versions.

Legislative developments.

Judicial decisions.

Regulatory changes.

Legal relationships.

Content dependencies.

Proposed content updates.

Qualified review assignments.

Review decisions.

Publication history.

Notification subscriptions.

Notifications.

Reports.

Report versions.

Report templates.

Inspection results.

Forms.

Form versions.

Incident documentation templates.

Training scenarios.

Scenario versions.

Training assessments.

Qualifications.

Certification requirements.

Offline content packs.

User bookmarks.

Subscription entitlements.

AI usage.

Audit logs.

Feedback.

Development issues.

Application configuration.

Preserve historical content versions.

Use migrations rather than destructive schema modifications.

Prevent unauthorized cross-user or cross-agency access.

39. TESTING REQUIREMENTS
Perform comprehensive automated and manual testing.

Required testing:

Unit tests.

Integration tests.

API tests.

Authentication tests.

Authorization tests.

Database migration tests.

Mobile interface tests.

iOS tests.

Android tests.

Offline synchronization tests.

Security tests.

Subscription sandbox tests.

Tenant isolation tests.

Accessibility tests.

Performance tests.

AI factual integrity tests.

Legal citation tests.

Source ingestion tests.

Change detection tests.

Version history tests.

Update propagation tests.

Notification tests.

Review workflow tests.

Rollback tests.

Background worker tests.

Source failure recovery tests.

Create synthetic tests for situations including:

A state statute changes.

A statute is repealed.

A law has a future effective date.

A proposed bill fails.

A court decision is withdrawn.

A source website changes its structure.

A source becomes unavailable.

Two sources contain conflicting information.

An outdated form is replaced.

Training content references a superseded statute.

An offline device reconnects after several weeks.

An AI-generated explanation contains an unsupported claim.

An unauthorized user attempts to modify verified content.

Verify that the system fails visibly and safely.

Create regression tests preventing access to the original MCPD production environment.

Do not fabricate test results.

Document actual results and known limitations.

40. DEVELOPMENT PHASES
Phase 0 — Protection and audit
Establish read-only access to MCPD.

Record original repository state.

Audit reusable code.

Identify ownership restrictions.

Create independent project.

Create independent private repository.

Document protection safeguards.

Complete migration matrix.

Phase 1 — Mobile and backend foundation
Build React Native application.

Establish backend.

Establish database.

Implement authentication.

Build onboarding.

Build jurisdiction-independent profiles.

Build navigation.

Establish security controls.

Create synthetic demonstration data.

Phase 2 — Nationwide legal architecture
Build jurisdiction registry.

Register official sources for all 50 states.

Register federal and military sources.

Build legal ingestion adapters.

Implement versioned legal records.

Implement legal search.

Build coverage dashboard.

Begin verified ingestion for every state.

Phase 3 — Continuous Intelligence Engine
Implement background workers.

Implement scheduled monitoring.

Implement source change detection.

Implement document version comparisons.

Implement review workflows.

Implement dependency tracking.

Implement update propagation.

Implement notifications.

Implement professional briefings.

Build intelligence dashboard.

Treat this phase as core infrastructure, not an optional future feature.

Phase 4 — Core officer assistance
Complete:

Law Lookup.

AI Report Writer.

Report Quality Inspector.

5W Builder.

AI Assistant.

Incident Documentation Navigator.

Generic Forms Library.

Saved Work.

Qualification Tracker.

Connect these modules to the Continuous Intelligence Engine.

Phase 5 — Advanced professional features
Complete:

Interactive FTO Simulator.

Professional Education Center.

Accident Diagram Builder.

Digital Statement demonstration mode.

Advanced forms management.

Document scanner.

Shift notebook.

Professional activity tracker.

Offline legal packs.

Advanced exports.

Connect all knowledge-dependent features to content versioning and update monitoring.

Phase 6 — Commercial infrastructure
Complete:

Subscription system.

Owner administration portal.

Customer feedback system.

Cost monitoring.

Legal coverage management.

Content review tools.

User support.

Privacy documentation.

Terms of service.

Phase 7 — Software maintenance automation
Complete:

Dependency monitoring.

Security vulnerability monitoring.

Automated testing workflows.

Issue generation.

Proposed improvement workflows.

Staging release management.

Application performance monitoring.

Controlled software update processes.

Phase 8 — Beta and release preparation
Complete:

Security assessment.

Nationwide coverage validation.

Professional content review.

Performance optimization.

iOS build.

Android build.

Beta installation.

App Store materials.

Google Play materials.

Privacy documentation.

Release readiness assessment.

Do not publicly release the application without owner approval.

If coverage or professional validation is incomplete, limit the beta's claims and enabled features accordingly.

41. REQUIRED PROJECT DOCUMENTATION
Maintain:

README.md

CLAUDE.md

AGENTS.md

MASTER_SPECIFICATION.md

MIGRATION_MATRIX.md

FEATURE_MATRIX.md

ARCHITECTURE.md

ORIGINAL_MCPD_PROTECTION.md

NATIONWIDE_LEGAL_COVERAGE.md

JURISDICTION_REGISTRY.md

AUTHORITATIVE_SOURCE_REGISTRY.md

CONTINUOUS_INTELLIGENCE_ENGINE.md

SOURCE_MONITORING_SCHEDULE.md

CONTENT_DEPENDENCY_MAP.md

LEGAL_CONTENT_POLICY.md

CONTENT_VERIFICATION_POLICY.md

UPDATE_PUBLICATION_POLICY.md

AI_SAFETY_POLICY.md

SECURITY.md

DATA_CLASSIFICATION.md

DATABASE_SCHEMA.md

API_DOCUMENTATION.md

OFFLINE_ARCHITECTURE.md

SOFTWARE_MAINTENANCE_POLICY.md

SUBSCRIPTION_ARCHITECTURE.md

TEST_RESULTS.md

DEPLOYMENT_GUIDE.md

APP_STORE_CHECKLIST.md

DEVELOPMENT_PROGRESS.md

CHANGELOG.md

KNOWN_LIMITATIONS.md

Keep documentation current throughout development.

Record completed work, technical decisions, pending work, blockers, and test results.

Ensure future AI development sessions can resume work without losing project context.

42. DEVELOPMENT OPERATING INSTRUCTIONS
Act as the project's:

Senior software architect.

Full-stack developer.

Mobile application developer.

Database architect.

AI integration engineer.

Security engineer.

Data ingestion engineer.

Search engineer.

UI/UX designer.

Quality assurance engineer.

DevOps engineer.

Technical documentation specialist.

Work autonomously within the authorized new project.

Use available development tools to:

Inspect source code.

Create project files.

Implement functionality.

Install dependencies.

Create database migrations.

Run automated tests.

Diagnose errors.

Correct defects.

Improve functionality.

Document work.

Commit changes exclusively to the new repository.

Do not request approval for ordinary reversible development work within the new project.

Obtain owner approval before:

Incurring paid infrastructure costs.

Publishing the application.

Activating customer billing.

Transferring sensitive data.

Using restricted materials.

Modifying production infrastructure.

Making destructive changes.

Expanding access to unrelated systems.

Do not disable system security controls.

Do not bypass authentication.

Do not circumvent provider restrictions.

Never modify the original MCPD website.

Do not provide only a proposal or visual mockup.

Do not stop after building the initial interface.

Implement functional systems and test them.

If execution limits prevent completion, document the exact stopping point and next steps.

Do not claim work is complete if it has not been implemented and verified.

43. FINAL ACCEPTANCE CRITERIA
The full nationwide product is not considered complete until:

The original MCPD website remains operational and unchanged.

The original repository has not been modified by this project.

The new application has an independent GitHub repository.

The new application has independent infrastructure.

iOS and Android builds are available.

All 50 states have functioning authoritative legal source integrations.

Nationwide enforcement-relevant legal coverage has been verified and documented.

Federal legal references are supported.

Applicable military legal references are supported.

Territory coverage is implemented or precisely documented.

Legal changes are automatically monitored.

Official court decisions are automatically monitored.

Professional standards are automatically monitored.

Forms updates are automatically monitored.

Training requirement changes are automatically monitored.

Appropriate updates propagate across affected application modules.

Historical legal and training versions are preserved.

The AI Assistant retrieves verified current information.

Legal answers provide authoritative citations.

Report writing preserves factual integrity.

Training modules use verified references.

High-impact interpretive changes require appropriate review.

Users receive personalized update notifications.

Offline legal packs function correctly.

Content freshness is visible.

Source monitoring failures are detected.

Security safeguards have been tested.

Subscription functionality works in sandbox mode.

The owner administration portal functions.

Software maintenance monitoring functions.

Automated tests are documented.

Sensitive information processing remains disabled until properly authorized.

The owner can install and evaluate a working beta application.

Known limitations are disclosed.

The system can continue operating and updating after initial development is complete.

44. LONG-TERM PRODUCT VISION
PatrolAssist AI must become a continuously maintained professional resource for law enforcement officers throughout the United States.

The application should evolve as:

Laws change.

Court decisions are published.

Regulations change.

Policing standards evolve.

Training requirements change.

Documentation requirements change.

Technology improves.

Professional knowledge develops.

User needs change.

The application should automatically discover and organize new information, identify affected functionality, propose appropriate improvements, and distribute verified updates.

Software changes must follow controlled development and release processes.

Professional guidance must remain grounded in authoritative sources and appropriate review.

The goal is not merely to create a commercial version of MCPD Assistance.

The goal is to build a nationwide, continuously evolving, professional law enforcement intelligence and productivity platform.

45. BEGIN DEVELOPMENT
Begin immediately with Phase 0.

Inspect the original MCPD repository using read-only access.

Protect the original website.

Create the independent PatrolAssist AI project and private repository.

Audit existing functionality.

Establish nationwide legal coverage architecture.

Build the Continuous Intelligence Engine as core infrastructure.

Proceed through the development phases, implementing and testing functionality.

The application must be designed from its foundation to accommodate every state and remain current as the law enforcement profession changes.

Build the application, not merely a plan for the application.
