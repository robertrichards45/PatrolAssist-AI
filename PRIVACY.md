# PatrolAssist AI — Privacy Policy

_Last updated: December 19, 2026_

PatrolAssist AI is an independent field reference and documentation tool for law enforcement officers.
This policy explains what the app stores, what leaves the phone and when, and how to delete it.

## The short version

- **Your work stays on your phone.** Reports, notes, statements, diagrams, scans,
  training progress and settings are stored on the phone only. The built-in law library works offline.
- **No ads, no tracking, no analytics, no data sales.** The app doesn't use advertising IDs or third-party analytics.
- **Statements are never sent to an AI service.**
- **You can delete everything,** on the phone and on a server account, from inside the app.

## What is stored on your phone

| Data | Where | Notes |
|---|---|---|
| Officer profile (agency type, jurisdictions, role) | iOS Keychain / Android Keystore | Used to show the right laws and wording |
| Anonymous device session (random ID and secret) | iOS Keychain / Android Keystore | Used for daily AI rate limits without requiring sign-in |
| Reports, notes, statements, diagrams, scans, forms | App storage on the phone | Never uploaded by the app |
| Law library | App storage on the phone | Public statute text |
| Training progress, qualifications, activity counts | App storage on the phone | Counts only; nothing about members of the public |
| Settings, server address, sign-in token | App storage on the phone | |

Face ID / Touch ID, if you turn on the app lock, is handled by the phone. The app never receives your biometric data.

## When data leaves your phone

Online features connect to the PatrolAssist server (`https://api-production-1d4f4369.up.railway.app`) or your agency's server if configured in Settings:

| What | When | Why |
|---|---|---|
| Random device ID and secret | First online AI, case law, or feedback request (if not signed in) | Anonymous session for daily AI limits |
| Text you send to the Assistant, optional AI Law Lookup analysis, or a narrative you ask the AI to polish | Only when you explicitly send it | Forwarded to the server's AI provider (OpenAI) to produce the answer; token usage is counted |
| Case law search queries | When you search case law | Sent to CourtListener to retrieve published court opinions |
| Email address and password (stored hashed) | Only if you create an account | Sign-in |
| Authenticator secret | Only if you turn on two-step sign-in | Sign-in |
| Department membership | Only if you join with a department code | Department policies and wording |
| Push notification token and your jurisdictions | If notifications are on and signed in | Law-change and policy notices |
| Feedback you send | Only when you send it | Fixing problems |
| Law-change requests (jurisdictions and a date) | When the app checks for updates | Keeping the law library current |

Don't put real case details, NCIC/CJIS records, or personal information about members of the public into the Assistant
or feedback unless your agency has explicitly authorized that use.

The camera and photo library are used only when you scan or attach a document. Photos stay on the phone.

## Deleting your data

- **On the phone:** Settings, then Your data, then "Delete all data on this phone".
- **Server account:** Settings, then Agency server, then "Delete my account". This deletes the account, sign-ins,
  AI usage history, department membership and push tokens. Feedback you sent is kept without your name. Deleting an account does not automatically cancel an Apple App Store subscription.
- Uninstalling the app removes everything stored by the app on that phone.

## Children

PatrolAssist AI is for law enforcement professionals and isn't directed to children under 13.

## Changes

If this policy changes, the new version will be in the app and at this address, with a new date above.

## Contact

Questions about privacy: use Settings, then Feedback, in the app, or open an issue at
https://github.com/robertrichards45/PatrolAssist-AI/issues
