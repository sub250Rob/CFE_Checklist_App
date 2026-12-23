#!/bin/sh
# Stop hook: typecheck and tests must pass before Claude finishes.
# Exit 2 sends Claude back with the failing output on stderr.
input=$(cat)
# Already sent back once this turn: let Claude stop and report, so this can't loop.
case "$input" in *'"stop_hook_active":true'*|*'"stop_hook_active": true'*) exit 0 ;; esac

PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
cd "$CLAUDE_PROJECT_DIR" || exit 0
[ -d node_modules ] || { echo "Checks skipped: run npm install first." >&2; exit 0; }

out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
npx --no-install tsc --noEmit >"$out/types" 2>&1 & types=$!
npx --no-install jest >"$out/tests" 2>&1 & tests=$!
failed=0
wait $types || { failed=1; echo "Typecheck failed:" >&2; tail -40 "$out/types" >&2; }
wait $tests || { failed=1; echo "Tests failed:" >&2; tail -80 "$out/tests" >&2; }
[ $failed -eq 0 ] || exit 2
