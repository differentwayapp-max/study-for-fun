// A kid's phone in a browser keeps its connection (12.12: an iPhone's browser forgot it after ~12 hours):
//  - the barcode screen on an iPhone in a browser says to open it in Safari and add it to the Home Screen (the store once the app
//    is there – IOS_STORE); not from the Home Screen, not in the app; Android inside WhatsApp / Facebook → "open in Chrome"; he/en
//  - the kid's phones list marks an older phone of the same kind as a newer one: "disconnect the old one"
//  - right after a connection in a browser the phone asks navigator.storage.persist() and logs the answer (never in the app)
// Usage: the app served on 8765 → node tools/tests/local_kid_keep.js
const { chromium } = require('playwright');
const IPH = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const AND = 'Mozilla/5.0 (Linux; Android 13; SM-A515F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const AND_WA = 'Mozilla/5.0 (Linux; Android 13; SM-A515F; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 WhatsApp/2.24';
(async () => {
  const b = await chromium.launch(); const fails = []; const ok = (c, m) => { if (!c) fails.push(m); console.log(`  ${c ? '✓' : '✗'} ${m}`); };
  const open = async (ua, { lang = 'he', alone = false, native = false, store = '' } = {}) => {
    const ctx = await b.newContext({ userAgent: ua, viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });
    const p = await ctx.newPage(); p.on('pageerror', e => fails.push('page error ' + e.message));
    await p.addInitScript(([lang, alone, store]) => { localStorage.setItem('sff_lang', lang); if (alone) Object.defineProperty(navigator, 'standalone', { get: () => true }); if (store) window.SFF_IOS_STORE = store; }, [lang, alone, store]);
    await p.goto((process.env.BASE || 'http://localhost:8765/'), { waitUntil: 'load' }); await p.waitForTimeout(1200);
    const r = await p.evaluate(async native => { if (native) document.documentElement.classList.add('nativeapp');
      sffPairUI({ ask: async () => {}, adult() {} }); await new Promise(r => setTimeout(r, 400)); const t = id => (document.getElementById(id) || {}).innerText || '';
      return { ios: t('pairIos'), wv: t('pairWv'), store: (document.querySelector('#pairIos a') || {}).href || '' }; }, native);
    await ctx.close(); return r; };
  let r = await open(IPH);
  ok(/ספארי/.test(r.ios) && /מסך הבית/.test(r.ios) && !r.wv, 'iPhone, a browser: "open in Safari and add to the Home Screen" – ' + JSON.stringify(r.ios));
  r = await open(IPH, { lang: 'en' });
  ok(/Safari/.test(r.ios) && /Home Screen/.test(r.ios) && !/[֐-׿]/.test(r.ios), 'iPhone, a browser, English: ' + JSON.stringify(r.ios));
  r = await open(IPH, { store: 'https://apps.apple.com/app/id1' });
  ok(/מהחנות/.test(r.ios) && r.store === 'https://apps.apple.com/app/id1', 'once the app is in the store: download it – ' + JSON.stringify(r));
  r = await open(IPH, { alone: true }); ok(!r.ios && !r.wv, 'iPhone from the Home Screen: no line');
  r = await open(IPH, { native: true }); ok(!r.ios && !r.wv, 'iPhone in the app: no line');
  r = await open(AND_WA); ok(/כרום/.test(r.wv) && !r.ios, 'Android inside WhatsApp: "open in Chrome" – ' + JSON.stringify(r.wv));
  r = await open(AND_WA, { lang: 'en' }); ok(/Chrome/.test(r.wv) && !/[֐-׿]/.test(r.wv), 'Android inside WhatsApp, English: ' + JSON.stringify(r.wv));
  r = await open(AND); ok(!r.ios && !r.wv, 'Android in Chrome: no line');

  // the phones list: an older phone of the same kind as a newer one
  { const p = await (await b.newContext({ viewport: { width: 375, height: 740 } })).newPage(); p.on('pageerror', e => fails.push('page error ' + e.message));
    await p.goto((process.env.BASE || 'http://localhost:8765/'), { waitUntil: 'load' }); await p.waitForTimeout(1200);
    const L = await p.evaluate(async () => { document.getElementById('fbLogin')?.remove(); kids.push({ id: 'k1', name: 'נועה', grade: 3 });
      const now = Date.now(); window.canManage = () => true;
      window.__sffFamily = Object.assign(window.__sffFamily || {}, { pair: { phones: async () => [
        { uid: 'a', kid: 'k1', at: now - 13 * 36e5, ua: 'iPhone · Safari' }, { uid: 'b', kid: 'k1', at: now - 36e5, ua: 'iPhone · Safari' }, { uid: 'c', kid: 'k1', at: now - 5 * 864e5, ua: 'Android · Chrome' }] } });
      $('linkDlg').dataset.kid = 'k1'; await pairPhones();
      return [...document.querySelectorAll('#klPhones .pphone')].map(x => ({ uid: x.dataset.uid, stale: x.classList.contains('pstale'), btn: x.querySelector('button')?.innerText || '' })); });
    ok(L.length === 3 && L.find(x => x.uid === 'a').stale && /הישן|old one/.test(L.find(x => x.uid === 'a').btn) && !L.find(x => x.uid === 'b').stale && !L.find(x => x.uid === 'c').stale,
      'the older iPhone of two is marked "disconnect the old one", the others not – ' + JSON.stringify(L));
  }

  // persist after a connection: asked once in a browser, never in the app
  for (const native of [false, true]) {
    const p = await (await b.newContext({ userAgent: IPH, viewport: { width: 375, height: 740 } })).newPage();
    await p.addInitScript(() => { window.__persist = 0; const S = navigator.storage || {}; Object.defineProperty(navigator, 'storage', { get: () => Object.assign(S, { persist: async () => { window.__persist++; return true; } }) }); });
    await p.goto((process.env.BASE || 'http://localhost:8765/'), { waitUntil: 'load' }); await p.waitForTimeout(1200);
    const n = await p.evaluate(async native => { if (native) document.documentElement.classList.add('nativeapp'); window.__logs = []; window.logFail = async (w, e) => { window.__logs.push(w + ' ' + e.code + ' ' + e.message); };
      kids.push({ id: 'k1', name: 'נועה', grade: 3 }); sffKidPaired('fam1', 'k1'); await new Promise(r => setTimeout(r, 3200)); sffKidPaired('fam1', 'k1'); await new Promise(r => setTimeout(r, 3200));
      return { n: window.__persist, logs: window.__logs }; }, native);
    ok(native ? n.n === 0 && !n.logs.length : n.n === 1 && n.logs.length === 1 && /^kidstore persisted persist granted · ios · browser/.test(n.logs[0]),
      (native ? 'in the app: never asked' : 'a browser: asked once after the connection (not again at the next start), logged') + ' – ' + JSON.stringify(n));
  }
  await b.close();
  console.log(fails.length ? `✗ ${fails.length} failed` : '✓ local_kid_keep');
  process.exit(fails.length ? 1 : 0);
})();
