// End-to-end on local emulators (functions + firestore + auth, real rules): up to 5 families for one parent, and "המשפחות שלי".
// "המשפחה והמבוגרים" → "ניהול משפחות ›" (☰ with two families or more) → "＋ לפתוח משפחה נוספת" asks for a name → createFamily
// (server) → the new family opens; its owner manages it (kids, an invitation, a kid's phone); the 6th is refused (the server, and
// the screen's "＋" is off); the AI quota is the parent's one counter (families/{uid}/usage) for all their families; an adult
// invited to an added family cannot open more than theirs. The screen (7.12): rename (the owner only – an invited admin
// cannot), delete an empty family (one question), delete one with content (the name typed back; a kid's phone is disconnected,
// an invited adult loses it), the place among the 5 is free again, the first family is emptied and hidden – its quota kept, the
// last family is never deleted here. deleteAccount deletes the added families too.
// Run:  firebase emulators:exec --only functions,firestore,auth --project study-for-fun-7b03c "node tools/tests/e2e_multi_family.js"
// (the app served on http://localhost:8765 – python3 tools/serve.py 8765; OUT= screenshots)
const { chromium } = require('playwright');
const { KID_INIT } = require('./_pair.js');
const APP = process.env.APP || 'http://localhost:8765/';
const OUT = process.env.OUT;
const PROJ = 'study-for-fun-7b03c', FS = `http://127.0.0.1:8080/v1/projects/${PROJ}/databases/(default)/documents/`;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const adminGet = async path => { const r = await fetch(FS + path, { headers: { Authorization: 'Bearer owner' } }); return r.status === 200 ? r.json() : null; };
const adminList = async path => ((await (await fetch(FS + path, { headers: { Authorization: 'Bearer owner' } })).json()).documents || []).map(d => d.name.split('/').pop());
const authUsers = async ids => ((await (await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/${PROJ}/accounts:lookup`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ localId: ids }) })).json()).users || []).map(u => u.localId);
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const errs = [], ctxs = {};
  const open = async (who, url = APP, lang = 'he') => {
    let c = ctxs[who];
    if (!c) {
      c = ctxs[who] = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
      await c.addInitScript(([g, l]) => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; window.SFF_TEST_GOOGLE = g;
        if (!localStorage.getItem('sff_lang')) localStorage.setItem('sff_lang', l); }, [{ sub: who, email: who + '@test.local', email_verified: true, name: who }, lang]);
    }
    const p = await c.newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message));
    await p.goto(url, { waitUntil: 'load' }); await p.waitForTimeout(2500);
    if (await p.$('#fbGo')) await p.click('#fbGo');
    await p.waitForFunction(() => window.SFF_ROLE && window.__sffFamily, null, { timeout: 25000 }); await p.waitForTimeout(1500);
    return p;
  };
  const st = p => p.evaluate(() => ({ uid: window.SFF_UID, fam: window.__sffFamily.famId, role: window.SFF_ROLE,
    fams: (window.SFF_FAMS || []).map(f => ({ id: f.id, name: f.name, added: f.added, role: f.role })), can: !!window.SFF_OWN_CAN_OPEN, n: window.SFF_OWN_COUNT }));
  // "המשפחות שלי": from ☰ ("ניהול משפחות ›", two families or more) or from "המשפחה והמבוגרים" (always)
  const toScreen = async p => {
    await p.evaluate(() => openMenu()); await p.waitForTimeout(500);
    if (await p.evaluate(() => { const b = document.getElementById('dManageFams'); return !!b && !document.getElementById('dFams').classList.contains('hidden'); })) await p.click('#dManageFams');
    else { await p.evaluate(() => closeMenu()); await p.evaluate(() => go('family')); await p.waitForSelector('#famManage', { timeout: 10000 }); await p.click('#famManage'); }
    await p.waitForSelector('#vFams:not(.hidden) #fmAdd', { timeout: 10000 }); await p.waitForTimeout(600);
  };
  const screen = p => p.evaluate(() => ({ count: document.getElementById('fmCount').innerText.trim(), cards: [...document.querySelectorAll('#vFams .fmcard')].map(c => ({ id: c.dataset.fam, on: c.classList.contains('on'), t: c.innerText.replace(/\s+/g, ' ').trim() })),
    add: !document.getElementById('fmAdd').disabled, why: document.querySelector('#vFams .fmwhy').innerText.trim(), title: document.getElementById('topTitle').innerText.trim() }));
  const act = async (p, id, btn) => { await p.click(`#vFams .fmcard[data-fam="${id}"] .fmmore`); await p.waitForSelector('#famActDlg:not(.hidden)', { timeout: 5000 }); await p.waitForTimeout(300);
    if (btn) { await p.click(btn); await p.waitForTimeout(btn === '#fmDelete' ? 1500 : 500); } };
  const sure = p => p.evaluate(() => ({ t: document.getElementById('sureT').innerText, p: document.getElementById('sureP').innerText, input: !document.getElementById('sureIn').classList.contains('hidden'), open: !document.getElementById('sureDlg').classList.contains('hidden') }));
  const reloaded = async p => { await p.waitForTimeout(4000); await p.waitForFunction(() => window.SFF_ROLE && window.__sffFamily, null, { timeout: 25000 }); await p.waitForTimeout(1500); };
  // the screen's "＋ לפתוח משפחה נוספת" → the name → yes; waits for the reload into the new family
  const openNew = async (p, name, shot) => {
    await toScreen(p);
    await p.click('#fmAdd'); await p.waitForTimeout(500);
    const dlg = await p.evaluate(() => ({ t: document.getElementById('sureT').innerText, input: !document.getElementById('sureIn').classList.contains('hidden'), ph: document.getElementById('sureIn').placeholder }));
    if (OUT && shot) await p.screenshot({ path: `${OUT}/mf_${shot}.png` });
    await p.fill('#sureIn', name); await p.click('#sureYes');
    await p.waitForURL(() => true, { timeout: 2000 }).catch(() => {});
    await p.waitForTimeout(4000);
    await p.waitForFunction(() => window.SFF_ROLE && window.__sffFamily, null, { timeout: 25000 }); await p.waitForTimeout(1500);
    return dlg;
  };

  console.log('1. a parent with one family opens a second one (a name first)');
  let P = await open('mom');
  let s = await st(P); const uid = s.uid;
  await P.evaluate(() => { kids.push({ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A' }); saveKids(); }); await P.waitForTimeout(2000);
  ok(s.fam === uid && s.can && s.n === 1, 'own first family, may open another (count 1)');
  ok(await P.evaluate(() => { openMenu(); const r = document.getElementById('dFams').classList.contains('hidden') && !document.getElementById('dOpenOwn'); closeMenu(); return r; }), 'one family: no families list and no "＋" in ☰');
  await toScreen(P);
  let sc = await screen(P);
  ok(sc.title === 'המשפחות שלי' && sc.count === '1 מתוך 5' && sc.cards.length === 1 && sc.cards[0].on && (sc.cards[0].t.match(/המשפחה שלי/g) || []).length === 1 && /בבעלותי/.test(sc.cards[0].t) && /נועה/.test(sc.cards[0].t) && sc.add && /משני בתים/.test(sc.why), 'the screen from "המשפחה והמבוגרים": ' + JSON.stringify(sc));
  if (OUT) await P.screenshot({ path: `${OUT}/mf_screen_one.png` });
  await P.evaluate(() => goBack()); await P.waitForTimeout(600);
  ok(await P.evaluate(() => !document.getElementById('vFamily').classList.contains('hidden') && document.getElementById('vFams').classList.contains('hidden')), 'back → the family screen');
  // an empty name: asked again, nothing made
  await toScreen(P); await P.click('#fmAdd'); await P.waitForTimeout(400);
  await P.click('#sureYes'); await P.waitForTimeout(1500);
  ok((await st(P)).fam === uid && (await st(P)).fams.length === 1, 'an empty name opens nothing');
  const dlg = await openNew(P, 'המשפחה של סבתא', 'name_he');
  ok(dlg.input && /איך לקרוא/.test(dlg.t) && dlg.ph === 'למשפחה של סבתא', 'the dialog asks for a name: ' + dlg.t);
  s = await st(P);
  const f2 = s.fam;
  ok(f2 !== uid && s.role === 'owner' && s.fams.length === 2 && s.fams.find(f => f.id === f2).added, 'switched to the new family, its owner, both listed');
  const fdoc = await adminGet(`families/${f2}`);
  ok(fdoc && fdoc.fields.ownerUid.stringValue === uid && fdoc.fields.name.stringValue === 'המשפחה של סבתא', 'families/{random} with ownerUid and the name');
  const mem = await adminGet(`families/${f2}/members/${uid}`);
  ok(mem && mem.fields.role.stringValue === 'admin', 'the parent is its admin member');
  const items = await P.evaluate(() => { openMenu(); const t = [...document.querySelectorAll('#dFams .ditem')].map(x => x.innerText.replace(/\s+/g, ' ').trim()); closeMenu(); return t; });
  ok(items.some(t => t.includes('המשפחה של סבתא')) && /ניהול משפחות/.test(items[items.length - 1]) && !items.some(t => t.includes('לפתוח משפחה נוספת')), '☰ lists it by its name, the last row "ניהול משפחות", no "＋": ' + items.join(' | '));
  if (OUT) { await P.evaluate(() => openMenu()); await P.waitForTimeout(500); await P.screenshot({ path: `${OUT}/mf_menu_he.png` }); await P.evaluate(() => closeMenu()); }

  console.log('2. the owner manages the added family (rules: ownerUid)');
  await P.evaluate(() => { kids.push({ id: 'g1', name: 'יואב', grade: 2, color: '#24C78E' }); saveKids(); }); await P.waitForTimeout(2500);
  const fam2 = await adminGet(`families/${f2}/fam/kids`);
  ok(!!fam2 && JSON.stringify(fam2).includes('יואב'), 'a kid saved to the added family');
  // a kid's phone: the barcode screen, and the owner of the added family connects it (pairLook / pairApprove – the server knows the owner by ownerUid)
  const kc = await b.newContext({ viewport: { width: 390, height: 844 } }); const kp = await kc.newPage(); kp.on('pageerror', e => errs.push('kid: ' + e.message));
  await kp.addInitScript(() => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; }); await kp.addInitScript(KID_INIT);
  await kp.goto(APP, { waitUntil: 'load' }); await kp.waitForFunction(() => window.__sffPair && window.__sffPair.code, null, { timeout: 25000 });
  const code = await kp.evaluate(() => window.__sffPair.code);
  const paired = await P.evaluate(async c => { try { await window.__sffFamily.pair.look('g1', c); await window.__sffFamily.pair.approve('g1', c); return 'ok'; } catch (e) { return 'ERR ' + (e.code || e.message); } }, code);
  ok(paired === 'ok', 'a kid\'s phone connected to the added family by its owner: ' + paired);
  await kp.waitForFunction(() => !window.__sffPair && !window.__sffPairing, null, { timeout: 25000 }).catch(() => {});
  const inv = await P.evaluate(() => window.__sffFamily.invite('admin', 'סבא', []).catch(e => 'ERR ' + e.message));
  ok(typeof inv === 'string' && inv.includes('invite='), 'an invitation from the added family');

  console.log('3. the AI quota: one counter for all the parent\'s families');
  const r1 = await P.evaluate(async () => { try { return await window.__sffAI.start('מתמטיקה'); } catch (e) { return { err: e.code }; } });
  ok(r1.kind === 'free' && r1.used === 1, 'a build in the added family: free, used 1');
  const month = await P.evaluate(() => monthKeyIL());
  ok(+((await adminGet(`families/${uid}/usage/${month}`)) || { fields: { builds: { integerValue: 0 } } }).fields.builds.integerValue === 1 && !(await adminGet(`families/${f2}/usage/${month}`)), 'counted in families/{uid}/usage, not the added family\'s');
  const q = await P.evaluate(() => getQuota());
  ok(q && q.used === 1, 'the quota line reads the shared counter (' + JSON.stringify(q) + ')');
  await P.evaluate(() => window.__sffFamily.switchTo(window.SFF_UID)); await P.waitForTimeout(4000);
  await P.waitForFunction(() => window.SFF_ROLE && window.__sffFamily, null, { timeout: 25000 }); await P.waitForTimeout(1000);
  const r2 = await P.evaluate(async () => { const o = []; for (let i = 0; i < 3; i++) { try { o.push(await window.__sffAI.start('אנגלית')); } catch (e) { o.push({ err: e.code }); } } return o; });
  ok(r2[0].used === 2 && r2[1].used === 3 && r2[2].err === 'quota', 'back in the first family: 2, 3, then refused (3 a month for all)');

  console.log('4. up to 5 families: three more, then no "＋" and the server refuses a 6th');
  for (const n of ['שלוש', 'ארבע', 'חמש']) await P.evaluate(async x => { await window.__sffFamily.newFamily(x); }, 'משפחה ' + n).catch(() => {}), await P.waitForTimeout(4000), await P.waitForFunction(() => window.SFF_ROLE && window.__sffFamily, null, { timeout: 25000 }).catch(() => {});
  await P.reload({ waitUntil: 'load' }); await P.waitForFunction(() => window.SFF_ROLE && window.__sffFamily, null, { timeout: 25000 }); await P.waitForTimeout(1500);
  s = await st(P);
  ok(s.fams.length === 5 && s.n === 5 && !s.can, '5 families, may not open more (' + s.fams.length + ', count ' + s.n + ')');
  ok(await P.evaluate(() => { openMenu(); const r = !document.getElementById('dOpenOwn'); closeMenu(); return r; }), 'no "＋" in ☰');
  await toScreen(P); sc = await screen(P);
  ok(sc.count === '5 מתוך 5' && sc.cards.length === 5 && !sc.add && /אפשר עד 5 משפחות/.test(sc.why), 'the screen: 5 מתוך 5, "＋" off: ' + sc.count + ' · ' + sc.why);
  if (OUT) await P.screenshot({ path: `${OUT}/mf_screen_five.png` });
  const sixth = await P.evaluate(async () => { try { await window.__sffFamily.newFamily('שש'); return 'made'; } catch (e) { return (e.details && e.details.reason) || e.message; } });
  ok(sixth === 'family_limit', 'the server refuses a 6th: ' + sixth);
  const u = await adminGet(`users/${uid}`);
  ok(((u.fields.ownFams || {}).arrayValue.values || []).length === 4, 'users/{uid}.ownFams: 4 added');

  console.log('5. an adult invited to an added family');
  const G = await open('grandpa', inv);
  s = await st(G); const gUid = s.uid;
  ok(s.fam === f2 && s.role === 'admin' && s.can && s.n === 0, 'works in the added family as an admin, may open one of their own');
  ok(+(await G.evaluate(() => getQuota().then(q => q ? q.used : -1))) >= 0, 'the quota line still answers');

  console.log('6. English: the screen, ⋯, the name dialog; the last family is never deleted here');
  const E = await open('dad_en', APP, 'en');
  await toScreen(E);
  const es = await E.evaluate(() => document.getElementById('vFams').innerText + ' ' + document.getElementById('topTitle').innerText);
  ok(!/[֐-׿]/.test(es) && /My families/i.test(es) && /1 of 5/.test(es) && /\bMine\b/.test(es) && (es.match(/My family/g) || []).length === 1, 'the screen in English: ' + es.replace(/\s+/g, ' ').slice(0, 160));
  if (OUT) await E.screenshot({ path: `${OUT}/mf_screen_en.png` });
  const eUid = (await st(E)).uid;
  await act(E, eUid);
  const ea = await E.evaluate(() => document.getElementById('famActDlg').innerText);
  ok(!/[֐-׿]/.test(ea) && !!(await E.$('#fmRename')) && !!(await E.$('#fmDelete')) && !(await E.$('#fmLeave')), 'own family ⋯: rename + delete, in English: ' + ea.replace(/\s+/g, ' '));
  if (OUT) await E.screenshot({ path: `${OUT}/mf_actions_en.png` });
  await E.goBack(); await E.waitForTimeout(600);
  ok(await E.evaluate(() => document.getElementById('famActDlg').classList.contains('hidden') && !document.getElementById('vFams').classList.contains('hidden')), 'the phone\'s back closes the sheet, the screen stays');
  await act(E, eUid, '#fmDelete');
  let ss = await sure(E);
  ok(ss.open && !ss.input && !/[֐-׿]/.test(ss.t + ss.p) && /account/i.test(ss.p), 'the last family: not deleted here, points to deleting the account: ' + JSON.stringify(ss));
  await E.click('#sureNo'); await E.waitForTimeout(400);
  const lastSrv = await E.evaluate(async () => { try { await window.__sffFamily.delFamily(window.SFF_UID); return 'deleted'; } catch (e) { return (e.details && e.details.reason) || e.message; } });
  ok(lastSrv === 'last_family' && !!(await adminGet(`families/${eUid}`)), 'the server refuses the last family too: ' + lastSrv);
  const ew = await E.evaluate(async () => { const a = askSure({ ico: '🗑', title: 'למחוק את המשפחה?', text: ['2 ילדים', 'תרגול אחד וכל ההתקדמות', '3 טלפונים של ילדים יתנתקו', 'מבוגר אחד יאבד גישה', 'מכסת הבנייה החודשית לא משתנה. אי אפשר לבטל.'].join('\n'), strong: 'כדי לאשר, הקלידו: בית סבתא', yes: 'מחיקה לצמיתות', danger: true, input: { ph: 'שם המשפחה' } });
    await new Promise(r => setTimeout(r, 200)); const o = { p: document.getElementById('sureP').innerText, b: (document.querySelector('#sureP .surestrong') || {}).innerText, ph: document.getElementById('sureIn').placeholder, v: document.getElementById('sureIn').value }; sureAns(false); await a; return o; });
  ok(!/[֐-׿]/.test(ew.p.replace('בית סבתא', '') + ew.ph) && ew.p.split('\n').length === 6 && ew.b === 'To confirm, type: בית סבתא' && ew.ph === "The family's name" && ew.v === '', 'the delete window in English, a line each, the bold line, an empty field: ' + JSON.stringify(ew));
  await E.click('#fmAdd'); await E.waitForTimeout(400);
  const ed = await E.evaluate(() => ({ t: document.getElementById('sureT').innerText, p: document.getElementById('sureP').innerText, ph: document.getElementById('sureIn').placeholder, y: document.getElementById('sureYes').innerText }));
  ok(!/[֐-׿]/.test(ed.t + ed.p + ed.ph + ed.y), 'no Hebrew left: ' + JSON.stringify(ed));
  if (OUT) await E.screenshot({ path: `${OUT}/mf_name_en.png` });
  await E.click('#sureNo'); await E.close();

  console.log('8. rename: the owner only');
  await toScreen(P);
  await act(P, f2, '#fmRename');
  await P.fill('#sureIn', 'בית סבתא <b>'); await P.click('#sureYes'); await P.waitForTimeout(1500);
  const t2 = await adminGet(`families/${f2}`);
  ok(t2.fields.title && t2.fields.title.stringValue === 'בית סבתא b' && t2.fields.name.stringValue === 'המשפחה של סבתא', 'families/{f2}.title saved (no < >), the name untouched: ' + (t2.fields.title || {}).stringValue);
  const c2 = (await screen(P)).cards.find(c => c.id === f2).t;
  ok(/בית סבתא/.test(c2) && /בבעלותי/.test(c2) && !/המשפחה שלי/.test(c2), 'the card shows the new name, "בבעלותי" under it: ' + c2);
  await P.evaluate(f => window.__sffFamily.rename(f, 'בית סבתא'), f2); await P.waitForTimeout(800);
  await G.reload({ waitUntil: 'load' }); await G.waitForFunction(() => window.SFF_ROLE && window.__sffFamily, null, { timeout: 25000 }); await G.waitForTimeout(1500);
  ok(await G.evaluate(f => (window.SFF_FAMS.find(x => x.id === f) || {}).title === 'בית סבתא', f2), 'the invited adult sees the new name');
  const gRen = await G.evaluate(async f => { try { await window.__sffFamily.rename(f, 'שלי'); return 'renamed'; } catch (e) { return e.code || e.message; } }, f2);
  ok(gRen !== 'renamed' && (await adminGet(`families/${f2}`)).fields.title.stringValue === 'בית סבתא', 'an invited admin cannot rename it (rules): ' + gRen);
  await toScreen(G);
  const gc = (await screen(G)).cards.find(c => c.id === f2).t;
  ok(/בית סבתא/.test(gc) && /הוזמנתי/.test(gc) && !/בבעלותי|המשפחה שלי/.test(gc), 'the invited adult\'s card: "הוזמנתי": ' + gc);
  await act(G, f2);
  ok(!(await G.$('#fmRename')) && !(await G.$('#fmDelete')) && !!(await G.$('#fmLeave')), 'the invited adult\'s ⋯: only "לצאת מהמשפחה"');
  await G.evaluate(() => closeFamActs());
  const gDel = await G.evaluate(async f => { try { await window.__sffFamily.delFamily(f); return 'deleted'; } catch (e) { return (e.details && e.details.reason) || e.code; } }, f2);
  ok(gDel === 'not_owner' && !!(await adminGet(`families/${f2}`)), 'the server refuses an invited admin\'s deletion: ' + gDel);

  console.log('9. deleting an empty family: one question, no sign-in again, its place is free again');
  // from here the emulator sees P's sign-in as an hour old on each deletion's first try (a test-only hook)
  await ctxs.mom.addInitScript(() => { window.SFF_TEST_AUTH_AGE = 3600; }); await P.evaluate(() => { window.SFF_TEST_AUTH_AGE = 3600; });
  const reqs = { del: 0, idp: 0 };
  P.on('request', r => { const u = r.url(); if (u.includes('/deleteFamily')) reqs.del++; if (u.includes('signInWithIdp')) reqs.idp++; });
  s = await st(P);
  const f3 = s.fams.find(f => f.name === 'משפחה שלוש').id;
  await toScreen(P);
  await act(P, f3, '#fmDelete');
  ss = await sure(P);
  ok(ss.open && !ss.input && /למחוק את המשפחה הריקה/.test(ss.t), 'one question, no name to type: ' + ss.t);
  if (OUT) await P.screenshot({ path: `${OUT}/mf_del_empty.png` });
  reqs.del = reqs.idp = 0;
  await P.click('#sureYes'); await reloaded(P);
  ok(reqs.del === 1 && reqs.idp === 0, 'an empty family: one call, no sign-in again (' + JSON.stringify(reqs) + ')');
  s = await st(P);
  ok(!(await adminGet(`families/${f3}`)) && !(await adminGet(`families/${f3}/members/${uid}`)) && !s.fams.some(f => f.id === f3), 'the family is gone and not listed');
  ok(((await adminGet(`users/${uid}`)).fields.ownFams.arrayValue.values || []).length === 3 && s.n === 4 && s.can, 'ownFams 3, count 4, may open again');
  ok(await P.evaluate(() => !document.getElementById('vFams').classList.contains('hidden')), 'back on "המשפחות שלי" after the reload');
  sc = await screen(P);
  ok(sc.count === '4 מתוך 5' && sc.add, 'the screen: 4 מתוך 5, "＋" on');
  await openNew(P, 'משפחה שש');
  s = await st(P);
  ok(s.n === 5 && !s.can && s.fams.some(f => f.name === 'משפחה שש'), 'opened again – 5 of 5');

  console.log('10. deleting a family with content: the name typed back; the kid\'s phone and the invited adult lose it');
  await kp.reload({ waitUntil: 'load' }); await kp.waitForTimeout(5000);
  const kUid = (await adminList(`families/${f2}/devices`))[0];
  const kState = await kp.evaluate(() => ({ fam: localStorage.getItem('sff_fam'), kids: kids.map(k => k.name) }));
  ok(!!kUid && kState.fam === f2 && kState.kids.join() === 'יואב', 'the kid\'s phone is linked to the added family: ' + JSON.stringify(kState));
  await toScreen(P);
  await act(P, f2, '#fmDelete');
  ss = await sure(P);
  const lines = ss.p.split('\n'), inp = await P.evaluate(() => ({ v: document.getElementById('sureIn').value, ph: document.getElementById('sureIn').placeholder, b: (document.querySelector('#sureP .surestrong') || {}).textContent, wait: [...document.querySelectorAll('.toast')].some(t => /⏳/.test(t.textContent)) }));
  ok(ss.open && ss.input && lines.join('|') === 'ילד אחד|טלפון אחד של ילד יתנתק|מבוגר אחד יאבד גישה|מכסת הבנייה החודשית לא משתנה. אי אפשר לבטל.|כדי לאשר, הקלידו: בית סבתא', 'a line for each thing that is there (no practice sets – no line): ' + lines.join(' | '));
  ok(inp.b === 'כדי לאשר, הקלידו: בית סבתא' && inp.v === '' && inp.ph === 'שם המשפחה', 'the bold line; the field empty, "שם המשפחה" as its hint: ' + JSON.stringify(inp));
  ok(!inp.wait, 'no ⏳ behind the window');
  if (OUT) await P.screenshot({ path: `${OUT}/mf_del_full.png` });
  await P.fill('#sureIn', 'בית אחר'); await P.click('#sureYes'); await P.waitForTimeout(800);
  ss = await sure(P);
  ok(ss.open && /השם לא תואם/.test(ss.t) && !!(await adminGet(`families/${f2}`)), 'a wrong name: "השם לא תואם", nothing deleted');
  await P.click('#sureYes'); await P.waitForTimeout(400);
  await act(P, f2, '#fmDelete');
  reqs.del = reqs.idp = 0;
  await P.fill('#sureIn', '  בית   סבתא '); await P.click('#sureYes'); await reloaded(P);
  ok(reqs.del === 2 && reqs.idp === 1, 'with content and an old sign-in: refused (recent_login), signed in again, deleted (' + JSON.stringify(reqs) + ')');
  ok(!(await adminGet(`families/${f2}`)) && !(await adminGet(`families/${f2}/fam/kids`)) && !(await adminGet(`families/${f2}/members/${gUid}`)) && !(await adminGet(`families/${f2}/devices/${kUid}`)), 'the family and its content are gone (spaces do not matter)');
  ok(!(await authUsers([kUid])).length, 'the kid phone\'s sign-in account is deleted');
  const gU = await adminGet(`users/${gUid}`), pU = await adminGet(`users/${uid}`);
  const arr = (d, k) => ((d.fields[k] || {}).arrayValue || {}).values || [];
  ok(!arr(gU, 'fams').some(v => v.stringValue === f2) && !arr(pU, 'fams').some(v => v.stringValue === f2) && !arr(pU, 'ownFams').some(v => v.stringValue === f2), 'users.fams / ownFams no longer hold it');
  s = await st(P);
  ok(!s.fams.some(f => f.id === f2) && s.fam !== f2 && s.n === 4 && s.can, 'the parent is in another family, count 4');
  await kp.waitForFunction(() => window.__sffDeleting === true || !document.getElementById('cloudErr').classList.contains('hidden'), null, { timeout: 30000 }).catch(() => {});
  ok(await kp.evaluate(() => (window.__sffDeleting === true || !document.getElementById('cloudErr').classList.contains('hidden')) && !kids.length), 'the kid\'s phone is disconnected (nothing of the family left on it)');
  await kc.close();
  await G.reload({ waitUntil: 'load' }); await G.waitForFunction(() => window.SFF_ROLE && window.__sffFamily, null, { timeout: 25000 }); await G.waitForTimeout(1500);
  s = await st(G);
  ok(s.fam !== f2 && !s.fams.some(f => f.id === f2), 'the invited adult no longer has it (' + s.fam + ')');
  await G.close();

  console.log('11. the first family: emptied and hidden, never deleted; the quota stays');
  const usageBefore = +(await adminGet(`families/${uid}/usage/${month}`)).fields.builds.integerValue;
  await toScreen(P);
  await act(P, uid, '#fmDelete');
  ss = await sure(P);
  ok(ss.input && /המשפחה שלי/.test(ss.p), 'the first family has content: its name is asked');
  await P.fill('#sureIn', 'המשפחה שלי'); await P.click('#sureYes'); await reloaded(P);
  const first = await adminGet(`families/${uid}`);
  ok(!!first && !!first.fields.emptied && !(await adminGet(`families/${uid}/fam/kids`)) && !(await adminGet(`families/${uid}/members/${uid}`)), 'families/{uid} stays, emptied (no kids, no members)');
  ok(+(await adminGet(`families/${uid}/usage/${month}`)).fields.builds.integerValue === usageBefore && usageBefore === 3, 'usage kept: ' + usageBefore);
  s = await st(P);
  ok(!s.fams.some(f => f.id === uid) && s.fam !== uid && s.n === 4 && s.can, 'hidden, the server\'s count unchanged (' + s.n + ')');
  sc = await screen(P);
  ok(sc.cards.length === 3 && sc.count === '3 מתוך 5' && sc.add, 'the screen counts the families it shows: ' + sc.count);
  // "＋" now reopens the emptied first family (SFF_OWN_FIRST); a new one is still the server's (createFamily) – 4 + the hidden one = 5
  await P.evaluate(async () => { await window.__sffFamily.newFamily('משפחה שבע'); }).catch(() => {}); await reloaded(P);
  s = await st(P); await toScreen(P); sc = await screen(P);
  ok(sc.cards.length === 4 && sc.count === '4 מתוך 5' && !sc.add && sc.why === 'אפשר עד 5 משפחות (כולל משפחה שרוקנתם)', '"＋" off because of the emptied family – said under it: ' + sc.count + ' · ' + sc.why);
  if (OUT) await P.screenshot({ path: `${OUT}/mf_screen_emptied.png` });
  const r3 = await P.evaluate(async () => { try { return await window.__sffAI.start('מדעים'); } catch (e) { return { err: e.code }; } });
  ok(r3.err === 'quota', 'the monthly quota did not start again: ' + JSON.stringify(r3));

  console.log('7. deleting the account deletes the added families');
  await P.evaluate(() => { openDelAcc(); deleteAccount(); });
  await P.waitForFunction(() => /✓|⚠️/.test(document.getElementById('delAccMsg').textContent), null, { timeout: 60000 }).catch(() => {});
  const del = await P.evaluate(() => document.getElementById('delAccMsg').textContent);
  const leftF = s.fams.filter(f => f.added).map(f => f.id);
  ok(leftF.length === 4 && !(await Promise.all(leftF.map(f => adminGet(`families/${f}`)))).some(Boolean) && !(await adminGet(`families/${uid}`)), 'the first and the added families are gone (' + JSON.stringify(del).slice(0, 80) + ')');

  console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
  if (errs.length) process.exitCode = 1;
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
