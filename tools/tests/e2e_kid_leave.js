// A kid's phone (opened with a kid's link) can be disconnected: ☰ → "לנתק את הטלפון הזה" → an adult's sum → the phone signs
// out, keeps nothing of the family (no sff_fam / sff_tok / sff_lock, no Firestore copy) and is back at the sign-in; the kid's
// progress stays in the family. A wrong sum changes nothing. Also with the module script blocked (Lockdown Mode: kid-rest.js).
// Usage: firebase emulators:exec --only firestore,auth … "node tools/tests/e2e_kid_leave.js"
const { chromium } = require('playwright');
const FS = 'http://127.0.0.1:8080', PROJ = 'study-for-fun-7b03c', DOCS = `${FS}/v1/projects/${PROJ}/databases/(default)/documents`;
const enc = x => x === null || x === undefined ? { nullValue: null } : typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x }
  : typeof x === 'number' ? (Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x }) : Array.isArray(x) ? { arrayValue: { values: x.map(enc) } } : { mapValue: { fields: encF(x) } };
const encF = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v)]));
const put = (path, obj) => fetch(`${DOCS}/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: encF(obj) }) }).then(r => { if (!r.ok) throw new Error(path + ' ' + r.status); });
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
(async () => {
  await put('families/FAML', { inviteToken: 'X', kidTokens: { k1: 'TOKL' }, createdAt: Date.now() });
  await put('families/FAML/fam/kids', { list: [{ id: 'k1', name: 'עדי', grade: 3, color: '#FF5C8A' }] });
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  for (const mode of ['sdk', 'lockdown']) for (const lang of ['he', 'en']) {
    const tag = `${mode} ${lang}`, c = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(l => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; if (!localStorage.getItem('sff_lang')) localStorage.setItem('sff_lang', l); }, lang);
    if (mode === 'lockdown') await p.route('http://localhost:8765/?**', async r => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('<script type="module">', '<script type="text/x-blocked">') }); });
    await p.goto('http://localhost:8765/?f=FAML&t=TOKL#kid-k1', { waitUntil: 'load' }); await p.waitForTimeout(7000);
    const before = await p.evaluate(() => ({ locked: document.body.classList.contains('locked'), kid: (kids[0] || {}).name, store: ['sff_fam', 'sff_tok', 'sff_lock'].filter(k => localStorage.getItem(k)).length }));
    ok(before.locked && before.kid === 'עדי' && before.store === 3, `${tag}: the kid's phone is in (locked, ${before.kid}, the link kept)`);
    await p.evaluate(() => openMenu()); await p.waitForTimeout(300);
    const item = await p.evaluate(() => { const b = document.getElementById('kidLeave'); return b && b.offsetParent ? b.innerText.trim() : null; });
    ok(item && (lang === 'he' ? /לנתק את הטלפון הזה/.test(item) : /Disconnect this phone/.test(item)), `${tag}: ☰ shows "${item}"`);
    // a wrong sum: nothing changes
    let ask = p.evaluate(() => kidPhoneLeave()); await p.waitForSelector('#sureIn', { state: 'visible' }); await p.fill('#sureIn', '1'); await p.click('#sureYes'); await ask; await p.waitForTimeout(400);
    ok(await p.evaluate(() => !!localStorage.getItem('sff_lock') && document.body.classList.contains('locked')), `${tag}: a wrong sum – still the kid's phone`);
    // the right sum: disconnected, back at the sign-in
    ask = p.evaluate(() => kidPhoneLeave()); await p.waitForSelector('#sureIn', { state: 'visible' });
    const sum = await p.evaluate(() => { const m = document.querySelector('#sureDlg h3, #sureDlg .ttl, #sureTitle')?.innerText || document.getElementById('sureDlg').innerText; const x = m.match(/(\d+)\s*×\s*(\d+)/); return x ? +x[1] * +x[2] : 0; });
    await p.fill('#sureIn', String(sum)); await Promise.all([p.waitForNavigation({ timeout: 15000 }).catch(() => null), p.click('#sureYes')]); await p.waitForTimeout(3500);
    const after = await p.evaluate(async () => ({ url: location.pathname + location.search + location.hash, store: Object.keys(localStorage).filter(k => /^sff_(fam|tok|lock|kids|sets|history)$/.test(k) && !/^(\[\]|\{\}|null)?$/.test(localStorage.getItem(k))).map(k => k + '=' + localStorage.getItem(k).slice(0, 60)),
      login: !!document.querySelector('#fbLogin:not(.hidden), #fbGo, #kidNoLink'), locked: document.body.classList.contains('locked'),
      idb: indexedDB.databases ? (await indexedDB.databases()).filter(d => /^firestore\//.test(d.name || '')).length : 0, lang: localStorage.getItem('sff_lang') }));
    ok(after.url === '/' && !after.store.length && !after.locked && after.login, `${tag}: disconnected – at "${after.url}", the sign-in, nothing of the family kept (${after.store.join(',') || 'none'})`);
    ok(after.lang === lang, `${tag}: the language preference stays (${after.lang})`);
    ok(!errs.length, `${tag}: no page errors ${errs.slice(0, 2).join(' | ')}`);
    await c.close(); }
  // the kid's progress is the family's: still there
  const fam = await fetch(`${DOCS}/families/FAML/fam/kids`, { headers: { Authorization: 'Bearer owner' } }).then(r => r.json());
  ok(!!fam.fields, 'the family and its kid are still there (only the phone left)');
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
