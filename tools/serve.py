"""Serve public/ for tests the way Firebase Hosting does: an address with no file behind it (/teach, …) gets index.html,
and every file gets the app's headers from firebase.json (target "app", source "**": Referrer-Policy, the CSP…).
The CSP is ENFORCED here (firebase.json may still have it as Content-Security-Policy-Report-Only), so a test sees a violation
as a failure; SFF_CSP=off serves without it.
Usage: python3 tools/serve.py [port]   (default 8765)

SFF_PACKED_TEST=1 – the existing tests on the PACKED copy (docs/full-app-plan.md): serves app/www (built by tools/build_app.sh)
in place of public/, so the app runs as the packed app does (SFF_PACKED: pubUrl / netGet, no service worker, its own Firebase
SDK, the phone's back…). Only what a test on localhost cannot have is changed, in index.html as it is served: the links and
the catalog point at this server (SFF_PUBLIC; /share/ – which stays on the site – comes from public/), the project is the
tests' one (no SFF_ENV_FORCE), the page's CSP is this server's header (the packed <meta> names only the staging hosts), and
Capacitor is tools/tests/_cap_browser.js."""
import http.server, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', 'public')
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
PACKED = os.environ.get('SFF_PACKED_TEST') == '1'
if PACKED:
    SITE = ROOT; ROOT = os.path.join(HERE, '..', 'app', 'www')
    if not os.path.isfile(os.path.join(ROOT, 'index.html')): sys.exit('app/www is missing – run tools/build_app.sh first')
def packed_index():
    s = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
    s, n1 = re.subn(r'<meta http-equiv="Content-Security-Policy"[^>]*>\n', '', s, count=1)
    s, n2 = re.subn(r'window\.SFF_ENV_FORCE="[a-z]+";', '', s, count=1)
    s, n3 = re.subn(r'window\.SFF_PUBLIC="[^"]*";', 'window.SFF_PUBLIC="http://localhost:%d";' % PORT, s, count=1)
    assert n1 == n2 == n3 == 1, 'app/www/index.html is not what tools/build_app.sh writes'
    return s.replace('<head>\n', '<head>\n<script src="/__cap_browser.js"></script>\n', 1).encode('utf-8')
def app_headers():
    cfg = json.load(open(os.path.join(HERE, '..', 'firebase.json')))
    h = cfg['hosting']; h = next((x for x in h if x.get('target') == 'app'), h[0]) if isinstance(h, list) else h
    out = []
    for rule in h.get('headers', []):
        if rule.get('source') != '**': continue
        for x in rule['headers']:
            k = x['key']
            if k == 'Content-Security-Policy-Report-Only': k = 'Content-Security-Policy'
            if k == 'Content-Security-Policy' and os.environ.get('SFF_CSP') == 'off': continue
            out.append((k, x['value']))
    return out
HEADERS = app_headers()

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def send_bytes(self, data, ctype):
        self.send_response(200); self.send_header('Content-Type', ctype); self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store'); self.end_headers()
        if self.command != 'HEAD': self.wfile.write(data)

    def packed(self):
        """True when the request was answered here (the packed copy's own cases)."""
        name = self.path.split('?')[0].split('#')[0]
        full = self.translate_path(self.path)
        if name == '/__cap_browser.js':
            self.send_bytes(open(os.path.join(HERE, 'tests', '_cap_browser.js'), 'rb').read(), 'text/javascript'); return True
        if name.startswith('/share/') and not os.path.exists(full):      # the catalog's sets stay on the site
            site = os.path.normpath(os.path.join(SITE, name.lstrip('/')))
            if site.startswith(os.path.normpath(SITE) + os.sep) and os.path.isfile(site):
                self.send_bytes(open(site, 'rb').read(), self.guess_type(site)); return True
        if name in ('/', '/index.html') or (not os.path.exists(full) and '.' not in os.path.basename(name)):
            self.send_bytes(packed_index(), 'text/html; charset=utf-8'); return True
        return False

    def do_GET(self):
        if PACKED and self.packed(): return
        super().do_GET()

    def do_HEAD(self):
        if PACKED and self.packed(): return
        super().do_HEAD()

    def send_head(self):
        path = self.translate_path(self.path)
        if not os.path.exists(path) and '.' not in os.path.basename(self.path.split('?')[0]):
            self.path = '/index.html'
        return super().send_head()

    def end_headers(self):
        for k, v in HEADERS: self.send_header(k, v)
        super().end_headers()

    def guess_type(self, path):
        return 'application/manifest+json' if path.endswith('.webmanifest') else super().guess_type(path)

    def log_message(self, *a):
        pass

http.server.ThreadingHTTPServer(('', PORT), H).serve_forever()
