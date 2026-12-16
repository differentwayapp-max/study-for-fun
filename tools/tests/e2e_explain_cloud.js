// A set with explanations (set.explain, set.en.explain) reaches the cloud and the kid's phone. Firestore refuses a list inside a
// list, and the app's write fails with no message – before 15.12 such a set stayed on the parent's phone only, and a set that got
// explanations in an update stopped saving anything (its name, its test date).
// 1. every catalog set: nothing the app would write holds a list inside a list (a family's copy, an assignment)
// 2. the parent adds math7 (steps, arrows, shapes, English) → the cloud document → a kid's phone shows the same cards
// 3. a later change (the test date) is saved too
// 4. a copy kept on the phone in the old form ([text, math] pairs) is put right at the next open and saved
// Usage: firebase emulators:exec --only firestore,auth … "node tools/tests/e2e_explain_cloud.js"
const { chromium } = require('playwright');
const { kidOpen, DOCS } = require('./_pair.js');
const APP = 'http://localhost:8765/';
const get = path => fetch(`${DOCS}/${path}`, { headers: { Authorization: 'Bearer owner' } }).then(r => r.json());
const dec = v => !v ? undefined : 'mapValue' in v ? decF(v.mapValue.fields) : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : 'integerValue' in v ? +v.integerValue : 'nullValue' in v ? null : Object.values(v)[0];
const decF = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, dec(v)]));
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const NESTED = () => { window.nestedIn = (x, p = '') => { const out = []; (function w(v, p) { if (Array.isArray(v)) v.forEach(y => { if (Array.isArray(y)) out.push(p); w(y, p + '[]'); }); else if (v && typeof v === 'object') for (const k in v) w(v[k], p + '.' + k); })(x, p); return out; }; };
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const errs = [], EMU = () => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; localStorage.setItem('sff_lang', 'he'); };
  const P = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); P.on('pageerror', e => errs.push('parent: ' + e.message));
  await P.addInitScript(EMU); await P.addInitScript(NESTED);
  await P.addInitScript(() => { window.SFF_TEST_GOOGLE = { sub: 'xparent', email: 'xparent@t.local', email_verified: true, name: 'אמא' }; });
  await P.goto(APP, { waitUntil: 'load' }); await P.waitForSelector('#fbGo', { timeout: 40000 }); await P.click('#fbGo');
  await P.waitForFunction(() => window.SFF_ROLE && window.__sffFamily && window.__sffFamily.famId, null, { timeout: 60000 }); await P.waitForTimeout(1000);
  const fam = await P.evaluate(() => window.__sffFamily.famId);
  await P.evaluate(() => { kids.push({ id: 'k1', name: 'עדי', grade: 6, color: '#FF5C8A' }); saveKids(); });
  const fromCloud = async (id, test) => { let s = null; for (let t = 0; t < 30; t++) { const d = await get(`families/${fam}/sets/${id}`); s = d.fields ? decF(d.fields).set : null; if (s && test(s)) return s; await new Promise(r => setTimeout(r, 500)); } return null; };

  console.log('1. every catalog set');
  const cat = await P.evaluate(async () => { const L = (await (await fetch('/share/catalog.json')).json()).sets, bad = []; let n = 0, x = 0;
    for (const e of L) { const p = await loadShare(e.id); n++; if (p.explain) x++; const w = nestedIn(p).concat(nestedIn(asgCopy(p))); if (w.length) bad.push(e.id + ' ' + w[0] + ' ×' + w.length); if (!!e.explain !== !!p.explain) bad.push(e.id + ' lost its explanations'); } return { n, x, bad }; });
  ok(cat.x > 0 && !cat.bad.length, `${cat.n} sets, ${cat.x} with explanations – no list inside a list ${JSON.stringify(cat.bad.slice(0, 4))}`);

  console.log("2. the parent adds math7 → the cloud → the kid's phone");
  const id = await P.evaluate(async () => { const s = applyImport(await loadShare('math7'), kidById('k1')).set; store.save(); return s.id; });
  const C = await fromCloud(id, s => s.explain);
  ok(!!C && Object.keys(C.explain).length === 16, `the set is in the cloud with its explanations (${C ? Object.keys(C.explain).length : 'not there'} topics)`);
  const shown = () => { const s = sets.find(x => x.src === 'math7'); if (!s) return ''; const L = Object.keys(s.explain || {}).map(t => [t, explainFor(s, t).map(xpCard)]); return JSON.stringify(L); };
  const pShown = await P.evaluate(shown);
  const K = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); K.on('pageerror', e => errs.push('kid: ' + e.message));
  await K.addInitScript(EMU); await kidOpen(K, APP, P, 'k1', 40000);
  await K.waitForFunction(() => sets.some(s => s.src === 'math7'), null, { timeout: 20000 }).catch(() => {});
  const kShown = await K.evaluate(shown);
  ok(pShown.length > 2000 && /xparc/.test(pShown) && /xpsteps/.test(pShown) && kShown === pShown, `the kid's phone has the same cards (${kShown.length} / ${pShown.length} characters, steps and arrows)`);
  const open = await K.evaluate(() => { const s = sets.find(x => x.src === 'math7'), t = Object.keys(s.explain).find(t => s.explain[t].some(c => c.arc)); openExplain(s.id, t); XP.i = s.explain[t].findIndex(c => c.arc); xpRender(); const n = document.querySelectorAll('#xpBody .xparc svg path').length, want = s.explain[t][XP.i].arc.length * 2; closeExplain(); return [n, want]; });
  ok(open[0] > 0 && open[0] === open[1], `… and draws the arrows (${open})`);

  console.log('3. a later change');
  const day = await P.evaluate(id => { const s = sets.find(x => x.id === id); s.examDate = isoDay(9); s.updated = Date.now(); store.save(); return s.examDate; }, id);
  ok(!!(await fromCloud(id, s => s.examDate === day)), `the test date (${day}) is saved`);

  console.log('4. a copy kept in the old form');
  await P.evaluate(() => { const old = x => JSON.parse(JSON.stringify(x), (k, v) => (k === 's' || k === 'arc') && Array.isArray(v) ? v.map(p => k === 's' ? [p.a, p.b || ''] : [p.a, p.b]) : v);
    const all = JSON.parse(localStorage.getItem('sff_sets')), s = all.find(x => x.src === 'math7'); s.id = 'old1'; s.explain = old(s.explain); s.en = { ...s.en, explain: old(s.en.explain) }; s.updated = Date.now(); delete s.cloud;
    sessionStorage.old = nestedIn(s).length; localStorage.setItem('sff_sets', JSON.stringify(all)); });
  // the app really opened again with it (the cleaning runs while the page starts: a constant defined later stopped the whole app)
  await P.reload({ waitUntil: 'load' }); await P.waitForFunction(() => { try { return typeof focusN === 'function' && window.SFF_ROLE && window.__sffFamily; } catch (e) { return false; } }, null, { timeout: 40000 }).catch(() => {});
  ok(await P.evaluate(() => { try { return typeof focusN === 'function' && sets.length > 0; } catch (e) { return false; } }), 'the app opens again with a kept set that has explanations');
  const O = await P.evaluate(shown => { const s = sets.find(x => x.id === 'old1'); return { was: +sessionStorage.old, now: s ? nestedIn(s).length : -1, same: !!s && JSON.stringify(Object.keys(s.explain).map(t => [t, explainFor(s, t).map(xpCard)])) === shown }; }, pShown);
  ok(O.was > 0 && O.now === 0 && O.same, `put right at the load: ${O.was} lists inside lists → ${O.now}, the same cards ${O.same}`);
  await P.evaluate(() => store.save());
  ok(!!(await fromCloud('old1', s => s.explain && s.en && s.en.explain)), 'and saved to the cloud, the English too');
  ok(!errs.length, `no page errors ${errs.slice(0, 3).join(' | ')}`);
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
