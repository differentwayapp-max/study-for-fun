// The family league with the real security rules (docs/family-league-plan.md):
//  1. the parent turns it on and sets the prize / the goal in the app → fam/league (the owner writes it)
//  2. a kid's phone sees its sibling's points (the sibling's progress) and fam/league – live –, but cannot write fam/league
//  3. an invited admin may write fam/league; a helper reads it but cannot write; a tutor neither reads nor writes it
//  4. the same on a kid's phone with the module script blocked (Lockdown Mode: kid-rest.js)
//  5. the challenge box (17.12): a row per kid; cancel – the owner in the app, an admin by the rules; a helper / tutor / kid phone cannot;
//     the kid's phones (SDK and kid-rest.js) stop showing a cancelled challenge
// Usage: firebase emulators:exec --only firestore,auth --project study-for-fun-7b03c "node tools/tests/e2e_league.js"
const { chromium } = require('playwright'); const fs = require('fs');
const { openKid, put } = require('./_pair.js');
const FS = 'http://127.0.0.1:8080', AU = 'http://127.0.0.1:9099', PROJ = 'study-for-fun-7b03c', DOCS = `${FS}/v1/projects/${PROJ}/databases/(default)/documents`;
const enc = x => x === null || x === undefined ? { nullValue: null } : typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x }
  : typeof x === 'number' ? (Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x }) : Array.isArray(x) ? { arrayValue: { values: x.map(enc) } } : { mapValue: { fields: encF(x) } };
const encF = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v)]));
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
// an adult = an email account with a verified address; no email = a phone's anonymous account
const user = async (email) => {
  let r = await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(email ? { email, password: 'pw123456', returnSecureToken: true } : { returnSecureToken: true }) }).then(r => r.json());
  if (email) {
    await fetch(`${AU}/identitytoolkit.googleapis.com/v1/projects/${PROJ}/accounts:update`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({ localId: r.localId, emailVerified: true }) });
    r = await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'pw123456', returnSecureToken: true }) }).then(r => r.json());
  }
  return { uid: r.localId, H: { Authorization: 'Bearer ' + r.idToken, 'Content-Type': 'application/json' } };
};
const write = (u, path, obj) => fetch(`${DOCS}/${path}`, { method: 'PATCH', headers: u.H, body: JSON.stringify({ fields: encF(obj) }) }).then(r => r.status);
const read = (u, path) => fetch(`${DOCS}/${path}`, { headers: u.H }).then(r => r.status);
const ownerGet = path => fetch(`${DOCS}/${path}`, { headers: { Authorization: 'Bearer owner' } }).then(r => r.json());
const str = (d, k) => d.fields && d.fields[k] && (d.fields[k].stringValue ?? d.fields[k].integerValue ?? d.fields[k].booleanValue);
const LEAGUE = { on: true, goal: 200, prize: 'ערב פיצה', chal: {}, names: {} };
(async () => {
  const code = fs.readFileSync(__dirname + '/../../public/share/en4-nov26.txt', 'utf8').slice(5), p0 = JSON.parse(Buffer.from(code, 'base64').toString('utf8'));
  const mkSet = (id, kidId) => ({ id, kidId, name: kidId === 'k1' ? 'עדי' : 'יואב', grade: 3, subject: p0.subject, topics: p0.topics, questions: p0.questions, chapters: p0.chapters,
    examDate: '', dailyGoal: 2, perRound: 10, qa: {}, created: Date.now() - 864e5 * 3 });
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });

  console.log('1. the parent turns the league on and sets the prize in the app');
  const pc = await b.newContext({ viewport: { width: 390, height: 844 } }), P = await pc.newPage(); const perr = []; P.on('pageerror', e => perr.push(e.message));
  await P.addInitScript(() => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' };
    window.SFF_TEST_GOOGLE = { sub: 'lgparent', email: 'lgparent@t.local', email_verified: true, name: 'אמא' }; localStorage.setItem('sff_lang', 'he'); window.SFF_LEAGUE_SUM = false; });
  await P.goto('http://localhost:8765/', { waitUntil: 'load' }); await P.waitForTimeout(2500); if (await P.$('#fbGo')) await P.click('#fbGo');
  await P.waitForFunction(() => window.SFF_ROLE && window.__sffFamily && window.__sffFamily.famId, null, { timeout: 25000 }); await P.waitForTimeout(1000);
  const fam = await P.evaluate(() => window.__sffFamily.famId);
  await P.evaluate(() => { kids.push({ id: 'k1', name: 'עדי', grade: 3, color: '#FF5C8A' }, { id: 'k2', name: 'יואב', grade: 3, color: '#2F6BFF' }); saveKids(); });
  await put(`families/${fam}/sets/s1`, { set: mkSet('s1', 'k1') }); await put(`families/${fam}/sets/s2`, { set: mkSet('s2', 'k2') });
  // יואב passed station 1 today (a new station + a finished game) – written as his own phone would (progress/k2)
  const now = Date.now();
  await put(`families/${fam}/progress/k2`, { history: [{ at: now - 60000, kidId: 'k2', setId: 's2', ch: 0, right: 9, n: 10, mode: 'choice' }], profile: { nick: null, avatar: null } });
  await P.waitForFunction(() => sets.filter(s => !s.demo).length >= 2, null, { timeout: 20000 });
  await P.evaluate(() => go('family')); await P.waitForTimeout(400);
  const hasSet = await P.evaluate(() => !!document.getElementById('lgSet'));
  ok(hasSet, 'the family screen has the league card (the owner)');
  await P.evaluate(() => { const c = document.getElementById('lgOn'); if (c && !c.checked) { c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); } });
  await P.waitForTimeout(300);
  await P.fill('#lgPrize', LEAGUE.prize); await P.dispatchEvent('#lgPrize', 'change');
  await P.fill('#lgGoal', String(LEAGUE.goal)); await P.dispatchEvent('#lgGoal', 'change');
  let got = {}; for (let t = 0; t < 20; t++) { await sleep(600); got = await ownerGet(`families/${fam}/fam/league`); if (str(got, 'prize') === LEAGUE.prize && String(str(got, 'goal')) === String(LEAGUE.goal)) break; }
  ok(str(got, 'prize') === LEAGUE.prize && String(str(got, 'goal')) === '200' && str(got, 'on') === true, `fam/league written by the owner's app (prize "${str(got, 'prize')}", goal ${str(got, 'goal')})`);
  // the kid's settings: בן / בת – saved on the kid in fam/kids (g)
  await P.evaluate(async () => { go('kids'); openKidEdit('k1'); await new Promise(r => setTimeout(r, 100)); document.querySelector('#keGen [data-g="f"]').click(); saveKidEdit(); });
  let gk = null; for (let t = 0; t < 20 && gk !== 'f'; t++) { await sleep(600); const d = await ownerGet(`families/${fam}/fam/kids`);
    const l = (d.fields && d.fields.list && d.fields.list.arrayValue.values) || []; const k1 = l.map(v => v.mapValue.fields).find(f => f.id.stringValue === 'k1'); gk = k1 && k1.g && k1.g.stringValue; }
  ok(gk === 'f', `the kid's settings: "בת" saved on the kid in fam/kids (g: ${gk})`);
  ok(!perr.length, 'parent: no page errors ' + perr.slice(0, 2).join(' | '));

  console.log('2. a kid\'s phone: sees the sibling\'s points and fam/league, never writes it');
  let curPrize = LEAGUE.prize;   // (the sdk round changes it – the lockdown round expects the prize as it is then)
  for (const mode of ['sdk', 'lockdown']) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, ...(mode === 'lockdown' ? { serviceWorkers: 'block' } : {}) }), K = await c.newPage(); const errs = []; K.on('pageerror', e => errs.push(e.message));
    await K.addInitScript(() => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; localStorage.setItem('sff_lang', 'he'); window.SFF_LEAGUE_SUM = false; });
    if (mode === 'lockdown') await K.route('http://localhost:8765/**', async r => { if (r.request().resourceType() !== 'document') return r.continue(); const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('<script type="module">', '<script type="text/x-blocked">') }); });
    const kuid = await openKid(K, 'http://localhost:8765/', fam, 'k1', 40000);
    const seen = await K.waitForFunction(p => { if (document.getElementById('vLeague').classList.contains('hidden')) { const tab = document.getElementById('knLeague'); if (tab && !tab.classList.contains('hidden')) tab.click(); } const t = (document.getElementById('vLeague') || {}).textContent || ''; return /יואב/.test(t) && t.includes(p) && t; }, curPrize, { timeout: 30000 }).then(h => h.jsonValue()).catch(() => '');
    const why = seen ? '' : await K.evaluate(() => JSON.stringify({ el: !!document.getElementById('vLeague'), txt: ((document.getElementById('vLeague') || {}).textContent || '').slice(0, 80), LG, lk: (typeof leagueKids === 'function') ? leagueKids().map(k => k.id) : null, kids: kids.map(k => k.id), sets: sets.map(s => s.kidId), view: [...document.querySelectorAll('.view:not(.hidden)')].map(v => v.id), stage: window.__sffStage }));
    ok(!!seen, `${mode}: the kid's card shows יואב in the league and the family's prize – ${String(seen).replace(/\s+/g, ' ').slice(0, 160)}${why}`);
    const gen = await K.evaluate(() => ({ g: (kids.find(x => x.id === 'k1') || {}).g, nudge: (document.querySelector('#vLeague .lgnudge') || {}).textContent || '' }));
    ok(gen.g === 'f' && /ואת עוקפת את יואב/.test(gen.nudge), `${mode}: the kid's phone speaks to her as a girl – "${gen.nudge}"`);
    const yoav = await K.evaluate(() => { const k = kids.find(x => x.id === 'k2'); return k ? leagueWeek(k, lgWeekOf(lgNow())).pts : -1; });
    ok(yoav >= 20, `${mode}: יואב's points come from his own progress (${yoav})`);
    // the parent changes the prize – the phone follows by itself
    const prize2 = mode === 'sdk' ? 'סרט בסופ״ש' : 'גלידה';
    await P.evaluate(() => go('family')); await P.waitForTimeout(300); await P.fill('#lgPrize', prize2); await P.dispatchEvent('#lgPrize', 'change');
    const live = await K.waitForFunction(p => LG.prize === p, prize2, { timeout: mode === 'lockdown' ? 60000 : 30000 })   // kid-rest.js polls every 45 s
   .then(() => true).catch(() => false);
    ok(live, `${mode}: a new prize reaches the kid's phone by itself ("${prize2}")`);
    curPrize = prize2;
    ok(await K.evaluate(() => !document.getElementById('lgSet') && !lgSettingsHtml()), `${mode}: no league settings on a kid's phone`);
    // the phone's own account: reads fam/league, every write refused (the rules – whatever the app does)
    const tok = await K.evaluate(() => { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^firebase:authUser:/.test(k)) { try { return JSON.parse(localStorage.getItem(k)).stsTokenManager.accessToken; } catch (e) {} } } return null; });
    const ph = tok ? { uid: kuid, H: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' } } : null;
    if (ph) { ok(await read(ph, `families/${fam}/fam/league`) === 200, `${mode}: the phone's account reads fam/league`);
      ok(await write(ph, `families/${fam}/fam/league`, { ...LEAGUE, prize: 'הכול שלי' }) === 403, `${mode}: …and cannot write it`);
      ok(await read(ph, `families/${fam}/progress/k2`) === 200, `${mode}: …reads the sibling's progress (the league's points)`); }
    else console.log(`  · ${mode}: the phone's token is not in localStorage – checked with a phone account made here (below)`);
    // the app itself never tries: lgWrite on a kid's phone keeps it local
    await K.evaluate(() => lgWrite({ prize: 'מהטלפון' })); await sleep(2500);
    ok(str(await ownerGet(`families/${fam}/fam/league`), 'prize') === prize2, `${mode}: the phone's app never changes fam/league`);
    ok(!errs.length, `${mode}: no page errors ${errs.slice(0, 2).join(' | ')}`);
    await c.close();
  }
  // a phone account made here, connected as the server would (v: 2)
  const kp = await user(null); await put(`families/${fam}/devices/${kp.uid}`, { kid: 'k1', at: Date.now(), ua: 'Test phone', by: 'test', v: 2 });
  ok(await read(kp, `families/${fam}/fam/league`) === 200 && await write(kp, `families/${fam}/fam/league`, LEAGUE) === 403, 'a kid phone (rules): reads fam/league, cannot write it');
  const kold = await user(null); await put(`families/${fam}/devices/${kold.uid}`, { kid: 'k1', at: Date.now() });
  ok(await read(kold, `families/${fam}/fam/league`) === 403, 'a phone of the old kid link (no v: 2) reads nothing');

  console.log('3. the adults: admin writes, helper only reads, tutor neither');
  const A = await user('lgadmin@t.local'), H = await user('lghelper@t.local'), T = await user('lgtutor@t.local'), X = await user('lgstranger@t.local');
  await put(`families/${fam}/members/${A.uid}`, { role: 'admin', name: 'אבא', kids: [], at: 1 });
  await put(`families/${fam}/members/${H.uid}`, { role: 'helper', name: 'סבתא', kids: [], at: 1 });
  await put(`families/${fam}/members/${T.uid}`, { role: 'tutor', name: 'מורה', kids: ['k1'], at: 1 });
  ok(await write(A, `families/${fam}/fam/league`, { ...LEAGUE, prize: 'מאבא' }) === 200, 'an invited admin writes fam/league');
  ok(await read(H, `families/${fam}/fam/league`) === 200 && await write(H, `families/${fam}/fam/league`, LEAGUE) === 403, 'a helper reads fam/league but cannot write it');
  ok(await read(T, `families/${fam}/fam/league`) === 403 && await write(T, `families/${fam}/fam/league`, LEAGUE) === 403, 'a tutor neither reads nor writes fam/league');
  ok(await read(X, `families/${fam}/fam/league`) === 403 && await write(X, `families/${fam}/fam/league`, LEAGUE) === 403, 'a stranger neither reads nor writes it');
  // the parent's app follows the admin's change
  ok(await P.waitForFunction(() => LG.prize === 'מאבא', null, { timeout: 20000 }).then(() => true).catch(() => false), 'the owner\'s app follows the admin\'s change');

  console.log('4. the return challenge: the kid beats the parent\'s score, the parent plays it back – the kid\'s phone writes nothing');
  { const uid = await P.evaluate(() => window.SFF_UID || ''), at = Date.now() - 3600e3;
    await P.evaluate(([at, uid]) => lgWrite({ chal: { k1: { setId: 's1', ch: 0, right: 5, n: 10, by: 'אמא', at, exp: at + 7 * 864e5, ...(uid ? { uid } : {}) } } }), [at, uid]);
    const c = await b.newContext({ viewport: { width: 390, height: 844 } }), K = await c.newPage(); const errs = []; K.on('pageerror', e => errs.push(e.message));
    await K.addInitScript(() => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; localStorage.setItem('sff_lang', 'he'); window.SFF_LEAGUE_SUM = false; });
    await openKid(K, 'http://localhost:8765/', fam, 'k1', 40000);
    await K.waitForFunction(() => LG.chal && LG.chal.k1, null, { timeout: 30000 });
    // a new challenge: the tab's dot – until the league is opened; seen only on this phone, nothing written to the cloud
    const dot = () => K.evaluate(() => [!document.getElementById('knLeague').classList.contains('hidden'), !document.getElementById('knDot').classList.contains('hidden'), localStorage.getItem('sff_lg_dot_k1')]);
    const cloud = async () => JSON.stringify([await ownerGet(`families/${fam}/fam/league`), await ownerGet(`families/${fam}/progress/k1`), await ownerGet(`families/${fam}/fam/kids`)]);
    await K.waitForFunction(() => !document.getElementById('knDot').classList.contains('hidden'), null, { timeout: 15000 }).catch(() => {});
    const d1 = await dot(), c1 = await cloud(); await K.click('#knLeague'); await sleep(2500); const d2 = await dot(), c2 = await cloud();
    ok(d1[0] && d1[1] && !d1[2] && !d2[1] && !!d2[2], 'a new challenge: the dot on the tab, gone once the league is opened – ' + JSON.stringify([d1, d2]));
    ok(c1 === c2, 'the dot and the visit write nothing to the cloud');
    // the kid's game (as the kid's phone writes it: its own progress) – 9/10 on station 1, after the challenge
    await put(`families/${fam}/progress/k1`, { history: [{ at: Date.now() - 60000, kidId: 'k1', setId: 's1', ch: 0, right: 9, n: 10, mode: 'choice' }], profile: { nick: null, avatar: null } });
    const card = await K.waitForFunction(() => { const e = document.querySelector('#vLeague .lgchal'); return e && /ניצחת את אמא/.test(e.textContent) && e.textContent; }, null, { timeout: 30000 }).then(h => h.jsonValue()).catch(() => '');
    ok(!!card, 'the kid\'s card: "ניצחת את אמא!" + "לאתגר את אמא בחזרה" – ' + String(card).replace(/\s+/g, ' ').slice(0, 120));
    const before = JSON.stringify(await ownerGet(`families/${fam}/fam/league`));
    await K.evaluate(() => document.getElementById('lgChBack').click()); await sleep(2500);
    ok(JSON.stringify(await ownerGet(`families/${fam}/fam/league`)) === before, 'the kid\'s "challenge back" writes nothing');
    await P.evaluate(() => go('kids'));
    const row = await P.waitForFunction(() => { const e = document.getElementById('lgBack_k1'); return e && e.textContent; }, null, { timeout: 30000 }).then(h => h.jsonValue()).catch(() => '');
    ok(/עדי מאתגרת אותך: 9\/10 בתחנה 1/.test(row), 'the parent\'s kids screen: ' + String(row).replace(/\s+/g, ' ').slice(0, 120));
    const dbg = await P.evaluate(() => { const b = lgBackFor(kidById('k1')); const info = { b: b ? { c: b.c && { setId: b.c.setId, ch: b.c.ch }, r: b.r } : null, set: b && !!getSet(b.c.setId) }; chalBackPlay('k1'); info.g = !!G && !!G.chal && JSON.stringify(G.chal); info.qs = G && G.qs && G.qs.length; if (G && G.chal) { G.res = G.qs.map(q => ({ q, ok: true })); endGame(); info.lc = JSON.stringify(LG.chal.k1); chalDone(); } return info; });
    let back = null; for (let t = 0; t < 20 && !back; t++) { await sleep(600); const d = await ownerGet(`families/${fam}/fam/league`); const k1 = d.fields && d.fields.chal && d.fields.chal.mapValue.fields.k1; back = k1 && k1.mapValue.fields.back; }
    ok(!!back, 'the parent\'s return round is saved in fam/league (chal.k1.back)' + (back ? '' : ' ' + JSON.stringify(dbg)));
    const k1h = await ownerGet(`families/${fam}/progress/k1`); const hn = ((k1h.fields.history || {}).arrayValue || {}).values || [];
    ok(hn.length === 1, 'the parent\'s round is in no kid\'s progress (' + hn.length + ' game)');
    const won = await K.waitForFunction(() => { const e = document.querySelector('#vLeague .lgchal'); return e && /הפעם הניצחון של אמא/.test(e.textContent); }, null, { timeout: 30000 }).then(() => true).catch(() => false);
    ok(won, 'the kid sees "הפעם הניצחון של אמא – אפשר לנסות שוב"');
    ok(!errs.length, 'kid: no page errors ' + errs.slice(0, 2).join(' | ')); await c.close(); }
  console.log('5. the challenge box: cancel – only an admin; the kid\'s phones stop showing it');
  { const uid = await P.evaluate(() => window.SFF_UID || ''), at = Date.now() - 600e3, C = (setId, by, u) => ({ setId, ch: 0, right: 6, n: 10, by, at, exp: at + 7 * 864e5, ...(u ? { uid: u } : {}) });
    await P.evaluate(([a, b]) => lgWrite({ chal: { k1: a, k2: b } }), [C('s1', 'אמא', uid), C('s2', 'אבא', 'someone-else')]);
    let w = null; for (let t = 0; t < 20 && !w; t++) { await sleep(600); const d = await ownerGet(`families/${fam}/fam/league`); const f = d.fields && d.fields.chal && d.fields.chal.mapValue.fields; w = f && f.k1 && f.k2 && !f.k1.mapValue.fields.back; }
    ok(!!w, 'two challenges in fam/league (k1 mine, k2 another adult\'s)');
    // the kid's phones: the SDK and kid-rest.js – both show k1's card
    const phones = [];
    for (const mode of ['sdk', 'lockdown']) {
      const c = await b.newContext({ viewport: { width: 390, height: 844 }, ...(mode === 'lockdown' ? { serviceWorkers: 'block' } : {}) }), K = await c.newPage(); const errs = []; K.on('pageerror', e => errs.push(e.message));
      await K.addInitScript(() => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; localStorage.setItem('sff_lang', 'he'); window.SFF_LEAGUE_SUM = false; });
      if (mode === 'lockdown') await K.route('http://localhost:8765/**', async r => { if (r.request().resourceType() !== 'document') return r.continue(); const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('<script type="module">', '<script type="text/x-blocked">') }); });
      await openKid(K, 'http://localhost:8765/', fam, 'k1', 40000);
      const card = await K.waitForFunction(() => { if (document.getElementById('vLeague').classList.contains('hidden')) { const t = document.getElementById('knLeague'); if (t && !t.classList.contains('hidden')) t.click(); }
        const e = document.querySelector('#vLeague .lgchal'); return e && /אמא/.test(e.textContent) && !/הפעם הניצחון/.test(e.textContent); }, null, { timeout: mode === 'lockdown' ? 60000 : 30000 }).then(() => true).catch(() => false);
      ok(card, `${mode}: the kid's phone shows the challenge card`);
      ok(await K.evaluate(() => !document.getElementById('lgChBox') && !lgSettingsHtml() && (lgChalCancel('k1'), true)), `${mode}: no challenge box on a kid's phone (its cancel does nothing)`);
      phones.push({ mode, c, K, errs }); }
    // the rules: a helper / a tutor cannot cancel (a write of fam/league), an admin can (checked last – it cancels k2)
    const L2 = { ...LEAGUE, chal: { k2: C('s2', 'אבא', 'someone-else') } };
    ok(await write(H, `families/${fam}/fam/league`, L2) === 403 && await write(T, `families/${fam}/fam/league`, L2) === 403 && await write(kp, `families/${fam}/fam/league`, L2) === 403, 'a helper, a tutor and a kid phone cannot cancel (fam/league refused)');
    // the app: a helper / a tutor sees no box
    ok(await P.evaluate(() => { const r = window.SFF_ROLE, out = []; for (const x of ['helper', 'tutor']) { window.SFF_ROLE = x; out.push(!!lgSettingsHtml()); } window.SFF_ROLE = r; return out.every(x => !x); }), 'the app: no challenge box for a helper or a tutor');
    // the owner cancels k1 in the app: the row, the sheet, askSure
    await P.evaluate(async () => { const T = ms => new Promise(r => setTimeout(r, ms)); go('family'); await T(500); });
    const rows = await P.waitForFunction(() => { const r = [...document.querySelectorAll('#lgChBox .lgcrow')].map(x => x.id + ':' + x.dataset.st); return r.length === 2 && r.join(); }, null, { timeout: 15000 }).then(h => h.jsonValue()).catch(() => '');
    ok(rows === 'lgCh_k1:turn,lgCh_k2:on', `the owner's family screen: a row per kid – k1 "תורך" (her 9/10 of §4 beats my 6/10), k2 another adult's "● פעיל" (${rows})`);
    await P.evaluate(async () => { const T = ms => new Promise(r => setTimeout(r, ms)); document.getElementById('lgCh_k1').click(); await T(300); document.getElementById('lgKDel').click(); await T(200); document.getElementById('sureYes').click(); await T(300); });
    let gone = false; for (let t = 0; t < 20 && !gone; t++) { await sleep(600); const d = await ownerGet(`families/${fam}/fam/league`); const f = (d.fields && d.fields.chal && d.fields.chal.mapValue.fields) || {}; gone = !f.k1 && !!f.k2; }
    ok(gone, 'the owner cancels k1 in the app → fam/league without k1 (k2 kept)');
    ok(await P.evaluate(() => document.getElementById('lgCh_k1')?.dataset.st === 'none'), '…the row shows "אין אתגר"');
    for (const { mode, K, errs, c } of phones) {
      const off = await K.waitForFunction(() => !document.querySelector('#vLeague .lgchal') && !(LG.chal && LG.chal.k1), null, { timeout: mode === 'lockdown' ? 70000 : 30000 }).then(() => true).catch(() => false);   // kid-rest.js polls every 45 s
      ok(off, `${mode}: the kid's phone stops showing the cancelled challenge`);
      ok(!errs.length, `${mode}: no page errors ${errs.slice(0, 2).join(' | ')}`); await c.close(); }
    // an invited admin cancels another adult's challenge (k2) – the owner's app follows
    ok(await write(A, `families/${fam}/fam/league`, { ...LEAGUE, chal: {} }) === 200, 'an invited admin may cancel (fam/league written)');
    ok(await P.waitForFunction(() => document.getElementById('lgCh_k2')?.dataset.st === 'none', null, { timeout: 20000 }).then(() => true).catch(() => false), '…the owner\'s box follows by itself: k2 "אין אתגר"'); }
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
