#!/usr/bin/env bash
# Every automated test, the way CLAUDE.md runs them – the first half of "tested" before a release (docs/staging.md).
# Serves the app (tools/serve.py, CSP enforced), runs the local tests, then each e2e test in its own emulator session
# (with functions when it calls Cloud Functions). Prints a summary; exit 1 if anything failed.
# Usage: tools/test_all.sh            everything
#        tools/test_all.sh local      only tools/tests/local_*.js (no emulators – quick)
#        tools/test_all.sh e2e_build  only the tests whose name contains this
#        SFF_BASE=packed tools/test_all.sh <name>   the same tests on the PACKED copy (app/www, built first – tools/serve.py's
#                                     SFF_PACKED_TEST; what is expected to differ there: docs/full-app-plan.md)
set -uo pipefail
cd "$(dirname "$0")/.."
PORT=8765; F="${1:-}"; LOG=$(mktemp -d); PROJ=study-for-fun-7b03c   # the emulators always run as production's id (the app's local config)
command -v firebase >/dev/null || { echo "✗ firebase CLI missing (npm i -g firebase-tools)"; exit 1; }
[ -d functions/node_modules ] || (cd functions && npm ci --silent)
cp public/build-core.js functions/build-core.js
if [ "${SFF_BASE:-}" = packed ]; then tools/build_app.sh >/dev/null || { echo "✗ tools/build_app.sh failed"; exit 1; }; export SFF_PACKED_TEST=1; echo "on the packed copy (app/www)"; fi
python3 tools/serve.py $PORT >/dev/null 2>&1 & SRV=$!; trap 'kill $SRV 2>/dev/null' EXIT; sleep 1
FN=" $(grep -lE '5001|functions' tools/tests/e2e_*.js | xargs -n1 basename | tr '\n' ' ') e2e_layout_ios.js e2e_boot_frames.js e2e_email.js e2e_class_report.js "   # tests that need the Functions emulator
pass=(); fail=()
run() {   # name, command…
  local n=$1; shift; printf '%-28s ' "$n"
  if "$@" >"$LOG/$n.log" 2>&1 && ! grep -q '  ✗ ' "$LOG/$n.log"; then echo "✓"; pass+=("$n"); else echo "✗  ($LOG/$n.log)"; fail+=("$n"); fi
}
for t in tools/tests/local_*.js; do n=$(basename "$t" .js)
  [ -n "$F" ] && [ "$F" != local ] && [[ $n != *"$F"* ]] && continue
  run "$n" node "$t"
done
if [ "$F" != local ]; then
  for t in tools/tests/e2e_*.js; do n=$(basename "$t" .js)
    [ -n "$F" ] && [[ $n != *"$F"* ]] && continue
    only=firestore,auth; [[ $FN == *" $n.js "* ]] && only=functions,firestore,auth
    run "$n" firebase emulators:exec --only "$only" --project "$PROJ" "node $t"
  done
fi
echo ""; echo "passed ${#pass[@]}, failed ${#fail[@]}${fail:+: ${fail[*]}}"; echo "logs: $LOG"
[ ${#fail[@]} = 0 ]
