// The per-question memory (spaced repetition) across phones, with the real security rules: a kid's phone finishes a game →
// progress/{kid}.mem holds its questions as "box.day"; a new phone of the same kid gets the same memory (it replaces one rebuilt
// from the history). Also with the module script blocked (Lockdown Mode: kid-rest.js).
// Usage: firebase emulators:exec --only firestore,auth … "node tools/tests/e2e_mem.js"
const { chromium } = require('playwright'); const fs = require('fs');
const { openKid } = require('./_pair.js');
const FS = 'http://127.0.0.1:8080', PROJ = 'study-for-fun-7b03c', DOCS = `${FS}/v1/projects/${PROJ}/databases/(default)/documents`;
const enc = x => x === null || x === undefined ? { nullValue: null } : typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x }
  : typeof x === 'number' ? (Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x }) : Array.isArray(x) ? { arrayValue: { values: x.map(enc) } } : { mapValue: { fields: encF(x) } };
const encF = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v)]));
const put = (path, obj) => fetch(`${DOCS}/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: encF(obj) }) }).then(r => { if (!r.ok) throw new Error(path + ' ' + r.status); });
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const code = fs.readFileSync(__dirname + '/../../public/share/math4.txt', 'utf8').slice(5), p0 = JSON.parse(Buffer.from(code, 'base64').toString('utf8'));
  const set = { id: 's1', kidId: 'k1', name: 'Ben', grade: 3, subject: p0.subject, topics: p0.topics, questions: p0.questions, chapters: p0.chapters, examDate: '', dailyGoal: 2, perRound: 10, qa: {}, created: Date.now() };
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  for (const [mode, fam] of [['sdk', 'FAMM1'], ['lockdown', 'FAMM2']]) {
    await put(`families/${fam}`, { createdAt: Date.now() });
    await put(`families/${fam}/fam/kids`, { list: [{ id: 'k1', name: 'עדי', grade: 3, color: '#FF5C8A' }] });
    await put(`families/${fam}/sets/s1`, { set });
    const phone = async () => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, ...(mode === 'lockdown' ? { serviceWorkers: 'block' } : {}) }), p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await p.addInitScript(() => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; localStorage.setItem('sff_lang', 'he'); });
      if (mode === 'lockdown') await p.route('http://localhost:8765/**', async r => { if (r.request().resourceType() !== 'document') return r.continue(); const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('<script type="module">', '<script type="text/x-blocked">') }); });
      await openKid(p, 'http://localhost:8765/', fam, 'k1', 40000); await p.waitForTimeout(6000); return { c, p, errs }; };   // a new phone, connected by an adult (tools/tests/_pair.js)
    const A = await phone();
    // a game of chapter 1: the first question wrong, the rest right
    const keys = await A.p.evaluate(() => { const s = sets.find(x => !x.demo), qs = getChapters(s)[0].qs;
      G = { set: s, res: qs.map((q, i) => ({ q, ok: i > 0, pick: i > 0 ? null : (q.answer + 1) % q.options.length })), rev: new Set(), mode: 'choice', ch: 0, topic: null, score: 0 };
      recordSession({}, qs.length - 1, qs.length); return { k0: tkey(qs[0].question), k1: tkey(qs[1].question), day: memDay(), n: qs.length }; });
    let mem = null; for (let t = 0; t < 20 && !mem; t++) { await new Promise(r => setTimeout(r, 700));
      const d = await fetch(`${DOCS}/families/${fam}/progress/k1`, { headers: { Authorization: 'Bearer owner' } }).then(r => r.json());
      const s1 = d.fields && d.fields.mem && d.fields.mem.mapValue.fields.s.mapValue.fields.s1; mem = s1 && s1.mapValue.fields; }
    ok(mem && Object.keys(mem).length === keys.n && mem[keys.k0].stringValue === `1.${keys.day}` && mem[keys.k1].stringValue === `1.${keys.day}`,
      `${mode}: the kid's phone wrote progress/k1.mem (${mem ? Object.keys(mem).length : 0} questions, "${mem && mem[keys.k0] && mem[keys.k0].stringValue}")`);
    ok(!A.errs.length, `${mode}: no page errors ${A.errs.slice(0, 2).join(' | ')}`); await A.c.close();
    // a new phone of the same kid: the cloud's memory (not one rebuilt from the history – the history alone gives the same boxes, so the cloud copy is changed first)
    await fetch(`${DOCS}/families/${fam}/progress/k1?updateMask.fieldPaths=mem`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: encF({ mem: { r: 0, s: { s1: { [keys.k1]: '3.' + keys.day } } } }) }) });
    const B = await phone();
    let got = 'none'; for (let t = 0; t < 20; t++) { got = await B.p.evaluate(k => { const m = memOf('k1'); return m && m.s.s1 && m.s.s1[k] ? m.s.s1[k].join() : 'none'; }, keys.k1);
      if (got === `3,${keys.day}`) break; await B.p.waitForTimeout(500); }   /* the backup connection (lockdown) can bring the cloud's copy a little later */
    ok(got === `3,${keys.day}`, `${mode}: a new phone of the same kid has the cloud's memory (${got})`);
    ok(!B.errs.length, `${mode}: no page errors ${B.errs.slice(0, 2).join(' | ')}`); await B.c.close();
  }
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
