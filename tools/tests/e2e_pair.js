// Connecting a kid's phone (emulators: functions,firestore,auth) – the real flow, through the server:
// the kid's phone shows a barcode and 8 characters (pairOpen) → a full adult scans / types it in the kid's "חיבור טלפון" window,
// sees which phone asked and approves (pairLook / pairApprove) → the phone enters. No link, nothing secret on the phone.
//  1. scan → who asked → yes → the kid's phone enters; the server wrote the device (v: 2), the phone can save its progress
//  2. a typed code; a wrong code, a used code, an expired code, something that is not a barcode
//  3. the barcode read by the phone's own camera (/?pair=…) on the parent's phone: "whose phone?" → yes
//  4. at most 4 phones a kid: the 5th (another kind) sees the kid's phones and disconnects one, then "מחברים שוב"; the others go on;
//     the disconnected phone shows the barcode again (a phone of the same kind takes the oldest one's place: e2e_pair_replace.js)
//  5. who may not: a stranger, a tutor, a helper, a kid's phone; the phone cannot write `devices` or read codes; the limits
//  6. no camera → the code is typed
//  7. the backup connection (a phone where the app's main script cannot run) connects the same way
//  8. the switch: an old link joins nothing – "נדרש עדכון גרסה" (he / en; Android browser → the store first, the Play app and
//     an iPhone → the barcode); a phone connected the old way reads nothing, connects again and its unsent game arrives;
//     connected to another kid – what it kept is gone; the parent's one-time notice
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

  // ---------- the parent ----------
  console.log('1. scan → who asked → yes');
  const pc = await mk({ sub: 'pair1', email: 'pair@t.local', email_verified: true, name: 'דנה' }); const P = await page(pc, 'parent');
  await P.goto(BASE + '/', { waitUntil: 'load' }); await P.waitForSelector('#fbGo', { timeout: 25000 }); await P.click('#fbGo');
  await P.waitForFunction(() => window.SFF_ROLE, null, { timeout: 30000 }); await P.waitForTimeout(1500);
  await P.evaluate(() => { document.getElementById('intro')?.remove(); document.getElementById('onb')?.remove();
    kids.push({ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A' }, { id: 'k2', name: 'יואב', grade: 1, color: '#2F6BFF' }); saveKids(); }); await P.waitForTimeout(2000);
  const FAM = await P.evaluate(() => window.__sffFamily.famId), PUID = FAM;   // (a family's id is its owner's)
  ok(!!FAM, 'a family with two kids');
  ok(await P.evaluate(() => !window.__sffFamily.kidLink && !window.__sffFamily.newKidLink), 'the app has no kid link any more');
  ok(!(await get(`families/${FAM}`)).kidTokens, 'the family document holds no kid tokens');

  const K1 = await kidPhone('kid1');
  const c1 = await codeOf(K1);
  ok(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/.test(c1), 'the kid\'s phone shows a code of 8 characters');
  ok(await K1.waitForSelector('#pairQR svg', { timeout: 8000 }).then(() => true, () => false), 'and a barcode');
  ok(await K1.evaluate(c => document.getElementById('pairCode').textContent.replace(/\s/g, '') === c, c1), 'the code is written under it');
  ok(await K1.evaluate(() => !location.search && !localStorage.getItem('sff_tok') && !localStorage.getItem('sff_fam')), 'no secret in the address or on the phone');
  await shot(K1, 'kid_barcode_he');
  const w1 = await get(`pairWait/${await phoneUid(K1)}`);
  ok(w1 && !w1.ok && !!(await get(`pairCodes/${sha(c1)}`)), 'the server keeps only the code\'s hash');
  await P.evaluate(() => openKidLink('k1')); await P.waitForTimeout(600);
  ok(await P.evaluate(() => !document.getElementById('linkDlg').classList.contains('hidden') && /0/.test(document.getElementById('klPhones').textContent)), 'the parent\'s "חיבור טלפון" window: no phone yet');
  ok(await P.evaluate(() => !document.querySelector('#linkDlg input, #linkDlg textarea') && !/[?&]t=/.test(document.getElementById('linkDlg').innerHTML)), 'no link to copy in it');
  await shot(P, 'parent_window_he');
  await P.evaluate(c => { window.SFF_TEST_SCAN = pairUrl(c); }, c1);
  await P.click('#klScan');
  const q1 = await sure(P);
  ok(/לחבר את הטלפון הזה לנועה/.test(q1) && /ביקש להתחבר/.test(q1), 'after the scan: "connect this phone to נועה?" + which phone asked – ' + q1.slice(0, 90));
  await shot(P, 'parent_confirm_he');
  ok(!(await get(`families/${FAM}/devices/${await phoneUid(K1)}`)), 'nothing is connected before the "yes"');
  const U1 = await phoneUid(K1);
  await yes(P);
  ok(await entered(K1, 'k1'), 'the kid\'s phone enters by itself');
  ok(await K1.evaluate(() => document.body.classList.contains('locked') && location.hash === '#kid-k1' && !location.search), 'locked to the kid, a clean address');
  const d1 = await get(`families/${FAM}/devices/${U1}`);
  ok(d1 && d1.v === 2 && d1.kid === 'k1' && d1.by === PUID && !!d1.ua, 'the server wrote the device: ' + JSON.stringify({ v: d1 && d1.v, kid: d1 && d1.kid, ua: d1 && d1.ua }));
  ok(!(await get(`pairCodes/${sha(c1)}`)), 'the code is gone (single use)');
  await P.waitForFunction(() => /1/.test((document.querySelector('#klPhones b') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
  ok(await P.evaluate(() => document.querySelectorAll('#klPhones .pphone').length === 1), 'the parent sees the connected phone');
  await shot(P, 'parent_phones_he');
  await clean(K1); await K1.evaluate(() => pushProgress('k1')); await K1.waitForTimeout(1500);
  ok(!!(await get(`families/${FAM}/progress/k1`)), 'the phone saves its kid\'s progress');
  await K1.reload({ waitUntil: 'load' });
  ok(await entered(K1, 'k1'), 'opened again: still connected, no barcode');

  console.log('2. a typed code; wrong / used / expired / not a barcode');
  const K2 = await kidPhone('kid2'), c2 = await codeOf(K2), U2 = await phoneUid(K2);
  await P.evaluate(() => { closeKidLink(); delete window.SFF_TEST_SCAN; openKidLink('k2'); }); await P.waitForTimeout(400);
  const typeIt = async v => { await P.click('#klType'); await P.waitForFunction(() => !document.getElementById('sureIn').classList.contains('hidden'), null, { timeout: 5000 }); await P.fill('#sureIn', v); await yes(P); return sure(P); };
  ok(/לא נכון או שפג תוקפו/.test(await typeIt('ABCD EFGH')), 'a wrong code: "הקוד לא נכון או שפג תוקפו"'); await yes(P);
  ok(/לא נכון או שפג תוקפו/.test(await typeIt(c1)), 'a code that was used: refused'); await yes(P);
  ok(/לא ברקוד של חיבור/.test(await typeIt('12')), 'too short: "this is not a pairing barcode"'); await yes(P);
  await P.evaluate(() => { window.SFF_TEST_SCAN = 'https://example.com/?x=1'; }); await P.click('#klScan');
  ok(/לא ברקוד של חיבור/.test(await sure(P)), 'another barcode scanned: the same message'); await yes(P);
  await P.evaluate(() => { delete window.SFF_TEST_SCAN; });
  ok(/לחבר את הטלפון הזה ליואב/.test(await typeIt(c2.slice(0, 4).toLowerCase() + ' ' + c2.slice(4).toLowerCase())), 'the right code, typed in small letters with a space: "connect to יואב?"');
  await P.click('#sureNo'); await P.waitForTimeout(500);
  ok(!(await get(`families/${FAM}/devices/${U2}`)), '"ביטול" connects nothing');
  await typeIt(c2); await yes(P);
  ok(await entered(K2, 'k2'), 'approved: the second phone enters as יואב');
  // expired
  const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';   // a kind none of נועה's phones is (else it takes the place of the oldest of its kind – §4)
  const K3 = await kidPhone('kid3', { ua: WIN }), c3 = await codeOf(K3), U3 = await phoneUid(K3);
  const cd = await get(`pairCodes/${sha(c3)}`); await put(`pairCodes/${sha(c3)}`, { ...cd, exp: Date.now() - 1000 });
  ok(/לא נכון או שפג תוקפו/.test(await typeIt(c3)), 'a code past its 5 minutes: refused'); await yes(P);

  console.log('3. the barcode read by the phone\'s own camera (/?pair=…)');
  { const n3 = await call(null, 'pairOpen', {}); ok(n3 && n3.err, 'an unsigned call gets no code: ' + (n3 && n3.err)); }
  const K4 = await kidPhone('kid4'), c4 = await codeOf(K4);
  const P2 = await page(pc, 'parent-link');
  await P2.goto(`${BASE}/?pair=${c4}`, { waitUntil: 'load' });
  await P2.waitForSelector('#pairPick .ppk', { timeout: 30000 }).catch(() => {});
  ok(await P2.evaluate(() => document.querySelectorAll('#pairPick .ppk').length === 2 && !location.search), 'the parent\'s app asks "whose phone is this?" (the code is not kept in the address)');
  await shot(P2, 'parent_pick_he');
  await P2.click('#pairPick .ppk[data-kid="k1"]');
  ok(/לחבר את הטלפון הזה לנועה/.test(await sure(P2)), 'then the same "connect to נועה?"'); await yes(P2);
  ok(await entered(K4, 'k1'), 'the phone enters as נועה (her second phone)');
  await P2.close();

  console.log('4. at most 4 phones; disconnecting');
  const U4 = await phoneUid(K4).catch(() => null) || (await list(`families/${FAM}/devices`)).find(d => d.kid === 'k1' && d.id !== U1).id;
  await put(`families/${FAM}/devices/fakePhoneAAAAAAAAAAAAAAAAAAA1`, { kid: 'k1', at: Date.now() - 5000, ua: 'Android · Chrome', by: PUID, v: 2 });
  await put(`families/${FAM}/devices/fakePhoneBBBBBBBBBBBBBBBBBBB2`, { kid: 'k1', at: Date.now() - 4000, ua: 'iPhone', by: PUID, v: 2 });
  await P.evaluate(() => { closeKidLink(); openKidLink('k1'); });
  await P.waitForFunction(() => document.querySelectorAll('#klPhones .pphone').length === 4, null, { timeout: 8000 }).catch(() => {});
  ok(await P.evaluate(() => /4/.test(document.querySelector('#klPhones b').textContent)), 'נועה has 4 phones');
  { // the same kind of phone connected again to נועה (12.12): one line in the server log, no names or ids; the older one is offered for disconnecting
    const lg = (await list('serverLog')).filter(x => x.fn === 'pairApprove' && x.code === 'again');
    ok(lg.length >= 1 && lg.every(x => /^חיבור חוזר של אותו סוג טלפון אחרי \d+ שעות/.test(x.msg) && !x.msg.includes(FAM) && !/נועה|k1/.test(x.msg)), 'a phone of the same kind connected again: logged on the server, no name or id – ' + JSON.stringify(lg.map(x => x.msg)));
    const st = await P.evaluate(([a, b]) => { const r = u => [...document.querySelectorAll('#klPhones .pphone')].find(x => x.dataset.uid === u); return { a: !!r(a) && r(a).classList.contains('pstale') && /הישן/.test(r(a).innerText), b: !!r(b) && !r(b).classList.contains('pstale') }; }, [U1, U4]);
    ok(st.a && st.b, 'the parent\'s phones list: the older one of the two is offered "לנתק את הישן", the newer is not – ' + JSON.stringify(st));
  }
  // the third phone asks again (its old code ran out)
  await K3.reload({ waitUntil: 'load' }); await K3.waitForFunction(() => window.__sffPair && window.__sffPair.code, null, { timeout: 25000 });
  const c3b = await codeOf(K3);
  ok(c3b && c3b !== c3 && await K3.evaluate(() => !document.getElementById('fbKid')), 'a phone on its way opens straight on the barcode, with a new code');
  await typeIt(c3b); await yes(P);
  // a fifth phone of another kind (14.12): refused – the kid's phones are shown right there, each with "ניתוק", the older of two of one kind "לנתק את הישן"
  await P.waitForFunction(() => !document.getElementById('pairFull').classList.contains('hidden') && document.querySelectorAll('#pfList .pphone').length === 4, null, { timeout: 10000 }).catch(() => {});
  const pf = await P.evaluate(() => ({ t: document.getElementById('pfTitle').textContent, n: document.querySelectorAll('#pfList .pphone').length, old: document.querySelectorAll('#pfList .pphone.pstale').length,
    oldBtn: [...document.querySelectorAll('#pfList .pphone.pstale button')].every(x => /לנתק את הישן/.test(x.textContent)), again: document.getElementById('pfAgain').disabled }));
  ok(/כבר מחוברים 4 טלפונים/.test(pf.t) && pf.n === 4 && pf.old >= 1 && pf.oldBtn && pf.again, 'a fifth phone is refused: "already 4 phones" with the 4 phones, the old one marked, "מחברים שוב" off until one goes – ' + JSON.stringify(pf));
  await shot(P, 'too_many_he');
  ok(!(await get(`families/${FAM}/devices/${U3}`)), 'and not connected');
  await P.evaluate(() => { [...document.querySelectorAll('#pfList .pphone')].find(x => x.dataset.uid === 'fakePhoneAAAAAAAAAAAAAAAAAAA1').querySelector('button').click(); });
  ok(/לנתק את הטלפון הזה מנועה/.test(await sure(P)), '"disconnect this phone from נועה?"'); await yes(P);
  await P.waitForFunction(() => document.querySelectorAll('#pfList .pphone').length === 3 && !document.getElementById('pfAgain').disabled, null, { timeout: 8000 }).catch(() => {});
  ok(await P.evaluate(() => document.querySelectorAll('#pfList .pphone').length === 3 && !document.getElementById('pfAgain').disabled), 'the list shows 3, "מחברים שוב" is on');
  ok(!(await get(`families/${FAM}/devices/fakePhoneAAAAAAAAAAAAAAAAAAA1`)) && !!(await get(`families/${FAM}/devices/${U1}`)), 'that phone is gone, the others stay');
  await K1.evaluate(() => pushProgress('k1')); await K1.waitForTimeout(800);
  ok(await K1.evaluate(() => !window.__sffPairing && LOCK === 'k1' && !document.querySelector('.clouderr:not(.hidden)')), 'the first phone goes on working');
  await P.click('#pfAgain');
  ok(await entered(K3, 'k1'), '"מחברים שוב": the same code connects the third phone, and it enters');
  ok(await P.evaluate(() => document.getElementById('pairFull').classList.contains('hidden')), 'the window closed');
  // disconnect a real phone: it shows the barcode again and reads nothing
  await P.waitForFunction(u => [...document.querySelectorAll('#klPhones .pphone')].some(x => x.dataset.uid === u), U4, { timeout: 8000 }).catch(() => {});
  await P.evaluate(u => { [...document.querySelectorAll('#klPhones .pphone')].find(x => x.dataset.uid === u).querySelector('button').click(); }, U4);
  await sure(P); await yes(P); await P.waitForTimeout(1500);
  ok(!(await get(`families/${FAM}/devices/${U4}`)) && !(await get(`pairWait/${U4}`)), 'a real phone disconnected: its device and wait documents are gone');
  await K4.reload({ waitUntil: 'load' });
  await K4.waitForFunction(() => window.__sffPair && window.__sffPair.code, null, { timeout: 30000 }).catch(() => {});
  const st4 = await K4.evaluate(() => ({ cut: !!document.getElementById('pairCut'), code: !!(window.__sffPair && window.__sffPair.code), kids: kids.length, hist: localStorage.getItem('sff_kids'), fam: localStorage.getItem('sff_fam'), uid: window.__sffPair && window.__sffPair.uid }));
  ok(st4.code && st4.cut, 'the disconnected phone, opened again: "הטלפון הזה נותק" + a new barcode');
  ok(st4.kids === 0 && !st4.hist && !st4.fam, 'nothing of the kid stays on it');
  ok(st4.uid && st4.uid !== U4, 'with a new sign-in (the old account was deleted)');
  await shot(K4, 'kid_cut_he');

  console.log('5. who may not; the rules; the limits');
  const KX = await kidPhone('kidX'), cx = await codeOf(KX), UX = await phoneUid(KX);
  const stranger = await person('stranger@t.local'), tutor = await person('tutor@t.local'), helper = await person('helper@t.local'), phone = await anon();
  await put(`families/${FAM}/members/${tutor.uid}`, { role: 'tutor', kids: ['k1'], name: 'מורה', at: Date.now() });
  await put(`families/${FAM}/members/${helper.uid}`, { role: 'helper', name: 'סבתא', at: Date.now() });
  for (const [who, name] of [[stranger, 'a stranger'], [tutor, 'the kid\'s tutor'], [helper, 'a helper (view only)'], [phone, 'a kid\'s phone'], [null, 'nobody']]) {
    const l = await call(who, 'pairLook', { famId: FAM, kid: 'k1', code: cx }), a = await call(who, 'pairApprove', { famId: FAM, kid: 'k1', code: cx });
    ok(l && l.err && a && a.err, `${name} cannot look or approve (${l && l.err} / ${a && a.err})`); }
  ok(!(await get(`families/${FAM}/devices/${UX}`)), 'the phone is still not connected');
  const un = await call(stranger, 'unpairDevice', { famId: FAM, uid: U1 }), un2 = await call(tutor, 'unpairDevice', { famId: FAM, uid: U1 });
  ok(un.err && un2.err && !!(await get(`families/${FAM}/devices/${U1}`)), 'a stranger / a tutor cannot disconnect a phone');
  const own = await person('other@t.local'); const OF = own.uid; await put(`families/${OF}`, { createdAt: Date.now() }); await put(`families/${OF}/fam/kids`, { list: [{ id: 'z1', name: 'זר', grade: 2 }] });
  ok((await call(own, 'pairApprove', { famId: FAM, kid: 'k1', code: cx })).err === 'not_allowed', 'another family\'s owner cannot connect a phone to this family');
  ok((await call(own, 'pairApprove', { famId: OF, kid: 'nokid', code: cx })).err === 'no_kid', 'nor to a kid that does not exist');
  // the rules: the phone writes nothing about itself
  const body = { fields: { kid: { stringValue: 'k1' }, v: { integerValue: '2' }, at: { integerValue: String(Date.now()) } } };
  ok(await asPhone(phone, 'PATCH', `families/${FAM}/devices/${phone.uid}`, body) === 403, 'a phone cannot write its own device document');
  ok(await asPhone(phone, 'GET', `pairCodes/${sha(cx)}`) === 403 && await asPhone(phone, 'GET', `pairWait/${UX}`) === 403, 'nor read a code or another phone\'s wait document');
  ok(await asPhone(phone, 'PATCH', `pairWait/${phone.uid}`, { fields: { ok: { booleanValue: true }, fam: { stringValue: FAM }, kid: { stringValue: 'k1' } } }) === 403, 'nor approve itself in its wait document');
  ok(await asPhone(phone, 'GET', `families/${FAM}/fam/kids`) === 403 && await asPhone(phone, 'GET', `families/${FAM}/progress/k1`) === 403, 'and reads nothing of the family');
  ok((await call(stranger, 'pairOpen', {})).err === 'not_a_kid_phone', 'an adult\'s account gets no code (it never becomes a kid\'s phone)');
  // wrong guesses are counted
  let lim = null; for (let i = 0; i < 45 && !lim; i++) { const r = await call(own, 'pairLook', { famId: OF, kid: 'z1', code: 'ZZZZ' + String(2222 + i) }); if (r.err === 'too_many') lim = i; }
  ok(lim != null && lim >= 5, 'wrong codes are limited: stopped after ' + lim + ' tries');
  ok((await call(own, 'pairApprove', { famId: OF, kid: 'z1', code: cx })).err === 'too_many' && !(await get(`families/${OF}/devices/${UX}`)), 'and then even the right code waits');
  let lim2 = null; for (let i = 0; i < 60 && lim2 == null; i++) { const r = await call(phone, 'pairOpen', {}); if (r.err) lim2 = [i, r.err]; }
  ok(lim2 && lim2[1] === 'too_many' && lim2[0] >= 20, 'a phone cannot ask for codes without end: stopped after ' + (lim2 && lim2[0]));
  ok((await list('pairCodes')).filter(c => c.uid === phone.uid).length === 1, 'a phone has one live code at a time');
  await KX.context().close();

  console.log('6. no camera → typing');
  await P.evaluate(() => { delete window.SFF_TEST_SCAN; closeKidLink(); openKidLink('k2'); }); await P.waitForTimeout(300);
  await P.click('#klScan');
  await P.waitForFunction(() => !document.getElementById('sureIn').classList.contains('hidden') && !document.getElementById('sureDlg').classList.contains('hidden'), null, { timeout: 10000 }).catch(() => {});
  ok(await P.evaluate(() => !document.getElementById('sureIn').classList.contains('hidden') && /מצלמה|הסורק/.test(document.getElementById('sureP').textContent) && !document.getElementById('scanSheet')), 'no camera: the code is typed – ' + await P.evaluate(() => document.getElementById('sureP').textContent));
  await shot(P, 'parent_type_he');
  await P.click('#sureNo');

  console.log('7. the backup connection');
  { const c = await mk(null), p = await page(c, 'rest');
    await p.addInitScript(() => { delete window.WebAssembly; });
    await p.route(BASE + '/**', async r => { if (r.request().resourceType() !== 'document') return r.continue(); const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('<script type="module">', '<script type="text/x-blocked">') }); });
    await p.goto(BASE + '/', { waitUntil: 'load' });
    await p.waitForSelector('#noSdkKid', { timeout: 40000 }).catch(() => {});
    ok(!!(await p.$('#noSdkKid')), 'a phone where the app\'s main script cannot run: "אני ילד/ה" is still offered');
    await shot(p, 'kid_nosdk_he');
    await p.click('#noSdkKid').catch(() => {});
    await p.waitForFunction(() => window.__sffPair && window.__sffPair.code, null, { timeout: 25000 }).catch(() => {});
    const cr = await codeOf(p); ok(!!cr && await p.evaluate(() => /^rest/.test(window.__sffStage || '')), 'the backup connection shows a code too');
    await P.evaluate(() => { closeKidLink(); openKidLink('k2'); }); await P.waitForTimeout(300);
    await typeIt(cr); await yes(P);
    ok(await entered(p, 'k2', 30000), 'approved: the phone enters as יואב');
    ok(await p.evaluate(() => /^rest/.test(window.__sffVia || '')), 'through the backup connection (' + await p.evaluate(() => window.__sffVia) + ')');
    await p.reload({ waitUntil: 'load' });
    ok(await entered(p, 'k2', 30000), 'opened again: still connected');
    await c.close(); }

  console.log('8. the switch');
  const AND = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
  const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
  await put(`families/${FAM}`, { ...(await get(`families/${FAM}`)), kidTokens: { k1: 'OLDTOKEN1' } });      // (a family from before the switch still has the field – it opens nothing)
  const before = (await list(`families/${FAM}/devices`)).length;
  for (const [name, lang, ua, want] of [['a computer / other browser', 'he', null, 'code'], ['Android browser', 'he', AND, 'gate'], ['Android browser, English', 'en', AND, 'gate'], ['iPhone', 'he', IOS, 'ios'], ['iPhone once its app is in the App Store', 'he', IOS, 'iosgate'], ['the Play app', 'he', AND, 'twa']]) {
    const c = await mk(null, { ua, lang }), p = await page(c, 'old:' + name);
    if (want === 'iosgate') await p.addInitScript(() => { window.SFF_IOS_STORE = 'https://apps.apple.com/app/id6841653672'; });
    if (want === 'twa') await p.addInitScript(() => { Object.defineProperty(document, 'referrer', { get: () => 'android-app://app.dway.studyforfun/' }); });
    await p.goto(`${BASE}/?f=${FAM}&t=OLDTOKEN1#kid-k1`, { waitUntil: 'load' });
    await p.waitForSelector('#pairUpd', { timeout: 25000 }).catch(() => {}); await p.waitForTimeout(1200);
    const s = await p.evaluate(() => ({ upd: (document.getElementById('pairUpd') || {}).textContent || '', store: (document.getElementById('pairStore') || {}).href || '', have: !!document.getElementById('pairHave'), qr: !!document.getElementById('pairQR'), ios: !!document.getElementById('pairIos'),
      addr: location.href, tok: localStorage.getItem('sff_tok'), kids: typeof kids === 'undefined' ? -1 : kids.length, he: /[֐-׿]/.test(document.getElementById('fbLogin').innerText.replace(/עב/g, '')) }));
    ok(/נדרש עדכון גרסה|update/i.test(s.upd), `${name}: an old link shows "${s.upd.trim().slice(0, 40)}"`);
    ok(!/[?&]t=|OLDTOKEN/.test(s.addr) && !s.tok && s.kids === 0, `${name}: the token is dropped, nothing of the family is read`);
    if (want === 'gate') ok(/play\.google\.com\/store\/apps\/details\?id=app\.dway\.studyforfun/.test(s.store) && s.have && !s.qr, `${name}: the store first ("לחנות" / "יש לי כבר את האפליקציה")`);
    else if (want === 'iosgate') ok(/apps\.apple\.com\/app\/id\d+/.test(s.store) && s.have && !s.qr && !s.ios, `${name}: the App Store first, no "add to the home screen"`);
    else ok(s.qr && !s.store, `${name}: straight to the barcode`);
    if (want === 'ios') ok(s.ios, 'iPhone in Safari: "download the app from the store" is explained (no link, no "add to the home screen")');
    if (lang === 'en') ok(!s.he, 'English: no Hebrew left on the screen');
    await shot(p, 'old_' + want + '_' + lang);
    if (want === 'gate' && lang === 'he') { await p.click('#pairHave'); await p.waitForFunction(() => window.__sffPair && window.__sffPair.code, null, { timeout: 20000 }).catch(() => {});
      ok(await p.evaluate(() => !!document.getElementById('pairQR') && !!document.getElementById('pairUpd')), '"יש לי כבר את האפליקציה" → the barcode (with the update note)'); await shot(p, 'old_gate_then_code_he'); }
    if (lang === 'en' && want === 'gate') { await p.click('#pairHave'); await p.waitForFunction(() => window.__sffPair && window.__sffPair.code, null, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(600);
      ok(await p.evaluate(() => !/[֐-׿]/.test(document.getElementById('fbLogin').innerText.replace(/עב/g, ''))), 'English: the barcode screen has no Hebrew – ' + await p.evaluate(() => document.getElementById('fbLogin').innerText.replace(/\s+/g, ' ').slice(0, 160))); await shot(p, 'kid_barcode_en'); }
    await c.close(); }
  ok((await list(`families/${FAM}/devices`)).length === before, 'no old link connected anything');

  // a phone that was connected the old way: its device document (no v) opens nothing
  const oldPhone = async (name, kid) => { const c = await mk(null), p = await page(c, name);
    const game = { at: Date.now() - 3600e3, kidId: kid, kid: 'נועה', subject: 'חשבון', grade: 3, setId: 's-old', retry: false, topic: null, ch: 0, right: 1, n: 1, score: 10, mode: 'choice', qr: ['0.1'], qk: [], topics: { 'חיבור': { r: 1, n: 1 } } };
    await p.addInitScript(a => { if (localStorage.getItem('t_seeded')) return; localStorage.setItem('t_seeded', '1');
      localStorage.setItem('sff_fam', a.fam); localStorage.setItem('sff_tok', 'OLDTOKEN1'); localStorage.setItem('sff_lock', a.kid); localStorage.setItem('sff_data_fam', a.fam);
      localStorage.setItem('sff_kids', JSON.stringify([{ id: a.kid, name: 'נועה', grade: 3, color: '#FF5C8A' }])); localStorage.setItem('sff_history', JSON.stringify([a.game])); }, { fam: FAM, kid, game });
    return p; };
  await put(`families/${FAM}/sets/s-old`, { set: { id: 's-old', kidId: 'k1', name: 'נועה', grade: 3, subject: 'חשבון', topics: ['חיבור'], questions: [1, 2, 3, 4].map(i => ({ topic: 'חיבור', question: `${i} + 1 = ?`, options: [String(i + 1), String(i + 2), String(i + 3), String(i + 4)], answer: 0, explanation: '', ch: 0 })), dailyGoal: 5, perRound: 10 } });
  const O1 = await oldPhone('old1', 'k1');
  await O1.goto(BASE + '/#kid-k1', { waitUntil: 'load' });
  await O1.waitForFunction(() => window.__sffPair && window.__sffPair.code, null, { timeout: 30000 }).catch(() => {});
  const UO = await phoneUid(O1); await put(`families/${FAM}/devices/${UO}`, { kid: 'k1', at: Date.now() - 864e5 });           // what the old link had written
  const tokO = await O1.evaluate(() => new Promise(res => { const r = indexedDB.open('firebaseLocalStorageDb'); r.onsuccess = () => { try { const g = r.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll(); g.onsuccess = () => res(((g.result[0] || {}).value || {}).stsTokenManager?.accessToken || null); g.onerror = () => res(null); } catch (e) { res(null); } }; r.onerror = () => res(null); }));
  if (tokO) ok(await asPhone({ tok: tokO }, 'GET', `families/${FAM}/fam/kids`) === 403 && await asPhone({ tok: tokO }, 'PATCH', `families/${FAM}/progress/k1`, { fields: { x: { integerValue: '1' } } }) === 403, 'a phone connected the old way reads and writes nothing (the rules ask for v: 2)');
  else ok(false, 'could not read the old phone\'s sign-in');
  ok(await O1.evaluate(() => !!document.getElementById('pairUpd') && !localStorage.getItem('sff_tok') && localStorage.getItem('sff_pairing') === 'upd'), 'it shows "נדרש עדכון גרסה", its old token is dropped');
  ok(await O1.evaluate(() => JSON.parse(localStorage.getItem('sff_history') || '[]').length === 1), 'the game it had not sent is kept on the phone meanwhile');
  // the parent's one-time notice
  await P.evaluate(() => { closeKidLink(); localStorage.removeItem('sff_news_pair'); }); await P.reload({ waitUntil: 'load' });
  await P.waitForSelector('#pairNew', { timeout: 40000 }).catch(() => {});
  ok(!!(await P.$('#pairNew')), 'the parent gets, once: "the kids\' phones need connecting again"');
  await shot(P, 'parent_notice_he');
  await P.evaluate(() => pairNewClose()); await P.waitForTimeout(1200);
  ok(!!((await get(`users/${PUID}`)).news || {}).pair, 'seen → kept with the account');
  await P.reload({ waitUntil: 'load' }); await P.waitForFunction(() => window.SFF_ROLE && typeof CLOUD_SEEN !== 'undefined' && CLOUD_SEEN, null, { timeout: 30000 }).catch(() => {}); await P.waitForTimeout(5000);
  ok(!(await P.$('#pairNew')), 'and not shown again');
  await clean(P);
  // connected again to the same kid: the unsent game arrives
  const cO = await codeOf(O1);
  await P.evaluate(() => openKidLink('k1')); await P.waitForTimeout(400);
  const t = await typeIt(cO); if (/כבר מחוברים/.test(t)) { await yes(P); await del(`families/${FAM}/devices/fakePhoneBBBBBBBBBBBBBBBBBBB2`); await typeIt(cO); }
  await yes(P);
  ok(await entered(O1, 'k1'), 'connected again (the same kid): the phone enters');
  await O1.waitForTimeout(4000);
  const pr = await get(`families/${FAM}/progress/k1`);
  ok(JSON.stringify(pr || {}).includes('s-old'), 'the game it had kept arrives in the family');
  ok((await get(`families/${FAM}/devices/${UO}`)).v === 2, 'its device document is the new kind now');
  // connected to ANOTHER kid: what it kept is gone
  const O2 = await oldPhone('old2', 'k1');
  await O2.goto(BASE + '/#kid-k1', { waitUntil: 'load' });
  await O2.waitForFunction(() => window.__sffPair && window.__sffPair.code, null, { timeout: 30000 }).catch(() => {});
  const cO2 = await codeOf(O2);
  await P.evaluate(() => { closeKidLink(); openKidLink('k2'); }); await P.waitForTimeout(400);
  await typeIt(cO2); await yes(P);
  ok(await entered(O2, 'k2', 30000), 'an old-way phone connected to another kid enters as that kid');
  ok(await O2.evaluate(() => !JSON.stringify(history).includes('s-old') && !(localStorage.getItem('sff_history') || '').includes('s-old')), 'the first kid\'s unsent game is not kept on it');
  ok(!JSON.stringify(await get(`families/${FAM}/progress/k2`) || {}).includes('s-old'), 'and did not go to the other kid');

  // an old link on a phone where the parent is signed in: the parent stays, with a message
  const P3 = await page(pc, 'parent-old-link');
  await P3.goto(`${BASE}/?f=${FAM}&t=OLDTOKEN1#kid-k1`, { waitUntil: 'load' });
  const m3 = await sure(P3, 30000);
  ok(/הקישור הזה כבר לא פעיל/.test(m3) && await P3.evaluate(() => !window.SFF_KID_DEVICE && !/[?&]t=/.test(location.href)), 'an old link on the parent\'s own phone: the parent stays signed in – "' + m3.slice(0, 60) + '"');
  await P3.close();

  console.log(errs.length ? 'FAIL ' + JSON.stringify(errs) : 'OK'); await b.close(); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
