// A parent picks the kid's world on the parent's own phone (the kid's settings / the map's 🎨): only progress/{kid}.profile.world
// changes – the kid's history, memory and the rest of the profile stay in the cloud (pushWorld writes with {merge:true}; the
// app's DB wrapper once dropped that second argument and replaced the whole document, 12.12).
// Usage: firebase emulators:exec --only firestore,auth … "node tools/tests/e2e_world_parent.js"
const { chromium } = require('playwright');
const FS = 'http://127.0.0.1:8080', PROJ = 'study-for-fun-7b03c', DOCS = `${FS}/v1/projects/${PROJ}/databases/(default)/documents`;
const enc = x => x === null || x === undefined ? { nullValue: null } : typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x }
  : typeof x === 'number' ? (Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x }) : Array.isArray(x) ? { arrayValue: { values: x.map(enc) } } : { mapValue: { fields: encF(x) } };
const encF = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v)]));
const put = (path, obj) => fetch(`${DOCS}/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: encF(obj) }) }).then(r => { if (!r.ok) throw new Error(path + ' ' + r.status); });
const get = path => fetch(`${DOCS}/${path}`, { headers: { Authorization: 'Bearer owner' } }).then(r => r.json());
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const c = await b.newContext({ viewport: { width: 390, height: 844 } }), P = await c.newPage(); const errs = []; P.on('pageerror', e => errs.push(e.message));
  await P.addInitScript(() => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' };
    window.SFF_TEST_GOOGLE = { sub: 'wparent', email: 'wparent@t.local', email_verified: true, name: 'אמא' }; localStorage.setItem('sff_lang', 'he'); });
  await P.goto('http://localhost:8765/', { waitUntil: 'load' }); await P.waitForTimeout(2500); if (await P.$('#fbGo')) await P.click('#fbGo');
  await P.waitForFunction(() => window.SFF_ROLE && window.__sffFamily && window.__sffFamily.famId, null, { timeout: 25000 }); await P.waitForTimeout(1000);
  const fam = await P.evaluate(() => window.__sffFamily.famId);
  await P.evaluate(() => { kids.push({ id: 'k1', name: 'עדי', grade: 3, color: '#FF5C8A' }); saveKids(); });
  // the kid's own phone already wrote its progress: history, memory, a nickname
  const now = Date.now();
  await put(`families/${fam}/progress/k1`, { history: [{ at: now - 60000, kidId: 'k1', setId: 's1', ch: 0, right: 9, n: 10, mode: 'choice' }], mem: { r: 0, s: { s1: { q1: '2.20000' } } }, profile: { nick: 'עדיק', avatar: '🦊' } });
  await P.waitForTimeout(2500);
  // the parent picks a world for the kid (what the kid's settings / the map's picker do)
  await P.evaluate(() => { const k = kidById('k1'); k.world = 'space'; pushWorld(k); });
  let d = null; for (let t = 0; t < 20; t++) { await new Promise(r => setTimeout(r, 500)); d = await get(`families/${fam}/progress/k1`); const w = d.fields?.profile?.mapValue?.fields?.world?.stringValue; if (w === 'space') break; }
  const f = d.fields || {}, pf = f.profile?.mapValue?.fields || {};
  ok(pf.world?.stringValue === 'space', `the world is written to progress/k1.profile.world (${pf.world?.stringValue})`);
  ok((f.history?.arrayValue?.values || []).length === 1, `the kid's history stays (${(f.history?.arrayValue?.values || []).length} games)`);
  ok(!!f.mem?.mapValue, 'the kid\'s per-question memory stays');
  ok(pf.nick?.stringValue === 'עדיק' && pf.avatar?.stringValue === '🦊', `the rest of the profile stays (${pf.nick?.stringValue} ${pf.avatar?.stringValue})`);
  ok(!errs.length, `no page errors ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
