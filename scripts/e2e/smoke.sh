#!/usr/bin/env bash
# Runs every end-to-end suite against the local dev server: scripts/e2e/smoke.sh <label>
# Needs: `npx next dev -p 3123` running, and an account from `account.mjs create`.
set -uo pipefail
cd "$(dirname "$0")/../.."
LABEL="${1:-run}"
OUT=scripts/e2e/.out
npx vite-node --config vitest.config.ts scripts/e2e/dump-scenes.ts "$OUT/scenes.json"
run() { node --experimental-websocket "scripts/e2e/$1.mjs" "$LABEL" 2>&1 | grep -v -i "experimentalwarning\|deprecated\|--trace-warnings" | tee "$OUT/$1-$LABEL.log"; }
fail=0
node --experimental-websocket scripts/e2e/reset-new.mjs >/dev/null 2>&1
for s in game pages lock drafts paging; do
  echo "== $s"
  run "$s" || true
  grep -q "^[0-9]*/[0-9]* passed · no page errors" "$OUT/$s-$LABEL.log" && ! grep -q "❌" "$OUT/$s-$LABEL.log" || fail=1
done
echo
for s in game pages lock drafts paging; do printf "%-6s %s\n" "$s" "$(grep -E '^[0-9]+/[0-9]+ passed' "$OUT/$s-$LABEL.log")"; done
exit $fail
