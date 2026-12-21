# AGENTS.md

All AI agents (Claude, Codex, others) follow `CLAUDE.md`. The product spec is `MASTER_SPECIFICATION.md`.

## Shared Apple Developer signing safety (owner directive, 2026-12-21)

Apple signing resources are shared across Alice, BeyondRep, PatrolAssist AI, and other owner apps. Never revoke or delete any Apple signing certificate (including API-created development certificates), provisioning profile, identifier, device registration, or App Store Connect key automatically, from CI, or as a workaround for signing failures. Do not use certificate type, name, age, creator, or an ephemeral runner as evidence that a certificate is unused. Certificate inventory must be read-only. Any individual revocation or destructive signing-account change requires fresh, explicit owner approval for that exact resource and an impact audit across all apps. If a limit or signing issue blocks a build, stop the signing step, report the precise error and propose a non-destructive fix; preserve working profiles and installed apps. Prefer existing verified signing identities and explicit profiles; validate changes before uploading. Local temporary keychain/file cleanup is permitted and must not touch remote Apple resources.
