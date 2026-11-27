# Test Results

## 2026-11-27, session 1

- Backend `pytest -q`: 16 passed in 0.76s
- Mobile `npx tsc --noEmit`: exit 0 (no type errors)
- Mobile `expo export --platform android`: Hermes bundle produced (2.5 MB)
- `scripts/check_mcpd_isolation.sh`: see commit log

Not yet tested: physical devices, iOS build, API–mobile integration.
