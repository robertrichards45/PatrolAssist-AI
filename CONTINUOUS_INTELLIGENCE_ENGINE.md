# Continuous Intelligence Engine: how the law library stays current

```
Official source (legislature, GovInfo, courts, POST)
   │  MonitorJob runs on schedule (backend/app/worker.py, every minute checks what's due)
   ▼
Adapter extracts official text (backend/app/adapters.py: plain_text, uslm_xml, add one per state format)
   ▼
Compare with current version (checksum) ── unchanged → nothing happens
   ▼ changed
DetectedChange: new | substantive | editorial
   ├─ source marked "verified" in the owner portal → official text auto-published
   └─ source still "candidate" → waits in the Review queue (/admin/review) for a human
   ▼ published
New LegalRecordVersion (old versions kept forever, with effective dates)
   ├─ UpdateItem in the officer's Updates feed (editorial fixes don't spam it)
   ├─ ContentDependency rows flagged "update_available" (lessons/scenarios/checklists that cite the law)
   └─ Jurisdiction coverage/freshness updated
   ▼
Phones pull GET /v1/legal/changes?since=<last sync> on open (every 6 h max)
   → library updated, change flagged "New" in Law Lookup, push notification to the officer
   → "Law as of a date" still shows the version in force on an old incident date
```

## Safety rules built in

- Only official text is stored as law. AI explanations are separate and labeled "pending review" until approved.
- A proposed bill is never served as law. Future-effective versions are only served after their effective date.
- A failing source backs off (doubling, up to 24 h), logs the error, and after 3 failures marks the jurisdiction **stale**. It never pretends to be current.
- A change a reviewer rejected isn't re-queued unless the text changes again.
- Everything is in the audit log (`/admin/audit`).

## Adding a jurisdiction (repeat for each state)

1. In `/admin/sources`, register the state's official code site.
2. Add monitors: one per section page (`plain_text`), or a bulk XML feed if the state publishes one (write an adapter for its format in `adapters.py`, with a test).
3. Let the first run land in the Review queue. Spot-check the text against the official site, then publish.
4. Once the source has proven reliable and its terms allow it, mark it **verified** so future official-text updates publish automatically.

Schedules (`interval_minutes`) follow directive §9. Use 240 for court feeds, 360 for legislative tracking, 1440 for codes and regulations, and 10080 for forms and certifications.
