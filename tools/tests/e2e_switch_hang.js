// A family switch that hangs on an iPhone ("עוברים משפחה…" forever, 4.12) – local emulators (firestore,auth).
//  1. switchTo closes Firestore (terminate) BEFORE the reload (a spy on __sffTerminate + pagehide, kept in sessionStorage);
//  2. Firestore's IndexedDB never answers → "הטעינה נתקעה" within 15 s (the sign-in time not counted) → "לנסות שוב" starts once
//     from memory (sff_memcache), still signed in, and reaches the family's home; that start logs the stuck one (errlog 'boot', the uid only);
//  3. a normal switch between two families, back and forth 3 times: quick, no card.
// (Named e2e_: it needs the emulators – test_all runs local_* without them.)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const errs = [], ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
  const open = async (who, name, url = 'http://localhost:8765/', extra) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); const p = await c.newPage();
    p.on('pageerror', e => console.log('pageerror', e.message));
    await p.addInitScript(g => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; window.SFF_TEST_GOOGLE = g; localStorage.setItem('sff_lang', 'he'); window.SFF_BOOT_GUARD_MS = 15000; },
      { sub: who, email: who + '@t.local', email_verified: true, name });
    // the spy: every terminate and every page leave, in order (sessionStorage survives the reload)
    await p.addInitScript(() => {
      const log = k => { try { const a = JSON.parse(sessionStorage.getItem('spy') || '[]'); a.push([k, Date.now()]); sessionStorage.setItem('spy', JSON.stringify(a)); } catch (e) {} };
      let fn; Object.defineProperty(window, '__sffTerminate', { configurable: true, get: () => fn, set: v => { fn = () => { log('term'); return Promise.resolve(v()).then(() => log('termDone')); }; } });
      window.addEventListener('pagehide', () => log('unload'));
    });
    if (extra) await p.addInitScript(extra);
    await p.goto(url, { waitUntil: 'load' }); await p.waitForTimeout(2500); if (await p.$('#fbGo')) await p.click('#fbGo');
    return p;
  };
  const ready = p => p.waitForFunction(() => window.SFF_ROLE && window.__sffDone && window.__sffStage === 'ready', null, { timeout: 25000 });

  console.log('1. switchTo: terminate before reload');
  const O = await open('owner', 'טליה'); await ready(O); await O.waitForTimeout(1500);
  await O.evaluate(() => { kids.push({ id: 'k1', name: 'בן', grade: 6, color: '#2F6BFF' }); saveKids(); }); await O.waitForTimeout(1500);
  const inv = await O.evaluate(() => window.__sffFamily.invite('admin', 'רן', []));
  // wait until the kids list is in the cloud (the emulator's admin view) – a family with a kid is a real one, never hidden
  const kidsInCloud = async (p, n) => { const fid = await p.evaluate(() => window.__sffFamily.famId);
    for (let i = 0; i < 60; i++) { const r = await fetch(`http://127.0.0.1:8080/v1/projects/study-for-fun-7b03c/databases/(default)/documents/families/${fid}/fam/kids`, { headers: { Authorization: 'Bearer owner' } });
      if (r.ok && (((await r.json()).fields || {}).list?.arrayValue?.values || []).length >= n) return; await p.waitForTimeout(250); } };
  // the dad has a real family of his own (with a kid) before he joins hers – an invited adult gets no empty family of their own (4.12)
  const D = await open('dad', 'רן'); await ready(D); await D.waitForTimeout(1000);
  await D.evaluate(() => { kids.push({ id: 'd1', name: 'יואב', grade: 2, color: '#24C78E' }); saveKids(); }); await kidsInCloud(D, 1); await D.close();
  const P = await open('dad', 'רן', inv); await ready(P); await P.waitForTimeout(1500);
  const fams = await P.evaluate(() => window.SFF_FAMS.map(f => f.id)); const own = await P.evaluate(() => window.__sffFamily.famId);
  ok(fams.length === 2, 'the adult has two families (' + fams.length + ')');
  let stuckSeen = false; const watch = setInterval(async () => { try { if (await P.$('#bootStuck')) stuckSeen = true; } catch (e) {} }, 200);
  const times = [];
  for (let i = 0; i < 6; i++) {
    const cur = await P.evaluate(() => window.__sffFamily.famId), to = fams.find(f => f !== cur);
    await P.evaluate(() => sessionStorage.removeItem('spy'));
    const t0 = Date.now();
    await P.evaluate(id => window.__sffFamily.switchTo(id), to);
    await P.waitForEvent('load', { timeout: 10000 }); await ready(P);
    const fam = await P.evaluate(() => window.__sffFamily.famId); times.push(Date.now() - t0);
    const spy = await P.evaluate(() => JSON.parse(sessionStorage.getItem('spy') || '[]').map(x => x[0]).join(','));
    if (i === 0) ok(/^term,termDone,unload/.test(spy), 'terminate is called and finishes before the page leaves (' + spy + ')');
    else if (!/^term,termDone,unload/.test(spy)) ok(false, `switch ${i + 1}: ${spy}`);
    if (fam !== to) ok(false, `switch ${i + 1} landed on ${fam}, not ${to}`);
    await P.waitForTimeout(400);
  }
  clearInterval(watch);
  ok(!stuckSeen && !(await P.$('#bootStuck')), '6 switches (3 back and forth): never "הטעינה נתקעה"');
  ok(Math.max(...times) < 9000, 'each switch is quick: ' + times.map(t => (t / 1000).toFixed(1) + 's').join(' '));
  ok(await P.evaluate(() => { const r = JSON.parse(localStorage.getItem('sff_boot') || '{}'); return r.stage === 'ready'; }), 'sff_boot: the last start reached ready');
  ok(await P.evaluate(() => !(JSON.parse(localStorage.getItem('sff_errlog') || '[]')).some(r => r.where === 'boot')), 'a normal switch logs nothing');

  console.log('2. Firestore\'s IndexedDB never answers');
  const H = await open('owner', 'טליה', 'http://localhost:8765/', () => {
    if (sessionStorage.getItem('nohang')) return;
    const o = indexedDB.open.bind(indexedDB);
    indexedDB.open = function (name, v) { if (/^firestore\//.test(String(name))) return { set onsuccess(f) {}, set onerror(f) {}, set onupgradeneeded(f) {}, set onblocked(f) {}, addEventListener() {}, removeEventListener() {} }; return o(name, v); };
  });
  const tS = Date.now();
  await H.waitForSelector('#bootStuck', { timeout: 20000 }).catch(() => {});
  const shown = await H.$('#bootStuck'), dt = Date.now() - tS;
  ok(!!shown && dt <= 16500, `"הטעינה נתקעה" shows (${(dt / 1000).toFixed(1)}s after the sign-in; stage ${await H.evaluate(() => window.__sffStage)})`);
  ok(await H.evaluate(() => /הטעינה נתקעה/.test(document.getElementById('bootStuck')?.innerText || '') && !!document.getElementById('bootRetry')), 'the card: the title and "לנסות שוב"');
  ok(await H.evaluate(() => { const r = JSON.parse(localStorage.getItem('sff_boot') || '{}'); return r.stage !== 'ready' && r.stuck === 1; }), 'sff_boot keeps the stuck start');
  if (shown) {
    await H.click('#bootRetry'); await H.waitForEvent('load', { timeout: 10000 }).catch(() => {});
    await ready(H).catch(() => {}); await H.waitForFunction(() => kids.length > 0, null, { timeout: 10000 }).catch(() => {});
    const R = await H.evaluate(() => ({ role: window.SFF_ROLE, mem: window.SFF_MEMCACHE, card: !!document.getElementById('bootStuck'), login: !!document.getElementById('fbLogin'),
      fam: window.__sffFamily && window.__sffFamily.famId, kids: kids.map(k => k.name), home: !document.getElementById('vHome')?.classList.contains('hidden') || !document.getElementById('vKid')?.classList.contains('hidden') }));
    ok(/^(parent|owner)$/.test(R.role) && R.mem === true && !R.card && !R.login, 'the retry starts from memory, still signed in, no card: ' + JSON.stringify(R));
    ok(R.kids.includes('בן'), 'it reaches the family (its kid is there)');
    await H.waitForTimeout(2500);
    const L = await H.evaluate(() => (JSON.parse(localStorage.getItem('sff_errlog') || '[]')).find(r => r.where === 'boot'));
    ok(L && /stage (firestore|role|auth)/.test(L.msg) && /card · retry/.test(L.msg) && L.by && !/@|טליה/.test(L.by + L.msg), 'the stuck start is logged once, the uid only: ' + JSON.stringify(L && { msg: L.msg, by: L.by }));
    // the next start (no reason to stay in memory) is a normal one
    await H.evaluate(() => sessionStorage.setItem('nohang', '1')); await H.reload(); await ready(H);
    ok(await H.evaluate(() => window.SFF_MEMCACHE === false && window.SFF_IDB === true), 'the next start uses IndexedDB again');
  }
  console.log('3. the app closed on the sign-in screen is not a stuck start');
  { const c = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage();
    await p.addInitScript(g => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; window.SFF_TEST_GOOGLE = g; localStorage.setItem('sff_lang', 'he'); window.SFF_BOOT_GUARD_MS = 15000; },
      { sub: 'mom3', email: 'mom3@t.local', email_verified: true, name: 'אמא' });
    await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForSelector('#fbGo', { timeout: 20000 }); await p.waitForTimeout(1500);
    const rec = await p.evaluate(() => JSON.parse(localStorage.getItem('sff_boot') || '{}'));
    ok(rec.wait && rec.wait === rec.stage && rec.stage !== 'ready', 'on the sign-in screen: sff_boot marks the wait (' + JSON.stringify(rec) + ')');
    await p.reload({ waitUntil: 'load' }); await p.waitForSelector('#fbGo', { timeout: 20000 }); await p.click('#fbGo'); await ready(p); await p.waitForTimeout(2500);
    ok(await p.evaluate(() => !(JSON.parse(localStorage.getItem('sff_errlog') || '[]')).some(r => r.where === 'boot')), 'signed in afterwards: nothing logged');
    await c.close(); }
  console.log(JSON.stringify({ errs })); await b.close(); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
