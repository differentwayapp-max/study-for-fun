// Launch-day load (functions,firestore,auth – the fake AI): N (30) parents send a build at the same moment.
// Every submitBuild answers, every build ends 'done' with a set written, no reservation is left in meta/ai_res_*, the day's and
// the month's spend add up to the builds', and half the builds run with test.flaky (each step's first try refused as 529 –
// functions/ai-retry.js answers it inside the call, nothing is billed twice, no task attempt is used up).
const PROJ = 'study-for-fun-7b03c', FS = 'http://127.0.0.1:8080', AU = 'http://127.0.0.1:9099', FN = `http://127.0.0.1:5001/${PROJ}/europe-west1`;
const DOCS = `${FS}/v1/projects/${PROJ}/databases/(default)/documents`, HA = { Authorization: 'Bearer owner' };
const N = +(process.env.N || 30);
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) { bad++; process.exitCode = 1; } };
const val = v => v == null ? null : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'stringValue' in v ? v.stringValue : 'booleanValue' in v ? v.booleanValue : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(val) : null;
const doc = d => d && d.fields ? Object.fromEntries(Object.entries(d.fields).map(([k, x]) => [k, val(x)])) : null;
const get = async p => doc(await (await fetch(`${DOCS}/${p}`, { headers: HA })).json());
const list = async p => ((await (await fetch(`${DOCS}/${p}?pageSize=300`, { headers: HA })).json()).documents || []).map(d => ({ id: d.name.split('/').pop(), ...doc(d) }));
const call = async (name, data, H) => { const r = await (await fetch(`${FN}/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...H }, body: JSON.stringify({ data }) })).json(); return r; };
const user = async i => {
  const r = await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ postBody: `id_token=${encodeURIComponent(JSON.stringify({ sub: 'load' + i, email: `load${i}@t.local`, email_verified: true, name: 'הורה' }))}&providerId=google.com`, requestUri: 'http://localhost', returnSecureToken: true }) }).then(r => r.json());
  return { uid: r.localId, H: { Authorization: 'Bearer ' + r.idToken } };
};
const input = i => ({ kidId: 'k1', name: 'ילד', gi: 3, subject: 'אנגלית', topics: ['Colors', 'Animals'], perRound: 8, dailyGoal: 3,
  chapters: [{ title: 'Colors', topics: ['Colors'], count: 8 }, { title: 'Animals', topics: ['Animals'], count: 8 }], skip: {} });
(async () => {
  console.log(`1. ${N} parents send a build at once`);
  const us = await Promise.all(Array.from({ length: N }, (_, i) => user(i)));
  const t0 = Date.now();
  const rs = await Promise.all(us.map((u, i) => call('submitBuild', { famId: u.uid, input: input(i), fake: true, test: i % 2 ? { flaky: 1 } : null }, u.H)));
  const sent = rs.filter(r => r.result && r.result.buildId);
  ok(sent.length === N, `every submitBuild answered with a build (${sent.length}/${N}, ${Date.now() - t0} ms)${sent.length < N ? ' – ' + JSON.stringify(rs.find(r => !r.result)).slice(0, 300) : ''}`);

  console.log('2. every build ends');
  const end = Date.now() + 8 * 60e3; let docs = [];
  while (Date.now() < end) {
    docs = await Promise.all(us.map((u, i) => sent[i] ? get(`families/${u.uid}/builds/${rs[i].result.buildId}`) : null));
    if (docs.every(d => d && d.status !== 'running')) break;
    await new Promise(r => setTimeout(r, 3000));
  }
  const st = docs.reduce((a, d) => (a[d ? d.status : 'none'] = (a[d ? d.status : 'none'] || 0) + 1, a), {});
  ok((st.done || 0) === N, `all ${N} builds done in ${Math.round((Date.now() - t0) / 1000)} s (${JSON.stringify(st)})`);
  const failed = docs.filter(d => d && d.status === 'failed'); if (failed.length) console.log('   failed:', failed.slice(0, 3).map(d => d.err));
  const setsN = (await Promise.all(us.map(u => list(`families/${u.uid}/sets`)))).filter(s => s.length === 1).length;
  ok(setsN === N, `one set written in each family (${setsN}/${N})`);

  console.log('3. money: no reservation left, the totals add up');
  const res = [...(await list('meta')).filter(d => /^ai_(spend|day)_/.test(d.id)), ...(await Promise.all(us.map(u => list(`families/${u.uid}/usage`)))).flat()];
  const held = res.reduce((a, d) => a + Object.keys(d.res || {}).length, 0);
  ok(held === 0, `no reservation held (${held})`);
  const sum = docs.reduce((a, d) => a + (d && d.usd || 0), 0);
  const fams = await Promise.all(us.map(u => list(`families/${u.uid}/usage`)));
  const famSum = fams.reduce((a, l) => a + l.reduce((b, x) => b + (x.usd || 0), 0), 0);
  ok(sum > 0 && Math.abs(sum - famSum) < 1e-6, `the builds' cost = the families' months ($${sum.toFixed(4)} / $${famSum.toFixed(4)})`);
  const flakyDocs = docs.filter((d, i) => i % 2), steadyDocs = docs.filter((d, i) => !(i % 2));
  const avg = l => l.reduce((a, d) => a + (d.usd || 0), 0) / l.length;
  ok(Math.abs(avg(flakyDocs) - avg(steadyDocs)) < 1e-6, `a step retried after a 529 is billed once (avg $${avg(flakyDocs).toFixed(4)} = $${avg(steadyDocs).toFixed(4)})`);
  const fl = await get('meta/fake_flaky');
  ok(fl && fl.n >= flakyDocs.length, `the flaky builds met a 529 on every step and went on (${fl && fl.n} refusals)`);
  ok(flakyDocs.every(d => !d.testFailed && (d.run || 1) <= 2), 'no flaky build needed another task attempt for it');
  console.log(`\n${bad ? '✗' : '✓'} load: ${N} builds`);
})().catch(e => { console.error(e); process.exit(1); });
