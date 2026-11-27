# Test Results

## 2026-11-27, session 1

- Backend `pytest -q`: 16 passed in 0.76s
- Mobile `npx tsc --noEmit`: exit 0 (no type errors)
- Mobile `expo export`: iOS bundle 2.4 MB and Android bundle 2.5 MB produced
- Mobile `expo prebuild --platform ios`: Xcode project generated successfully
- `scripts/check_mcpd_isolation.sh`: see commit log

Not yet tested: physical devices, iOS build, API–mobile integration.
