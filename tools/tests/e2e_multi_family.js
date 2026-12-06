// End-to-end on local emulators (functions + firestore + auth, real rules): up to 5 families for one parent.
// ☰ "＋ לפתוח משפחה נוספת" asks for a name → createFamily (server) → the new family opens; its owner manages it (kids, an
// invitation, a kid's link); the 6th is refused (the server, and no "＋" in ☰); the AI quota is the parent's one counter
// (families/{uid}/usage) for all their families; an adult invited to an added family cannot open more than theirs; deleteAccount
// deletes the added families too.
// Run:  firebase emulators:exec --only functions,firestore,auth --project study-for-fun-7b03c "node tools/tests/e2e_multi_family.js"
// (the app served on http://localhost:8765 – python3 tools/serve.py 8765; OUT= screenshots)
const { chromium } = require('playwright');
const APP = process.env.APP || 'http://localhost:8765/';
const OUT = process.env.OUT;
const PROJ = 'study-for-fun-7b03c', FS = `http://127.0.0.1:8080/v1/projects/${PROJ}/databases/(default)/documents/`;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const adminGet = async path => { const r = await fetch(FS + path, { headers: { Authorization: 'Bearer owner' } }); return r.status === 200 ? r.json() : null; };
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
  // ☰ → "＋ לפתוח משפחה נוספת" → the name → yes; waits for the reload into the new family
  const openNew = async (p, name, shot) => {
    await p.evaluate(() => openMenu()); await p.waitForTimeout(500);
    await p.click('#dOpenOwn'); await p.waitForTimeout(500);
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
  // an empty name: asked again, nothing made
  await P.evaluate(() => openMenu()); await P.waitForTimeout(400); await P.click('#dOpenOwn'); await P.waitForTimeout(400);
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
  ok(items.some(t => t.includes('המשפחה של סבתא')) && items.some(t => t.includes('לפתוח משפחה נוספת')), '☰ lists it by its name, "＋" still there: ' + items.join(' | '));
  if (OUT) { await P.evaluate(() => openMenu()); await P.waitForTimeout(500); await P.screenshot({ path: `${OUT}/mf_menu_he.png` }); await P.evaluate(() => closeMenu()); }

  console.log('2. the owner manages the added family (rules: ownerUid)');
  await P.evaluate(() => { kids.push({ id: 'g1', name: 'יואב', grade: 2, color: '#24C78E' }); saveKids(); }); await P.waitForTimeout(2500);
  const fam2 = await adminGet(`families/${f2}/fam/kids`);
  ok(!!fam2 && JSON.stringify(fam2).includes('יואב'), 'a kid saved to the added family');
  const link = await P.evaluate(() => window.__sffFamily.kidLink('g1').catch(e => 'ERR ' + e.message));
  ok(typeof link === 'string' && link.includes('t='), 'a kid\'s link: ' + String(link).slice(0, 60));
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
  const sixth = await P.evaluate(async () => { try { await window.__sffFamily.newFamily('שש'); return 'made'; } catch (e) { return (e.details && e.details.reason) || e.message; } });
  ok(sixth === 'family_limit', 'the server refuses a 6th: ' + sixth);
  const u = await adminGet(`users/${uid}`);
  ok(((u.fields.ownFams || {}).arrayValue.values || []).length === 4, 'users/{uid}.ownFams: 4 added');

  console.log('5. an adult invited to an added family');
  const G = await open('grandpa', inv);
  s = await st(G);
  ok(s.fam === f2 && s.role === 'admin' && s.can && s.n === 0, 'works in the added family as an admin, may open one of their own');
  ok(+(await G.evaluate(() => getQuota().then(q => q ? q.used : -1))) >= 0, 'the quota line still answers');

  console.log('6. English: the name dialog');
  const E = await open('dad_en', APP, 'en');
  await E.evaluate(() => openMenu()); await E.waitForTimeout(400); await E.click('#dOpenOwn'); await E.waitForTimeout(400);
  const ed = await E.evaluate(() => ({ t: document.getElementById('sureT').innerText, p: document.getElementById('sureP').innerText, ph: document.getElementById('sureIn').placeholder, y: document.getElementById('sureYes').innerText }));
  ok(!/[֐-׿]/.test(ed.t + ed.p + ed.ph + ed.y), 'no Hebrew left: ' + JSON.stringify(ed));
  if (OUT) await E.screenshot({ path: `${OUT}/mf_name_en.png` });
  await E.click('#sureNo');

  console.log('7. deleting the account deletes the added families');
  await G.close();
  await P.evaluate(() => { openDelAcc(); deleteAccount(); });
  await P.waitForFunction(() => /✓|⚠️/.test(document.getElementById('delAccMsg').textContent), null, { timeout: 60000 }).catch(() => {});
  const del = await P.evaluate(() => document.getElementById('delAccMsg').textContent);
  ok(!(await adminGet(`families/${f2}`)) && !(await adminGet(`families/${f2}/fam/kids`)) && !(await adminGet(`families/${uid}`)), 'the first and the added families are gone (' + JSON.stringify(del).slice(0, 80) + ')');

  console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
  if (errs.length) process.exitCode = 1;
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
