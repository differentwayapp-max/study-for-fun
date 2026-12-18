// The AI daily cap and its alerts (18.12, the owner: hear of it BEFORE parents are stopped) – emulators incl. functions:
// 1. the cap the admins set in adminConfig/main.dailyCapUsd is the one the server keeps (past the code's $30 still passes at $50);
// 2. at 50% / 80% of the cap and when it stops a call: a 'budget' line in the server log, each once a day, and a push to the
//    app admin's own phone (SFF_FAKE_PUSH → pushTest) – never to the parent who made the call;
// 3. the admin's app: a banner under the top bar (he / en), a tap → the admin settings with the cap, ✕ hides it; a parent never sees it;
// 4. the admin saves a new cap from the app (the email fields may stay empty); a wrong cap is refused on the phone.
// firebase emulators:exec --only functions,firestore,auth --project study-for-fun-7b03c "node tools/tests/e2e_spend_alert.js"
const { chromium } = require('playwright');
const OUT = process.env.OUT || require('os').tmpdir();
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const FS = 'http://127.0.0.1:8080/v1/projects/study-for-fun-7b03c/databases/(default)/documents', H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const enc = x => typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x }
  : typeof x === 'number' ? (Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x })
  : { mapValue: { fields: Object.fromEntries(Object.entries(x).map(([k, v]) => [k, enc(v)])) } };
const val = v => v == null ? null : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'stringValue' in v ? v.stringValue : 'booleanValue' in v ? v.booleanValue : null;
const put = (path, o) => fetch(`${FS}/${path}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)])) }) })
  .then(r => { if (!r.ok) throw new Error('seed ' + path + ' ' + r.status); });
const day = usd => fetch(`${FS}/${DAY}?updateMask.fieldPaths=usd&updateMask.fieldPaths=calls`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { usd: enc(usd), calls: enc(1) } }) });
const del = path => fetch(`${FS}/${path}`, { method: 'DELETE', headers: H });
const list = async path => ((await (await fetch(`${FS}/${path}?pageSize=300`, { headers: H })).json()).documents || [])
  .map(d => Object.fromEntries(Object.entries(d.fields || {}).map(([k, x]) => [k, val(x)])));
const get = async path => { const d = await (await fetch(`${FS}/${path}`, { headers: H })).json(); return d.fields ? Object.fromEntries(Object.entries(d.fields).map(([k, x]) => [k, val(x)])) : null; };
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const DAY = `meta/ai_day_${TODAY}`;
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const open = async (sub, email, name, lang = 'he') => { const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    p.on('pageerror', e => console.log('pageerror', e.message));
    await p.addInitScript(([g, l]) => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; window.SFF_FAKE_AI = true; window.SFF_TEST_GOOGLE = g; localStorage.setItem('sff_lang', l); }, [{ sub, email, email_verified: true, name }, lang]);
    await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(2500); if (await p.$('#fbGo')) await p.click('#fbGo');
    await p.waitForFunction(() => window.SFF_ROLE && window.__sffAskRaw, null, { timeout: 25000 }); await p.waitForTimeout(1500); return p; };

  const adm = await open('talia', 'differentway.app@gmail.com', 'Talia');
  const aUid = await adm.evaluate(() => window.SFF_UID);
  // the admin's phone has notifications on (push.js: its push doc, as the phone writes it)
  await put(`families/${aUid}/push/adm1`, { token: 'fake-adm', kind: 'adult', uid: aUid, lang: 'he', at: Date.now(), last: Date.now() });
  const par = await open('noa', 'noa@t.local', 'Noa');
  const pUid = await par.evaluate(() => window.SFF_UID);
  await put(`families/${pUid}/push/par1`, { token: 'fake-par', kind: 'adult', uid: pUid, lang: 'he', at: Date.now(), last: Date.now() });
  const C = { gi: 3, grade: "ד'", subject: 'אנגלית', topics: ['Colors'] };
  const call = () => par.evaluate(async c => { try { await window.__sffAskRaw({ step: 'match', data: { ctx: c, want: ['Colors'], pool: [{ ref: 'a', title: 'Colors', topics: ['Colors'] }] }, famId: window.__sffFamily.famId, fake: true }); return 'ok'; }
    catch (e) { return String(e.code) + ':' + String(e.message); } }, C);
  const budget = async () => (await list('serverLog')).filter(r => r.kind === 'budget');
  let T0 = 0; const pushes = async f => (await list(`families/${f}/pushTest`)).filter(x => x.kind === 'spend' && x.at >= T0);

  console.log('1. the cap from the admin settings');
  await put(DAY, { usd: 30.5, calls: 1 });
  ok(/budget/.test(await call()), 'the code\'s cap ($30): a call at $30.50 is refused');
  await put('adminConfig/main', { dailyCapUsd: 50, updated: Date.now() });
  await put(DAY, { usd: 10, calls: 1 });
  ok(await call() === 'ok', 'adminConfig/main.dailyCapUsd 50: a call passes');
  await put('adminConfig/main', { dailyCapUsd: 3, updated: Date.now() });   // under CAP_MIN – ignored, back to $30
  await put(DAY, { usd: 10, calls: 1 });
  ok(await call() === 'ok', 'a cap under $5 is ignored (the code\'s $30 holds)');
  // start the day clean for the alerts: cap $10
  for (const r of await (await fetch(`${FS}/serverLog?pageSize=300`, { headers: H })).json().then(j => j.documents || [])) await fetch(`http://127.0.0.1:8080/v1/${r.name}`, { method: 'DELETE', headers: H });
  // section 1's own "cap reached" push is not counted below (T0)
  await put('adminConfig/main', { dailyCapUsd: 10, updated: Date.now() });

  console.log('2. 50% / 80% / the cap: once each, to the admin only');
  T0 = Date.now();
  await day(3);
  await call();
  ok((await budget()).length === 0, 'at 30%: nothing');
  await day(5.4);
  await call(); await call();
  let B = await budget();
  ok(B.length === 1 && B[0].code === '50%' && /of the \$10 daily cap \(5\d%\)/.test(B[0].msg), 'at 54%: one "50%" line (' + B.map(x => x.code + ' ' + x.msg).join(' | ') + ')');
  let P = await pushes(aUid);
  ok(P.length === 1 && P[0].code === '50%' && /הוצאות AI היום: 5\d% מהתקרה/.test(P[0].title) && /מתוך \u2066?\$10/.test(P[0].body) && P[0].link === '/?go=admincap', 'a push to the admin\'s phone: ' + (P[0] && P[0].title + ' / ' + P[0].body));
  ok((await list(`families/${pUid}/pushTest`)).length === 0, 'nothing to the parent who made the call');
  await day(8.3);
  await call(); await call();
  B = await budget(); P = await pushes(aUid);
  ok(B.filter(x => x.code === '80%').length === 1 && B.length === 2, 'at 83%: one "80%" line');
  ok(P.length === 2 && P.some(x => x.code === '80%'), 'its push to the admin');
  await day(10);
  const r1 = await call(), r2 = await call();
  B = await budget(); P = await pushes(aUid);
  ok(/budget/.test(r1) && /budget/.test(r2), 'at the cap: calls refused (' + r1 + ')');
  ok(B.filter(x => x.code === '100%').length === 1 && /cap reached/.test(B.find(x => x.code === '100%').msg), 'one "100%" line – not one per refused call');
  ok(P.filter(x => x.code === '100%').length === 1 && /הגענו לתקרה היומית/.test(P.find(x => x.code === '100%').title), 'one push "the cap reached"');
  const d = await get(DAY);
  ok(d.alert50 && d.alert80 && d.alertCap, 'marked on the day (alert50 / alert80 / alertCap)');

  console.log('3. the banner in the admin\'s app');
  await adm.evaluate(() => checkServerLog()); await adm.waitForTimeout(800);
  const ban = await adm.evaluate(() => { const e = document.getElementById('capBar'); return e && !e.classList.contains('hidden') ? e.innerText.replace(/\s+/g, ' ') : ''; });
  ok(/הגענו לתקרה היומית של ה-AI/.test(ban) && /מתוך \u2066?\$10/.test(ban), 'the banner: ' + ban);
  await adm.screenshot({ path: OUT + '/cap_banner.png' });
  await par.evaluate(() => typeof checkServerLog === 'function' && checkServerLog()); await par.waitForTimeout(800);
  ok(await par.evaluate(() => document.getElementById('capBar').classList.contains('hidden')), 'a parent never sees it');
  await adm.click('#capBar .capgo'); await adm.waitForSelector('#cfgCap', { timeout: 8000 });
  ok(await adm.evaluate(() => document.getElementById('cfgCap').value) === '10', 'a tap opens the admin settings with today\'s cap (10)');
  ok(await adm.evaluate(() => document.getElementById('capBar').classList.contains('hidden')), 'the banner hides after the tap');
  await adm.screenshot({ path: OUT + '/cap_settings.png' });

  console.log('4. a new cap from the app');
  await adm.fill('#cfgCap', '2000'); await adm.evaluate(() => saveAdminCfg()); await adm.waitForTimeout(500);
  ok(/בין 5 ל-1000/.test(await adm.evaluate(() => document.getElementById('cfgMsg').textContent)) && (await get('adminConfig/main')).dailyCapUsd === 10, 'a cap of 2000 is refused on the phone, nothing saved');
  await adm.fill('#cfgCap', '45'); await adm.evaluate(() => saveAdminCfg()); await adm.waitForTimeout(800);
  ok((await get('adminConfig/main')).dailyCapUsd === 45, 'saved: 45 (with no email set)');
  ok(await call() === 'ok', 'the parent\'s call passes again at once');
  const en = await open('talia', 'differentway.app@gmail.com', 'Talia', 'en');
  await en.evaluate(() => checkServerLog()); await en.waitForTimeout(800);
  const banEn = await en.evaluate(() => document.getElementById('capBar').innerText.replace(/\s+/g, ' '));
  ok(/AI daily cap reached/.test(banEn) && /of \$10/.test(banEn), 'English: ' + banEn);
  await en.screenshot({ path: OUT + '/cap_banner_en.png' });
  await en.click('#capBar .capx'); await en.waitForTimeout(300);
  await en.evaluate(() => checkServerLog()); await en.waitForTimeout(600);
  ok(await en.evaluate(() => document.getElementById('capBar').classList.contains('hidden')), '✕: stays hidden for that alert today');
  await b.close();
})().catch(e => { console.log('FAIL', e); process.exitCode = 1; process.exit(); });
