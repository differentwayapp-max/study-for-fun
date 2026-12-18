// A short link for sharing a practice set built with AI / by the parent (shareSet / getShare, 18.12) – emulators with functions.
// 1. a full adult shares a set with no catalog source → the message has a short /?add=s-<id> link (not the SFF1: code); again → the same link
// 2. the server's copy has no kid / family data (the whole JSON scanned); `by` / `fam` never reach a phone
// 3. a second, new parent opens the link → signs in → "להוסיף" → the set is theirs (questions, chapters, scope, explanations)
// 4. a non-member cannot make one (and a helper's role is refused); a kid's phone cannot read the server's copy (rules)
// 5. an expired link → the calm message; 6. the nightly cleaning deletes expired shares; 7. the old SFF1: code still imports;
// 8. offline → the code as the fallback
// Usage: firebase emulators:exec --only functions,firestore,auth … "node tools/tests/e2e_share.js"   (OUT=<dir> for screenshots)
const { chromium } = require('playwright');
const PROJ = 'study-for-fun-7b03c', FS = 'http://127.0.0.1:8080', DOCS = `${FS}/v1/projects/${PROJ}/databases/(default)/documents`, APP = 'http://localhost:8765/';
const FN = `http://127.0.0.1:5001/${PROJ}/europe-west1`, OUT = process.env.OUT || '';
const enc = x => x === null || x === undefined ? { nullValue: null } : typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x }
  : typeof x === 'number' ? (Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x }) : Array.isArray(x) ? { arrayValue: { values: x.map(enc) } } : { mapValue: { fields: encF(x) } };
const encF = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v)]));
const dec = v => !v ? undefined : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue
  : 'nullValue' in v ? null : 'arrayValue' in v ? (v.arrayValue.values || []).map(dec) : 'mapValue' in v ? decF(v.mapValue.fields || {}) : undefined;
const decF = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, dec(v)]));
const put = (path, obj) => fetch(`${DOCS}/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: encF(obj) }) }).then(r => { if (!r.ok) throw new Error(path + ' ' + r.status); });
const get = async path => { const r = await fetch(`${DOCS}/${path}`, { headers: { Authorization: 'Bearer owner' } }); if (r.status === 404) return null; const j = await r.json(); return j.fields ? decF(j.fields) : null; };
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };

(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const errs = [];
  const open = async (sub, lang = 'he', w = 390) => { const c = await b.newContext({ viewport: { width: w, height: 760 } }), p = await c.newPage();
    p.on('pageerror', e => errs.push(sub + ': ' + e.message));
    await p.addInitScript(([g, l]) => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; if (g) window.SFF_TEST_GOOGLE = g; localStorage.setItem('sff_lang', l); },
      [sub ? { sub, email: sub + '@t.local', email_verified: true, name: sub } : null, lang]);
    return { c, p }; };
  const boot = async (p, url = APP) => { await p.goto(url, { waitUntil: 'load' }); await p.waitForTimeout(2500); if (await p.$('#fbGo')) await p.click('#fbGo');
    await p.waitForFunction(() => window.SFF_ROLE, null, { timeout: 30000 }).catch(async e => { console.log('boot failed', errs, (await p.evaluate(() => document.body.innerText)).slice(0, 300)); throw e; }); await p.waitForFunction(() => window.__setsFresh, null, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(1500); };
  const shot = async (p, n) => { if (OUT) await p.screenshot({ path: `${OUT}/${n}.png` }); };

  console.log('1. sharing a set built with AI → a short link');
  const A = await open('sharepar'); await boot(A.p);
  const famA = await A.p.evaluate(() => window.SFF_UID);
  const setId = await A.p.evaluate(async () => { kids.push({ id: 'k1', name: 'נועה', grade: 6, color: '#FF5C8A' }); saveKids();
    const r = applyImport(await loadShare('math7-nov26'), kidById('k1')), s = r.set;   // made like an AI build: no catalog source, the material's scope
    s.src = ''; s.shared = false; s.sname = 'שברים ואחוזים'; s.scope = [{ topic: s.topics[0], what: 'תרגילי חיבור של שברים עם מכנה עד 12', ex: ['1/3 + 1/4'] }];
    s.examDate = '2026-12-30'; store.save(); pushSets && pushSets(); return s.id; });
  await A.p.evaluate(id => openPracticeShare(getSet(id)), setId); await A.p.waitForFunction(() => !document.getElementById('shDlg').classList.contains('hidden'), null, { timeout: 15000 });
  const s1 = await A.p.evaluate(() => ({ url: document.getElementById('shUrl').value, msg: document.getElementById('shDlg').dataset.msg, wa: document.getElementById('shWa').href }));
  const m = /\/\?add=s-([a-f0-9]{20})$/.exec(s1.url); const id = m && m[1];
  ok(!!id, `the link is short: ${s1.url}`);
  ok(!/SFF1/.test(s1.msg) && s1.msg.trim().endsWith(s1.url) && s1.msg.length < 400, 'the message ends with the link, no code in it');
  ok(await A.p.evaluate(m => { const x = shareSplit(m); return !!x.url && !/https?:/.test(x.text); }, s1.msg), 'shareSplit sends the text and the link apart');
  await shot(A.p, 'share_dlg_he_390');
  await A.p.evaluate(() => document.getElementById('shDlg').classList.add('hidden'));
  await A.p.evaluate(id => openPracticeShare(getSet(id)), setId); await A.p.waitForTimeout(2500);
  ok(await A.p.evaluate(() => document.getElementById('shUrl').value) === s1.url, 'the same set shared again, unchanged → the same link');
  await A.p.evaluate(() => document.getElementById('shDlg').classList.add('hidden'));

  console.log('2. the server copy keeps no kid or family data');
  const doc = await get(`shares/${id}`);
  ok(!!doc && doc.by && doc.fam === famA && doc.exp > Date.now() + 29 * 864e5 && doc.exp < Date.now() + 31 * 864e5, 'shares/{id}: by, fam, 30 days');
  const P = JSON.parse(doc.p), raw = doc.p;
  ok(!/נועה|"k1"|kidId|"history"|"mem"|"by"|"fam"|"binAt"|"coverage"|"suggestions"|"name":"[^"]/.test(raw) && !raw.includes(famA) && !raw.includes('sharepar'), 'no kid id / name, history, mem, family id, adult in the JSON');
  ok(P.questions.length > 20 && Array.isArray(P.chapters) && P.sname === 'שברים ואחוזים' && Array.isArray(P.scope) && P.scope.length === 1 && P.explain && P.examDate === '', 'questions, chapters, name, explanations and scope – no test date');
  const anyKey = new Set(); P.questions.forEach(q => Object.keys(q).forEach(k => anyKey.add(k)));
  ok([...anyKey].every(k => ['topic', 'question', 'options', 'answer', 'explanation', 'emoji', 'scene', 'ch', 'lvl', 'en'].includes(k)), 'only question fields: ' + [...anyKey].join(','));

  console.log('3. a new parent opens the link, signs in and adds it');
  const B = await open('friendpar'); await boot(B.p, APP + '?add=s-' + id);
  await B.p.waitForFunction(() => !document.getElementById('addDlg').classList.contains('hidden'), null, { timeout: 20000 });
  const ad = await B.p.evaluate(() => ({ t: document.getElementById('adTitle').innerText, info: document.getElementById('adInfo').innerText }));
  ok(/מתמטיקה/.test(ad.t) && /❓ \d+/.test(ad.info), `the add window: ${ad.t} · ${ad.info.replace(/\s+/g, ' ')}`);
  await shot(B.p, 'share_add_he_390');
  await B.p.fill('#adName', 'איתי'); await B.p.evaluate(() => addConfirm()); await B.p.waitForTimeout(800);
  const got = await B.p.evaluate(() => { const s = sets.find(x => !x.demo && x.subject === 'מתמטיקה'); return s ? { n: s.questions.length, ch: (s.chapters || []).length, sname: s.sname, scope: (s.scope || []).length, exp: !!s.explain, kid: kidById(s.kidId)?.name } : null; });
  ok(got && got.n === P.questions.filter(q => q.lvl !== 2).length && got.ch === P.chapters.length && got.sname === 'שברים ואחוזים' && got.scope === 1 && got.exp && got.kid === 'איתי', 'the set is the second family\'s: ' + JSON.stringify(got));

  console.log('4. who may make one / read one');
  const famB = await B.p.evaluate(() => window.SFF_UID);
  const deny = await B.p.evaluate(async ([fa, sid]) => { const f = window.__sffFamily, was = f.famId; f.famId = fa;
    try { await window.__sffShare.make(sid, setPayload(sets.find(x => !x.demo))); return 'allowed'; } catch (e) { return e.code || 'err'; } finally { f.famId = was; } }, [famA, setId]);
  ok(deny !== 'allowed', `a parent of another family cannot share from family A (${deny})`);
  const rules = await fetch(`${DOCS}/shares/${id}`, { headers: { Authorization: 'Bearer ' + 'x' } }).then(r => r.status);
  const rulesRead = await B.p.evaluate(async id => { try { const { fdb, F } = window.__sffFS; await F.getDocFromServer(F.doc(fdb, `shares/${id}`)); return 'read'; } catch (e) { return String(e.code || e.message); } }, id);
  ok(/permission/.test(rulesRead), `the rules: a phone cannot read shares/{id} itself (${rulesRead}, REST ${rules})`);
  const leaked = await B.p.evaluate(async id => JSON.stringify(await window.__sffShare.get(id)), id);
  ok(!leaked.includes(famA) && !/"by"|"fam"|"key"/.test(leaked), 'getShare gives back only the payload');
  ok(famB !== famA, 'two families');

  console.log('5. an expired link → the calm message');
  await put('shares/0123456789abcdef0123', { p: doc.p, key: 'x', by: 'u', fam: famA, at: Date.now() - 40 * 864e5, exp: Date.now() - 864e5 });
  for (const [lang, w] of [['he', 390], ['he', 320], ['en', 390], ['en', 320]]) {
    const C = await open('late' + lang + w, lang, w); await boot(C.p, APP + '?add=s-0123456789abcdef0123'); await C.p.waitForTimeout(800);
    const t = await C.p.evaluate(() => document.body.innerText);
    ok(lang === 'he' ? /הקישור כבר לא בתוקף/.test(t) && /בקשו ממי ששלח אותו קישור חדש/.test(t) : /This link has expired/.test(t) && /Ask whoever sent it for a new link/.test(t), `${lang} ${w}: the message`);
    ok(await C.p.evaluate(() => document.getElementById('addDlg').classList.contains('hidden')), `${lang} ${w}: no add window`);
    await shot(C.p, `share_gone_${lang}_${w}`); await C.c.close();
  }

  console.log('6. the nightly cleaning');
  const r = await (await fetch(`${FN}/testClean`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { only: ['shares'] } }) })).json();
  ok(r.result && r.result.shares >= 1, 'testClean: ' + JSON.stringify(r.result));
  ok(!(await get('shares/0123456789abcdef0123')) && !!(await get(`shares/${id}`)), 'the expired share is gone, the live one stays');

  console.log('7. the old code still imports');
  const old = await B.p.evaluate(async sid => { const s = sets.find(x => !x.demo); const code = codeOf(setPayload(s)); W.kidId = s.kidId; document.getElementById('importCode').value = code;
    const n0 = sets.length; await importSet(); return { n: sets.length - n0, msg: document.getElementById('importMsg').textContent }; });
  ok(old.n === 1 && /נוסף/.test(old.msg), 'SFF1: → importSet: ' + old.msg);

  console.log('8. offline → the code as the fallback; the share dialog in English');
  await A.c.setOffline(true);
  await A.p.evaluate(id => openPracticeShare(getSet(id)), setId); await A.p.waitForTimeout(800);
  const off = await A.p.evaluate(() => ({ url: document.getElementById('shUrl').value, msg: document.getElementById('shDlg').dataset.msg }));
  ok(/^SFF1:/.test(off.url) && /קוד התרגול: SFF1:/.test(off.msg), 'offline: the code');
  await A.c.setOffline(false); await A.p.evaluate(() => document.getElementById('shDlg').classList.add('hidden'));
  for (const w of [390, 320]) {
    const E = await open('sharepar', 'en', w); await boot(E.p);
    await E.p.evaluate(id => openPracticeShare(getSet(id)), setId); await E.p.waitForFunction(() => !document.getElementById('shDlg').classList.contains('hidden'), null, { timeout: 15000 });
    const e = await E.p.evaluate(() => ({ msg: document.getElementById('shDlg').dataset.msg, wide: document.documentElement.scrollWidth <= innerWidth + 1 }));
    ok(/^Hi /.test(e.msg) && /\?add=s-[a-f0-9]{20}$/.test(e.msg.trim()) && e.wide, `en ${w}: the message and the link`);
    await shot(E.p, `share_dlg_en_${w}`);
    await E.c.close();
  }
  { const H = await open('sharepar', 'he', 320); await boot(H.p); await H.p.evaluate(id => openPracticeShare(getSet(id)), setId);
    await H.p.waitForFunction(() => !document.getElementById('shDlg').classList.contains('hidden'), null, { timeout: 15000 }); await shot(H.p, 'share_dlg_he_320');
    ok(await H.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'he 320: no side scroll'); await H.c.close(); }

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
})().catch(e => { console.error(e); process.exitCode = 1; process.exit(1); });
