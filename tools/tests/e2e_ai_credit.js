// The Anthropic account out of credit (or at its own monthly spend limit – Claude Console → Spend limits): every AI call is
// refused with a 400. On the emulators (functions, firestore, auth – the fake AI's test.nocredit gives that 400):
// 1. a build stops with the daily cap's calm reason ('budget' – the parent's words "…עצרה להיום"), it can go on later, nothing
//    is billed and no reservation is left;
// 2. the server log gets ONE line (kind 'budget', code 'credit') – a second build in the same hour adds none;
// 3. adminAlerts pushes it to the admins at once, at night too, as "נגמר הקרדיט ב-Anthropic" / "Anthropic credit ran out".
// firebase emulators:exec --only functions,firestore,auth --project study-for-fun-7b03c "node tools/tests/e2e_ai_credit.js"
const PROJ = 'study-for-fun-7b03c', FS = 'http://127.0.0.1:8080', AU = 'http://127.0.0.1:9099', FN = `http://127.0.0.1:5001/${PROJ}/europe-west1`;
const DOCS = `${FS}/v1/projects/${PROJ}/databases/(default)/documents`, OWN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const enc = x => typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x } : Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x };
const val = v => v == null ? null : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'stringValue' in v ? v.stringValue : 'booleanValue' in v ? v.booleanValue
  : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(val) : null;
const doc = d => d && d.fields ? Object.fromEntries(Object.entries(d.fields).map(([k, x]) => [k, val(x)])) : null;
const get = async p => doc(await (await fetch(`${DOCS}/${p}`, { headers: OWN })).json());
const list = async p => ((await (await fetch(`${DOCS}/${p}?pageSize=300`, { headers: OWN })).json()).documents || []).map(d => ({ id: d.name.split('/').pop(), ...doc(d) }));
const put = (p, o) => fetch(`${DOCS}/${p}`, { method: 'PATCH', headers: OWN, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)])) }) });
const del = p => fetch(`${DOCS}/${p}`, { method: 'DELETE', headers: OWN });
const call = async (name, data, H) => (await (await fetch(`${FN}/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(H || {}) }, body: JSON.stringify({ data }) })).json());
const user = async (email, sub) => {
  const r = await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ postBody: `id_token=${encodeURIComponent(JSON.stringify({ sub, email, email_verified: true, name: 'הורה' }))}&providerId=google.com`, requestUri: 'http://localhost', returnSecureToken: true }) }).then(r => r.json());
  return { uid: r.localId, H: { Authorization: 'Bearer ' + r.idToken } };
};
const input = { kidId: 'k1', name: 'ילד', gi: 3, subject: 'אנגלית', topics: ['Colors', 'Animals'], perRound: 8, dailyGoal: 3,
  chapters: [{ title: 'Colors', topics: ['Colors'], count: 8 }, { title: 'Animals', topics: ['Animals'], count: 8 }], skip: {} };
const ADMIN = 'differentway.app@gmail.com';            // in functions/.env ADMIN_EMAILS (as in e2e_admin_alerts.js)
const credLines = async () => (await list('serverLog')).filter(r => r.kind === 'budget' && r.code === 'credit');
const build = async u => {
  const r = await call('submitBuild', { famId: u.uid, input, fake: true, test: { nocredit: 1 } }, u.H);
  const id = r.result && r.result.buildId; if (!id) return { r };
  const end = Date.now() + 120e3; let b;
  while (Date.now() < end) { b = await get(`families/${u.uid}/builds/${id}`); if (b && b.status !== 'running') break; await new Promise(z => setTimeout(z, 1500)); }
  return { id, b };
};

(async () => {
  for (const r of await list('serverLog')) await del(`serverLog/${r.id}`);
  const p1 = await user('credit1@t.local', 'credit1'), p2 = await user('credit2@t.local', 'credit2');

  console.log('1. a build stops calmly when Anthropic has no credit');
  const a = await build(p1);
  ok(a.b && a.b.status === 'failed', `the build stopped (${a.b && a.b.status}${a.r ? ' – ' + JSON.stringify(a.r).slice(0, 200) : ''})`);
  const reason = a.b && (a.b.reason || (a.b.err && (a.b.err.reason || a.b.err.code)) || a.b.err);
  ok(JSON.stringify(reason || '').includes('budget'), `with the daily cap's reason – the parent's calm words (${JSON.stringify(reason)})`);
  ok(a.b && (a.b.resumable !== false || a.b.refunded), `it can go on later, or the build was given back (resumable ${a.b && a.b.resumable}, refunded ${a.b && a.b.refunded})`);
  ok(!(a.b && a.b.usd), `nothing billed ($${(a.b && a.b.usd) || 0})`);
  const res = [...(await list('meta')).filter(d => /^ai_(spend|day)_/.test(d.id)), ...(await list(`families/${p1.uid}/usage`))];
  ok(res.every(d => !Object.keys(d.res || {}).length), 'no reservation held');

  console.log('2. one line in the server log an hour');
  let L = await credLines();
  ok(L.length === 1 && /credit ran out/.test(L[0].msg || ''), `one line: ${L.map(x => x.msg).join(' | ')}`);
  await build(p2);
  L = await credLines();
  ok(L.length === 1, `a second build in the same hour adds none (${L.length})`);

  console.log('3. the admins hear it at once, at night too');
  const adm = await user(ADMIN, 'admin-credit'), FA = 'famCreditAdmin';
  await put(`families/${FA}/push/hC1`, { kind: 'adult', platform: 'android', lang: 'he', at: 1, last: 1, token: 'fake-admin-android', uid: adm.uid });
  await put(`families/${FA}/push/hC2`, { kind: 'adult', platform: 'ios', lang: 'en', at: 1, last: 1, token: 'fake-admin-iphone', uid: adm.uid });
  const at = L[0].at, night = new Date(at); night.setUTCHours(1, 0, 0, 0);                    // 03:00 Israel time
  const now = night.getTime() > at ? night.getTime() : night.getTime() + 864e5;
  await put('meta/alertpush', { last: at - 60e3 });
  const r = (await call('testAdminAlerts', { now, admins: [ADMIN] })).result || {};
  const m = await list(`families/${FA}/pushTest`);
  ok(r.sent === 2 && m.length === 2, `both admin phones got it at 03:00 (${r.sent}, ${m.length})`);
  const he = m.find(x => x.lang === 'he'), en = m.find(x => x.lang === 'en');
  ok(he && he.body === 'יומן שרת: נגמר הקרדיט ב-Anthropic', `Hebrew: ${he && he.body}`);
  ok(en && en.body === 'Server log: Anthropic credit ran out', `English: ${en && en.body}`);
  console.log(`\n${process.exitCode ? '✗' : '✓'} ai credit`);
})().catch(e => { console.error(e); process.exit(1); });
