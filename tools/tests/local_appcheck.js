// App Check, ready but off (launch prep, 12.26): firebase-config.js's SFF_APPCHECK_KEY is empty → the app loads no App Check
// module (nothing changes); with a key the SDK's firebase-app-check.js loads and initializeAppCheck runs with reCAPTCHA
// Enterprise – under the ENFORCED CSP (tools/serve.py) with no violation for its hosts (www.google.com – the reCAPTCHA script /
// frame –, content-firebaseappcheck.googleapis.com). The packed app never loads it (it would need Play Integrity).
// Usage: the app served on 8765 (APP=… for another) → node tools/tests/local_appcheck.js
const { chromium } = require('playwright');
const APP = process.env.APP || 'http://localhost:8765/';
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  for (const kind of ['nokey', 'key', 'packed']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage();
    const reqs = [], viol = [];
    p.on('request', r => reqs.push(r.url()));
    p.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) viol.push(m.text().slice(0, 200)); });
    await p.addInitScript(k => { localStorage.setItem('sff_lang', 'he'); if (k === 'packed') { window.SFF_PACKED = true; window.SFF_PUBLIC = 'https://study-for-fun-staging.web.app'; }
      document.addEventListener('securitypolicyviolation', e => (window.__csp = window.__csp || []).push(`${e.violatedDirective} ${e.blockedURI}`)); }, kind);
    if (kind !== 'nokey') await p.route(/firebase-config\.js/, async r => { const res = await r.fetch(); const t = await res.text();
      await r.fulfill({ response: res, body: t.replace("window.SFF_APPCHECK_KEY = stg ? '' : '';", "window.SFF_APPCHECK_KEY = '6LcTESTKEYTESTKEYTESTKEYTESTKEYTESTKEY00';") }); });
    await p.goto(APP, { waitUntil: 'load' }); await p.waitForTimeout(4000);
    const R = await p.evaluate(() => ({ on: !!window.SFF_APPCHECK_ON, key: window.SFF_APPCHECK_KEY || '', csp: window.__csp || [] }));
    const ac = reqs.some(u => /firebase-app-check\.js/.test(u));
    if (kind === 'nokey') ok(!R.key && !ac && !R.on, 'no site key: no App Check module, nothing changes');
    if (kind === 'key') {
      ok(ac && R.on, 'a site key: firebase-app-check.js loads and initializeAppCheck runs');
      ok(reqs.some(u => /www\.google\.com\/recaptcha\/enterprise/.test(u)), 'reCAPTCHA Enterprise is asked for (www.google.com)');
    }
    if (kind === 'packed') ok(!ac && !R.on, 'the packed app: never (Play Integrity would be needed)');
    const v = [...viol, ...R.csp].filter(x => /google\.com|appcheck|recaptcha/i.test(x));
    ok(!v.length, `${kind}: no CSP violation for App Check's hosts (${v.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  await b.close();
  console.log(process.exitCode ? '\nFAILED' : '\nall passed');
})().catch(e => { console.error(e); process.exit(1); });
