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
//  7. stage 3: Google signs in through the phone's own sheet (the plugin gives a credential, the web SDK signs in with it –
//     no popup), only Google's button; the phone's back closes what is open, else the app goes to the background; the
//     Android project: dark icons on white bars, the splash, the sign-in plugin's settings, google-services.json not in git
//  8. stage 4: reading aloud and the share menu go to the phone's plugins under the browser's own names (speechSynthesis,
//     navigator.share), the icon's shortcuts come from Android (getLaunchUrl / appUrlOpen), a link out of the docs opens
//     outside, the daily reminder's plugin is there, the permissions are exactly the ones decided
//  9. stage 5: a link to the site's root that opened the app (the launch address / appUrlOpen) starts the page again with the
//     link's query – the same handlers as on the site (?pair= → kept for "של מי הטלפון הזה?", ?add=); only the site's own
//     address; in a game it waits; Android's filter is only "/" of the staging site, and staging.sh adds the test app to
//     the site's assetlinks.json for the upload only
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
  ok((src.match(/location\.origin/g) || []).length === 6 && !/fetch\(\s*[`'"]\/share\//.test(src), 'public/index.html: no link built from location.origin, no direct fetch of /share/');

  // ---- the browser: https://localhost answers from app/www; the site answers only what the test gives it
  const b = await chromium.launch();
  const SITE_FILES = {}; let online = false, minApp = null;
  const open = async (lang, opts = {}) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, ignoreHTTPSErrors: true, serviceWorkers: 'allow',
      userAgent: `Mozilla/5.0 (Linux; Android 14; SM-A546B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/${opts.chrome || 131}.0.0.0 Mobile Safari/537.36` });   // Android's web view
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
    await p.addInitScript(([lang, noCap, launch]) => {
      try { localStorage.setItem('sff_lang', lang); } catch (e) {}
      window.__launch = launch || '';
      if (noCap) return;
      // a made-up Capacitor: the request goes out of the page's own fetch (the test answers it), and is written down
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {
        CapacitorHttp: { get: async o => { window.__native('CapacitorHttp', 'get', o.url); const r = await fetch(o.url, { cache: 'no-store' }); return { status: r.status, data: await r.text(), headers: {} }; } },
        FirebaseAuthentication: { signInWithGoogle: async o => { window.__native('Auth', 'signInWithGoogle', JSON.stringify(o));
            if (window.__googleCancel) { const e = new Error('The user canceled the sign-in flow.'); e.code = 'canceled'; throw e; }
            return { credential: { providerId: 'google.com', idToken: 'TEST.ID.TOKEN' } }; },
          signInWithApple: async () => { window.__native('Auth', 'signInWithApple', ''); throw new Error('no'); }, signOut: async () => { window.__native('Auth', 'signOut', ''); } },
        App: { addListener: (ev, fn) => { window.__native('App', 'addListener', ev); if (ev === 'backButton') window.__phoneBack = fn; if (ev === 'appUrlOpen') window.__phoneUrl = fn; return Promise.resolve({ remove() {} }); },
          minimizeApp: async () => { window.__native('App', 'minimizeApp', ''); }, exitApp: async () => { window.__native('App', 'exitApp', ''); } },
      } };
      // Android's web view has no speech and no share menu of its own
      try { Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true, writable: true }); Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true, writable: true }); } catch (e) {}
      const P = window.Capacitor.Plugins, tts = window.__tts = { langs: ['en-US', 'en-GB', 'he-IL'], end: null };
      P.TextToSpeech = { speak: o => { window.__native('TTS', 'speak', JSON.stringify(o)); return new Promise((res, rej) => { tts.end = res; tts.fail = rej; if (!window.__ttsHold) setTimeout(res, 120); }); },
        stop: async () => { window.__native('TTS', 'stop', ''); }, getSupportedLanguages: async () => ({ languages: tts.langs }), getSupportedVoices: async () => ({ voices: [] }) };
      P.Share = { share: async o => { window.__native('Share', 'share', JSON.stringify(o)); if (window.__shareCancel) throw new Error('Share canceled'); return {}; } };
      P.LocalNotifications = { checkPermissions: async () => ({ display: 'prompt' }), requestPermissions: async () => { window.__native('LN', 'requestPermissions', ''); return { display: 'granted' }; }, schedule: async o => { window.__native('LN', 'schedule', JSON.stringify(o)); } };
      P.App.getLaunchUrl = async () => { window.__native('App', 'getLaunchUrl', ''); return window.__launch ? { url: window.__launch } : undefined; };
      window.open = (...a) => { window.__native('window', 'open', String(a[0])); return null; };
    }, [lang, !!opts.noCap, opts.launch || '']);
    await p.goto(APP + (opts.path || '/'), { waitUntil: 'load' });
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
      splash: !!document.getElementById('splash'), twa: document.documentElement.classList.contains('twa'), google: !!document.querySelector('#fbGoogle:not(.hidden), #fbGo'),
    }));
    ok(s.twa, 'the opening picture is the Android app\'s (html.twa)');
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

  // ---- 7. stage 3: sign-in, back, the Android project
  console.log('7. sign-in through the phone, the phone\'s back, the Android project');
  {
    const { p, ctx, log } = await open('he'); await p.waitForSelector('#fbLogin', { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(800);
    const posts = []; p.on('request', r => { if (/identitytoolkit/.test(r.url()) && r.method() === 'POST') posts.push([r.url(), r.postData() || '']); });
    const btn = await p.evaluate(() => { const e = document.getElementById('fbLogin'); return [...e.querySelectorAll('button')].filter(b => b.offsetParent && /Google/.test(b.innerText)).map(b => b.id); });
    ok(btn.length >= 1, 'a Google button on the sign-in screen: ' + btn.join(','));
    await p.evaluate(() => { window.__googleCancel = true; }); await p.click('#' + btn[0]); await p.waitForTimeout(700);
    let st = await p.evaluate(() => ({ err: (document.getElementById('fbErr') || {}).textContent || '', login: !!document.getElementById('fbLogin') }));
    ok(log.native.some(n => n[0] === 'Auth' && n[1] === 'signInWithGoogle' && /"skipNativeAuth":true/.test(n[2])), 'the button opens the phone\'s own Google sheet (the plugin, skipNativeAuth)');
    ok(st.login && /ההתחברות בוטלה|Sign-in was cancelled/.test(st.err) && !st.err.includes('⚠️') && posts.length === 0, `the sheet closed by the user: a calm line, no error, nothing sent ("${st.err}")`);   // (12.12: the calm line instead of silence)
    await p.evaluate(() => { window.__googleCancel = false; }); await p.click('#' + btn[0]); await p.waitForTimeout(2500);
    st = await p.evaluate(() => ({ err: (document.getElementById('fbErr') || {}).textContent || '' }));
    const idp = posts.find(x => /accounts:signInWithIdp/.test(x[0]));
    ok(idp && /id_token%3DTEST\.ID\.TOKEN|id_token=TEST\.ID\.TOKEN/.test(idp[1]) && /google\.com/.test(idp[1]), 'the credential it gave signs in through the web SDK (signInWithIdp, google.com)');
    ok(idp && /key=/.test(idp[0]) && !/DDHe8rCM/.test(idp[0]), 'with the staging project\'s key');
    ok(!log.native.some(n => n[0] === 'window') && !log.asked.some(u => /accounts\.google\.com|\/__\/auth\//.test(u)), 'no popup, no Google page inside the app');
    ok(/network/i.test(st.err), 'no network: the sign-in screen says so (' + st.err.slice(0, 60) + ')');
    ok(!log.native.some(n => n[1] === 'signInWithApple'), 'Apple is never asked');

    // the phone's back
    ok(log.native.some(n => n[0] === 'App' && n[1] === 'addListener' && n[2] === 'backButton'), 'the app listens to the phone\'s back');
    const back = async () => { await p.evaluate(() => window.__phoneBack({ canGoBack: false })); await p.waitForTimeout(450); };
    const mins = () => log.native.filter(n => n[1] === 'minimizeApp').length;
    await p.evaluate(() => openDoc('/privacy.html')); await p.waitForSelector('#docView'); await back();
    ok(!(await p.$('#docView')) && mins() === 0, 'back closes a page opened inside the app');
    await p.evaluate(() => { document.getElementById('fbLogin').remove(); openMenu(); }); await p.waitForTimeout(200);
    const menuOpen = await p.evaluate(() => !document.getElementById('sideMenu').classList.contains('hidden')); await back();
    ok(menuOpen && await p.evaluate(() => document.getElementById('sideMenu').classList.contains('hidden')) && mins() === 0, 'back closes the ☰ menu');
    const sure = p.evaluate(() => askSure({ title: 'בדיקה', yes: 'כן' })); await p.waitForTimeout(200); await back();
    ok((await sure) === false && mins() === 0, 'back answers "no" to a question');
    await p.evaluate(() => { go('family'); go('cat'); }).catch(() => {}); await p.waitForTimeout(400);
    const hadBack = await p.evaluate(() => !document.getElementById('topBack').classList.contains('hidden'));
    if (hadBack) { const v0 = await p.evaluate(() => VIEWS.find(v => !document.getElementById(v).classList.contains('hidden'))); await back();
      const v1 = await p.evaluate(() => VIEWS.find(v => !document.getElementById(v).classList.contains('hidden'))); ok(v0 !== v1 && mins() === 0, `back goes one screen back (${v0} → ${v1})`); }
    await p.evaluate(() => { VIEWS.forEach(v => document.getElementById(v).classList.add('hidden')); document.getElementById('vGame').classList.remove('hidden'); window.__q = 0; window.quitGame = () => { window.__q++; document.getElementById('vGame').classList.add('hidden'); }; document.getElementById('topBack').classList.add('hidden'); });
    await back(); ok(await p.evaluate(() => window.__q) === 1 && mins() === 0, 'back in a game = its ✕');
    await back(); ok(mins() === 1 && !log.native.some(n => n[1] === 'exitApp'), 'nothing left to close: the app goes to the background (not closed)');
    ok(log.errors.length === 0, 'no script error' + (log.errors.length ? ': ' + log.errors.join(' | ').slice(0, 300) : ''));
    await ctx.close();

    const A = path.join(ROOT, 'app'), rd = f => fs.readFileSync(path.join(A, f), 'utf8'), cap = JSON.parse(rd('capacitor.config.json'));
    ok(cap.plugins.SystemBars.style === 'LIGHT' && /name="android:windowBackground">@color\/white/.test(rd('android/app/src/main/res/values/styles.xml')), 'the bars: dark icons (style LIGHT) on a white window');
    ok(cap.plugins.FirebaseAuthentication.skipNativeAuth === true && String(cap.plugins.FirebaseAuthentication.providers) === 'google.com' && /rgcfaIncludeGoogle = true/.test(rd('android/variables.gradle')), 'the sign-in plugin: Google only, the web SDK signs in');
    ok(!cap.server || !cap.server.url, 'still no server.url');
    const tracked = execFileSync('git', ['ls-files', 'app'], { cwd: ROOT, encoding: 'utf8' });
    ok(!/google-services\.json/.test(tracked) && /study-for-fun-staging/.test(rd('android/app/build.gradle')), 'google-services.json is not in git; the build takes only the staging project\'s');
    ok(fs.existsSync(path.join(WWW, 'jsqr.js')), 'the barcode reader (jsqr.js) is packed');
  }

  // ---- 8. stage 4
  console.log('8. reading aloud, share, shortcuts, links out, permissions');
  {
    const { p, ctx, log } = await open('he', { launch: SITE + '/?go=track' }); await p.waitForSelector('#fbLogin', { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(600);
    const calls = (pl, m) => log.native.filter(n => n[0] === pl && (!m || n[1] === m));
    const sp = await p.evaluate(async () => { const out = { tts: window.SFF_TTS, voices: speechSynthesis.getVoices().map(v => v.lang).join(), heVoice: hasVoice(/^(he|iw)/i) };
      const ev = []; const u = new SpeechSynthesisUtterance('cat'); u.lang = 'en-US'; u.rate = .8; u.onstart = () => ev.push('start'); u.onend = () => ev.push('end'); u.onerror = e => ev.push('error:' + e.error);
      speechSynthesis.speak(u); out.speakingNow = speechSynthesis.speaking; await new Promise(r => setTimeout(r, 400)); out.ev1 = ev.join(); out.speakingAfter = speechSynthesis.speaking;
      // two in a row are said one after the other
      const order = []; ['one', 'two'].forEach(t => { const x = new SpeechSynthesisUtterance(t); x.lang = 'en-US'; x.onend = () => order.push(t); speechSynthesis.speak(x); }); out.pending = speechSynthesis.pending;
      await new Promise(r => setTimeout(r, 500)); out.order = order.join();
      // stopped in the middle
      window.__ttsHold = true; const ev2 = []; const h = new SpeechSynthesisUtterance('a long sentence'); h.lang = 'en-US'; h.onend = () => ev2.push('end'); h.onerror = e => ev2.push('error:' + e.error);
      speechSynthesis.speak(h); await new Promise(r => setTimeout(r, 50)); speechSynthesis.cancel(); window.__tts.end(); await new Promise(r => setTimeout(r, 100)); out.ev2 = ev2.join(); out.afterCancel = speechSynthesis.speaking; window.__ttsHold = false;
      // a language the phone has no voice for
      const ev3 = []; const f = new SpeechSynthesisUtterance('bonjour'); f.lang = 'fr-FR'; f.onstart = () => ev3.push('start'); f.onerror = e => ev3.push('error:' + e.error); speechSynthesis.speak(f); await new Promise(r => setTimeout(r, 100)); out.ev3 = ev3.join();
      // the silent utterance that opens the sound
      const z = new SpeechSynthesisUtterance(' '); z.volume = 0; let zEnd = false; z.onend = () => { zEnd = true; }; speechSynthesis.speak(z); await new Promise(r => setTimeout(r, 60)); out.zEnd = zEnd;
      return out; });
    const said = calls('TTS', 'speak').map(n => JSON.parse(n[2]));
    ok(sp.tts === 'phone' && sp.voices === 'en-US,en-GB,he-IL' && sp.heVoice, 'speechSynthesis is the phone\'s text-to-speech; its languages are the voices (' + sp.voices + ')');
    ok(said[0] && said[0].text === 'cat' && said[0].lang === 'en-US' && said[0].rate === .8 && sp.speakingNow && sp.ev1 === 'start,end' && !sp.speakingAfter, 'a word is said by the phone in its language and rate; onstart, then onend');
    ok(sp.pending && sp.order === 'one,two', 'two utterances are said one after the other');
    ok(sp.ev2 === 'error:interrupted' && !sp.afterCancel && calls('TTS', 'stop').length >= 1, 'cancel() stops the phone and ends the utterance as a browser does');
    ok(sp.ev3 === 'error:language-unavailable' && !said.some(x => x.lang === 'fr-FR'), 'no voice for the language: onerror, nothing said');
    ok(sp.zEnd && !said.some(x => !x.text.trim()), 'the silent opening utterance is not sent to the phone');
    // the app's own helpers: a listening set says the word, and shows it when the phone cannot
    const ls = await p.evaluate(async () => { const before = (window.__n = 0); sayWord('apple'); await new Promise(r => setTimeout(r, 300)); return { can: typeof listenSay === 'function' }; });
    ok(calls('TTS', 'speak').some(n => /"text":"apple"/.test(n[2]) && /"rate":0\.85/.test(n[2])), 'the game\'s 🔊 (sayWord) reaches the phone');

    // share
    const sh = await p.evaluate(async () => { const out = { can: typeof CAN_SHARE !== 'undefined' && CAN_SHARE };
      const a = document.createElement('a'); a.className = 'wa'; a.href = 'https://wa.me/?text=' + encodeURIComponent('שלום https://study-for-fun-staging.web.app/'); a.textContent = '💬 שליחה בוואטסאפ'; document.body.appendChild(a);
      await new Promise(r => setTimeout(r, 120)); out.label = a.textContent; a.click(); await new Promise(r => setTimeout(r, 150));
      window.__shareCancel = true; a.click(); await new Promise(r => setTimeout(r, 150)); a.remove(); return out; });
    const shared = calls('Share', 'share').map(n => JSON.parse(n[2]));
    ok(sh.can && /שיתוף/.test(sh.label) && shared.length === 2 && /^שלום https:\/\/study-for-fun-staging/.test(shared[0].text), 'a WhatsApp link with no number opens the phone\'s share menu with the same text (' + sh.label + ')');
    ok(!log.native.some(n => n[0] === 'window'), 'closing the share menu opens nothing else');

    // the icon's shortcuts
    ok(calls('App', 'getLaunchUrl').length === 1 && log.native.some(n => n[0] === 'App' && n[2] === 'appUrlOpen'), 'the app asks Android which address opened it, and listens while open');
    const g = await p.evaluate(async () => { const seen = []; const real = window.go; window.SFF_ROLE = 'owner'; window.__setsGot = true; document.getElementById('fbLogin').remove(); window.go = v => { seen.push(v); };
      await new Promise(r => setTimeout(r, 1300)); return { seen: seen.join(), name: window.name }; });
    ok(/stats/.test(g.seen) && /^sffL:/.test(g.name), 'opened from the "מעקב" shortcut: the tracking screen, once (' + g.seen + ')');
    ok(log.errors.length === 0 && log.csp.length === 0, 'no script error, no CSP violation' + (log.errors.length + log.csp.length ? ': ' + [...log.errors, ...log.csp].join(' | ').slice(0, 300) : ''));

    // a link out of the privacy page
    await p.evaluate(() => openDoc('/privacy.html')); await p.waitForSelector('#dvFrame'); await p.waitForTimeout(700);
    const fr = p.frames().find(f => /privacy\.html/.test(f.url()));
    const ext = fr ? await fr.evaluate(() => { const a = [...document.querySelectorAll('a[href]')].find(x => /^(https?:|mailto:)/.test(x.getAttribute('href')) && new URL(x.href).origin !== location.origin); return a ? a.href : ''; }) : '';
    if (ext) { let went = ''; await ctx.route(u => u.href === ext || u.href.startsWith(ext.split('?')[0]), r => { went = r.request().url(); return r.abort(); });
      p.on('framenavigated', f => { if (f === p.mainFrame()) went = went || f.url(); });
      const top = new Promise(r => p.once('request', q => r(q))).catch(() => {});
      await fr.evaluate(h => { const a = [...document.querySelectorAll('a[href]')].find(x => x.href === h); a.click(); }, ext).catch(() => {}); await p.waitForTimeout(600);
      const inFrame = p.frames().some(f => f !== p.mainFrame() && f.url().startsWith(ext.split('#')[0]) );
      ok(!inFrame, 'a link out of the privacy page does not open inside its window (' + ext.slice(0, 50) + ')'); }
    else ok(true, 'the privacy page has no link out (nothing to check)');
    await ctx.close();

    const A = path.join(ROOT, 'app'), rd = f => fs.readFileSync(path.join(A, f), 'utf8'), man = rd('android/app/src/main/AndroidManifest.xml');
    const perms = (man.match(/<uses-permission[^>]*>/g) || []).filter(x => !/tools:node="remove"/.test(x)).map(x => x.replace(/.*name="android\.permission\./, '').replace(/".*/, '')).sort();
    ok(perms.join() === 'CAMERA,INTERNET,POST_NOTIFICATIONS,VIBRATE', 'the app\'s own permissions: ' + perms.join(', '));
    ok(/SCHEDULE_EXACT_ALARM" tools:node="remove"/.test(man), 'the exact-alarm permission of the reminders plugin is taken out');
    const sc = rd('android/app/src/main/res/xml/shortcuts.xml');
    ok(/\?go=continue/.test(sc) && /\?go=track/.test(sc) && /shortcuts/.test(man) && !sc.includes(PROD), 'the icon has the two shortcuts (continue, tracking)');
    const pk = JSON.parse(rd('package.json')).dependencies;
    ok(['@capacitor-community/text-to-speech', '@capacitor/share', '@capacitor/local-notifications'].every(k => pk[k] && /^\d/.test(pk[k])), 'the plugins are in, at fixed versions');
  }

  // ---- 9. stage 5: deep links
  console.log('9. deep links');
  {
    // the app opened by a barcode read with the phone's camera
    const { p, ctx, log } = await open('he', { launch: SITE + '/?pair=abcd2345' }); await p.waitForSelector('#fbLogin', { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(1200);
    const a = await p.evaluate(() => ({ url: location.href, pair: sessionStorage.getItem('sff_pair'), name: window.name }));
    ok(a.pair === 'ABCD2345' && a.url === APP + '/', 'opened by /?pair=…: the code is kept for the adult\'s app, the address is clean again (' + a.url + ')');
    ok(log.native.filter(n => n[1] === 'getLaunchUrl').length === 2 && /^sffL:/.test(a.name), 'the page started again once with the link (no loop)');
    // while the app is open: a set's link
    await p.evaluate(u => window.__phoneUrl({ url: u }), SITE + '/?add=math4'); await p.waitForTimeout(1500); await p.waitForSelector('#fbLogin', { timeout: 20000 }).catch(() => {});
    const b = await p.evaluate(() => ({ add: sessionStorage.getItem('sff_add'), url: location.href }));
    ok(b.add === 'math4', 'a set\'s link while the app is open (appUrlOpen) reaches its handler (' + b.add + ')');
    // not the site's address, not its root, no query
    const loads = () => log.native.filter(n => n[1] === 'getLaunchUrl').length, n0 = loads();
    for (const u of ['https://evil.example/?pair=ZZZZ9999', SITE + '/guide.html?pair=ZZZZ9999', 'http://study-for-fun-staging.web.app/?pair=ZZZZ9999', SITE + '/', 'not a url']) await p.evaluate(u => window.__phoneUrl({ url: u }), u);
    await p.waitForTimeout(900);
    ok(loads() === n0 && await p.evaluate(() => sessionStorage.getItem('sff_pair')) !== 'ZZZZ9999', 'another address, another page, http or no query: nothing happens');
    // in the middle of a game the link waits
    const g = await p.evaluate(async u => { const v = document.getElementById('vGame'); v.classList.remove('hidden'); window.__phoneUrl({ url: u }); await new Promise(r => setTimeout(r, 1000)); const during = location.search; v.classList.add('hidden'); return during; }, SITE + '/?add=sci7');
    await p.waitForTimeout(1800); await p.waitForSelector('#fbLogin', { timeout: 20000 }).catch(() => {});
    ok(g === '' && await p.evaluate(() => sessionStorage.getItem('sff_add')) === 'sci7', 'in a game the link waits for the game\'s end');
    ok(log.errors.length === 0 && log.csp.length === 0, 'no script error, no CSP violation' + (log.errors.length + log.csp.length ? ': ' + [...log.errors, ...log.csp].join(' | ').slice(0, 300) : ''));
    await ctx.close();

    const A = path.join(ROOT, 'app'), rd = f => fs.readFileSync(path.join(A, f), 'utf8'), man = rd('android/app/src/main/AndroidManifest.xml');
    const f = (man.match(/<intent-filter android:autoVerify="true">[\s\S]*?<\/intent-filter>/) || [''])[0], data = f.match(/<data [^>]*>/g) || [];
    ok(data.length === 1 && /android:scheme="https"/.test(data[0]) && /android:host="study-for-fun-staging\.web\.app"/.test(data[0]) && /android:path="\/"/.test(data[0]) && !man.includes(PROD) && !/d-way\.app/.test(man), 'Android gives the app only the staging site\'s root address');
    const e = JSON.parse(rd('assetlinks-staging.json')), live = fs.readFileSync(path.join(ROOT, 'public', '.well-known', 'assetlinks.json'), 'utf8'), sh = fs.readFileSync(path.join(ROOT, 'tools', 'staging.sh'), 'utf8');
    ok(e.target.package_name === 'app.dway.studyforfun.dev' && e.target.sha256_cert_fingerprints.length === 1 && !live.includes('studyforfun.dev') && /assetlinks-staging\.json/.test(sh) && /checkout -q -- [^\n]*assetlinks\.json/.test(sh),
      'the test app is added to assetlinks.json only in a staging upload – the repository\'s file does not list it');
    const fp = execFileSync('keytool', ['-list', '-v', '-keystore', path.join(A, 'android', 'sff-debug.keystore'), '-storepass', 'android'], { encoding: 'utf8' }).match(/SHA256:\s*([0-9A-F:]+)/);
    ok(fp && fp[1] === e.target.sha256_cert_fingerprints[0], 'its fingerprint is the test key\'s');
  }

  // ---- 10. a web view older than the app supports: one screen, never a white one
  console.log('10. an old Android System WebView');
  {
    const cap = JSON.parse(fs.readFileSync(path.join(ROOT, 'app', 'capacitor.config.json'), 'utf8')), page = fs.readFileSync(path.join(WWW, 'webview-old.html'), 'utf8');
    ok(cap.android.minWebViewVersion === 80 && cap.server && cap.server.errorPath === 'webview-old.html' && !cap.server.url, 'Capacitor: under Chrome 80 the app opens webview-old.html (and still no server.url)');
    const js = (page.match(/<script>([\s\S]*?)<\/script>/) || [])[1] || '';
    ok(js && !/=>|\bconst\b|\blet\b|`|\?\.|\?\?|async|await/.test(js) && !/var\(--|\bgap:|inset|:has\(|dvh|aspect-ratio|display:\s*(grid|flex)/.test(page) && !/<script[^>]+src=|<link/.test(page),
      'the page is one file of plain old JavaScript and CSS (an old web view reads it)');
    for (const lang of ['he', 'en']) {
      const { p, ctx, log } = await open(lang, { chrome: 74 });
      await p.waitForURL(/webview-old\.html$/, { timeout: 8000 }).catch(() => {});
      const s = await p.evaluate(() => ({ at: location.pathname, dir: document.documentElement.dir, h: document.getElementById('t').textContent, x: document.getElementById('x').textContent,
        links: [...document.querySelectorAll('a')].map(a => a.href), btn: [...document.querySelectorAll('a')].map(a => a.textContent),
        fits: document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('a')].every(a => { const r = a.getBoundingClientRect(); return r.height >= 44 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }),
        app: !!document.getElementById('fbLogin') }));
      ok(s.at === '/webview-old.html' && !s.app, `${lang}: Chrome 74 → the update screen in place of the app`);
      ok(lang === 'he' ? s.dir === 'rtl' && /צריך לעדכן/.test(s.h) && /Android System WebView/.test(s.x) && !/[A-Za-z]{3,}/.test(s.h) : s.dir === 'ltr' && /needs an update/.test(s.h) && !/[\u0590-\u05ff]/.test(s.h + s.x + s.btn.join('')),
        `${lang}: in the phone's language – "${s.h}"`);
      ok(s.links.length === 2 && s.links[0] === 'https://play.google.com/store/apps/details?id=com.google.android.webview' && s.links[1] === 'https://play.google.com/store/apps/details?id=com.android.chrome' && s.fits,
        `${lang}: two buttons to the store (the component, Chrome), whole on the screen`);
      ok(log.errors.length === 0 && log.csp.length === 0 && !log.asked.length, `${lang}: no script error, nothing asked of the network` + (log.errors.length ? ': ' + log.errors.join(' | ').slice(0, 200) : ''));
      await ctx.close();
    }
    for (const v of [80, 131]) { const { p, ctx } = await open('he', { chrome: v }); await p.waitForSelector('#fbLogin', { timeout: 20000 }).catch(() => {});
      ok(await p.evaluate(() => location.pathname === '/' && !!document.getElementById('fbLogin')), `Chrome ${v}: the app itself`); await ctx.close(); }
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
