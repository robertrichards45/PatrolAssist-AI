# PatrolAssist AI

*Your Partner on Every Shift.* A nationwide law-enforcement field assistant for iPhone and Android, independent of the original MCPD Assistance website.

> Status: Phase 0 (audit and protection) complete; Phase 1 foundation in progress. See `DEVELOPMENT_PROGRESS.md`, `FEATURE_MATRIX.md` and `KNOWN_LIMITATIONS.md`.

## Get it on your iPhone

See **`IPHONE_SETUP.md`**. For a quick test, double-click `START_ON_IPHONE.cmd` and scan the QR code with Expo Go.

## Put this on GitHub (one time, from your Windows PC)

1. On github.com create a **private** repository named `PatrolAssist-AI`. Leave it empty: no README and no licence.
2. Unzip this project. In a terminal inside the folder, run:
   ```sh
   git config core.hooksPath .githooks
   git remote add origin https://github.com/robertrichards45/PatrolAssist-AI.git
   git push -u origin main
   ```
3. Confirm `git remote -v` shows only `PatrolAssist-AI`, never `MCPD`.

## Run it

```sh
cd backend && pip install -r requirements.txt && pytest -q
uvicorn app.main:create_app --factory --reload       # API docs at http://127.0.0.1:8000/docs

cd mobile && npm install && npx expo start           # open with Expo Go on your iPhone
```

## Docs

| File | Purpose |
|---|---|
| `MASTER_SPECIFICATION.md` | Full V2.0 directive (product spec) |
| `CLAUDE.md` / `AGENTS.md` | Rules for AI development sessions |
| `ORIGINAL_MCPD_PROTECTION.md` | How MCPD is kept safe, and what the audit found |
| `MIGRATION_MATRIX.md` | Module-by-module plan for MCPD-derived features |
| `FEATURE_MATRIX.md` | What's built vs planned |
| `ARCHITECTURE_ASSESSMENT.md` | Architecture and decisions |
| `DEVELOPMENT_PROGRESS.md` | Where the last session stopped |
| `KNOWN_LIMITATIONS.md` | Honest limits of the current build |
