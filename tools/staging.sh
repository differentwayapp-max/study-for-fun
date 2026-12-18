#!/usr/bin/env bash
# Deploy the committed code to the STAGING environment – everything production has: Firestore rules + indexes,
# Cloud Functions, the app's hosting. Every change goes here first; production gets only a tree that is live here
# (tools/deploy.sh checks the staging site's version.json). Plan and setup: docs/staging.md
# Usage: tools/staging.sh                 (any branch; the working tree must be clean and the commit on GitHub)
#        tools/staging.sh --hosting-only  (only the app's files – quicker while trying things; a release needs a full one)
#        tools/staging.sh --csp-enforce   (with either: the CSP ENFORCED on staging for this upload – to try the phones before the
#                                          site's header is renamed; the repository's firebase.json stays Report-Only)
set -euo pipefail
cd "$(dirname "$0")/.."
ONLY=""; CSPX=""
for a in "$@"; do case "$a" in --hosting-only) ONLY=1;; --csp-enforce) CSPX=1;; *) echo "✗ unknown option $a"; exit 1;; esac; done
PID=$(python3 -I -c "import json;print(json.load(open('.firebaserc'))['projects']['staging'])")
# 0. the staging project is really set up (docs/staging.md, step 1)
grep -q '"FILL_ME"' public/firebase-config.js && { echo "✗ public/firebase-config.js: STAGING still has FILL_ME – copy the staging web app's settings (docs/staging.md)"; exit 1; }
grep -q "projectId: \"$PID\"" public/firebase-config.js || { echo "✗ .firebaserc staging = $PID but public/firebase-config.js STAGING.projectId differs"; exit 1; }
grep -q "europe-west1-$PID.cloudfunctions.net" firebase.json || { echo "✗ firebase.json CSP does not list europe-west1-$PID.cloudfunctions.net"; exit 1; }
# 1. exactly a commit: nothing uncommitted, and the commit is on GitHub (so the release can find it)
[ -z "$(git status --porcelain)" ] || { echo "✗ uncommitted changes – commit (and push) first; staging gets a commit, nothing else"; git status --short | head; exit 1; }
git fetch -q origin || { echo "✗ git fetch failed"; exit 1; }
[ -n "$(git branch -r --contains HEAD)" ] || { echo "✗ HEAD is not on GitHub yet – push the branch first"; exit 1; }
COMMIT=$(git rev-parse HEAD); TREE=$(git rev-parse 'HEAD^{tree}'); BRANCH=$(git rev-parse --abbrev-ref HEAD)
# 2. a version of its own (next production number + rc + time) – phones on staging reload to it like on production
cur=$(grep -o "const VERSION = 'sff-v[0-9]*'" public/sw.js | grep -o '[0-9]*')
new="sff-v$((cur+1))-rc$(date -u +%m%d%H%M)"
restore() { git checkout -q -- public/sw.js public/index.html public/version.json public/.well-known/assetlinks.json firebase.json; }
trap restore EXIT          # the stamp is only for the upload – the repository never keeps an rc version
sed -i "s/const VERSION = 'sff-v$cur'/const VERSION = '$new'/" public/sw.js
sed -i "s/<meta name=\"sff-ver\" content=\"[^\"]*\">/<meta name=\"sff-ver\" content=\"$new\">/" public/index.html
sed -i -E "s/\?v=sff-v[0-9]+\"/?v=$new\"/g" public/index.html
FULL=true; [ -n "$ONLY" ] && FULL=false   # a release needs a full staging deploy of its tree (functions + rules too)
printf '{"v": "%s", "env": "staging", "commit": "%s", "tree": "%s", "full": %s, "branch": "%s", "at": "%s"}' \
  "$new" "$COMMIT" "$TREE" "$FULL" "$BRANCH" "$(date -u +%FT%TZ)" > public/version.json
# the test app (app/ – app.dway.studyforfun.dev, its debug key) opens this site's links: its entry is added to assetlinks.json
# for the upload only – the repository's file (production's) never lists it
python3 -I - <<'PY'
import json
p='public/.well-known/assetlinks.json'; a=json.load(open(p)); e=json.load(open('app/assetlinks-staging.json'))
a=[x for x in a if x['target'].get('package_name')!=e['target']['package_name']]+[e]
json.dump(a,open(p,'w'),indent=2)
PY
# --csp-enforce: the same policy, enforced – for this upload only (production keeps Report-Only until the owner renames it)
if [ -n "$CSPX" ]; then
  sed -i 's/"Content-Security-Policy-Report-Only"/"Content-Security-Policy"/' firebase.json
  grep -q '"Content-Security-Policy"' firebase.json || { echo "✗ --csp-enforce: no CSP header in firebase.json"; exit 1; }
  echo "→ the CSP is ENFORCED on staging for this upload"
fi
clean() { sed 's/\x1b\[[0-9;?]*[A-Za-z]//g'; }
if [ -z "$ONLY" ]; then
  echo "→ rules + indexes";  firebase deploy --project staging --only firestore --non-interactive 2>&1 | clean | tail -2
  echo "→ functions";        firebase deploy --project staging --only functions --non-interactive --force 2>&1 | clean | tail -3
fi
echo "→ hosting";            firebase deploy --project staging --only hosting:app --non-interactive 2>&1 | clean | tail -1
echo ""
echo "✓ staging = $new  ($BRANCH @ ${COMMIT:0:7}${ONLY:+, hosting only})  →  https://$PID.web.app"
echo "  next: the tests (tools/test_all.sh) + the checklist in docs/staging.md on a real phone; then release with tools/deploy.sh --tested"
