// End-to-end on local Firebase emulators (real security rules): one family each in the family app.
// An adult who joins by an invitation gets no empty family of their own; an old empty own family is hidden (never deleted);
// "＋ לפתוח משפחה נוספת" in ☰ opens one on purpose (asked first; up to 5 families – e2e_multi_family.js); a phone with no saved choice opens a family with kids;
// a new parent alone in an empty family sees the hint to ask for an invitation (never on a kid's phone).
// Run:  firebase emulators:exec --only firestore,auth --project study-for-fun-7b03c "node tools/tests/e2e_one_family.js"
// (the app served on http://localhost:8765 – python3 tools/serve.py 8765; APP= another address, OUT= ☰ screenshots)
const { chromium } = require('playwright');
const { kidOpen } = require('./_pair.js');
const APP = process.env.APP || 'http://localhost:8765/';
const OUT = process.env.OUT, TAG = process.env.TAG || 'after';
const FS = 'http://127.0.0.1:8080/v1/projects/study-for-fun-7b03c/databases/(default)/documents/';
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
// the emulator's admin view (rules bypassed): does a document exist?
const exists = async path => (await fetch(FS + path, { headers: { Authorization: 'Bearer owner' } })).status === 200;
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const errs = [];
  const ctxs = {};
  // a fresh phone (new context = nothing saved) unless `same` – the adult's own phone again
  const open = async (who, url = APP, lang = 'he', same = false) => {
    let c = same && ctxs[who];
    if (!c) {
      c = ctxs[who] = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
      await c.addInitScript(([g, l]) => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; window.SFF_TEST_GOOGLE = g;
        if (!localStorage.getItem('sff_lang')) localStorage.setItem('sff_lang', l); }, [{ sub: who, email: who + '@test.local', email_verified: true, name: who }, lang]);
    }
    const p = await c.newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message));
    await p.goto(url, { waitUntil: 'load' }); await p.waitForTimeout(2500);
    if (await p.$('#fbGo')) await p.click('#fbGo');
    await p.waitForFunction(() => window.SFF_ROLE, null, { timeout: 25000 }); await p.waitForTimeout(1500);
    return p;
  };
  const st = p => p.evaluate(() => ({ uid: window.SFF_UID, fam: window.__sffFamily.famId, role: window.SFF_ROLE,
    fams: (window.SFF_FAMS || []).map(f => f.id), own: !!window.SFF_OWN_CAN_OPEN, solo: !!window.SFF_SOLO, hidden: !!window.SFF_OWN_HIDDEN }));
  const menu = async (p, shot) => {
    await p.evaluate(() => openMenu()); await p.waitForTimeout(600);
    // ☰ (7.12): the families (two or more) and "ניהול משפחות ›" last – no "＋" in ☰ any more ("המשפחות שלי" opens families)
    const r = await p.evaluate(() => { const box = document.getElementById('dFams'), add = document.getElementById('dManageFams');
      return { shown: !box.classList.contains('hidden'), title: !!box.querySelector('h4'), items: box.querySelectorAll('.ditem').length - (add ? 1 : 0), add: add && !box.classList.contains('hidden') ? add.innerText.replace(/\s+/g, ' ').trim() : '', plus: !!document.getElementById('dOpenOwn') }; });
    if (OUT && shot) await p.screenshot({ path: `${OUT}/menu_${shot}_${TAG}.png` });
    await p.evaluate(() => closeMenu()); await p.waitForTimeout(300);
    return r;
  };
  const famScreen = async p => { await p.evaluate(() => go('family')); await p.waitForSelector('#famManage', { timeout: 10000 });
    return p.evaluate(() => document.getElementById('famManage').innerText.replace(/\s+/g, ' ').trim()); };
  const openAdd = async p => { await famScreen(p); await p.click('#famManage'); await p.waitForSelector('#fmAdd', { timeout: 10000 }); await p.waitForTimeout(300); await p.click('#fmAdd'); await p.waitForTimeout(500); };
  const kidsOf = (p, list) => p.evaluate(l => { kids.push(...l); saveKids(); }, list);

  console.log('0. parent A opens a family with a kid');
  const A = await open('pa');
  const uA = (await st(A)).uid;
  await kidsOf(A, [{ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A' }]); await A.waitForTimeout(2500);
  ok(await exists(`families/${uA}`), 'A has a family');
  const inv = async (role = 'admin', name = 'בן הזוג') => A.evaluate(([r, n]) => window.__sffFamily.invite(r, n, []), [role, name]);
  if (OUT) await menu(A, 'newparent');

  for (const lang of ['he', 'en']) {
    const B = 'pb_' + lang;
    console.log(`1. (${lang}) parent B joins by an invitation: no family of their own, no switcher, "＋ open another family" in ☰`);
    const pB = await open(B, await inv(), lang);
    let s = await st(pB);
    ok(s.fam === uA && s.role === 'admin', 'B works in A\'s family as an admin');
    ok(!(await exists(`families/${s.uid}`)), 'no families/{uidB} was made');
    ok(s.fams.length === 1 && s.own && !s.solo, 'one family, may open one, no new-parent hint');
    let m = await menu(pB, lang === 'he' ? 'invited' : 'invited_en');
    ok(!m.shown && !m.add && !m.plus, '☰: no families part at all (one family; no "＋")');
    const fl = await famScreen(pB);
    ok(fl === (lang === 'he' ? 'ניהול משפחות ›' : 'Manage families ›'), '"המשפחה והמבוגרים": the quiet line at the bottom: ' + fl);
    await pB.evaluate(() => go('kids')); await pB.waitForTimeout(500);
    ok(!(await pB.$('#kfPartner')), 'no invitation hint for an invited adult');

    console.log(`2. (${lang}) "＋ open another family" asks first: cancel → nothing; yes → a family of their own, both in ☰`);
    await openAdd(pB);
    const q = await pB.evaluate(() => ({ t: document.getElementById('sureT').textContent, p: document.getElementById('sureP').textContent, y: document.getElementById('sureYes').textContent }));
    ok(lang === 'he' ? q.t === 'לפתוח משפחה נוספת?' && /משפחה נפרדת/.test(q.p) : q.t === 'Open another family?' && /separate family/.test(q.p) && !/[א-ת]/.test(q.p + q.y), 'the question: ' + q.t);
    if (OUT && lang === 'he') await pB.screenshot({ path: `${OUT}/ask_open_${TAG}.png` });
    await pB.click('#sureNo'); await pB.waitForTimeout(800);
    ok(!(await exists(`families/${s.uid}`)) && (await st(pB)).fam === uA, 'cancel: nothing made, still in A\'s family');
    await openAdd(pB);
    await pB.click('#sureYes');
    await pB.waitForFunction(u => window.__sffFamily && window.__sffFamily.famId === u, s.uid, { timeout: 25000 }).catch(() => {}); await pB.waitForTimeout(1500);
    s = await st(pB);
    ok(await exists(`families/${s.uid}`), 'families/{uidB} made on purpose');
    ok(s.fam === s.uid && s.fams.length === 2 && s.own, 'B is now in the own family, both families listed (may open more – up to 5, e2e_multi_family)');
    m = await menu(pB);
    ok(m.title && m.items === 2 && /ניהול משפחות|Manage families/.test(m.add) && !m.plus, '☰: both families with the switch, then "ניהול משפחות ›"');
    const pB2 = await open(B, APP, lang, true); s = await st(pB2);
    ok(s.fams.length === 2 && !s.hidden, 'the own family stays listed while still empty (kept on purpose)');
    await pB2.close(); await pB.close();
  }

  console.log('3. an old empty own family (made at a sign-in before) is hidden once the adult belongs to another family – never deleted');
  let pC = await open('pc');
  const uC = (await st(pC)).uid;
  ok(await exists(`families/${uC}`) && (await st(pC)).solo, 'C alone: a family of their own, the new-parent state');
  await pC.close();
  pC = await open('pc', await inv('helper', 'סבתא'), 'he', true);
  let s = await st(pC);
  ok(s.fam === uA && s.fams.length === 1 && s.hidden && s.own, 'C works in A\'s family, the empty own family hidden');
  ok(await exists(`families/${uC}`), 'families/{uidC} still there (nothing deleted)');
  let m = await menu(pC);
  ok(!m.shown && !m.plus && /ניהול משפחות/.test(await famScreen(pC)), '☰: no switcher; "ניהול משפחות ›" on the family screen');

  console.log('4. no choice saved on the phone: the family with kids opens');
  const pC2 = await open('pc');   // a new phone
  s = await st(pC2);
  ok(s.fam === uA, 'a new phone opens A\'s family (the one with kids)');
  await pC2.close(); await pC.close();

  console.log('5. two real families: both shown, the switch as before');
  let pD = await open('pd');
  const uD = (await st(pD)).uid;
  await kidsOf(pD, [{ id: 'd1', name: 'יואב', grade: 2, color: '#2F6BFF' }]); await pD.waitForTimeout(2500); await pD.close();
  pD = await open('pd', await inv('admin', 'דנה'), 'he', true);
  s = await st(pD);
  ok(s.fams.length === 2 && s.fams.includes(uD) && s.fams.includes(uA) && s.fam === uA && !s.hidden, 'both families, the invitation\'s one open');
  m = await menu(pD, 'two');
  ok(m.title && m.items === 2 && /ניהול משפחות/.test(m.add) && !m.plus, '☰: the families title + 2 items + "ניהול משפחות ›"');
  await pD.evaluate(u => window.__sffFamily.switchTo(u), uD);
  await pD.waitForFunction(u => window.__sffFamily && window.__sffFamily.famId === u, uD, { timeout: 25000 }).catch(() => {}); await pD.waitForTimeout(1500);
  ok(await pD.evaluate(() => kids.map(k => k.name).join()) === 'יואב', 'switched to the own family: its kid');
  await pD.close();
  const pD2 = await open('pd');   // a new phone: both have kids → the own one
  ok((await st(pD2)).fam === uD, 'a new phone, both with kids: the own family');
  await pD2.close();

  console.log('6. a new parent alone: the invitation hint on the add-a-kid card (he + en), never on a kid\'s phone');
  for (const lang of ['he', 'en']) {
    const pE = await open('pe_' + lang, APP, lang);
    s = await st(pE);
    ok(s.solo && s.fam === s.uid && await exists(`families/${s.uid}`), `(${lang}) a family of their own`);
    await pE.evaluate(() => go('kids')); await pE.waitForTimeout(800);
    const h = await pE.evaluate(() => { const e = document.getElementById('kfPartner'); return e ? e.innerText : ''; });
    ok(lang === 'he' ? /בקשו מהם הזמנה/.test(h) && /הזמנת מבוגר/.test(h) : /Ask them for an invitation/.test(h) && !/[א-ת]/.test(h), `(${lang}) hint: ` + h.replace(/\s+/g, ' '));
    m = await menu(pE, lang === 'he' ? 'new' : 'new_en');
    ok(!m.shown && !m.plus, `(${lang}) ☰: no families part (one family – "ניהול משפחות ›" is on the family screen, 7.12)`);
    await kidsOf(pE, [{ id: 'e1', name: 'רוני', grade: 1, color: '#24C78E' }]); await pE.waitForTimeout(600);
    await pE.evaluate(() => { renderKids(); }); await pE.waitForTimeout(300);
    ok(!(await pE.$('#kfPartner')), `(${lang}) the hint goes once there is a kid`);
    await pE.close();
  }
  const kc = await b.newContext({ viewport: { width: 390, height: 844 } }); const kp = await kc.newPage(); kp.on('pageerror', e => errs.push('kid: ' + e.message));
  await kp.addInitScript(() => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; });
  await kidOpen(kp, APP, A, 'k1'); await kp.waitForTimeout(4000);   // a kid's phone connected to the family (tools/tests/_pair.js)
  ok(await kp.evaluate(() => !!localStorage.getItem('sff_fam') && kids.length === 1 && !document.getElementById('kfPartner') && !document.getElementById('dOpenOwn') && !document.getElementById('dManageFams') && !document.getElementById('famManage')), 'kid\'s phone: no hint, no "＋", no family management');

  console.log('7. a failed invitation, and an adult removed from the family they joined: a family of their own');
  const pF = await open('pf', APP + '?invite=' + uA + '.deadbeef');
  s = await st(pF);
  ok(String(await pF.evaluate(() => window.SFF_INVITE_MSG)).startsWith('bad') && s.fam === s.uid && s.solo && await exists(`families/${s.uid}`), 'a bad invitation: own family, the new-parent state');
  await pF.close();
  let pG = await open('pg', await inv('helper', 'דוד'));
  const uG = (await st(pG)).uid;
  ok((await st(pG)).fam === uA && !(await exists(`families/${uG}`)), 'G joined, no own family');
  await pG.close();
  await A.reload({ waitUntil: 'load' }); await A.waitForFunction(() => window.SFF_ROLE); await A.waitForTimeout(1500);
  await A.evaluate(u => window.__sffFamily.remove(u), uG); await A.waitForTimeout(800);
  pG = await open('pg', APP, 'he', true);
  s = await st(pG);
  ok(s.fam === uG && s.fams.length === 1 && await exists(`families/${uG}`), 'removed: back to a family of their own');

  console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
  if (errs.length) process.exitCode = 1;
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
