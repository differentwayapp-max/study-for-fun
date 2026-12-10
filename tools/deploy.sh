#!/usr/bin/env bash
# RELEASE to production – only a tree that is live on staging, fully deployed there and tested (docs/staging.md).
# Bumps the version everywhere (service worker, page, version.json), commits, deploys to production in order:
# Firestore rules + indexes → Cloud Functions → the app's hosting; tags the release (sff-vN) and pushes to GitHub.
# Usage (on main, after merging the tested branch):  tools/deploy.sh --tested "what changed"
#   SFF_RULES_LAST=1 tools/deploy.sh --tested "…" – functions → hosting → rules (when the new rules cut off the old app)
#   --tested = the owner checked this staging version (tools/staging.sh) – the tests and the checklist passed.
set -euo pipefail
cd "$(dirname "$0")/.."
[ "${1:-}" = "--tested" ] || { echo "✗ production gets only what was tested on staging: tools/staging.sh → test → tools/deploy.sh --tested \"message\""; exit 1; }
shift
[ "$(git rev-parse --abbrev-ref HEAD)" = main ] || { echo "✗ deploy from the main branch only (merge the tested branch into main first)"; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "✗ uncommitted changes – production gets exactly the tested tree"; git status --short | head; exit 1; }
# 1. GitHub must not be ahead of this copy (otherwise this deploy would hide work that is only on GitHub)
git fetch -q origin main || { echo "✗ git fetch failed – not deploying"; exit 1; }
if ! git merge-base --is-ancestor origin/main HEAD; then
  echo "✗ origin/main has commits this copy does not have – run: git pull --no-rebase origin main   (not deploying)"; exit 1
fi
# 2. the staging gate: the staging site runs exactly this tree, fully deployed (functions + rules, not hosting only)
PID=$(python3 -I -c "import json;print(json.load(open('.firebaserc'))['projects']['staging'])")
STG=$(curl -fsS "https://$PID.web.app/version.json?t=$(date +%s)") || { echo "✗ cannot read https://$PID.web.app/version.json – is staging up?"; exit 1; }
read -r S_TREE S_FULL S_V < <(printf '%s' "$STG" | python3 -I -c "import json,sys;d=json.load(sys.stdin);print(d.get('tree',''),str(d.get('full',False)).lower(),d.get('v',''))")
TREE=$(git rev-parse 'HEAD^{tree}')
if [ "$S_TREE" != "$TREE" ]; then
  echo "✗ main is not what staging runs (staging: $S_V, tree ${S_TREE:0:7}; main: tree ${TREE:0:7})."
  echo "  Deploy main to staging (tools/staging.sh), test it, then release."; exit 1
fi
[ "$S_FULL" = true ] || { echo "✗ staging $S_V was a hosting-only deploy – run tools/staging.sh (full) and test once more"; exit 1; }
echo "✓ staging $S_V runs this tree – releasing it"
# 3. the version
cur=$(grep -o "const VERSION = 'sff-v[0-9]*'" public/sw.js | grep -o '[0-9]*')
new="sff-v$((cur+1))"
sed -i "s/const VERSION = 'sff-v$cur'/const VERSION = '$new'/" public/sw.js
sed -i "s/<meta name=\"sff-ver\" content=\"[^\"]*\">/<meta name=\"sff-ver\" content=\"$new\">/" public/index.html
sed -i -E "s/\?v=sff-v[0-9]+\"/?v=$new\"/g" public/index.html   # file addresses carry the version → no phone mixes old files with a new page
printf '{"v": "%s", "env": "prod", "tree": "%s", "staging": "%s"}' "$new" "$TREE" "$S_V" > public/version.json
git add -A && git commit -qm "${1:-Release $new}

Tested on staging as $S_V.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_018ARCFuJvgmd1yAgvAFCsAV"
git tag -a "$new" -m "Release $new (tested on staging as $S_V)"
# 4. production, in order (the server before the page that needs it). A step that fails stops here: fix, then run the
#    remaining ones by hand (the version is already committed – do not run this script again for the same release).
clean() { sed 's/\x1b\[[0-9;?]*[A-Za-z]//g'; }
step() { echo "→ $1"; if ! firebase deploy --project prod --only "$2" --non-interactive 2>&1 | clean | tail -3; then
           echo "✗ $1 failed – production is partly on $new; fix it, then: firebase deploy --project prod --only $2 (and the steps after it), git push origin HEAD:main $new"; exit 3; fi; }
# SFF_RULES_LAST=1 – a release whose new rules would cut off the app that is live now (the kid-pairing switch, docs/staging.md):
# the server and the page first, the rules last
if [ "${SFF_RULES_LAST:-}" = 1 ]; then
  step "functions" functions
  step "hosting" hosting:app
  step "rules + indexes" firestore
else
  step "rules + indexes" firestore
  step "functions" functions
  step "hosting" hosting:app
fi
echo "deployed $new"
# 5. back up to GitHub (retry on network errors) – a failed push stops with an error, it is never silent
pushed=0
for i in 1 2 3 4; do if git push -q origin HEAD:main "refs/tags/$new"; then pushed=1; break; fi; sleep $((2**i)); done
if [ "$pushed" != 1 ]; then
  echo ""; echo "✗✗✗ PUSH TO GITHUB FAILED – the site is on $new but GitHub is not. Fix and run: git push origin HEAD:main $new ✗✗✗"; exit 2
fi
git fetch -q origin main
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] && echo "pushed to GitHub (origin/main = $(git rev-parse --short HEAD), tag $new)" || { echo "✗ GitHub main differs from this copy after the push"; exit 2; }
