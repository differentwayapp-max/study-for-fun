// Notifications to the parent, stage 1 (docs/notifications-plan.md): a practice set built on the server is ready / its build stopped.
// On the emulators (functions, firestore, auth) with the fake AI and a fake push token (window.SFF_FAKE_PUSH – the server writes each
// message to families/{f}/pushTest instead of sending it to Google):
// 1. the quiet hours (Israel time): nights, Shabbat, the holidays; a kid also not on Friday;
// 2. after a build is sent: "להודיע לך כשהתרגול מוכן?" → yes → the phone's token in families/{f}/push/{hash}; not asked again;
// 3. the build ends → "התרגול מוכן ✓" with the kid's name, a link that opens the set; a stopped build → "הבנייה נעצרה";
// 4. a build that ends on Shabbat waits (pushQueue: no text) and goes out on Sunday morning, in each phone's language;
//    a token Google says is gone is deleted; a phone unseen for 60 days is deleted (dailyClean);
// 5. "לא" → not asked for 30 days; sign-out drops the token; deleting the account deletes the adult's tokens everywhere;
// 6. rules: nobody reads the tokens; only a full adult of the family writes its own; a kid's phone / a tutor / a stranger cannot.
// firebase emulators:exec --only functions,firestore,auth --project study-for-fun-7b03c "node tools/tests/e2e_push.js"   (OUT=dir for screenshots)
const { chromium } = require('playwright');
const OUT = process.env.OUT || require('os').tmpdir();
const PROJ = 'study-for-fun-7b03c', FS = 'http://127.0.0.1:8080', AU = 'http://127.0.0.1:9099', FN = `http://127.0.0.1:5001/${PROJ}/europe-west1`;
const ROOT = `projects/${PROJ}/databases/(default)/documents`, DOCS = `${FS}/v1/${ROOT}`, OWN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const enc = x => x === null || x === undefined ? { nullValue: null } : typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x }
  : typeof x === 'number' ? (Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x }) : Array.isArray(x) ? { arrayValue: { values: x.map(enc) } } : { mapValue: { fields: encF(x) } };
const encF = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v)]));
const val = v => v == null ? null : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'stringValue' in v ? v.stringValue : 'booleanValue' in v ? v.booleanValue
  : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(val) : null;
const put = (path, obj) => fetch(`${DOCS}/${path}`, { method: 'PATCH', headers: OWN, body: JSON.stringify({ fields: encF(obj) }) });
const get = async path => { const d = await (await fetch(`${DOCS}/${path}`, { headers: OWN })).json(); return d.fields ? Object.fromEntries(Object.entries(d.fields).map(([k, x]) => [k, val(x)])) : null; };
const list = async path => ((await (await fetch(`${DOCS}/${path}?pageSize=300`, { headers: OWN })).json()).documents || []).map(d => ({ id: d.name.split('/').pop(), ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, x]) => [k, val(x)])) }));
const call = async (name, data, H) => { const r = await (await fetch(`${FN}/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(H || {}) }, body: JSON.stringify({ data: data || {} }) })).json(); return r.result !== undefined ? r.result : r; };
const wait = async (f, ms = 60000) => { const t = Date.now(); let v; while (!(v = await f()) && Date.now() - t < ms) await new Promise(r => setTimeout(r, 700)); return v; };
// an adult = an email account with a verified address; no email = a kid's phone (anonymous)
const user = async email => {
  let r = await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(email ? { email, password: 'pw123456', returnSecureToken: true } : { returnSecureToken: true }) }).then(r => r.json());
  if (email) {
    await fetch(`${AU}/identitytoolkit.googleapis.com/v1/projects/${PROJ}/accounts:update`, { method: 'POST', headers: OWN, body: JSON.stringify({ localId: r.localId, emailVerified: true }) });
    r = await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'pw123456', returnSecureToken: true }) }).then(r => r.json());
  }
  return { uid: r.localId, H: { Authorization: 'Bearer ' + r.idToken, 'Content-Type': 'application/json' } };
};
const write = (u, path, obj) => fetch(`${DOCS}/${path}`, { method: 'PATCH', headers: u.H, body: JSON.stringify({ fields: encF(obj) }) }).then(r => r.status);
const read = (u, path) => fetch(`${DOCS}/${path}`, { headers: u.H }).then(r => r.status);
const del = (u, path) => fetch(`${DOCS}/${path}`, { method: 'DELETE', headers: u.H }).then(r => r.status);
// Israel time in December = UTC+2
const IL = (d, h, m = 0) => Date.UTC(2026, 11, d, h - 2, m);
const MON10 = IL(7, 10), SAT12 = IL(5, 12), SUN0730 = IL(6, 7, 30), SUN08 = IL(6, 8);

(async () => {
  console.log('1. quiet hours (Israel time)');
  const Q = async (t, who = 'adult') => call('testPush', { now: t, what: 'quiet', who });
  const q = async (t, who) => (await Q(t, who)).quiet;
  ok(await q(MON10) === '' && await q(IL(7, 7, 29)) === 'night' && await q(IL(7, 7, 30)) === '' && await q(IL(7, 20, 29)) === '' && await q(IL(7, 20, 30)) === 'night',
    'a weekday: open from 07:30 to 20:30');
  ok(await q(IL(4, 10)) === '' && await q(IL(4, 10), 'kid') === 'weekday', 'Friday: a parent yes, a kid no (Sunday–Thursday only)');
  ok(await q(SAT12) === 'shabbat' && (await Q(SAT12)).next === SUN0730, 'Shabbat → Sunday 07:30');
  ok((await Q(IL(4, 21))).next === SUN0730, 'Friday night → Sunday 07:30');
  const pesach = Date.UTC(2027, 3, 22, 8), rosh2 = Date.UTC(2027, 9, 3, 8), eve = Date.UTC(2027, 3, 21, 8);
  ok(await q(pesach) === 'holiday' && await q(rosh2) === 'holiday' && await q(Date.UTC(2027, 9, 11, 8)) === 'holiday' && await q(Date.UTC(2027, 5, 11, 8)) === 'holiday',
    'Pesach, Rosh Hashana (2nd day), Yom Kippur, Shavuot');
  ok(await q(eve) === '' && await q(Date.UTC(2027, 3, 24, 8)) === 'shabbat' && await q(Date.UTC(2027, 3, 26, 8)) === '', 'the eve of a holiday and Chol HaMoed are regular days');
  ok((await Q(rosh2)).next === Date.UTC(2027, 9, 4, 4, 30), 'Rosh Hashana on Shabbat + Sunday → Monday 07:30');

  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await ctx.addInitScript(() => { window.SFF_TEACH_LINKS = true; window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; window.SFF_FAKE_AI = true;
    window.SFF_AI_ENABLED = true; window.SFF_FAKE_PUSH = 'fake-token-parent-phone-1'; window.SFF_PUSH_PARENTS = true; window.SFF_TEST_GOOGLE = { sub: 'push1', email: 'push1@t.local', email_verified: true, name: 'הורה' };
    if (!localStorage.getItem('sff_lang')) localStorage.setItem('sff_lang', 'he'); });
  await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(2500); if (await p.$('#fbGo')) await p.click('#fbGo');
  await p.waitForFunction(() => window.SFF_ROLE && window.__sffAI && window.__sffPush && typeof sample !== 'undefined' && sample, null, { timeout: 25000 }); await p.waitForTimeout(1000);
  await p.evaluate(() => { document.getElementById('onb')?.remove(); document.getElementById('intro')?.remove(); kids.push({ id: 'k1', name: 'נועה', grade: 3, color: '#2F6BFF' }); saveKids(); });
  const fam = await p.evaluate(() => window.__sffFamily.famId), uid = await p.evaluate(() => window.SFF_UID);
  await put(`families/${fam}/billing/main`, { credits: 6 });
  await p.waitForTimeout(1500);
  const bdoc = id => get(`families/${fam}/builds/${id}`), msgs = () => list(`families/${fam}/pushTest`), toks = () => list(`families/${fam}/push`);
  const runBuild = async test => {
    await p.evaluate(x => { go('kids'); window.SFF_BUILD_TEST = x; openWizard('k1'); W.subject = 'אנגלית'; $('fTopics').value = 'Colors\nAnimals'; W.step = 4; wizRender(); build(); }, test);
    await p.waitForFunction(() => CUR_BUILD && CUR_BUILD !== 'send', null, { timeout: 60000 });
    return p.evaluate(() => CUR_BUILD);
  };

  console.log('2. the offer after a build is sent');
  const id1 = await runBuild({ now: MON10 });
  await p.waitForSelector('#bPush', { timeout: 10000 });
  ok(/להודיע לך כשהתרגול מוכן\?/.test(await p.textContent('#bPush')), 'the build screen asks: "להודיע לך כשהתרגול מוכן?"');
  await p.screenshot({ path: `${OUT}/push_offer.png` });
  await p.click('#bPush .pushbt .btn:not(.ghost)');
  await p.waitForFunction(() => !document.getElementById('bPush'), null, { timeout: 10000 });
  const T = await wait(async () => (await toks())[0]);
  ok(T && T.token === 'fake-token-parent-phone-1' && T.uid === uid && T.kind === 'adult' && T.lang === 'he' && T.platform === 'web' && T.last > 0,
    'yes → the phone\'s token is kept in the family: ' + JSON.stringify(T && { lang: T.lang, platform: T.platform, kind: T.kind }));
  ok(/^[0-9a-f]{40}$/.test(T.id) && !T.id.includes('fake'), 'its document id is a hash, not the token');
  ok(await p.evaluate(() => /נודיע לך/.test(document.getElementById('toast')?.textContent || document.body.innerText)), 'a toast: "נודיע לך כשהתרגול מוכן"');

  console.log('3. ready / stopped');
  const b1 = await wait(async () => { const d = await bdoc(id1); return d && d.status === 'done' && d; }, 180000);
  const m1 = await wait(async () => (await msgs())[0]);
  ok(m1 && m1.title === 'התרגול מוכן ✓' && m1.body === 'התרגול באנגלית לנועה מוכן – אפשר להתחיל' && m1.lang === 'he', 'ready: ' + (m1 && m1.title + ' / ' + m1.body));
  ok(m1 && m1.link === `/?go=set&id=${b1.setId}` && m1.to === T.id, 'its link opens that set, sent to that phone');
  await p.evaluate(() => go('kids')); await p.waitForTimeout(300);
  await p.evaluate(l => goLink(l), m1.link);
  ok(await p.waitForFunction(id => !document.getElementById('vReview').classList.contains('hidden') && curSet && curSet.id === id, b1.setId, { timeout: 15000 }).then(() => true, () => false),
    'a tap on it opens the set\'s screen');
  await p.goto(`http://localhost:8765/?go=set&id=${encodeURIComponent(b1.setId)}`, { waitUntil: 'load' });
  ok(await p.waitForFunction(id => window.SFF_ROLE && !document.getElementById('vReview').classList.contains('hidden') && curSet && curSet.id === id && !/go=/.test(location.search), b1.setId, { timeout: 25000 }).then(() => true, () => false),
    'the app opened from the notification (/?go=set&id=) goes to the set, the address cleaned');
  await p.waitForFunction(() => window.__sffAI && window.__sffPush && typeof sample !== 'undefined' && sample, null, { timeout: 25000 });
  const id2 = await runBuild({ now: MON10, stopAt: 'solve' });
  await p.waitForTimeout(2500);
  ok(!(await p.$('#bPush')), 'the phone that said yes is not asked again');
  await wait(async () => (await bdoc(id2) || {}).status === 'failed', 120000);
  const m2 = await wait(async () => (await msgs()).find(m => m.kind === 'stopped'));
  ok(m2 && m2.title === 'הבנייה נעצרה' && m2.body === 'הבנייה של התרגול לנועה נעצרה – אפשר להמשיך מהאפליקציה' && m2.link === '/?go=builds', 'stopped: ' + (m2 && m2.body));

  console.log('4. Shabbat: the message waits for Sunday morning');
  const id3 = await runBuild({ now: SAT12 });
  await wait(async () => (await bdoc(id3) || {}).status === 'done', 180000); await new Promise(r => setTimeout(r, 1500));
  const Qd = await list('pushQueue');
  ok((await msgs()).length === 2, 'nothing was sent on Shabbat');
  ok(Qd.length === 1 && Qd[0].famId === fam && Qd[0].kind === 'ready' && Qd[0].due === SUN0730 && Qd[0].kidId === 'k1', 'it waits in the queue for Sunday 07:30');
  ok(!('title' in Qd[0]) && !('body' in Qd[0]) && !('token' in Qd[0]), 'the queue keeps no text and no token');
  // another adult's phone in English, and a phone Google no longer knows
  await put(`families/${fam}/push/en0000000000000000000000000000000000001`, { token: 'fake-token-english-phone', kind: 'adult', uid: 'otherAdult', platform: 'android', lang: 'en', at: SAT12, last: Date.now() });
  await put(`families/${fam}/push/dead000000000000000000000000000000000001`, { token: 'fake-dead-token-0001', kind: 'adult', uid: 'otherAdult', platform: 'android', lang: 'he', at: SAT12, last: Date.now() });
  ok((await call('testPush', { now: SAT12 + 36e5 })).sent === 0 && (await list('pushQueue')).length === 1, 'still Shabbat: the flush sends nothing');
  ok((await call('testPush', { now: SUN08 })).sent === 1 && (await list('pushQueue')).length === 0, 'Sunday 08:00: it goes out and leaves the queue');
  const M = await msgs(), he3 = M.filter(m => m.at === SUN08 && m.lang === 'he'), en3 = M.find(m => m.at === SUN08 && m.lang === 'en');
  ok(he3.length === 1 && he3[0].to === T.id && he3[0].title === 'התרגול מוכן ✓', 'the Hebrew phone: in Hebrew');
  ok(en3 && en3.title === 'The practice is ready ✓' && en3.body === 'נועה\'s English practice is ready – open it to start', 'the English phone: in English, the kid\'s name as typed: ' + (en3 && en3.body));
  ok(!(await get(`families/${fam}/push/dead000000000000000000000000000000000001`)), 'a token Google says is gone is deleted');
  ok(!M.some(m => /otherKid|דני/.test(m.body)), 'no other kid\'s name');
  // 60 days unseen
  await put(`families/${fam}/push/en0000000000000000000000000000000000001`, { token: 'fake-token-english-phone', kind: 'adult', uid: 'otherAdult', platform: 'android', lang: 'en', at: SAT12, last: Date.now() - 61 * 864e5 });
  await call('testClean', { only: ['push'] });
  ok(!(await get(`families/${fam}/push/en0000000000000000000000000000000000001`)) && !!(await get(`families/${fam}/push/${T.id}`)), 'dailyClean: a phone unseen for 60 days goes, a phone in use stays');

  console.log('5. "no", sign-out');
  const no = await p.evaluate(async () => { const h = localStorage.getItem('sff_push_h'); localStorage.removeItem('sff_push_h'); localStorage.removeItem('sff_push_fakeperm');
    pushNo(); await pushOffer(); const a = !!$('bPush');
    localStorage.setItem('sff_push_no', String(Date.now() - 31 * 864e5)); await pushOffer(); const b = !!$('bPush'); $('bPush')?.remove(); localStorage.setItem('sff_push_h', h); return [a, b]; });
  ok(!no[0] && no[1], '"no" → not asked for 30 days, then asked again');
  await p.evaluate(() => pushForget());
  ok(!(await get(`families/${fam}/push/${T.id}`)) && !(await p.evaluate(() => localStorage.getItem('sff_push_h'))), 'sign-out: the phone\'s token leaves the family first');

  console.log('6. rules');
  const P = await user('pushowner@t.local'), H2 = await user('pushhelper@t.local'), TU = await user('pushtutor@t.local'), X = await user('pushstranger@t.local'), K = await user(null);
  const F = `families/${P.uid}`;
  await put(F, { ownerUid: P.uid, name: 'משפחה' });
  await put(`${F}/members/${H2.uid}`, { role: 'helper' }); await put(`${F}/members/${TU.uid}`, { role: 'tutor', kids: ['k1'] });
  await put(`${F}/devices/${K.uid}`, { kid: 'k1', at: Date.now(), ua: 'x', by: P.uid, v: 2 });
  const doc = u => ({ token: 'fake-token-' + u.uid, kind: 'adult', uid: u.uid, platform: 'web', lang: 'he', at: 1, last: 1 });
  ok(await write(P, `${F}/push/p1`, doc(P)) === 200 && await write(H2, `${F}/push/h1`, doc(H2)) === 200, 'the owner and a helper keep their own phone\'s token');
  ok(await read(P, `${F}/push/p1`) === 403 && await read(H2, `${F}/push/p1`) === 403, 'nobody reads a token, not even its own adult');
  ok(await write(H2, `${F}/push/p1`, doc(H2)) === 403 && await write(P, `${F}/push/x1`, doc(H2)) === 403, 'an adult cannot take another adult\'s phone or write in their name');
  ok(await del(H2, `${F}/push/p1`) === 403 && await del(P, `${F}/push/p1`) === 200, 'only its own adult deletes it');
  ok(await write(TU, `${F}/push/t1`, doc(TU)) === 403 && await write(K, `${F}/push/k1`, doc(K)) === 403 && await write(X, `${F}/push/x2`, doc(X)) === 403,
    'a tutor, a kid\'s phone and a stranger cannot');
  ok(await write(P, `${F}/push/p2`, { ...doc(P), kind: 'kid' }) === 403 && await write(P, `${F}/push/p3`, { ...doc(P), name: 'נועה' }) === 403 && await write(P, `${F}/push/p4`, { ...doc(P), lang: 'fr' }) === 403,
    'only the known fields');
  ok(await write(P, `${F}/pushTest/a`, { title: 'x' }) === 403 && await write(P, 'pushQueue/a', { famId: P.uid }) === 403 && await read(P, 'pushQueue/a') === 403, 'the queue and the test messages: the server only');

  console.log('7. deleting the account');
  const D = await user('pushdel@t.local'), FD = `families/${D.uid}`, other = `families/${P.uid}`;
  await put(FD, { ownerUid: D.uid, name: 'x' }); await put(`${other}/members/${D.uid}`, { role: 'admin' });
  ok(await write(D, `${FD}/push/d1`, doc(D)) === 200 && await write(D, `${other}/push/d2`, doc(D)) === 200, 'the adult\'s phone in its family and in another');
  await put('pushQueue/qd1', { famId: D.uid, kind: 'ready', kidId: 'k1', subject: 'x', setId: '', due: Date.now() + 864e5, at: Date.now() });
  const r = await call('deleteAccount', {}, D.H);
  ok(!r.error, 'deleteAccount: ' + JSON.stringify(r.error || 'ok'));
  ok(!(await get(`${FD}/push/d1`)) && !(await get(`${other}/push/d2`)) && !(await get('pushQueue/qd1')), 'its tokens everywhere and its waiting messages are gone');
  ok(!!(await get(`${F}/push/h1`)), 'other adults\' tokens stay');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
