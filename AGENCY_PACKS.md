# Versatility: one app for every kind of agency

## Agency packs (`mobile/src/core/agency.ts`)

Each of the 11 agency types has a built-in pack: municipal, sheriff, state police, highway patrol, federal, military police, DoD civilian, tribal, campus, conservation and other. A pack sets:

| Field | Example (sheriff) | Example (military police) |
|---|---|---|
| `terms.officer` | Deputy | Military Police officer |
| `terms.report` | Offense Report | Military Police Report |
| `terms.agency` | sheriff's office | provost marshal's office |
| `incidentTypes` (order = priority) | adds civil process | standard set |
| `suggestedJurisdictions` | state + federal | military + federal + state |
| `rightsAdvisement` (reference) | Miranda | Article 31(b) UCMJ / Miranda |

The wording appears throughout the app: report titles, narratives, third-person phrasing, PDF headers and AI prompts.

**Department packs:** a department can hand officers a JSON pack (in Settings → Import) to override any field:

```json
{ "label": "Springfield PD", "terms": { "supervisor": "Watch Commander", "report": "Case Report" },
  "incidentTypes": ["traffic_crash", "theft", "domestic"], "notes": "Use the RMS case number." }
```

Packs and form templates can also be served from the server (`/v1/content/packs`), so they update without an App Store release.

## How the app learns each officer (`mobile/src/core/learning.ts`, all on-device)

| What | How it learns | Where you see it |
|---|---|---|
| Writing style | Wording you change at least twice (e.g. "contacted" → "made contact with"), first or third person, 12/24-hour time | New narratives use your wording. You can view or reset it in Settings. |
| Report review | Non-critical checks you dismiss 3 times are muted. Phrases you mark required are enforced. | Report → Review |
| Training | Each scenario updates 7 competency scores. The next scenario targets your weakest. | Training → Recommended |
| Lessons | Spaced repetition: missed cards return in a day, known cards in weeks | Training → Lessons |
| Checklists | Items you check most move to the top. Agency items you add are kept. | Incident Guide |
| Tools and incident types | Frequency with a 14-day recency decay | Tools tab, Home quick tools, new-report picker |

Nothing here leaves the phone. "Delete all data" in Settings erases it.
