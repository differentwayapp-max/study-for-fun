// A kid's phone, end to end on the local emulators with the real security rules – one body for the four ways a phone connects
// (e2e_kid_sdk / e2e_kid_rest / e2e_kid_nostorage / e2e_kid_worst): a family with the English practice set → the phone is
// connected by an adult (tools/tests/_pair.js does what the server does on "yes") → its kid, the practice set, the road map,
// a game whose progress reaches the family; opened again – still connected; disconnected by the parent – the barcode again,
// nothing of the kid left.
const { chromium } = require('playwright'); const fs = require('fs');
const { put, del, DOCS, KID_INIT, pairKid } = require('./_pair.js');
module.exports = async function kidPhone(o) {
  const FAM = o.fam, BASE = 'http://localhost:8765';
  const code = fs.readFileSync(__dirname + '/../../public/share/en7-nov26.txt', 'utf8').slice(5);
  const p0 = JSON.parse(Buffer.from(code, 'base64').toString('utf8'));
  const set = { id: 's1', kidId: 'k1', name: 'Ben', grade: 6, subject: p0.subject, topics: p0.topics, questions: p0.questions, chapters: p0.chapters, examDate: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10) /* always a week ahead */, dailyGoal: 5, perRound: 13, shared: true, src: 'en7_nov26', words: p0.words, qa: p0.qa };
  await put(`families/${FAM}`, { inviteToken: 'OLD', createdAt: Date.now() });
  await put(`families/${FAM}/fam/kids`, { list: [{ id: 'k1', name: 'Ben', grade: 6, color: '#2F6BFF' }] });
  await put(`families/${FAM}/sets/s1`, { set });
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const errs = [], ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, ...(o.html ? { serviceWorkers: 'block' } : {}) });   // (a page from the service worker would skip the changed HTML)
  const p = await c.newPage();
  p.on('pageerror', e => errs.push('page error: ' + e.message));
  await p.addInitScript(() => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; });
  if (o.init) await p.addInitScript(o.init);
  if (!o.noStorage) await p.addInitScript(() => { try { localStorage.setItem('sff_lang', 'he'); } catch (e) {} });
  if (!o.noStorage) await p.addInitScript(KID_INIT);
  if (o.html) await p.route(BASE + '/**', async r => { if (r.request().resourceType() !== 'document') return r.continue(); const res = await r.fetch(); r.fulfill({ response: res, body: o.html(await res.text()) }); });
  const state = () => p.evaluate(() => ({ ns: window.SFF_NO_STORAGE, via: window.__sffVia, stage: window.__sffStage, kids: kids.length, sets: sets.filter(s => !s.demo).length, lock: typeof LOCK === 'undefined' ? null : LOCK,
    pairing: !!window.__sffPairing, code: !!document.getElementById('pairQR'), cut: !!document.getElementById('pairCut'), err: window.__sffCloudErr || window.__sffJoinErr || '' }));
  const inside = (ms = 30000) => p.waitForFunction(() => !window.__sffPairing && typeof LOCK !== 'undefined' && LOCK === 'k1' && kids.length === 1 && sets.some(s => !s.demo), null, { timeout: ms }).then(() => true, () => false);
  await p.goto(BASE + '/', { waitUntil: 'load' });

  if (o.dead) {                                        // nothing can connect on this phone: it says so, and shows no one's data
    await p.waitForTimeout(12000); const st = await state(); console.log('  ', JSON.stringify(st));
    ok(st.kids === 0 && st.sets === 0, 'no connection at all: nothing of a family is shown');
    ok(await p.evaluate(() => !!document.querySelector('#fbLogin, #cloudErr:not(.hidden)')) || !!st.err, 'and the phone says it cannot connect');
    ok(!st.code, 'no barcode is shown (nothing could approve it)');
    console.log(errs.length ? 'FAIL ' + JSON.stringify(errs) : 'OK'); await b.close(); process.exit(errs.length ? 1 : 0); }

  if (o.noStorage) {                                   // no storage: the phone has no mark of its own – "אני ילד/ה" every time
    await p.waitForSelector('#noSdkKid, #fbKid', { timeout: 40000 }).catch(() => {});
    const ns = await p.evaluate(() => window.SFF_NO_STORAGE);
    if (!String(ns || '').includes('l')) throw new Error('storage not blocked – the in-memory fallback did not run (SFF_NO_STORAGE=' + ns + ')');
    ok(!!(await p.$('#noSdkKid, #fbKid')), 'a phone with no storage: "אני ילד/ה" is offered');
    await p.click('#noSdkKid, #fbKid'); }
  const uid = await pairKid(p, FAM, 'k1', 40000).catch(e => { errs.push('not connected: ' + e.message); return null; });
  ok(await inside(), 'connected by an adult: the phone enters with its kid and the practice set');
  const st = await state(); console.log('  ', JSON.stringify(st));
  ok(o.via.test(String(st.via || '')), 'through ' + st.via);
  ok(await p.evaluate(() => !location.search && !/[?&]t=/.test(location.href)) && (o.noStorage || await p.evaluate(() => !localStorage.getItem('sff_tok'))), 'no token in the address or on the phone');
  await p.evaluate(() => { document.getElementById('intro')?.remove(); document.getElementById('onb')?.remove(); go('kid'); }); await p.waitForTimeout(500);
  if (process.env.OUT) await p.screenshot({ path: `${process.env.OUT}/e2e_home.png` });
  await p.click('#subCar .play'); await p.waitForTimeout(800);
  ok(await p.evaluate(() => document.querySelectorAll('#rdMap .st').length) > 0 && await p.evaluate(() => !document.querySelector('#rdHdr .demotag')), 'the road map of the family\'s set (not the demo)');
  if (process.env.OUT) await p.screenshot({ path: `${process.env.OUT}/e2e_map.png` });
  // play chapter 1 and finish it → progress must reach the family (parent side)
  await p.evaluate(() => { document.getElementById('worldSheet')?.remove(); const s = sets.find(x => !x.demo); startGame(s, null, 'choice', 0); G.qs.forEach(q => G.res.push({ q, ok: true })); endGame(); });
  await p.waitForTimeout(3000);
  const pr = await fetch(`${DOCS}/families/${FAM}/progress/k1`, { headers: { Authorization: 'Bearer owner' } }).then(r => r.json());
  ok(!!pr.fields && (pr.fields.history.arrayValue.values || []).length === 1, 'a finished game reaches the family');

  await p.reload({ waitUntil: 'load' });
  if (o.noStorage) {                                   // the owner's decision: such a phone is connected again each time – said clearly
    await p.waitForSelector('#noSdkKid, #fbKid, #pairQR', { timeout: 40000 }).catch(() => {});
    const s2 = await state(); console.log('  ', JSON.stringify(s2));
    ok(s2.kids === 0 && s2.sets === 0 && !!(await p.$('#noSdkKid, #fbKid, #pairQR')), 'opened again with no storage: nothing was kept – the phone asks to be connected again (' + (s2.code ? 'the barcode' : '"אני ילד/ה"') + ')');
  } else {
    ok(await inside(), 'opened again: still connected, no barcode');
    // the parent disconnects the phone
    if (uid) { await del(`families/${FAM}/devices/${uid}`); await del(`pairWait/${uid}`); }
    await p.reload({ waitUntil: 'load' });
    await p.waitForSelector('#pairQR', { timeout: 40000 }).catch(() => {});
    const s3 = await state(); console.log('  ', JSON.stringify(s3));
    ok(s3.code && s3.cut, 'disconnected by the parent: "הטלפון הזה נותק" and the barcode');
    ok(s3.kids === 0 && s3.sets === 0 && await p.evaluate(() => !localStorage.getItem('sff_kids') && !localStorage.getItem('sff_sets') && !localStorage.getItem('sff_history') && !localStorage.getItem('sff_fam')), 'nothing of the kid stays on the phone');
  }
  console.log(errs.length ? 'FAIL ' + JSON.stringify(errs) : 'OK'); await b.close(); process.exit(errs.length ? 1 : 0);
};
