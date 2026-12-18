// The recycle bin (a family's practice sets): a deleted set goes to the bin for 30 days, then the server deletes it for good.
// 1. the parent deletes → in the bin (set.binAt in the cloud), gone from every screen, "ביטול" in the toast brings it back
// 2. restore from the bin's sheet: the progress, the mistakes and the focused practice are all there again
// 3. the kid's phone never shows a set in the bin (the SDK and kid-rest.js)
// 4. a helper and a tutor: no bin in ☰, and the rules refuse them putting a set in / taking it out
// 5. a focused set in the bin; its source then has no focused practice
// (10.12: the bin is in ☰ – one bin for the family, by kid; the kid's card has no row; it opens also empty)
// 6. "מחיקה לצמיתות"; 7. after 30 days the nightly cleaning deletes it with its progress (testClean); 8. English
// 6–7 also: the pages kept with a set (18.12) go with it – "מחיקה לצמיתות" (setDeleted) and the nightly cleaning (STORAGE_EMU)
// Usage: firebase emulators:exec --only functions,firestore,auth,storage … "node tools/tests/e2e_bin.js"
const { chromium } = require('playwright'); const { openKid } = require('./_pair.js'); const STO = require('./_storage.js');
const FS = 'http://127.0.0.1:8080', PROJ = 'study-for-fun-7b03c', DOCS = `${FS}/v1/projects/${PROJ}/databases/(default)/documents`, APP = 'http://localhost:8765/';
const FN = `http://127.0.0.1:5001/${PROJ}/europe-west1`;
const enc = x => x === null || x === undefined ? { nullValue: null } : typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x }
  : typeof x === 'number' ? (Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x }) : Array.isArray(x) ? { arrayValue: { values: x.map(enc) } } : { mapValue: { fields: encF(x) } };
const encF = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v)]));
const dec = v => !v ? undefined : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue
  : 'nullValue' in v ? null : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : 'mapValue' in v ? decF(v.mapValue.fields || {}) : undefined;
const decF = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, dec(v)]));
const put = (path, obj) => fetch(`${DOCS}/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: encF(obj) }) }).then(r => { if (!r.ok) throw new Error(path + ' ' + r.status); });
const get = async path => { const r = await fetch(`${DOCS}/${path}`, { headers: { Authorization: 'Bearer owner' } }); if (r.status === 404) return null; const j = await r.json(); return j.fields ? decF(j.fields) : null; };
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t = Date.now(); for (;;) { const v = await f(); if (v || Date.now() - t > ms) return v; await sleep(500); } };
// ☰'s bin row: shown? its text (the menu opened and closed again)
const menuBin = p => p.evaluate(() => { if (typeof openMenu !== 'function') return { shown: false, text: '' }; openMenu(); const b = document.getElementById('dBin');
  const r = { shown: !!b && !b.classList.contains('hidden') && b.getBoundingClientRect().height > 0, text: b ? (b.querySelector('.di').innerText + ' ' + b.querySelector('.dl').innerText).replace(/\s+/g, ' ').trim() : '' }; closeMenu(); return r; });
const openBinMenu = async p => { await p.evaluate(() => openMenu()); await p.waitForTimeout(250); await p.click('#dBin'); await p.waitForTimeout(500); };
// nothing of the sheet runs out of the screen
const sheetFits = p => p.evaluate(() => { const d = document.querySelector('#binSheet .bsheet'); if (!d) return 'no sheet'; const W = innerWidth;
  const out = [...d.querySelectorAll('.bnrow, .bnkid, .bnrow button, .bnrow .t, .hhead')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > W + 1); }).length;
  return out || d.scrollWidth > d.clientWidth + 1 ? 'out: ' + out : ''; });

(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const errs = [];
  const open = async (sub, lang = 'he', extra = {}) => { const c = await b.newContext({ viewport: { width: 360, height: 720 } }), p = await c.newPage();
    p.on('pageerror', e => errs.push(sub + ': ' + e.message));
    await p.addInitScript(([g, l, x]) => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; if (g) window.SFF_TEST_GOOGLE = g;
      localStorage.setItem('sff_lang', l); for (const [k, v] of Object.entries(x)) localStorage.setItem(k, v); },
      [sub ? { sub, email: sub + '@t.local', email_verified: true, name: sub } : null, lang, extra]);
    return { c, p }; };
  const boot = async (p, url = APP) => { await p.goto(url, { waitUntil: 'load' }); await p.waitForTimeout(2500); if (await p.$('#fbGo')) await p.click('#fbGo');
    await p.waitForFunction(() => window.SFF_ROLE, null, { timeout: 20000 }); await p.waitForFunction(() => window.__setsFresh, null, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(1500); };

  console.log('1. the parent deletes a set → the bin');
  const O = await open('binpar'); await boot(O.p);
  const fam = await O.p.evaluate(() => window.SFF_UID);
  const ids = await O.p.evaluate(async () => { kids.push({ id: 'k1', name: 'נועה', grade: 6, color: '#FF5C8A' }); saveKids();
    applyImport(await loadShare('math7-nov26'), kidById('k1')); await new Promise(r => setTimeout(r, 20)); applyImport(await loadShare('sci7-materials'), kidById('k1'));
    const S = sets.find(s => s.subject === 'מדעים'), M = sets.find(s => s.subject !== 'מדעים' && !s.demo);
    // a game with mistakes in the science set (so it has progress, mistakes and a focused practice)
    const qs = getChapters(S)[0].qs, bad = qs.slice(0, 3), at = Date.now() - 3600e3;
    history.unshift({ at, kidId: 'k1', setId: S.id, ch: 0, right: qs.length - 3, n: qs.length, mode: 'choice', retry: false,
      qr: qs.map(q => S.questions.indexOf(q) + '.' + (bad.includes(q) ? '0.' + (q.answer + 1) % q.options.length : '1')),
      qk: qs.map(q => tkey(q.question) + (bad.includes(q) ? ':' + tkey(q.options[(q.answer + 1) % q.options.length]) : '')), topics: { [qs[0].topic]: { r: qs.length - 3, n: qs.length } } });
    saveHistoryLocal(); memRecord('k1', S.id, qs.map(q => ({ q, ok: !bad.includes(q) })), at); pushProgress('k1'); go('kids');
    return { sci: S.id, math: M.id, name: setName(S) }; });
  await until(async () => (await get(`families/${fam}/sets/${ids.sci}`)) && (await get(`families/${fam}/progress/k1`)));
  await boot(O.p);   // a fresh start: the sets come from the cloud
  const before = await O.p.evaluate(id => ({ fN: focusN(getSet(id), focusOf(getSet(id))), h: history.filter(h => h.setId === id).length, mem: Object.keys((memOf('k1') || { s: {} }).s[id] || {}).length }), ids.sci);
  ok(before.h === 1 && before.fN >= 2 && before.mem > 0, `the science set has progress, mistakes and memory ${JSON.stringify(before)}`);
  const focus = await O.p.evaluate(id => { const r = makeFocus(id, true); return r && sets.find(s => s.reinf === id)?.id; }, ids.sci);
  ok(!!focus, 'a focused practice was made from it');
  await O.p.evaluate(id => { curSet = getSet(id); renderReview(curSet); show('vReview'); }, ids.sci);
  await O.p.click('.rhead [aria-label="אפשרויות"]'); await O.p.waitForTimeout(400); await O.p.click('#rDel'); await O.p.waitForTimeout(500);
  const sure = await O.p.evaluate(() => document.getElementById('sureText')?.innerText || document.querySelector('.sure p, #sureDlg p')?.innerText || '');
  ok(/התרגול יעבור לסל המחזור \(בתפריט ☰\) ויימחק סופית בעוד 30 יום/.test(await O.p.evaluate(() => document.body.innerText)), `the question says "סל המחזור" (${sure.slice(0, 60)})`);
  await O.p.click('#sureYes'); await O.p.waitForTimeout(600);
  const t1 = await O.p.evaluate(id => ({ inSets: sets.some(s => s.id === id), inBin: BIN.some(s => s.id === id), get: !!getSet(id), undo: !!document.getElementById('binUndo'),
    toast: document.querySelector('.toast')?.innerText || '', row: document.querySelectorAll('.binrow').length }), ids.sci);
  ok(!t1.inSets && t1.inBin && !t1.get, 'out of the sets, in the bin');
  ok(t1.undo && /סל המחזור/.test(t1.toast), `the toast says it, with "ביטול" (${t1.toast})`);
  ok(!t1.row, "the kid's card has no bin row");
  const m1 = await menuBin(O.p); ok(m1.shown && /^🗑 ?סל מחזור · 1$/.test(m1.text), `☰: "${m1.text}"`);
  ok(await until(async () => typeof (await get(`families/${fam}/sets/${ids.sci}`))?.set?.binAt === 'number'), 'the cloud keeps the set with set.binAt');
  const screens = await O.p.evaluate(async ([id, nm, fid]) => { const out = {}, has = () => document.body.innerText.includes(nm);
    go('kids'); await new Promise(r => setTimeout(r, 300)); out.kids = [...document.querySelectorAll('#kidCar .prow .t')].map(e => e.innerText).join('|');
    go('stats'); await new Promise(r => setTimeout(r, 400)); out.stats = has();
    try { statsKid('k1'); await new Promise(r => setTimeout(r, 400)); out.statsKid = has(); } catch (e) { out.statsKid = 'err ' + e.message; }
    out.focusCard = JSON.stringify(focusCardFor(kidById('k1')) || null).includes(id); out.kidSets = kidSets(kidById('k1')).map(s => s.id);
    out.focusSet = sets.some(s => s.id === fid); go('kids'); return out; }, [ids.sci, ids.name, focus]);
  ok(!screens.kids.includes(ids.name), `not on the kids screen (${screens.kids})`);
  ok(screens.stats === false && screens.statsKid === false, 'not in מעקב (all kids, the kid)');
  ok(!screens.focusCard && !screens.kidSets.includes(ids.sci), 'not in kidSets / the focus card');
  ok(screens.focusSet, 'its focused practice stays and behaves as before');
  // ביטול
  await O.p.evaluate(() => document.getElementById('binUndo').click()); await O.p.waitForTimeout(800);
  ok(await O.p.evaluate(id => sets.some(s => s.id === id) && !BIN.some(s => s.id === id) && !getSet(id).binAt, ids.sci), '"ביטול" brings it back');
  ok(await until(async () => { const d = await get(`families/${fam}/sets/${ids.sci}`); return d && d.set && d.set.binAt === undefined; }), 'the cloud: binAt gone');
  const m0 = await menuBin(O.p); ok(m0.shown && /^🗑 ?סל מחזור$/.test(m0.text), `☰ with an empty bin: the row stays, no number ("${m0.text}")`);
  // the toast sits above the card's "+ תרגול", on one line (9.12) – 390 and 320
  for (const w of [390, 320]) {
    await O.p.setViewportSize({ width: w, height: 740 });
    await O.p.evaluate(id => { curSet = getSet(id); renderReview(curSet); show('vReview'); }, ids.sci);
    await O.p.click('.rhead [aria-label="אפשרויות"]'); await O.p.waitForTimeout(400); await O.p.click('#rDel'); await O.p.waitForTimeout(400); await O.p.click('#sureYes'); await O.p.waitForTimeout(900);
    const L = await O.p.evaluate(() => { const t = document.querySelector('.toast.tone'), add = [...document.querySelectorAll('#vKids .kidhero>.khadd')].find(e => { const r = e.getBoundingClientRect(); return r.width && r.left >= 0 && r.right <= innerWidth; });
      if (!t || !add) return { t: !!t, add: !!add }; const T = t.getBoundingClientRect(), A = add.getBoundingClientRect(), u = t.querySelector('.tundo').getBoundingClientRect(), sp = t.querySelector('span').getBoundingClientRect();
      return { t: true, add: true, over: T.bottom > A.top && T.top < A.bottom, oneLine: Math.abs(u.top + u.height / 2 - (sp.top + sp.height / 2)) < 6 && sp.height < 30, inside: T.left >= 0 && T.right <= innerWidth, text: t.innerText.replace(/\s+/g, ' ') }; });
    ok(L.t && L.add && !L.over && L.oneLine && L.inside, `${w}px: the toast is above "+ תרגול", one line (${JSON.stringify(L)})`);
    await O.p.evaluate(() => document.getElementById('binUndo')?.click()); await O.p.waitForTimeout(800);
    ok(await O.p.evaluate(id => sets.some(s => s.id === id), ids.sci), `${w}px: "ביטול" brings it back`);
  }
  await O.p.setViewportSize({ width: 360, height: 720 });

  console.log('2. the bin\'s sheet: restore');
  await O.p.evaluate(id => { curSet = getSet(id); binSet(id); go('kids'); }, ids.sci); await O.p.waitForTimeout(800);
  await until(async () => typeof (await get(`families/${fam}/sets/${ids.sci}`))?.set?.binAt === 'number');
  await boot(O.p);   // from the cloud: still in the bin
  ok(await O.p.evaluate(id => BIN.some(s => s.id === id) && !sets.some(s => s.id === id), ids.sci), 'after a new start: still in the bin');
  await openBinMenu(O.p);
  const sheet = await O.p.evaluate(() => document.getElementById('binSheet')?.innerText || '');
  ok(/סל מחזור/.test(sheet) && /נמחק ב-\d+\.\d+/.test(sheet) && /יימחק סופית בעוד (29|30) ימים/.test(sheet) && /תרגולים נמחקים סופית אחרי 30 יום/.test(sheet) && sheet.includes(ids.name), 'the sheet: name, deleted on, days left, the 30-day line');
  await O.p.screenshot({ path: (process.env.OUT || '/tmp') + '/bin_sheet_he.png' });
  await O.p.evaluate(() => window.history.back()); await O.p.waitForTimeout(500);
  ok(await O.p.evaluate(() => !document.getElementById('binSheet') && !document.getElementById('vKids')?.classList.contains('hidden') && document.getElementById('sideMenu').classList.contains('hidden')), 'the phone\'s back closes the sheet – back on the kids screen, not ☰');
  await openBinMenu(O.p); await O.p.click('#binSheet .bnback'); await O.p.waitForTimeout(800);
  const after = await O.p.evaluate(id => ({ s: !!getSet(id), fN: focusN(getSet(id), focusOf(getSet(id))), h: history.filter(h => h.setId === id).length, mem: Object.keys((memOf('k1') || { s: {} }).s[id] || {}).length,
    toast: document.querySelector('.toast')?.innerText || '', sheet: document.getElementById('binSheet')?.innerText || '' }), ids.sci);
  ok(after.s && after.h === before.h && after.fN === before.fN && after.mem === before.mem, `restored with its progress, mistakes and memory ${JSON.stringify(after)}`);
  ok(/התרגול שוחזר לנועה/.test(after.toast.replace(/\s+/g, ' ')), `the message names the kid (${after.toast})`);
  ok(/הסל ריק\. תרגול שנמחק נשמר כאן 30 יום\./.test(after.sheet) && !/נמחקים סופית אחרי/.test(after.sheet), 'the last one restored: the sheet stays open, "הסל ריק…"');
  ok(/^🗑 ?סל מחזור$/.test((await menuBin(O.p)).text), '☰: the number went at once');
  await O.p.evaluate(() => closeBin()); await O.p.waitForTimeout(300);
  await openBinMenu(O.p);
  ok(/הסל ריק/.test(await O.p.evaluate(() => document.getElementById('binSheet')?.innerText || '')), 'an empty bin opens too, with its note');
  await O.p.evaluate(() => closeBin()); await O.p.waitForTimeout(300);

  console.log('2b. two kids: one bin, a heading per kid, a restore goes back to its own kid');
  const two = await O.p.evaluate(async ([sci, math]) => { kids.push({ id: 'k2', name: 'יואב', grade: 3, color: '#2F6BFF' }); saveKids();
    applyImport(await loadShare('math4-nov26').catch(() => loadShare('math4')), kidById('k2')); const Y = sets.find(s => s.kidId === 'k2' && !s.demo);
    binSet(sci); binSet(Y.id); go('kids'); return { y: Y.id }; }, [ids.sci, ids.math]);
  await O.p.waitForTimeout(600);
  ok(/^🗑 ?סל מחזור · 2$/.test((await menuBin(O.p)).text), '☰ counts every kid\'s sets: 2');
  await openBinMenu(O.p);
  const heads = await O.p.evaluate(() => [...document.querySelectorAll('#binSheet .bnkid')].map(e => e.innerText.trim()));
  ok(heads.join('|') === 'נועה|יואב', `a heading per kid, in the kids' order (${heads.join('|')})`);
  for (const w of [390, 320]) { await O.p.setViewportSize({ width: w, height: 740 }); await O.p.waitForTimeout(300); const f = await sheetFits(O.p); ok(!f, `${w}px: the sheet fits ${f}`);
    await O.p.screenshot({ path: (process.env.OUT || '/tmp') + `/bin_two_he_${w}.png` }); }
  await O.p.setViewportSize({ width: 360, height: 720 });
  await O.p.click(`#binSheet .bnrow[data-id="${two.y}"] .bnback`); await O.p.waitForTimeout(800);
  const back2 = await O.p.evaluate(y => ({ kid: getSet(y)?.kidId, toast: document.querySelector('.toast')?.innerText.replace(/\s+/g, ' ') || '', heads: document.querySelectorAll('#binSheet .bnkid').length, open: !!document.getElementById('binSheet') }), two.y);
  ok(back2.kid === 'k2' && /התרגול שוחזר ליואב/.test(back2.toast), `restored to its own kid: "${back2.toast}"`);
  ok(back2.open && back2.heads === 0, 'one kid left in the bin: the sheet stays, no heading');
  ok(/^🗑 ?סל מחזור · 1$/.test((await menuBin(O.p)).text), '☰: 1');
  // a change from the cloud (another phone restores it): the count and the open sheet follow
  await O.p.evaluate(() => closeBin()); await O.p.waitForTimeout(300);
  await openBinMenu(O.p); await sleep(8500);   // past BIN_HELD
  const cur = await get(`families/${fam}/sets/${ids.sci}`); delete cur.set.binAt;
  await fetch(`${DOCS}/families/${fam}/sets/${ids.sci}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: encF(cur) }) });
  ok(await until(() => O.p.evaluate(() => /הסל ריק/.test(document.getElementById('binSheet')?.innerText || ''))), 'from the cloud: the open sheet empties');
  ok(/^🗑 ?סל מחזור$/.test((await menuBin(O.p)).text), 'from the cloud: ☰ has no number');
  await O.p.evaluate(() => closeBin()); await O.p.waitForTimeout(300);
  // a group: no bin in ☰
  ok(await O.p.evaluate(() => { const f = window.SFF_KIND; window.SFF_KIND = 'class'; openMenu(); const h = document.getElementById('dBin').classList.contains('hidden'); closeMenu(); window.SFF_KIND = f; return h; }), 'a group (class mode): no bin in ☰');

  console.log('3. the kid\'s phone');
  await O.p.evaluate(id => binSet(id), ids.sci); await until(async () => typeof (await get(`families/${fam}/sets/${ids.sci}`))?.set?.binAt === 'number');
  // the parent's phone sends the kid's progress while the set is in the bin: its games stay in the cloud (12.12 – they were dropped)
  await O.p.evaluate(() => pushProgress('k1')); await O.p.waitForTimeout(1500);
  ok(((await get(`families/${fam}/progress/k1`)).history || []).some(h => h.setId === ids.sci), "the parent's push keeps the binned set's games in the cloud");
  for (const mode of ['sdk', 'lockdown']) {
    const c = await b.newContext({ viewport: { width: 360, height: 720 }, ...(mode === 'lockdown' ? { serviceWorkers: 'block' } : {}) }), kp = await c.newPage(); kp.on('pageerror', e => errs.push('kid: ' + e.message));
    await kp.addInitScript(() => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; localStorage.setItem('sff_lang', 'he'); });
    if (mode === 'lockdown') await kp.route(APP + '**', async r => { if (r.request().resourceType() !== 'document') return r.continue(); const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('<script type="module">', '<script type="text/x-blocked">') }); });
    const K = { c, p: kp };
    await openKid(kp, APP, fam, 'k1', 40000); await kp.waitForTimeout(6000);
    const k = await K.p.evaluate(([id, nm]) => ({ sets: sets.filter(s => !s.demo).map(s => s.id), bin: BIN.length, txt: document.body.innerText.includes(nm), via: window.__sffVia || '' }), [ids.sci, ids.name]);
    ok(k.sets.length >= 1 && !k.sets.includes(ids.sci) && !k.bin && !k.txt, `${mode}: the kid's phone does not have it (${k.sets.length} sets, ${k.via})`);
    ok(!(await menuBin(kp)).shown, `${mode}: no bin in the kid's ☰`);
    // the kid plays another set: its phone sends the whole progress – the binned set's games stay (the phone keeps the bin's ids)
    const sent = await kp.evaluate(async ([sci, math]) => { for (let i = 0; i < 40 && !history.some(h => h.setId === sci); i++) await new Promise(r => setTimeout(r, 250));
      const had = history.some(h => h.setId === sci);
      history.unshift({ at: Date.now(), kidId: 'k1', setId: math, ch: 0, right: 5, n: 6, mode: 'choice', retry: false }); saveHistoryLocal(); pushProgress('k1');
      return { had, ids: BIN_IDS.slice() }; }, [ids.sci, ids.math]);
    ok(sent.had && sent.ids.includes(ids.sci), `${mode}: the kid's phone has the binned set's games and its id ${JSON.stringify(sent)}`);
    ok(await until(async () => { const H = (await get(`families/${fam}/progress/k1`)).history || []; return H.some(h => h.setId === ids.math && h.n === 6 && h.right === 5 && h.at > Date.now() - 60e3) && H.some(h => h.setId === ids.sci); }),
      `${mode}: after the kid's push the cloud has both the new game and the binned set's games`);
    await K.c.close();
  }

  console.log('4. a helper and a tutor');
  for (const role of ['helper', 'tutor']) {
    const X = await open('bin' + role); await boot(X.p);
    const uid = await X.p.evaluate(() => window.SFF_UID);
    await put(`families/${fam}/members/${uid}`, { role, name: role, kids: ['k1'], invite: 'C' + role, at: Date.now() }); await put(`users/${uid}`, { fams: [fam] });
    await X.p.evaluate(f => { localStorage.setItem('sff_active_fam', f); localStorage.setItem('sff_active_teach', f); }, fam);
    await boot(X.p, role === 'tutor' ? APP + 'teach' : APP);
    const r = await X.p.evaluate(async id => { go('kids'); await new Promise(r => setTimeout(r, 400));
      openMenu(); const mb = !document.getElementById('dBin')?.classList.contains('hidden'); closeMenu();
      const out = { role: window.SFF_ROLE, row: !!document.querySelector('.binrow') || mb, binOf: binOf(kids[0] || {}).length, inSets: sets.some(s => s.id === id) };
      const s = sets.find(x => !x.demo && x.kidId === 'k1');
      try { const { order, pos, cloud, ...body } = JSON.parse(JSON.stringify(s)); await DB.collection('sets').doc(s.id).set({ set: { ...body, binAt: Date.now() } }); out.put = 'allowed'; } catch (e) { out.put = e.code || e.message; }
      return out; }, ids.sci);
    ok(r.role === role && !r.row && !r.binOf && !r.inSets, `${role}: no bin row, the set is not there ${JSON.stringify(r)}`);
    ok(r.put !== 'allowed', `${role}: the rules refuse putting a set in the bin (${r.put})`);
    const raw = await X.p.evaluate(async id => { try { const d = await DB.collection('sets').doc(id).get(); const v = d.data && d.data(); if (!v) return 'none';
      const { binAt, ...rest } = v.set; await DB.collection('sets').doc(id).set({ set: rest }); return 'allowed'; } catch (e) { return e.code || e.message; } }, ids.sci);
    ok(raw !== 'allowed', `${role}: the rules refuse taking it out of the bin (${raw})`);
    await X.c.close();
  }

  console.log('5. a focused set in the bin');
  await O.p.evaluate(id => unbinSet(id), ids.sci); await O.p.waitForTimeout(600);
  const fz = await O.p.evaluate(([src, fid]) => { const out = {}; curSet = getSet(fid); out.bin = binSet(fid); out.has = !!getSet(fid);
    out.focusFor = sets.some(s => s.reinf === src); out.row = JSON.stringify(focusRowFor(kidById('k1')) || '').includes('מחכה');
    out.binN = binOf(kidById('k1')).length; return out; }, [ids.sci, focus]);
  ok(fz.bin && !fz.has && !fz.focusFor && !fz.row && fz.binN === 1, `the focused set is in the bin; its source has no focused practice ${JSON.stringify(fz)}`);

  console.log('6. delete forever');
  await STO.upload(`families/${fam}/sets/${focus}/pages/0`, STO.JPEG, 'image/jpeg');
  ok((await STO.listObjects(`families/${fam}/sets/${focus}/pages/`)).length === 1, 'a page kept with the set (Storage)');
  await O.p.evaluate(() => go('kids')); await O.p.waitForTimeout(300); await openBinMenu(O.p);
  await O.p.click('#binSheet .bnkill'); await O.p.waitForTimeout(400);
  ok(/אי אפשר לבטל/.test(await O.p.evaluate(() => document.body.innerText)), 'one more question: "אי אפשר לבטל"');
  await O.p.click('#sureYes'); await O.p.waitForTimeout(800);
  ok(await O.p.evaluate(fid => !BIN.some(s => s.id === fid) && !sets.some(s => s.id === fid) && /הסל ריק/.test(document.getElementById('binSheet')?.innerText || ''), focus), 'gone from the bin; the sheet stays with its note');
  ok(/^🗑 ?סל מחזור$/.test((await menuBin(O.p)).text), '☰: no number');
  await O.p.evaluate(() => closeBin());
  ok(await until(async () => !(await get(`families/${fam}/sets/${focus}`))), 'gone from the cloud');
  ok(await until(async () => !(await STO.listObjects(`families/${fam}/sets/${focus}/pages/`)).length, 60000), 'its pages too (setDeleted)');

  console.log('7. after 30 days: the nightly cleaning');
  await O.p.evaluate(id => binSet(id), ids.sci); await until(async () => typeof (await get(`families/${fam}/sets/${ids.sci}`))?.set?.binAt === 'number');
  const pBefore = await get(`families/${fam}/progress/k1`);
  ok((pBefore.history || []).some(h => h.setId === ids.sci) && !!(pBefore.mem && pBefore.mem.s && pBefore.mem.s[ids.sci]), 'the cloud has its progress before');
  const clean = async now => (await (await fetch(`${FN}/testClean`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { now, only: ['bin'] } }) })).json()).result;
  await STO.upload(`families/${fam}/sets/${ids.sci}/pages/0`, STO.JPEG, 'image/jpeg'); await STO.upload(`families/${fam}/sets/${ids.sci}/pages/1`, STO.PDF, 'application/pdf');
  const r29 = await clean(Date.now() + 29 * 864e5);
  ok(r29 && r29.bin === 0 && !!(await get(`families/${fam}/sets/${ids.sci}`)), `day 29: still there (${JSON.stringify(r29)})`);
  const r31 = await clean(Date.now() + 31 * 864e5);
  const pAfter = await get(`families/${fam}/progress/k1`);
  ok(r31 && r31.bin === 1 && !(await get(`families/${fam}/sets/${ids.sci}`)), `day 31: deleted (${JSON.stringify(r31)})`);
  ok(await until(async () => !(await STO.listObjects(`families/${fam}/sets/${ids.sci}/pages/`)).length), 'its pages in Storage too');
  ok(!(pAfter.history || []).some(h => h.setId === ids.sci) && !(pAfter.mem && pAfter.mem.s && pAfter.mem.s[ids.sci]), 'its progress in the cloud too');
  ok(!!(await get(`families/${fam}/sets/${ids.math}`)), 'the other set is untouched');
  // the phone: an old bin entry is dropped from its own copy
  const local = await O.p.evaluate(id => { const s = BIN.find(x => x.id === id); if (s) s.binAt = Date.now() - 31 * 864e5; storeSaveLocal(); store.load(); return BIN.some(x => x.id === id) || sets.some(x => x.id === id); }, ids.sci);
  ok(!local, 'the phone drops a set whose 30 days have passed');

  console.log('8. a group\'s set and the demo: deleted at once, as before');
  ok(await O.p.evaluate(() => !binnable({ id: 'x', to: 'all' }) && !binnable({ id: 'y', ass: { by: 'u' } }) && !binnable(DEMO) && binnable({ id: 'z', kidId: 'k1' })), 'binnable: never an assignment / the demo');

  console.log('9. English');
  const E = await open('binpar', 'en'); await boot(E.p);
  await E.p.evaluate(async () => { const s = sets.find(x => !x.demo); binSet(s.id); go('kids'); }); await E.p.waitForTimeout(700);
  const row = (await menuBin(E.p)).text;
  await openBinMenu(E.p);
  const en = await E.p.evaluate(() => document.getElementById('binSheet')?.innerText || '');
  ok(/^🗑 ?Recycle bin · 1$/.test(row) && /Recycle bin/.test(en) && /Restore/.test(en) && /Delete forever/.test(en) && /Deleted on \d+\.\d+/.test(en) && /Deleted for good in (29|30) days/.test(en) && /after 30 days/.test(en), 'the bin in English');
  const heLeft = en.replace(/[֐-׿][^\n]*/g, m => m).match(/(נמחק|שחזור|סל מחזור|לצמיתות|סופית)/);
  ok(!heLeft, 'no Hebrew of the bin left (' + (heLeft || [''])[0] + ')');
  for (const w of [390, 320]) { await E.p.setViewportSize({ width: w, height: 740 }); await E.p.waitForTimeout(300); const f = await sheetFits(E.p); ok(!f, `en ${w}px: the sheet fits ${f}`); }
  await E.p.screenshot({ path: (process.env.OUT || '/tmp') + '/bin_sheet_en.png' });
  await E.p.click('#binSheet .bnback'); await E.p.waitForTimeout(800);
  const en2 = await E.p.evaluate(() => ({ t: document.querySelector('.toast')?.innerText.replace(/\s+/g, ' ') || '', s: document.getElementById('binSheet')?.innerText || '' }));
  ok(/Restored to נועה/.test(en2.t) && /The bin is empty\. A deleted practice set stays here for 30 days\./.test(en2.s), `English: "${en2.t}", the empty note`);
  await E.p.evaluate(() => closeBin()); await E.p.waitForTimeout(300);
  await E.p.evaluate(async () => { const s = sets.find(x => !x.demo); curSet = s; renderReview(s); show('vReview'); }); await E.p.waitForTimeout(300);
  await E.p.evaluate(() => openMore()); await E.p.waitForTimeout(400); await E.p.click('#rDel'); await E.p.waitForTimeout(500);
  ok(/moves to the recycle bin \(in the ☰ menu\)/.test(await E.p.evaluate(() => document.body.innerText)), 'English: the question says where the bin is');
  await E.p.click('#sureNo').catch(() => E.p.keyboard.press('Escape'));
  await E.c.close();

  ok(!errs.length, 'no page errors ' + JSON.stringify(errs.slice(0, 3)));
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
