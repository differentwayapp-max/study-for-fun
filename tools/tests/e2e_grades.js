// Grades 1–8 only, in the cloud (real security rules): a kid saved in grade י"ב (11) in fam/kids → the parent's phone opens the
// family, shows ח' and writes 7 back (only the parent's phone writes it); a set saved in grade 11 in the cloud shows ח'.
// Usage: firebase emulators:exec --only firestore,auth --project study-for-fun-7b03c "node tools/tests/e2e_grades.js"
const { chromium } = require('playwright');
const APP = 'http://localhost:8765/', FS = 'http://127.0.0.1:8080', DOCS = `${FS}/v1/projects/study-for-fun-7b03c/databases/(default)/documents`;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const enc = x => x === null || x === undefined ? { nullValue: null } : typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x }
  : typeof x === 'number' ? (Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x }) : Array.isArray(x) ? { arrayValue: { values: x.map(enc) } } : { mapValue: { fields: encF(x) } };
const encF = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v)]));
const put = (path, obj) => fetch(`${DOCS}/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: encF(obj) }) }).then(r => { if (!r.ok) throw new Error(path + ' ' + r.status); });
const get = path => fetch(`${DOCS}/${path}`, { headers: { Authorization: 'Bearer owner' } }).then(r => r.json());
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const errs = [];
  const open = async (sub = 'gradeowner', seed = null) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage();
    p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(([sub, seed]) => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; window.SFF_TEST_GOOGLE = { sub, email: sub + '@test.local', email_verified: true, name: 'טליה' }; localStorage.setItem('sff_lang', 'he');
      if (seed && !sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v); } }, [sub, seed]);
    await p.goto(APP, { waitUntil: 'load' }); await p.waitForTimeout(2500);
    if (await p.$('#fbGo')) await p.click('#fbGo');
    await p.waitForFunction(() => window.SFF_ROLE, null, { timeout: 20000 }); await p.waitForTimeout(1500);
    return { c, p };
  };
  // the parent's family, then (as an older app would have left it) a kid in grade 11 and a set in grade 11 in the cloud
  const A = await open(); const fam = await A.p.evaluate(() => window.__sffFamily.famId); await A.c.close();
  await put(`families/${fam}/fam/kids`, { list: [{ id: 'k1', name: 'ברכה', grade: 11, color: '#FF5C8A' }] });
  await put(`families/${fam}/sets/sOld`, { set: { id: 'sOld', kidId: 'k1', name: 'ברכה', grade: 11, subject: 'מתמטיקה', topics: ['חיבור'], questions: [{ topic: 'חיבור', question: '2 + 2 = ?', options: ['4', '3', '5', '6'], answer: 0, explanation: '2+2=4' }], examDate: '', dailyGoal: 2, perRound: 10, qa: {}, created: Date.now() } });
  // the parent's phone (a new one: nothing kept) opens the family
  const B = await open(); await B.p.waitForTimeout(3000);
  const seen = await B.p.evaluate(() => { const s = sets.find(x => x.id === 'sOld'); if (s) renderReview(s); return { kid: (kidById('k1') || {}).grade, set: s && s.grade, sub: s ? $('rSub').textContent : '' }; });
  ok(seen.kid === 7 && seen.set === 7, `the parent's phone shows the kid and the set in ח' (kid ${seen.kid}, set ${seen.set})`);
  ok(/כיתה ח'/.test(seen.sub), `the set's screen: "${seen.sub}"`);
  let cloud = null, cset = null;
  for (let t = 0; t < 20 && (cloud !== 7 || cset !== 7); t++) { await new Promise(r => setTimeout(r, 700));
    const d = await get(`families/${fam}/fam/kids`); const v = d.fields && d.fields.list.arrayValue.values[0].mapValue.fields.grade; cloud = v ? +v.integerValue : null;
    const s = await get(`families/${fam}/sets/sOld`); const g = s.fields && s.fields.set.mapValue.fields.grade; cset = g ? +g.integerValue : null; }
  ok(cloud === 7, `the cloud's kid is grade ${cloud} now (written by the parent's phone)`);
  ok(cset === 7, `the cloud's set is grade ${cset} now`);
  // a phone with an older local list (a second adult, or the same parent on a tablet) never overwrites the cloud when it opens:
  // the cloud has k1 in grade 2 (another adult changed it), this phone still keeps grade 1 – the cloud stays 2
  const C0 = await open('gradeowner2'); const fam2 = await C0.p.evaluate(() => window.__sffFamily.famId); await C0.c.close();
  await put(`families/${fam2}/fam/kids`, { list: [{ id: 'k1', name: 'נועה', grade: 2, color: '#FF5C8A' }] });
  const C = await open('gradeowner2', { sff_kids: JSON.stringify([{ id: 'k1', name: 'נועה', grade: 1, color: '#FF5C8A' }]), sff_data_fam: fam2, sff_fam: fam2 });
  await C.p.waitForTimeout(5000);
  const d2 = await get(`families/${fam2}/fam/kids`); const g2 = d2.fields && +d2.fields.list.arrayValue.values[0].mapValue.fields.grade.integerValue;
  ok(g2 === 2, `a phone with an older local list (grade 1) opens: the cloud keeps the other adult's grade (${g2})`);
  ok(!errs.length, `no page errors ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
