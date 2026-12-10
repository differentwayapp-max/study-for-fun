#!/usr/bin/env bash
# Build the packed app's screens: public/ → app/www (never edit app/www by hand; it is not in git).
# The packed app (app/, Capacitor – docs/full-app-prompt.md) carries the screens inside it: no server.url, no service
# worker, the Firebase SDK is its own copy, and the page's address is https://localhost.
# Usage: tools/build_app.sh            the TEST app – talks only to the staging project (docs/staging.md)
#        tools/build_app.sh --sync     … and then `npm ci` + `cap sync android` in app/ (before a Gradle build)
# Only the test app exists for now: there is no way to build one that talks to production.
set -euo pipefail
cd "$(dirname "$0")/.."
SYNC=""; for a in "$@"; do case "$a" in --sync) SYNC=1;; *) echo "✗ unknown option $a"; exit 1;; esac; done
ENVN=staging
PID=$(python3 -I -c "import json;print(json.load(open('.firebaserc'))['projects']['$ENVN'])")
PUBLIC_URL="https://$PID.web.app"                       # SFF_PUBLIC: the links that leave the app, and the catalog
STORE_URL="https://play.google.com/store/apps/details?id=app.dway.studyforfun"
VER=$(grep -o "const VERSION = 'sff-v[0-9]*'" public/sw.js | grep -o '[0-9]*')      # the number tools/deploy.sh bumps
SDK=$(grep -o 'SFF_FIREBASE_SDK = "[0-9.]*"' public/firebase-config.js | grep -o '[0-9.]*')
[ -n "$VER" ] && [ -n "$SDK" ] || { echo "✗ could not read the version (public/sw.js) or the SDK version (public/firebase-config.js)"; exit 1; }
OUT=app/www
rm -rf "$OUT"; mkdir -p "$OUT/share" "$OUT/vendor/firebase"

# 1. the app's own files (no sw.js, no web manifests, no .well-known; the catalog's sets stay on the site –
#    only a snapshot of catalog.json comes along, for a first start with no network)
cp public/index.html public/i18n.js public/build-core.js public/kid-rest.js public/qrcode.js public/jsqr.js public/firebase-config.js "$OUT/"
cp public/guide.html public/privacy.html public/terms.html public/consent.html public/consent.json "$OUT/"
cp -R public/fonts public/icons "$OUT/"
cp app/webview-old.html "$OUT/webview-old.html"    # the screen for a phone whose Android System WebView is too old (capacitor.config.json)
cp public/share/catalog.json "$OUT/share/catalog.json"
echo "$VER" > "$OUT/app-version.txt"                    # the Android versionCode (app/android/app/build.gradle)

# 2. the Firebase SDK, the same version the site loads from gstatic: kept in app/.cache, its own imports made relative
CACHE="app/.cache/firebase-$SDK"; mkdir -p "$CACHE"
for m in app auth firestore functions; do
  f="$CACHE/firebase-$m.js"
  [ -s "$f" ] || curl -fsS --retry 3 -o "$f" "https://www.gstatic.com/firebasejs/$SDK/firebase-$m.js" || { rm -f "$f"; echo "✗ could not download firebase-$m.js $SDK"; exit 1; }
  sed "s#https://www.gstatic.com/firebasejs/$SDK/#./#g" "$f" > "$OUT/vendor/firebase/firebase-$m.js"
done

# 3. index.html: the environment + the CSP (no server headers inside an app) right after <head>
python3 -I - "$OUT/index.html" "$ENVN" "$PUBLIC_URL" "$VER" "$STORE_URL" "$PID" <<'PY'
import json, re, sys
path, env, public, ver, store, pid = sys.argv[1:7]
cfg = json.load(open('firebase.json')); h = cfg['hosting']
h = next((x for x in h if x.get('target') == 'app'), h[0]) if isinstance(h, list) else h
minwv = json.load(open('app/capacitor.config.json'))['android']['minWebViewVersion']
csp = next(x['value'] for r in h['headers'] if r['source'] == '**' for x in r['headers'] if x['key'].startswith('Content-Security-Policy'))
out = []
for d in [x.strip() for x in csp.split(';') if x.strip()]:
    name, *vals = d.split()
    if name == 'frame-ancestors': continue                       # not allowed in a <meta> policy
    # only this environment's project; the SDK is local (no gstatic), the sign-in is the phone's own (no Google pages)
    vals = [v for v in vals if not re.search(r'study-for-fun-', v) or pid in v]
    vals = [v for v in vals if 'gstatic.com' not in v and 'apis.google.com' not in v and 'accounts.google.com' not in v]
    if name == 'connect-src': vals.append(public)
    out.append(' '.join([name] + vals))
csp = '; '.join(out)
assert '"' not in csp
head = ('<meta http-equiv="Content-Security-Policy" content="%s">\n'
        '<script>/* written by tools/build_app.sh – the packed app */'
        'window.SFF_PACKED=true;window.SFF_ENV_FORCE=%s;window.SFF_PUBLIC=%s;window.SFF_APPVER=%d;window.SFF_STORE=%s;'
        # a web view older than the app supports (Capacitor checks it too – android.minWebViewVersion): one screen, never a white one
        '(function(){var m=/Chrome\\/(\\d+)/.exec(navigator.userAgent||"");if(m&&+m[1]<%d)location.replace("webview-old.html");})();</script>\n'
        % (csp, json.dumps(env), json.dumps(public), int(ver), json.dumps(store), minwv))
s = open(path, encoding='utf-8').read()
assert s.count('<head>\n') == 1
open(path, 'w', encoding='utf-8').write(s.replace('<head>\n', '<head>\n' + head))
PY

# 4. the test app never talks to production: its project id appears nowhere but firebase-config.js's PROD block
PROD=$(python3 -I -c "import json;print(json.load(open('.firebaserc'))['projects']['prod'])")
BAD=$(grep -rIl "$PROD" "$OUT" | grep -v "^$OUT/firebase-config.js$" || true)
[ -z "$BAD" ] || { echo "✗ the production project ($PROD) is named in: $BAD"; exit 1; }
python3 -I - "$OUT/firebase-config.js" "$PROD" <<'PY'
import re, sys
s = open(sys.argv[1], encoding='utf-8').read(); prod = sys.argv[2]
m = re.search(r'var PROD = \{.*?\};', s, re.S)
assert m and prod not in s.replace(m.group(0), ''), 'the production project is named outside the PROD block of firebase-config.js'
assert "window.SFF_ENV_FORCE === 'staging'" in s, 'firebase-config.js no longer reads SFF_ENV_FORCE'
PY
grep -q "window.SFF_ENV_FORCE=\"$ENVN\"" "$OUT/index.html" || { echo "✗ index.html is not marked $ENVN"; exit 1; }
! grep -rIq "www.gstatic.com" "$OUT/vendor" || { echo "✗ the packed SDK still imports from gstatic"; exit 1; }

echo "✓ app/www = sff-v$VER · $ENVN ($PID) · links: $PUBLIC_URL · $(du -sh "$OUT" | cut -f1)"
if [ -n "$SYNC" ]; then (cd app && npm ci --no-audit --no-fund >/dev/null && npx cap sync android | tail -3); fi
