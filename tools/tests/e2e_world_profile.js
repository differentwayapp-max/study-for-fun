// "העולם שלי" on a kid's phone with the real security rules: the kid picks a world on the road map → it is written to
// progress/{kid}.profile.world (the kid phone may write only its own kid's progress), and a new phone of the same kid opens the map in
// it. Also with the module script blocked (Lockdown Mode: kid-rest.js).
// Usage: firebase emulators:exec --only firestore,auth … "node tools/tests/e2e_world_profile.js"
const { chromium } = require('playwright'); const fs = require('fs');
const { openKid } = require('./_pair.js');
const FS = 'http://127.0.0.1:8080', PROJ = 'study-for-fun-7b03c', DOCS = `${FS}/v1/projects/${PROJ}/databases/(default)/documents`;
const enc = x => x === null || x === undefined ? { nullValue: null } : typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x }
  : typeof x === 'number' ? (Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x }) : Array.isArray(x) ? { arrayValue: { values: x.map(enc) } } : { mapValue: { fields: encF(x) } };
const encF = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v)]));
const put = (path, obj) => fetch(`${DOCS}/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: encF(obj) }) }).then(r => { if (!r.ok) throw new Error(path + ' ' + r.status); });
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const code = fs.readFileSync(__dirname + '/../../public/share/en4-nov26.txt', 'utf8').slice(5), p0 = JSON.parse(Buffer.from(code, 'base64').toString('utf8'));
  const set = { id: 's1', kidId: 'k1', name: 'Ben', grade: 3, subject: p0.subject, topics: p0.topics, questions: p0.questions, chapters: p0.chapters, examDate: '', dailyGoal: 2, perRound: 10, qa: {}, created: Date.now() };
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  for (const [mode, world, fam] of [['sdk', 'space', 'FAMW1'], ['lockdown', 'dino', 'FAMW2']]) {
    await put(`families/${fam}`, { createdAt: Date.now() });
    await put(`families/${fam}/fam/kids`, { list: [{ id: 'k1', name: 'עדי', grade: 3, color: '#FF5C8A' }] });
    await put(`families/${fam}/sets/s1`, { set });
    const phone = async () => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, ...(mode === 'lockdown' ? { serviceWorkers: 'block' } : {}) }), p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await p.addInitScript(() => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; localStorage.setItem('sff_lang', 'he'); });
      if (mode === 'lockdown') await p.route('http://localhost:8765/**', async r => { if (r.request().resourceType() !== 'document') return r.continue(); const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('<script type="module">', '<script type="text/x-blocked">') }); });
      await openKid(p, 'http://localhost:8765/', fam, 'k1', 40000); await p.waitForTimeout(6000); return { c, p, errs }; };   // a new phone, connected by an adult (tools/tests/_pair.js)
    const A = await phone();
    const picked = await A.p.evaluate(async w => { const s = sets.find(x => !x.demo); openRoad(s.id); await new Promise(r => setTimeout(r, 200));
      document.getElementById('worldBtn').click(); await new Promise(r => setTimeout(r, 150)); document.querySelector(`#wGrid .wc[data-w="${w}"]`).click(); document.getElementById('wGo').click();
      await new Promise(r => setTimeout(r, 300)); return document.querySelector('#rdMap svg').dataset.world; }, world);
    ok(picked === world, `${mode}: the kid picks "${world}" – the map is dressed`);
    let saved = null; for (let t = 0; t < 20 && saved !== world; t++) { await new Promise(r => setTimeout(r, 700));
      const d = await fetch(`${DOCS}/families/${fam}/progress/k1`, { headers: { Authorization: 'Bearer owner' } }).then(r => r.json());
      saved = d.fields && d.fields.profile && d.fields.profile.mapValue.fields.world && d.fields.profile.mapValue.fields.world.stringValue; }
    ok(saved === world, `${mode}: written to progress/k1.profile.world by the kid's phone (${saved})`);
    ok(!A.errs.length, `${mode}: no page errors ${A.errs.slice(0, 2).join(' | ')}`); await A.c.close();
    // a new phone of the same kid: the map opens in the kid's world (from progress/{kid}.profile)
    const B = await phone();
    const again = await B.p.evaluate(async () => { const s = sets.find(x => !x.demo); openRoad(s.id); await new Promise(r => setTimeout(r, 300)); return (document.querySelector('#rdMap svg').dataset.world || '') + ' | got:' + !!window.__progGot + ' k:' + JSON.stringify(kids.map(k => [k.id, k.world])) + ' err:' + (window.__sffCloudErr || ''); });
    ok(again.split(' |')[0] === world, `${mode}: a new phone of the same kid opens the map in "${again}"`); await B.c.close();
  }
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
