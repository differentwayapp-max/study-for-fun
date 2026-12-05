// The packed app (app/, docs/full-app-prompt.md – stages 1–2): the screens are inside the app, the page's address is
// https://localhost, and the TEST app talks only to the staging project. This test builds app/www (tools/build_app.sh) and
// opens it at https://localhost with a made-up Capacitor (its plugins only write down what was asked); every address
// outside the app is refused unless the test answers it.
//  1. the files: no production project outside firebase-config.js's PROD block, no sw.js, the SDK is the app's own copy
//  2. a first start with no network (he / en): staging, the sign-in screen, no errors, no CSP violation, no service
//     worker, no manifest, nothing asked from gstatic or production
//  3. links that leave the app start with the site's address (pubUrl) – never localhost
//  4. the catalog comes from the site (netGet, the phone's own request), is kept, and with no network the kept copy shows;
//     a new phone with no network gets the copy packed with the app
//  5. "צריך לעדכן": version.json's minApp above this build → one screen with a button to the store; else nothing
//  6. the site itself is unchanged: there the helpers do what the code did before (needs the app served on 8765)
// Usage: python3 tools/serve.py 8765 &  →  node tools/tests/local_app_bundle.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..'), WWW = path.join(ROOT, 'app', 'www');
const APP = 'https://localhost', SITE = 'https://study-for-fun-staging.web.app', PROD = 'study-for-fun-7b03c';
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json', css: 'text/css', png: 'image/png', woff2: 'font/woff2', txt: 'text/plain', svg: 'image/svg+xml' };
const errs = [], ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);

(async () => {
  execFileSync(path.join(ROOT, 'tools', 'build_app.sh'), { stdio: 'inherit' });

  // ---- 1. the files
  console.log('1. the packed files');
  const files = walk(WWW), text = f => /\.(html|js|json|css|txt|webmanifest)$/.test(f) ? fs.readFileSync(f, 'utf8') : '';
  const cfgFile = path.join(WWW, 'firebase-config.js'), cfg = fs.readFileSync(cfgFile, 'utf8'), prodBlock = (cfg.match(/var PROD = \{[\s\S]*?\};/) || [''])[0];
  ok(files.filter(f => f !== cfgFile && text(f).includes(PROD)).length === 0, 'no file names the production project');
  ok(prodBlock.includes(PROD) && !cfg.replace(prodBlock, '').includes(PROD), 'firebase-config.js names it only inside its PROD block');
  ok(!fs.existsSync(path.join(WWW, 'sw.js')) && !files.some(f => /\.webmanifest$|assetlinks/.test(f)), 'no sw.js, no web manifest, no assetlinks');
  const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  ok(/window\.SFF_PACKED=true;window\.SFF_ENV_FORCE="staging";window\.SFF_PUBLIC="https:\/\/study-for-fun-staging\.web\.app";/.test(idx), 'index.html is marked: packed, staging, the site\'s address');
  ok(idx.indexOf('http-equiv="Content-Security-Policy"') > 0 && idx.indexOf('http-equiv="Content-Security-Policy"') < idx.indexOf('<script'), 'the CSP is a <meta> before the first script');
  const sdk = ['app', 'auth', 'firestore', 'functions'].map(m => path.join(WWW, 'vendor', 'firebase', `firebase-${m}.js`));
  ok(sdk.every(f => fs.existsSync(f) && fs.statSync(f).size > 5000 && !fs.readFileSync(f, 'utf8').includes('www.gstatic.com')), 'the Firebase SDK is packed, its imports are relative');
  const share = fs.readdirSync(path.join(WWW, 'share'));
  ok(share.length === 1 && share[0] === 'catalog.json', 'of the catalog only catalog.json comes along (a snapshot)');
  const src = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  ok((src.match(/location\.origin/g) || []).length === 5 && !/fetch\(\s*[`'"]\/share\//.test(src), 'public/index.html: no link built from location.origin, no direct fetch of /share/');

  // ---- the browser: https://localhost answers from app/www; the site answers only what the test gives it
  const b = await chromium.launch();
  const SITE_FILES = {}; let online = false, minApp = null;
  const open = async (lang, opts = {}) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, ignoreHTTPSErrors: true, serviceWorkers: 'allow' });
    const p = await ctx.newPage(), log = { asked: [], csp: [], errors: [], native: [] };
    p.on('pageerror', e => log.errors.push(e.message));
    p.on('console', m => { if (/Content Security Policy/i.test(m.text())) log.csp.push(m.text().slice(0, 200)); });
    await ctx.route('**/*', async r => {
      const u = new URL(r.request().url());
      if (u.origin === APP) {
        let f = path.join(WWW, decodeURIComponent(u.pathname)); if (u.pathname === '/' || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = u.pathname === '/' || !/\.\w+$/.test(u.pathname) ? path.join(WWW, 'index.html') : null;
        if (!f) return r.fulfill({ status: 404, body: '' });
        return r.fulfill({ status: 200, contentType: TYPES[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) });
      }
      log.asked.push(u.href);
      if (u.origin === SITE && online) {
        if (u.pathname === '/version.json') return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(minApp == null ? { v: 'sff-v999' } : { v: 'sff-v999', minApp }) });
        const body = SITE_FILES[u.pathname] !== undefined ? SITE_FILES[u.pathname] : (fs.existsSync(path.join(ROOT, 'public', u.pathname)) ? fs.readFileSync(path.join(ROOT, 'public', u.pathname)) : null);
        if (body != null) return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body });
        return r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: '' });
      }
      return r.abort('internetdisconnected');
    });
    await p.exposeFunction('__native', (plugin, method, arg) => { log.native.push([plugin, method, arg]); });
    await p.addInitScript(([lang, noCap]) => {
      try { localStorage.setItem('sff_lang', lang); } catch (e) {}
      if (noCap) return;
      // a made-up Capacitor: the request goes out of the page's own fetch (the test answers it), and is written down
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {
        CapacitorHttp: { get: async o => { window.__native('CapacitorHttp', 'get', o.url); const r = await fetch(o.url, { cache: 'no-store' }); return { status: r.status, data: await r.text(), headers: {} }; } },
      } };
    }, [lang, !!opts.noCap]);
    await p.goto(APP + '/', { waitUntil: 'load' });
    return { p, ctx, log };
  };

  // ---- 2. a first start with no network
  for (const lang of ['he', 'en']) {
    console.log(`2. first start with no network (${lang})`);
    const { p, ctx, log } = await open(lang);
    await p.waitForSelector('#fbLogin', { timeout: 20000 }).catch(() => {});
    await p.waitForTimeout(1500);
    const s = await p.evaluate(async () => ({
      env: window.SFF_ENV, project: window.SFF_FIREBASE_CONFIG.projectId, key: window.SFF_FIREBASE_CONFIG.apiKey, packed: window.SFF_PACKED, ver: window.SFF_APPVER,
      login: !!document.getElementById('fbLogin'), loginText: (document.getElementById('fbLogin') || {}).innerText || '', ribbon: !!document.getElementById('sffEnvRibbon'),
      apple: !!document.querySelector('#fbApple:not(.hidden)'), manifest: !!document.querySelector('link[rel=manifest]'),
      sw: navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).length : 0, upd: !!document.getElementById('appUpd'),
      splash: !!document.getElementById('splash'),
    }));
    ok(s.packed === true && s.env === 'staging' && s.project === 'study-for-fun-staging', `the app is packed and talks to staging (${s.env}, ${s.project})`);
    ok(/3190495801b082dbc6bb38|./.test(s.key) && !/DDHe8rCM/.test(s.key), 'the API key is not production\'s');
    ok(s.login && (lang === 'he' ? /Google/.test(s.loginText) && /[א-ת]/.test(s.loginText) : !/[א-ת]/.test(s.loginText.replace(/עב\s*$/, ''))), `the sign-in screen is up${lang === 'en' ? ', in English' : ''}`);
    ok(s.ribbon, 'the "סביבת בדיקות" ribbon shows');
    ok(!s.apple, 'no Apple button');
    ok(!s.manifest && s.sw === 0, 'no web manifest, no service worker');
    ok(!s.upd, 'no network → no "צריך לעדכן"');
    ok(log.errors.length === 0, 'no script error' + (log.errors.length ? ': ' + log.errors.join(' | ').slice(0, 300) : ''));
    ok(log.csp.length === 0, 'no CSP violation' + (log.csp.length ? ': ' + log.csp.join(' | ') : ''));
    const bad = log.asked.filter(u => /gstatic|7b03c|d-way\.app|googleapis\.com\/css|fonts\./.test(u));
    ok(bad.length === 0, 'nothing asked from gstatic or production' + (bad.length ? ': ' + bad.slice(0, 3).join(' ') : ''));
    const hosts = [...new Set(log.asked.map(u => new URL(u).host))];
    ok(hosts.every(h => /^(study-for-fun-staging\.web\.app|(firestore|identitytoolkit|securetoken)\.googleapis\.com|europe-west1-study-for-fun-staging\.cloudfunctions\.net)$/.test(h)), 'every address asked is staging\'s: ' + (hosts.join(', ') || 'none'));

    // ---- 3. links that leave the app
    if (lang === 'he') {
      console.log('3. links that leave the app');
      const l = await p.evaluate(() => ({ add: pubUrl('/?add=abc'), root: pubUrl('/'), net: netUrl('/share/catalog.json'), origin: location.origin }));
      ok(l.origin === 'https://localhost' && l.add === 'https://study-for-fun-staging.web.app/?add=abc' && l.root === 'https://study-for-fun-staging.web.app/', 'pubUrl gives the site\'s address, not ' + l.origin);
      ok(l.net === 'https://study-for-fun-staging.web.app/share/catalog.json', 'netUrl gives the site\'s address');
      const k = await p.evaluate(() => ({ pair: pairUrl('ABCD2345'), app: appUrl(), code: pairCodeOf(pairUrl('ABCD2345')) }));
      ok(k.pair === 'https://study-for-fun-staging.web.app/?pair=ABCD2345' && k.code === 'ABCD2345' && k.app === 'https://study-for-fun-staging.web.app/', 'a kid phone\'s barcode and the download link carry the site\'s address');
    }
    await ctx.close();
  }

  // ---- 4. the catalog
  console.log('4. the catalog: from the site, kept, shown with no network');
  {
    const real = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'share', 'catalog.json'), 'utf8')), first = real.sets[0].id;
    SITE_FILES['/share/catalog.json'] = JSON.stringify({ sets: [{ ...real.sets[0], title: 'FROM-THE-SITE' }] });
    online = true;
    const { p, ctx, log } = await open('he');
    await p.waitForSelector('#fbLogin', { timeout: 20000 }).catch(() => {});
    const a = await p.evaluate(async id => { const r = await netGet('/share/catalog.json?t=1'); const j = await r.json(); const s = await loadShare(id); return { ok: r.ok, title: j.sets[0].title, old: window.SFF_NET_OLD, qs: s.qs.length }; }, first);
    ok(a.ok && a.title === 'FROM-THE-SITE' && a.old === false, 'with a network the catalog is the site\'s');
    ok(a.qs > 0, `a catalog set opens from the site (${first}: ${a.qs} questions)`);
    ok(log.native.some(n => n[0] === 'CapacitorHttp' && n[2].startsWith(SITE + '/share/catalog.json')) && log.native.some(n => n[2].startsWith(`${SITE}/share/${first}.txt`)), 'through the phone\'s own request (CapacitorHttp), to the site\'s address');
    await p.waitForTimeout(300); online = false;
    const o = await p.evaluate(async id => { const r = await netGet('/share/catalog.json?t=2'); const j = await r.json(); const s = await loadShare(id);
      let miss = false; try { await netGet('/share/never-opened.txt'); } catch (e) { miss = true; }
      let ver = false; try { await netGet('/version.json'); } catch (e) { ver = true; }
      return { title: j.sets[0].title, old: window.SFF_NET_OLD, qs: s.qs.length, miss, ver, toast: [...document.querySelectorAll('.toast')].map(t => t.textContent).join('|') }; }, first);
    ok(o.title === 'FROM-THE-SITE' && o.old === true && o.qs === a.qs, 'no network: the kept catalog and the kept set show');
    ok(o.miss && o.ver, 'no network: a set never opened, and version.json, fail (nothing made up)');
    await ctx.close();
    // a new phone, never online: the snapshot packed with the app
    const n = await open('he'); await n.p.waitForSelector('#fbLogin', { timeout: 20000 }).catch(() => {});
    const s = await n.p.evaluate(async () => { const r = await netGet('/share/catalog.json'); return { n: (await r.json()).sets.length, old: window.SFF_NET_OLD }; });
    ok(s.n === real.sets.length && s.old === true, `a new phone with no network: the catalog packed with the app (${s.n} sets)`);
    // the saved copy is said on screen (the toast waits while the sign-in / intro is up – ask it directly)
    const said = await n.p.evaluate(async () => { document.getElementById('fbLogin')?.remove(); document.getElementById('intro')?.remove(); window.SFF_NET_OLD = false; await netGet('/share/catalog.json'); await new Promise(r => setTimeout(r, 200)); return [...document.querySelectorAll('.toast')].map(t => t.textContent).join('|'); });
    ok(/העותק השמור/.test(said), 'and the screen says so: "' + said.slice(0, 60) + '"');
    await n.ctx.close();
    // wipeLocal (signing out) drops the kept copies too
    online = true; const w = await open('he'); await w.p.waitForSelector('#fbLogin', { timeout: 20000 }).catch(() => {});
    const k = await w.p.evaluate(async () => { await netGet('/share/catalog.json'); await new Promise(r => setTimeout(r, 300)); const before = await caches.has('sff-net'); await wipeLocal(); return { before, after: await caches.has('sff-net') }; });
    ok(k.before && !k.after, 'wipeLocal drops the kept copies');
    await w.ctx.close(); online = false; delete SITE_FILES['/share/catalog.json'];
  }

  // ---- 5. "צריך לעדכן"
  console.log('5. "צריך לעדכן"');
  {
    const ver = +fs.readFileSync(path.join(WWW, 'app-version.txt'), 'utf8');
    for (const [lang, min, want] of [['he', ver + 1, true], ['en', ver + 1, true], ['he', ver, false], ['he', null, false]]) {
      online = true; minApp = min;
      const { p, ctx, log } = await open(lang);
      await p.waitForSelector(want ? '#appUpd' : '#fbLogin', { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(want ? 200 : 2500);
      const s = await p.evaluate(() => { const d = document.getElementById('appUpd'), a = document.getElementById('appUpdGo'); if (!d) return { shown: false };
        const r = d.getBoundingClientRect(), top = document.elementFromPoint(innerWidth / 2, 40); return { shown: true, text: d.innerText, href: a.href, target: a.target, full: r.width >= innerWidth && r.height >= innerHeight, onTop: d.contains(top) }; });
      if (want) ok(s.shown && s.full && s.onTop && /play\.google\.com\/store\/apps\/details\?id=app\.dway\.studyforfun/.test(s.href) && s.target === '_blank' && (lang === 'he' ? /יש גרסה חדשה/.test(s.text) && /לעדכון/.test(s.text) : /new version/i.test(s.text) && !/[א-ת]/.test(s.text)),
        `minApp ${min} > this build ${ver} (${lang}): one screen over everything, a button to the store`);
      else ok(!s.shown, min == null ? 'version.json without minApp: the app goes on' : `minApp ${min} = this build: the app goes on`);
      if (min == null) ok(log.errors.length === 0 && log.csp.length === 0, 'with a network: no script error, no CSP violation' + (log.errors.length + log.csp.length ? ': ' + [...log.errors, ...log.csp].join(' | ').slice(0, 300) : ''));
      await ctx.close();
    }
    // in the middle of a game the screen waits for its end
    online = true; minApp = ver + 5; const { p, ctx } = await open('he'); await p.waitForSelector('#appUpd', { timeout: 20000 }).catch(() => {});
    const g = await p.evaluate(async () => { document.getElementById('appUpd').remove(); const v = document.getElementById('vGame'); v.classList.remove('hidden'); document.dispatchEvent(new Event('visibilitychange'));
      await new Promise(r => setTimeout(r, 1500)); const during = !!document.getElementById('appUpd'); v.classList.add('hidden'); await new Promise(r => setTimeout(r, 1600)); return { during, after: !!document.getElementById('appUpd') }; });
    ok(!g.during && g.after, 'in a game: not over the game, right after it');
    await ctx.close(); online = false; minApp = null;
  }

  // ---- 6. the site is unchanged
  console.log('6. the site (tools/serve.py on 8765)');
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(), pe = [];
    p.on('pageerror', e => pe.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('sff_lang', 'he'); window.SFF_PUBLIC = 'https://evil.example'; window.SFF_APPVER = 1; });   // without SFF_PACKED these mean nothing
    let up = true; await p.goto('http://localhost:8765/', { waitUntil: 'load' }).catch(() => { up = false; });
    if (!up) ok(false, 'the app is not served on 8765 (python3 tools/serve.py 8765 &)');
    else {
      await p.waitForSelector('#fbLogin', { timeout: 20000 }).catch(() => {});
      const s = await p.evaluate(async () => ({ packed: window.SFF_PACKED, env: window.SFF_ENV, project: window.SFF_FIREBASE_CONFIG.projectId, pub: pubUrl('/?add=x'), net: netUrl('/share/catalog.json'),
        cat: (await (await netGet('/share/catalog.json')).json()).sets.length, upd: !!document.getElementById('appUpd'), manifest: !!document.querySelector('link[rel=manifest]'), sdk: performance.getEntriesByType('resource').some(e => /www\.gstatic\.com\/firebasejs/.test(e.name)) }));
      ok(s.packed === false && s.env === 'prod' && s.project === PROD, 'the site: not packed, its own project by its address');
      ok(s.pub === 'http://localhost:8765/?add=x' && s.net === '/share/catalog.json' && s.cat > 0, 'the site: pubUrl = its own address, netGet = a plain fetch');
      ok(!s.upd && s.manifest && s.sdk, 'the site: no "צריך לעדכן", the manifest and the SDK from gstatic as before');
      ok(pe.length === 0, 'the site: no script error' + (pe.length ? ': ' + pe.join(' | ').slice(0, 200) : ''));
    }
    await ctx.close();
  }

  console.log(JSON.stringify({ errs })); await b.close(); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
