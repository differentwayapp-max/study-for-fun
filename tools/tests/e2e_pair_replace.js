// A kid's phone that lost its storage and came back with a new sign-in (14.12: "ל<שם> כבר מחוברים 4 טלפונים" when all 4 were one phone)
// (emulators: functions,firestore,auth): pairApprove puts a phone of the same kind (the same label) in the place of the oldest one of
// that kind – one each time; its device, wait document and anonymous account go (phoneGone, shared with unpairDevice), the server log
// says "replaced" with no names, the answer has replaced: 1 and the parent's success line says so calmly; the replaced phone opens on
// the barcode. Four of other kinds → too_many_phones: the window lists the kid's phones with "ניתוק", then "מחברים שוב" (he / en).
const { chromium } = require('playwright');
const { put, del, DOCS, phoneUid } = require('./_pair.js');
const BASE = 'http://localhost:8765', AU = 'http://127.0.0.1:9099', PROJ = 'study-for-fun-7b03c', FN = `http://127.0.0.1:5001/${PROJ}/europe-west1`;
const sha = s => require('crypto').createHash('sha256').update(String(s)).digest('hex');
const dec = v => v == null ? null : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue
  : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : null;
const get = async path => { const r = await fetch(`${DOCS}/${path}`, { headers: { Authorization: 'Bearer owner' } }); if (!r.ok) return null; const j = await r.json(); return dec({ mapValue: { fields: j.fields || {} } }); };
const list = async path => { const r = await fetch(`${DOCS}/${path}?pageSize=100`, { headers: { Authorization: 'Bearer owner' } }); const j = await r.json(); return (j.documents || []).map(d => ({ id: d.name.split('/').pop(), ...dec({ mapValue: { fields: d.fields || {} } }) })); };
// an account of the emulator (anonymous, or with an email) and its calls
const anon = async () => { const j = await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) })).json(); return { uid: j.localId, tok: j.idToken }; };
const person = async email => { const j = await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ postBody: 'id_token=' + encodeURIComponent(JSON.stringify({ sub: email.split('@')[0], email, email_verified: true })) + '&providerId=google.com', requestUri: 'http://localhost', returnSecureToken: true }) })).json(); return { uid: j.localId, tok: j.idToken }; };
const call = async (who, name, data) => { const r = await fetch(`${FN}/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: 'Bearer ' + who.tok } : {}) }, body: JSON.stringify({ data: data || {} }) });
  const j = await r.json().catch(() => ({})); return j.error ? { err: (j.error.details && j.error.details.reason) || j.error.status } : j.result; };
const asPhone = (who, method, path, body) => fetch(`${DOCS}/${path}`, { method, headers: { Authorization: 'Bearer ' + who.tok, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(r => r.status);

(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const errs = [], ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
  const OUT = process.env.OUT, shot = async (p, n) => { if (OUT) await p.screenshot({ path: `${OUT}/pair_${n}.png` }); };
  const mk = async (g, o = {}) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: OUT ? 2 : 1, ...(o.ua ? { userAgent: o.ua } : {}) });
    await c.addInitScript(a => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' };
      if (a.g) window.SFF_TEST_GOOGLE = a.g; if (!localStorage.getItem('sff_lang')) localStorage.setItem('sff_lang', a.lang || 'he'); }, { g, lang: o.lang }); return c; };
  const page = async (c, name) => { const p = await c.newPage(); p.on('pageerror', e => errs.push(name + ': ' + e.message)); return p; };
  const clean = p => p.evaluate(() => { document.getElementById('intro')?.remove(); document.getElementById('onb')?.remove(); document.getElementById('worldSheet')?.remove(); });
  const sure = async (p, ms = 15000) => { await p.waitForFunction(() => !document.getElementById('sureDlg').classList.contains('hidden'), null, { timeout: ms }).catch(() => {});
    return p.evaluate(() => document.getElementById('sureDlg').classList.contains('hidden') ? '' : document.getElementById('sureT').textContent + ' | ' + document.getElementById('sureP').textContent); };
  const yes = async p => { await p.click('#sureYes'); await p.waitForTimeout(300); };
  // a new kid's phone: the sign-in screen → "אני ילד/ה" → the barcode screen with a code
  const kidPhone = async (name, o = {}) => { const c = await mk(null, o), p = await page(c, name);
    await p.goto(BASE + '/', { waitUntil: 'load' }); await p.waitForSelector('#fbKid', { timeout: 25000 }); await p.click('#fbKid');
    await p.waitForFunction(() => window.__sffPair && window.__sffPair.code, null, { timeout: 25000 }); return p; };
  const codeOf = p => p.evaluate(() => window.__sffPair && window.__sffPair.code);
  const entered = (p, kid, ms = 25000) => p.waitForFunction(k => !window.__sffPairing && typeof LOCK !== 'undefined' && LOCK === k && kids.some(x => x.id === k), kid, { timeout: ms }).then(() => true, () => false);


  // ---------- a parent with one kid ----------
  const pc = await mk({ sub: 'repl1', email: 'repl@t.local', email_verified: true, name: 'דנה' }); const P = await page(pc, 'parent');
  await P.goto(BASE + '/', { waitUntil: 'load' }); await P.waitForSelector('#fbGo', { timeout: 25000 }); await P.click('#fbGo');
  await P.waitForFunction(() => window.SFF_ROLE, null, { timeout: 30000 }); await P.waitForTimeout(1500);
  await P.evaluate(() => { document.getElementById('intro')?.remove(); document.getElementById('onb')?.remove();
    kids.push({ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A' }); saveKids(); }); await P.waitForTimeout(2000);
  const FAM = await P.evaluate(() => window.__sffFamily.famId), PUID = FAM;
  const typeIt = async v => { await P.click('#klType'); await P.waitForFunction(() => !document.getElementById('sureIn').classList.contains('hidden'), null, { timeout: 5000 }); await P.fill('#sureIn', v); await yes(P); return sure(P); };
  const toastTxt = () => P.waitForFunction(() => { const t = document.querySelector('.toast'); return t && /חובר/.test(t.textContent) ? t.innerText : false; }, null, { timeout: 10000 }).then(h => h.jsonValue(), () => '');
  const devs = async () => (await list(`families/${FAM}/devices`)).filter(d => d.kid === 'k1' && d.v === 2);
  const authUser = async uid => { const r = await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:lookup?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ localId: [uid] }) }); const j = await r.json(); return !!(j.users && j.users.length); };
  await P.evaluate(() => openKidLink('k1')); await P.waitForTimeout(600);

  console.log('1. the same phone again after it lost its storage: it takes the place of its old connection');
  // the kid's phone, connected the real way – then 3 more of its kind (the same label) connected after it
  const K0 = await kidPhone('kid0'), c0 = await codeOf(K0), U0 = await phoneUid(K0);
  ok(/לחבר את הטלפון הזה לנועה/.test(await typeIt(c0)), 'the first connection'); await yes(P); ok(await entered(K0, 'k1'), 'the kid\'s phone enters');
  const D0 = await get(`families/${FAM}/devices/${U0}`), UA = D0.ua;
  for (let i = 1; i <= 3; i++) { await put(`families/${FAM}/devices/samePhone${'X'.repeat(18)}${i}`, { kid: 'k1', at: D0.at + i /* after the real one */, ua: UA, by: PUID, v: 2 }); await put(`pairWait/samePhone${'X'.repeat(18)}${i}`, { ok: true, fam: FAM, kid: 'k1', at: Date.now() }); }
  ok((await devs()).length === 4 && await authUser(U0), `4 phones of one kind (${UA}); the oldest is the real one, with its sign-in account`);
  // the phone forgot everything: a new sign-in, a new barcode
  const K5 = await kidPhone('kid5'), c5 = await codeOf(K5), U5 = await phoneUid(K5);
  ok(/לחבר את הטלפון הזה לנועה/.test(await typeIt(c5)), 'a fifth connection of the same kind: "connect to נועה?" (no refusal)'); await yes(P);
  const t1 = await toastTxt();
  ok(await entered(K5, 'k1'), 'it enters');
  ok(/החיבור הישן של הטלפון הזה הוחלף/.test(t1), 'the success line says calmly that the old connection was replaced – ' + JSON.stringify(t1));
  const d1 = await devs();
  ok(d1.length === 4 && !d1.some(d => d.id === U0) && d1.some(d => d.id === U5), 'still 4 phones: the oldest of its kind is gone, the new one is in');
  ok(!(await get(`pairWait/${U0}`)) && !(await authUser(U0)), 'the old one\'s wait document and its anonymous sign-in account are gone');
  const lg = (await list('serverLog')).filter(x => x.fn === 'pairApprove' && x.code === 'replaced');
  ok(lg.length === 1 && !lg[0].msg.includes(FAM) && !/נועה|k1/.test(lg[0].msg) && !lg[0].msg.includes(U0), 'one "replaced" line in the server log, no names or ids – ' + (lg[0] && lg[0].msg));
  // the server's answer itself: replaced: 1 (a sixth of the same kind takes the next oldest)
  const K6 = await kidPhone('kid6'), c6 = await codeOf(K6);
  const r6 = await P.evaluate(c => window.__sffFamily.pair.approve('k1', c), c6);
  ok(r6 && r6.ok && r6.replaced === 1 && r6.phones === 4, 'the answer: replaced: 1, phones: 4 – ' + JSON.stringify(r6));
  ok(!(await get(`families/${FAM}/devices/samePhone${'X'.repeat(18)}1`)) && !(await get(`pairWait/samePhone${'X'.repeat(18)}1`)) && !!(await get(`families/${FAM}/devices/samePhone${'X'.repeat(18)}2`)), 'only one is replaced each time – the oldest');

  console.log('2. the replaced phone opens the app: the barcode again');
  await K0.reload({ waitUntil: 'load' });
  await K0.waitForFunction(() => window.__sffPair && window.__sffPair.code, null, { timeout: 30000 }).catch(() => {});
  const st0 = await K0.evaluate(() => ({ code: !!(window.__sffPair && window.__sffPair.code), cut: !!document.getElementById('pairCut'), kids: kids.length, fam: localStorage.getItem('sff_fam') }));
  ok(st0.code && st0.kids === 0 && !st0.fam, 'the old phone shows the barcode (sffKidUnpaired) and keeps nothing of the kid – ' + JSON.stringify(st0));

  console.log('3. four phones of other kinds: too many – the list, a disconnect, "מחברים שוב"');
  for (const d of await devs()) await del(`families/${FAM}/devices/${d.id}`);
  const kinds = ['Android · Chrome', 'iPhone · Safari', 'iPad · Safari', 'Windows · Edge'];
  for (let i = 0; i < 4; i++) await put(`families/${FAM}/devices/otherPhone${'Y'.repeat(17)}${i}`, { kid: 'k1', at: Date.now() - 5000 + i, ua: kinds[i], by: PUID, v: 2 });
  const K7 = await kidPhone('kid7'), c7 = await codeOf(K7), U7 = await phoneUid(K7);
  { const r = await call(null, 'pairApprove', {}); ok(r && r.err, 'an unsigned approve is refused'); }
  ok(/לחבר את הטלפון הזה לנועה/.test(await typeIt(c7)), 'a fifth phone of another kind: "connect?"'); await yes(P);
  await P.waitForFunction(() => !document.getElementById('pairFull').classList.contains('hidden') && document.querySelectorAll('#pfList .pphone').length === 4, null, { timeout: 10000 }).catch(() => {});
  ok(await P.evaluate(() => /כבר מחוברים 4 טלפונים/.test(document.getElementById('pfTitle').textContent) && document.getElementById('pfAgain').disabled), 'too_many_phones: the window shows the 4 phones, "מחברים שוב" off');
  ok(!(await get(`families/${FAM}/devices/${U7}`)) && (await devs()).length === 4, 'nothing replaced, nothing connected');
  await shot(P, 'too_many');
  await P.evaluate(() => document.querySelector('#pfList .pphone button').click()); await sure(P); await yes(P);
  await P.waitForFunction(() => !document.getElementById('pfAgain').disabled, null, { timeout: 8000 }).catch(() => {});
  await P.click('#pfAgain');
  ok(await entered(K7, 'k1'), 'after a disconnect, "מחברים שוב" connects the same code');
  ok((await devs()).length === 4 && !!(await get(`families/${FAM}/devices/${U7}`)), 'again 4 phones, the new one among them');

  console.log('4. English');
  await P.evaluate(() => { localStorage.setItem('sff_lang', 'en'); }); await P.reload({ waitUntil: 'load' });
  await P.waitForFunction(() => window.SFF_ROLE && window.__sffFamily, null, { timeout: 30000 }); await P.waitForTimeout(1500); await clean(P);
  await P.evaluate(() => openKidLink('k1')); await P.waitForTimeout(600);
  const K8 = await kidPhone('kid8', { lang: 'en', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' }), c8 = await codeOf(K8);   // a kind not among the 4
  await P.click('#klType'); await P.waitForFunction(() => !document.getElementById('sureIn').classList.contains('hidden'), null, { timeout: 5000 }); await P.fill('#sureIn', c8); await yes(P); await sure(P); await yes(P);
  await P.waitForFunction(() => !document.getElementById('pairFull').classList.contains('hidden'), null, { timeout: 10000 }).catch(() => {});
  const en = await P.evaluate(() => ({ t: document.getElementById('pfTitle').textContent, p: document.getElementById('pfText').textContent, b: document.getElementById('pfAgain').textContent }));
  ok(/already has 4 phones connected/.test(en.t) && /Disconnect one phone/.test(en.p) && /Connect again/.test(en.b) && !/[֐-׿]/.test(en.t.replace('נועה', '') + en.p + en.b), 'in English – ' + JSON.stringify(en));
  await P.evaluate(() => pairFullClose());

  console.log(errs.length ? 'FAIL ' + JSON.stringify(errs) : 'OK'); await b.close(); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
