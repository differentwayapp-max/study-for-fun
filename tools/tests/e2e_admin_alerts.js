// The app admins hear about the server log on their phones (functions/push.js adminAlerts – a scheduled task every hour, apart
// from the mail). On the emulators (functions, firestore, auth); the fake push writes each message to families/{f}/pushTest:
// 1. an admin's phones get one line counted by kind, in each phone's language (he / en) – a parent's phone gets nothing;
//    the text never holds a path, an id, a name or the log's own message; the link opens the server log (/?go=serverlog);
// 2. the same hour run again sends nothing (never two messages on the same lines);
// 3. the night: AI spend (80%) goes at once, errors wait – one message in the morning (without the AI spend again);
// 4. a failed send moves no mark (the lines go next time); a token Google says is gone is deleted;
// 5. no admin address / no admin phone: nothing, no error;
// 6. adminAlertStatus: the admin sees the phones and the last send, a parent is refused;
// 7. the phone: ☰ → יומן שרת shows the status and registers this phone; /?go=serverlog opens the log only for an admin;
//    the build-ready offer (pushOffer) is shown to an admin, never to a parent while PUSH_PARENTS_ON is off.
// firebase emulators:exec --only functions,firestore,auth --project study-for-fun-7b03c "node tools/tests/e2e_admin_alerts.js"
const { chromium } = require('playwright');
const PROJ = 'study-for-fun-7b03c', FS = 'http://127.0.0.1:8080', AU = 'http://127.0.0.1:9099', FN = `http://127.0.0.1:5001/${PROJ}/europe-west1`;
const ROOT = `projects/${PROJ}/databases/(default)/documents`, DOCS = `${FS}/v1/${ROOT}`, OWN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const enc = x => x === null || x === undefined ? { nullValue: null } : typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x }
  : typeof x === 'number' ? (Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x }) : Array.isArray(x) ? { arrayValue: { values: x.map(enc) } } : { mapValue: { fields: encF(x) } };
const encF = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v)]));
const val = v => v == null ? null : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'stringValue' in v ? v.stringValue : 'booleanValue' in v ? v.booleanValue
  : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(val) : null;
const put = (path, obj) => fetch(`${DOCS}/${path}`, { method: 'PATCH', headers: OWN, body: JSON.stringify({ fields: encF(obj) }) });
const del = path => fetch(`${DOCS}/${path}`, { method: 'DELETE', headers: OWN });
const get = async path => { const d = await (await fetch(`${DOCS}/${path}`, { headers: OWN })).json(); return d.fields ? Object.fromEntries(Object.entries(d.fields).map(([k, x]) => [k, val(x)])) : null; };
const list = async path => ((await (await fetch(`${DOCS}/${path}?pageSize=300`, { headers: OWN })).json()).documents || []).map(d => ({ id: d.name.split('/').pop(), ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, x]) => [k, val(x)])) }));
const call = async (name, data, H) => { const r = await (await fetch(`${FN}/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(H || {}) }, body: JSON.stringify({ data: data || {} }) })).json(); return r.result !== undefined ? r.result : r; };
// a Google account on the emulator – the same one the page signs in with (window.SFF_TEST_GOOGLE with the same sub)
const user = async (email, sub) => {
  const r = await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ postBody: `id_token=${encodeURIComponent(JSON.stringify({ sub, email, email_verified: true, name: 'מבוגר' }))}&providerId=google.com`, requestUri: 'http://localhost', returnSecureToken: true, returnIdpCredential: true }) }).then(r => r.json());
  return { uid: r.localId, H: { Authorization: 'Bearer ' + r.idToken } };
};
// Israel time in December = UTC+2 (Monday 7.12.2026 is a weekday)
const IL = (d, h, m = 0) => Date.UTC(2026, 11, d, h - 2, m);
const ADMIN = 'differentway.app@gmail.com';            // in functions/.env ADMIN_EMAILS (as in e2e_users.js)
const phone = (fam, h, o) => put(`families/${fam}/push/${h}`, { kind: 'adult', platform: 'android', lang: 'he', at: 1, last: 1, ...o });
const logLine = (at, kind, msg = 'x', code = 'c', pushed) => call('testAdminAlerts', { log: { at, kind, fn: 'runBuild', code, msg, ...(pushed ? { pushed: true } : {}) } });
const run = (now, admins = [ADMIN]) => call('testAdminAlerts', { now, admins });
const clearLog = async () => { for (const r of await list('serverLog')) await del(`serverLog/${r.id}`); };
const msgs = fam => list(`families/${fam}/pushTest`);
const clearMsgs = async fam => { for (const m of await msgs(fam)) await del(`families/${fam}/pushTest/${m.id}`); };

(async () => {
  const adm = await user(ADMIN, 'admin-al'), par = await user('parent.alerts@t.local', 'parent-al');
  const FA = 'famAlertsAdmin', FP = 'famAlertsParent';
  await phone(FA, 'hA1', { token: 'fake-admin-android', uid: adm.uid });
  await phone(FA, 'hA2', { token: 'fake-admin-iphone', uid: adm.uid, platform: 'ios', lang: 'en' });
  await phone(FP, 'hP1', { token: 'fake-parent-phone', uid: par.uid });
  await clearLog(); await put('meta/alertpush', { last: IL(7, 9) });

  console.log('1. an admin hears, a parent does not');
  await logLine(IL(7, 9, 10), 'error', 'families/abc123/kids נועה failed', 'runBuild_err');
  await logLine(IL(7, 9, 12), 'info', 'a kid phone was connected');           // never told
  await logLine(IL(7, 9, 20), 'slow');
  let r = await run(IL(7, 10));
  let m = await msgs(FA);
  ok(r.sent === 2 && m.length === 2, `both admin phones got one message (${r.sent}, ${m.length})`);
  const he = m.find(x => x.lang === 'he'), en = m.find(x => x.lang === 'en');
  ok(he && he.title === 'יומן שרת' && he.body === 'יומן שרת: תקלה אחת · קריאה איטית אחת', `Hebrew: ${he && he.body}`);
  ok(en && en.body === 'Server log: 1 error · 1 slow call', `English: ${en && en.body}`);
  ok(m.every(x => x.link === '/?go=serverlog' && x.kind === 'admin'), 'the link opens the server log');
  ok(m.every(x => !/families|abc123|נועה|runBuild|connected/.test(x.title + x.body)), 'no path, id, name, function or log text in it');
  ok((await msgs(FP)).length === 0, "a parent's phone got nothing");

  console.log('2. never twice');
  r = await run(IL(7, 10, 5)); ok(r.sent === 0 && (await msgs(FA)).length === 2, 'the same lines are not told again');
  r = await run(IL(7, 11)); ok(r.sent === 0, 'an hour with nothing new: nothing');

  console.log('2b. a line its own code already pushed (pushed: true – the spend steps) is not pushed again');
  await clearMsgs(FA);
  await logLine(IL(7, 11, 10), 'budget', 'AI spend today: 50%', '50%', true);
  r = await run(IL(7, 11, 15)); ok(r.sent === 0 && (await msgs(FA)).length === 0, `a pushed budget line: no second push (${r.why})`);
  await logLine(IL(7, 11, 20), 'budget', 'AI spend today: 80%', '80%');
  r = await run(IL(7, 11, 25)); m = await msgs(FA);
  ok(r.sent === 2 && m.length === 2 && m.find(x => x.lang === 'he').body === 'יומן שרת: הוצאות AI 80%', `a budget line nobody pushed yet is pushed at once (${m.length ? m[0].body : r.why})`);
  await clearMsgs(FA);

  console.log('3. the night');
  await clearMsgs(FA);
  await logLine(IL(7, 22, 30), 'error');
  await logLine(IL(7, 23), 'budget');
  r = await run(IL(7, 23, 10)); m = await msgs(FA);
  ok(r.sent === 2 && m.length === 2 && m.every(x => /הוצאות AI 80%|AI spend 80%/.test(x.body) && !/תקלה|error/.test(x.body)), `AI spend at once at night, without the error (${m.map(x => x.body).join(' | ')})`);
  await logLine(IL(8, 1), 'error'); await logLine(IL(8, 1, 30), 'fallback');
  r = await run(IL(8, 2)); ok(r.sent === 0 && (await msgs(FA)).length === 2, 'errors at night wait');
  r = await run(IL(8, 7)); ok(r.sent === 0, 'still nothing before 07:30');
  await clearMsgs(FA);
  r = await run(IL(8, 7, 45)); m = await msgs(FA);
  const mh = m.find(x => x.lang === 'he');
  ok(r.sent === 2 && m.length === 2 && mh && mh.body === 'יומן שרת: 2 תקלות · מודל חלופי פעם אחת', `one message in the morning, the AI spend not again (${mh && mh.body})`);
  r = await run(IL(8, 8, 45)); ok(r.sent === 0, 'and not again an hour later');
  await logLine(IL(8, 22, 10), 'restore');
  await clearMsgs(FA);
  r = await run(IL(8, 22, 20)); m = await msgs(FA);
  ok(r.sent === 2 && m.some(x => x.body === 'יומן שרת: שחזור משפחה'), 'a family restore at once, also after 22:00');

  console.log('4. a failed send moves nothing; a dead token is deleted');
  await del(`families/${FA}/push/hA1`); await del(`families/${FA}/push/hA2`);
  await phone(FA, 'hF1', { token: 'fake-fail-1', uid: adm.uid });
  await clearMsgs(FA);
  const before = await get('meta/alertpush');
  await logLine(IL(9, 10), 'error');
  r = await run(IL(9, 11)); const after = await get('meta/alertpush');
  ok(r.sent === 0 && r.why === 'failed' && after.last === before.last, `nothing went → the mark stayed (${r.why})`);
  await del(`families/${FA}/push/hF1`); await phone(FA, 'hA1', { token: 'fake-admin-android', uid: adm.uid });
  r = await run(IL(9, 12)); m = await msgs(FA);
  ok(r.sent === 1 && m.length === 1 && m[0].body === 'יומן שרת: תקלה אחת', 'the next hour the same line goes');
  await phone(FA, 'hD1', { token: 'fake-dead-1', uid: adm.uid });
  await logLine(IL(9, 12, 30), 'error');
  r = await run(IL(9, 13));
  ok(r.sent === 1 && !(await get(`families/${FA}/push/hD1`)), 'a token that is gone is deleted, the good phone still hears');

  console.log('5. no admins / no phone');
  await logLine(IL(9, 13, 30), 'error');
  r = await run(IL(9, 14), []); ok(r && r.sent === 0 && r.why === 'no_phone', 'no ADMIN_EMAILS: nothing, no error');
  await logLine(IL(9, 14, 30), 'error');
  r = await run(IL(9, 15), ['nobody@t.local']); ok(r && r.sent === 0 && r.why === 'no_phone', 'an address with no account: nothing, no error');

  console.log('6. the status');
  const st = await call('adminAlertStatus', {}, adm.H);
  ok(Array.isArray(st.phones) && st.phones.length === 1 && st.phones[0] === 'android' && st.mine.includes('hA1') && st.sentAt === IL(9, 13), `the admin sees 1 phone, its last send (${JSON.stringify(st)})`);
  // App Check, watched: calls with no token are counted per function (never refused while APP_CHECK is off)
  await call('joinInfo', { g: 'x' }); await call('joinInfo', { g: 'y' }); await call('resumeBuild', { famId: 'nope', buildId: 'b' }, par.H);
  await new Promise(r => setTimeout(r, 1500));
  const st2 = await call('adminAlertStatus', {}, adm.H);
  ok(st2.appCheck && st2.appCheck.joinInfo && st2.appCheck.joinInfo.none >= 2 && st2.appCheck.resumeBuild && st2.appCheck.resumeBuild.none >= 1 && !st2.appCheck.adminAlertStatus,
    `App Check watched: calls without a token counted, only the watched functions (${JSON.stringify(st2.appCheck)})`);
  const no = await call('adminAlertStatus', {}, par.H);
  ok(no && no.error && /PERMISSION_DENIED/.test(no.error.status || ''), 'a parent is refused');

  console.log('7. the phone');
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const open = async (email, sub, lang, extra = '', token = 'fake-phone-' + lang + extra.length) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(([email, sub, lang, token]) => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' };
      window.SFF_FAKE_PUSH = token; window.SFF_TEST_GOOGLE = { sub, email, email_verified: true, name: 'מבוגר' };
      if (!localStorage.getItem('sff_lang')) localStorage.setItem('sff_lang', lang); }, [email, sub, lang, token]);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.errs = errs;
    await p.goto('http://localhost:8765/' + extra, { waitUntil: 'load' }); await p.waitForTimeout(2500); if (await p.$('#fbGo')) await p.click('#fbGo');
    await p.waitForFunction(() => window.SFF_ROLE && window.__sffPush && window.__sffFamily && window.__sffFamily.famId, null, { timeout: 25000 });
    await p.waitForTimeout(2500); await p.evaluate(() => { document.getElementById('onb')?.remove(); document.getElementById('intro')?.remove(); });
    return p;
  };
  for (const lang of ['he', 'en']) {
    const pa = await open(ADMIN, 'admin-al', lang);
    await pa.waitForFunction(() => document.body.classList.contains('aiadmin'), null, { timeout: 10000 });
    await pa.evaluate(() => openServerLog());
    await pa.waitForFunction(() => $('slPushGo') || /רשום|registered/.test($('slPush')?.textContent || ''), null, { timeout: 15000 });
    const t0 = await pa.evaluate(() => $('slPush').textContent);
    ok(lang === 'he' ? /התראות בדחיפה: טלפון אחד \(אנדרואיד\)/.test(t0) && /נשלחה לאחרונה/.test(t0) : /Push alerts: one phone \(Android\)/.test(t0) && /last sent/.test(t0), `${lang}: the status line – ${t0.replace(/\s+/g, ' ').slice(0, 120)}`);
    await pa.click('#slPushGo');
    await pa.waitForFunction(() => /רשום|registered/.test($('slPush')?.textContent || ''), null, { timeout: 15000 });
    const t1 = await pa.evaluate(() => $('slPush').textContent);
    ok(lang === 'he' ? /App Check · 7 ימים: עוד לא הוגדר \(אין מפתח אתר\) · \d+% מהקריאות עם אסימון/.test(t1) : /App Check · 7 days: not set up yet \(no site key\) · \d+% of the calls with a token/.test(t1), `${lang}: the App Check line`);
    ok(lang === 'he' ? /2 טלפונים/.test(t1) && /הטלפון הזה רשום ✓/.test(t1) : /2 phones/.test(t1) && /this phone is registered ✓/.test(t1), `${lang}: this phone registered – ${t1.replace(/\s+/g, ' ').slice(0, 120)}`);
    const fam = await pa.evaluate(() => window.__sffFamily.famId), h = await pa.evaluate(() => window.__sffPush.kept().h);
    const doc = await get(`families/${fam}/push/${h}`);
    ok(doc && doc.uid === adm.uid && doc.lang === lang, `${lang}: its push doc is the admin's, in its language`);
    await del(`families/${fam}/push/${h}`);
    await pa.evaluate(() => { closeMore(); go('kids'); });
    // a phone that never said yes (no local mark, no permission yet): the build screen's offer
    ok(await pa.evaluate(async () => { localStorage.removeItem('sff_push_h'); localStorage.removeItem('sff_push_fakeperm'); await pushOffer(); return !!$('bPush'); }), `${lang}: an admin is offered the build notifications`);
    ok(!pa.errs.length, `${lang}: no page errors (${pa.errs.slice(0, 2).join(' | ')})`);
    await pa.context().close();
  }
  const pg = await open(ADMIN, 'admin-al', 'he', '?go=serverlog');
  ok(await pg.waitForFunction(() => $('slPush') && !$('moreDlg').classList.contains('hidden'), null, { timeout: 25000 }).then(() => true, () => false), 'an admin: /?go=serverlog opens the server log');
  await pg.context().close();
  const pp = await open('parent.alerts@t.local', 'parent-al', 'he', '?go=serverlog');
  await pp.waitForTimeout(4000);
  ok(await pp.evaluate(() => !$('slPush') && !document.body.classList.contains('aiadmin')), 'a parent: /?go=serverlog opens nothing');
  ok(await pp.evaluate(async () => { await pushOffer(); return !$('bPush'); }), 'a parent: no build-notification offer while PUSH_PARENTS_ON is off');
  ok(!pp.errs.length, `parent: no page errors (${pp.errs.slice(0, 2).join(' | ')})`);
  await b.close();
  console.log(process.exitCode ? '\nFAILED' : '\nall passed');
})().catch(e => { console.error(e); process.exit(1); });
