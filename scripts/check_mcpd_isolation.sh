#!/bin/sh
# Fails if this repo has any git remote, file, or config pointing at the original MCPD environment.
set -e
cd "$(dirname "$0")/.."
fail=0
if git remote -v | tr '[:upper:]' '[:lower:]' | grep -qE 'robertrichards45/mcpd(\.git)?([[:space:]]|/|$)'; then
  echo "FAIL: a git remote points at the original MCPD repository"; fail=1
fi
# Hard-coded MCPD production hosts / DB names anywhere in tracked config (docs and the guard itself excluded)
if git grep -nIiE 'mcpd\.up\.railway\.app|:5432/mcpd\b|MCPD_DATABASE_URL' -- . ':!*.md' ':!backend/app/guard.py' ':!backend/tests/*' ':!scripts/check_mcpd_isolation.sh'; then
  echo "FAIL: reference to original MCPD infrastructure found above"; fail=1
fi
# Material that must never be migrated from MCPD
if git ls-files | grep -iE '(^|/)(cookies?[^/]*\.txt|.*\.db|.*\.sqlite3?|\.env)$|cac-chain\.pem|truck_gate|cloudflared'; then
  echo "FAIL: excluded MCPD artefact type is tracked (see list above)"; fail=1
fi
[ $fail -eq 0 ] && echo "OK: PatrolAssist AI is isolated from the original MCPD environment"
exit $fail
