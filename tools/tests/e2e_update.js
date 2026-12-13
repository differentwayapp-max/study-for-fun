// Updating an existing practice set ON THE SERVER (functions, firestore, auth; the emulator's fake AI – never the real one):
// one edit with every change (new topics + the pages' scan + more questions for chapters + a chapter removed + the test date) =
// ONE build of kind 'update' on the same machinery as a new set (runBuild / Cloud Tasks / the build's log).
// 1. the whole update: a failed step tried again by itself, new chapters at the end, the removed chapter's questions (test level
//    too), history and memory follow; not one of the month's builds; the month's cost kept apart (meta/ai_spend.upd)
// 2. a large update (12 topics + 10 chapters strengthened) with no phone at all: hands over task after task, nothing asked twice;
//    a question the parent deleted meanwhile does not come back
// 3. a stopped update goes on with "▶ להמשיך" (resumeBuild); 4. the 3rd update of a set in a month is refused (update_limit)
// 5. a cancelled / failed update: the set exactly as it was, not counted; 6. who may: never a helper, a kid's phone, a stranger,
//    a focused set, one in the bin, a group's set, the demo; 7. the family's monthly cap in the middle: what was finished goes in,
//    res lists the rest by name, nothing half-written; reached before / at the start: nothing changes, everything "left";
//    8. kept for later (setPend), continued in another month: only what was missing, not counted, the request deleted;
//    9. "ביטול" deletes it with its scan; 10. after 60 days / with the set (deleted, the bin's purge) it goes;
//    11. a phone's old copy cannot write over the update (rules); 12. the admins' AI usage tells updates apart (only with
//    SFF_ADMIN_EMAIL = an address of ADMIN_EMAILS in functions/.env; e2e_ai_usage covers that screen).
// firebase emulators:exec --only functions,firestore,auth --project study-for-fun-7b03c "node tools/tests/e2e_update.js"
const core = require('../../public/build-core.js');
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const PROJ = 'study-for-fun-7b03c', AU = 'http://127.0.0.1:9099', DOCS = `http://127.0.0.1:8080/v1/projects/${PROJ}/databases/(default)/documents`, FN = `http://127.0.0.1:5001/${PROJ}/europe-west1`;
const OWNER = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const enc = x => x === null || x === undefined ? { nullValue: null } : typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x }
  : typeof x === 'number' ? (Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x })
  : Array.isArray(x) ? { arrayValue: { values: x.map(enc) } } : { mapValue: { fields: Object.fromEntries(Object.entries(x).map(([k, v]) => [k, enc(v)])) } };
const val = v => v == null ? null : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'stringValue' in v ? v.stringValue : 'nullValue' in v ? null
  : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(val) : 'booleanValue' in v ? v.booleanValue : null;
const put = (path, obj, H = OWNER) => fetch(`${DOCS}/${path}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: enc(obj).mapValue.fields }) });
const patch = (path, obj) => fetch(`${DOCS}/${path}?${Object.keys(obj).map(k => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&')}`, { method: 'PATCH', headers: OWNER, body: JSON.stringify({ fields: enc(obj).mapValue.fields }) });
const get = async path => { const d = await (await fetch(`${DOCS}/${path}`, { headers: OWNER })).json(); return d.fields ? Object.fromEntries(Object.entries(d.fields).map(([k, x]) => [k, val(x)])) : null; };
const list = async path => ((await (await fetch(`${DOCS}/${path}?pageSize=300`, { headers: OWNER })).json()).documents || []).map(d => ({ id: d.name.split('/').pop(), ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, x]) => [k, val(x)])) }));
const del = path => fetch(`${DOCS}/${path}`, { method: 'DELETE', headers: OWNER });
const user = async email => { let r = await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'pw123456', returnSecureToken: true }) }).then(r => r.json());
  await fetch(`${AU}/identitytoolkit.googleapis.com/v1/projects/${PROJ}/accounts:update`, { method: 'POST', headers: OWNER, body: JSON.stringify({ localId: r.localId, emailVerified: true }) });
  r = await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'pw123456', returnSecureToken: true }) }).then(r => r.json());
  return { uid: r.localId, H: { Authorization: 'Bearer ' + r.idToken, 'Content-Type': 'application/json' } }; };
const anon = async () => { const r = await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) }).then(r => r.json());
  return { uid: r.localId, H: { Authorization: 'Bearer ' + r.idToken, 'Content-Type': 'application/json' } }; };
const call = (u, name, data) => fetch(`${FN}/${name}`, { method: 'POST', headers: u ? u.H : { 'Content-Type': 'application/json' }, body: JSON.stringify({ data }) })
  .then(async r => { const j = await r.json().catch(() => ({})); return r.ok ? j.result : { err: (j.error && j.error.details && j.error.details.reason) || (j.error && j.error.status) || r.status, ...(j.error && j.error.details || {}) }; });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const il = o => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', ...o }).format(new Date());
const MONTH = il({}).slice(0, 7), NEXT = (([y, m]) => m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`)(MONTH.split('-').map(Number));

// a set as the app keeps it: chapters, questions with ch, a test-level question (qs2), a kid
const Q = (topic, ch, k) => ({ topic, question: `${topic} · קיים ${k}`, options: [`נכון ק${k}`, `לא ק${k}א`, `לא ק${k}ב`, `לא ק${k}ג`], answer: 0, explanation: 'כי', emoji: '🍎', scene: [{ e: '🍎', x: 50, y: 50, s: 30 }], ch });
function mkSet(id, topics, per = 4, extra = {}) {
  const questions = topics.flatMap((t, ch) => Array.from({ length: per }, (_, k) => Q(t, ch, ch * 100 + k)));
  return { id, kidId: 'k1', name: 'נועה', sname: 'חשבון לבדיקה', grade: 3, subject: 'מתמטיקה', topics, chapters: topics.map(t => ({ title: t, topics: [t], count: per })),
    questions, qs2: [{ ...Q(topics[Math.min(1, topics.length - 1)], Math.min(1, topics.length - 1), 999), lvl: 2 }], perRound: 10, examDate: '', dailyGoal: 2, created: Date.now() - 864e5,
    qa: { checked: questions.length, passed: questions.length, fixed: 0, dropped: 0, log: [] }, coverage: {}, ...extra };
}
const waitB = async (fam, id, ms = 240000) => { let b = {}; for (let t = 0; t < ms / 1000 && !(b && b.status && b.status !== 'running'); t++) { await sleep(1000); b = await get(`families/${fam}/builds/${id}`) || {}; } return b; };

(async () => {
  const P = await user('upd-owner@t.local'), fam = P.uid;
  await put(`families/${fam}`, { name: 'הורה', createdAt: Date.now() });
  await put(`families/${fam}/fam/kids`, { list: [{ id: 'k1', name: 'נועה', grade: 3, color: '#2F6BFF' }] });
  const set1 = mkSet('s1', ['חיבור', 'חיסור', 'כפל']);
  await put(`families/${fam}/sets/s1`, { set: set1 });
  const kOf = q => core.tkey(q.question);
  const t0 = Date.now() - 36e5;
  await put(`families/${fam}/progress/k1`, { history: [0, 1, 2].map(ch => ({ at: t0 + ch, kidId: 'k1', setId: 's1', ch, right: 4, n: 4, mode: 'choice', qr: ['0.1'], topics: {} })).concat([{ at: t0 + 9, kidId: 'k1', setId: 'other', ch: 1, right: 1, n: 1, mode: 'choice', qr: [], topics: {} }]),
    mem: { r: 0, s: { s1: { [kOf(set1.questions[0])]: '2.100', [kOf(set1.questions[4])]: '3.100', [kOf(set1.qs2[0])]: '1.100' } } } });

  console.log('1. one update: 3 topics + the pages\' scan + 2 chapters strengthened (+6 / +12) + a chapter removed + the date – one build');
  const scan = { detected_topics: ['שברים', 'זמן'], styles: 'תרגילים קצרים', difficulty: 'רגיל', scope: [{ topic: 'שברים', what: 'שברים פשוטים עד 10', not_in: 'אין עשרוניים', examples: ['1/2 + 1/4'] }], files: 2 };
  const u1 = await call(P, 'submitUpdate', { famId: fam, setId: 's1', fake: true, test: { failAt: 'review' },
    input: { topics: ['גאומטריה', 'שברים', 'זמן'], scan, more: [{ ch: 0, n: 6 }, { ch: 2, n: 12 }], del: [1], examDate: '2027-01-10' } });
  ok(u1 && u1.buildId && !u1.err, 'sent: ' + JSON.stringify(u1));
  const b1 = await waitB(fam, u1.buildId);
  const s1 = (await get(`families/${fam}/sets/s1`)).set;
  ok(b1.status === 'done' && b1.testFailed && b1.upd && b1.upd.setId === 's1', 'the build is done – the failed step was tried again by itself: ' + JSON.stringify({ s: b1.status, f: b1.testFailed, err: b1.err }));
  ok(b1.steps && b1.steps.gen && b1.steps.gen.calls === 5, `one gen call per unit – nothing asked twice (${b1.steps && b1.steps.gen && b1.steps.gen.calls} for 3 topics + 2 chapters)`);
  ok(!b1.steps.scan, 'the pages were read on the phone: no scan call here');
  ok(JSON.stringify(s1.chapters.map(c => c.title)) === JSON.stringify(['חיבור', 'כפל', 'גאומטריה', 'שברים', 'זמן']), 'chapters: the removed one gone, the new ones at the end: ' + s1.chapters.map(c => c.title).join(' | '));
  const per = s1.chapters.map((_, i) => s1.questions.filter(q => q.ch === i).length);
  ok(per[0] === 10 && per[1] === 16 && per[2] === 10 && per[3] === 10 && per[4] === 10, 'questions per chapter: +6, +12, a new chapter = the set\'s perRound (10): ' + per.join(','));
  ok(s1.chapters.every((c, i) => c.count === per[i]), 'each chapter\'s count follows');
  ok(!s1.questions.some(q => q.topic === 'חיסור') && !(s1.qs2 || []).length && !s1.topics.includes('חיסור'), 'the removed chapter\'s questions, its test-level question and its topic are gone');
  ok(s1.examDate === '2027-01-10' && s1.edited === true && s1.updated > set1.created && s1.sname === set1.sname, 'the date changed; edited, updated; the set\'s name unchanged (' + s1.sname + ')');
  ok(Array.isArray(s1.scope) && s1.scope.some(x => x.topic === 'שברים'), 'the scan\'s scope is on the set');
  ok(s1.questions.filter(q => q.ch >= 2).every(q => /בחומר/.test(q.explanation)), 'the new questions were written inside the scope (every gen call got it)');
  ok(Array.isArray(s1.chDel) && s1.chDel.length === 1 && s1.chDel[0].ci === 1, 'the removal is recorded on the set (chDel) for the phones');
  const pr = await get(`families/${fam}/progress/k1`), h = pr.history.filter(x => x.setId === 's1').sort((a, c) => a.at - c.at);
  ok(h.map(x => x.ch).join(',') === '0,-1,1' && h.every(x => x.cn === s1.updated) && pr.history.find(x => x.setId === 'other').ch === 1, 'history: chapter 1 → -1, chapter 2 → 1, chapter 0 stays; another set untouched: ' + h.map(x => x.ch).join(','));
  const mem = pr.mem.s.s1;
  ok(mem[kOf(set1.questions[0])] === '2.100' && !(kOf(set1.questions[4]) in mem) && !(kOf(set1.qs2[0]) in mem), 'memory: the removed questions\' entries gone, the others kept');
  const res = b1.res;
  ok(res && res.added.map(x => x.topic).join(',') === 'גאומטריה,שברים,זמן' && res.moreDone.map(x => x.ch + ':' + x.n).join(',') === 'חיבור:6,כפל:12' && res.removed.join(',') === 'חיסור' && !res.reason && !res.left.topics.length && !res.left.more.length,
    'builds/{id}.res: ' + JSON.stringify(res));
  const us = await get(`families/${fam}/usage/${MONTH}`);
  ok(us && us.updates && us.updates.s1 === 1 && !us.builds, 'counted as an update of the set (1), never one of the month\'s builds: ' + JSON.stringify({ updates: us && us.updates, builds: us && us.builds }));
  ok(!(await list(`families/${fam}/builds/${u1.buildId}/log`)).length && !(await list(`families/${fam}/builds/${u1.buildId}/state`)).length, 'the form, the set\'s copy and the log are deleted at the end');
  const m1 = await get(`meta/ai_spend_${MONTH}`);
  ok(m1 && m1.upd && m1.upd.usd > 0 && m1.upd.calls === b1.calls && m1.upd.steps.gen, `the month keeps updates apart: $${m1 && m1.upd && m1.upd.usd.toFixed(3)}, ${m1 && m1.upd && m1.upd.calls} calls (the build: ${b1.calls})`);
  ok(b1.maxCalls > b1.calls && b1.maxCalls < 125 && b1.hours >= 3, `the call budget comes from the update's size: ${b1.calls} of ${b1.maxCalls}`);

  console.log('2. a large update (12 topics + 10 chapters strengthened), no phone at all: task after task, nothing asked twice');
  const T10 = Array.from({ length: 10 }, (_, i) => 'נושא ' + (i + 1));
  await put(`families/${fam}/sets/s2`, { set: mkSet('s2', T10, 3) });
  const N12 = Array.from({ length: 12 }, (_, i) => 'חדש ' + (i + 1));
  const u2 = await call(P, 'submitUpdate', { famId: fam, setId: 's2', fake: true, test: { yieldMs: 1 }, input: { topics: N12, more: T10.map((_, ch) => ({ ch, n: 6 })) } });
  ok(u2 && u2.buildId, 'sent');
  // the parent deletes a question on the phone while it runs: it must not come back
  { const cur = (await get(`families/${fam}/sets/s2`)).set; cur.questions = cur.questions.filter(q => q.question !== 'נושא 1 · קיים 0'); cur.chapters[0].count = 2; cur.updated = Date.now();
    await put(`families/${fam}/sets/s2`, { set: cur }); }
  const b2 = await waitB(fam, u2.buildId, 900000);
  const s2 = (await get(`families/${fam}/sets/s2`)).set;
  ok(b2.status === 'done', 'done: ' + b2.status + ' ' + (b2.err || ''));
  ok(b2.run > 10 && b2.steps.gen.calls === 22, `${b2.run} tasks one after another, 22 units written once each (${b2.steps.gen.calls})`);
  ok(s2.chapters.length === 22 && s2.chapters.slice(10).map(c => c.title).join(',') === N12.join(','), '22 chapters – the 12 new ones at the end');
  ok(s2.questions.length === 2 + 9 * 3 + 10 * 6 + 12 * 10, `every question in: ${s2.questions.length}`);
  ok(!s2.questions.some(q => q.question === 'נושא 1 · קיים 0'), 'the question deleted on the phone meanwhile did not come back');
  ok(b2.maxCalls > 125, `its call budget comes from its size, not a build's 125: ${b2.calls} of ${b2.maxCalls}`);

  console.log('3. a stopped update goes on with "▶ להמשיך" (resumeBuild)');
  const u3 = await call(P, 'submitUpdate', { famId: fam, setId: 's1', fake: true, test: { stopAt: 'solve' }, input: { topics: ['מדידות'] } });
  const b3a = await waitB(fam, u3.buildId);
  const us3 = await get(`families/${fam}/usage/${MONTH}`);
  ok(b3a.status === 'failed' && b3a.resumable && b3a.err === 'refusal' && us3.updates.s1 === 1, 'stopped and may go on; while stopped it is not counted: ' + JSON.stringify({ s: b3a.status, r: b3a.resumable, n: us3.updates.s1 }));
  ok((await get(`families/${fam}/sets/s1`)).set.chapters.length === 5, 'the set is as it was');
  const r3 = await call(P, 'resumeBuild', { famId: fam, buildId: u3.buildId });
  ok(r3 && r3.ok, 'resumeBuild: ' + JSON.stringify(r3));
  const b3 = await waitB(fam, u3.buildId);
  const s1b = (await get(`families/${fam}/sets/s1`)).set;
  ok(b3.status === 'done' && b3.steps.gen.calls === 1 && s1b.chapters.length === 6 && s1b.chapters[5].title === 'מדידות', 'it went on from its log and the new chapter is in: ' + JSON.stringify({ s: b3.status, gen: b3.steps.gen.calls }));
  ok((await get(`families/${fam}/usage/${MONTH}`)).updates.s1 === 2, 'counted again when it went on (2)');

  console.log('4. the 3rd update of a set in a month is refused on the server');
  const u4 = await call(P, 'submitUpdate', { famId: fam, setId: 's1', fake: true, input: { topics: ['עוד נושא'] } });
  const us4 = await get(`families/${fam}/usage/${MONTH}`);
  ok(u4.err === 'update_limit' && u4.max === 2, 'update_limit: ' + JSON.stringify(u4));
  ok(us4.updates.s1 === 2 && !us4.builds && (await list(`families/${fam}/builds`)).filter(x => x.upd && x.upd.setId === 's1').length === 2, 'nothing taken: no build, no count');

  console.log('5. a failed or cancelled update: the set exactly as it was, not counted');
  const set3 = mkSet('s3', ['א', 'ב']);
  await put(`families/${fam}/sets/s3`, { set: set3 });
  const before3 = JSON.stringify((await get(`families/${fam}/sets/s3`)).set);
  const u5 = await call(P, 'submitUpdate', { famId: fam, setId: 's3', fake: true, test: { stopAt: 'gen' }, input: { topics: ['ג'], del: [0], examDate: '2027-02-01' } });
  const b5 = await waitB(fam, u5.buildId);
  ok(b5.status === 'failed' && !((await get(`families/${fam}/usage/${MONTH}`)).updates || {}).s3, 'a failed update is not counted: ' + b5.status);
  // a step that fails (a network error) is tried again only after 30 s – the parent cancels meanwhile
  const u5b = await call(P, 'submitUpdate', { famId: fam, setId: 's3', fake: true, test: { failAt: 'solve' }, input: { topics: ['ג'] } });
  for (let k = 0; k < 60; k++) { await sleep(500); const x = await get(`families/${fam}/builds/${u5b.buildId}`); if (x && x.testFailed) break; }
  const e5b = await call(P, 'endBuild', { famId: fam, buildId: u5b.buildId, cancel: true });
  const b5b = await waitB(fam, u5b.buildId);
  await sleep(4000);
  ok(e5b && !e5b.err && b5b.status === 'cancelled', 'cancelled while running: ' + b5b.status);
  ok(JSON.stringify((await get(`families/${fam}/sets/s3`)).set) === before3, 'the set is exactly as it was (no removal, no date, nothing half-written)');
  ok(!((await get(`families/${fam}/usage/${MONTH}`)).updates || {}).s3, 'neither update is counted');

  console.log('6. who may update, and which sets');
  const helper = await user('upd-helper@t.local'), adminM = await user('upd-admin@t.local'), kid = await anon();
  await put(`families/${fam}/members/${helper.uid}`, { role: 'helper', name: 'עוזר' });
  await put(`families/${fam}/members/${adminM.uid}`, { role: 'admin', name: 'מנהל' });
  const tryU = (u, setId, input = { topics: ['x'] }) => call(u, 'submitUpdate', { famId: fam, setId, fake: true, input });
  ok((await tryU(helper, 's3')).err === 'not_admin', 'a helper of the family: refused');
  ok(/PERMISSION_DENIED|permission/i.test(String((await tryU(kid, 's3')).err)), 'a kid\'s phone (anonymous): refused');
  ok(/PERMISSION_DENIED|permission/i.test(String((await tryU(await user('upd-stranger@t.local'), 's3')).err)), 'a stranger: refused');
  await put(`families/${fam}/sets/rS`, { set: { ...mkSet('rS', ['א']), reinf: 's3', subject: '🎯 מתמטיקה' } });
  await put(`families/${fam}/sets/bS`, { set: { ...mkSet('bS', ['א']), binAt: Date.now() } });
  await put(`families/${fam}/sets/gS`, { set: { ...mkSet('gS', ['א']), grp: 1 } });
  await put(`families/${fam}/sets/aS`, { set: { ...mkSet('aS', ['א']), to: 'all', ass: { by: 'x', at: 1 } } });
  await put(`families/${fam}/sets/dS`, { set: { ...mkSet('dS', ['א']), demo: true } });
  ok((await tryU(P, 'rS')).err === 'focused', 'a focused set: refused');
  ok((await tryU(P, 'bS')).err === 'in_bin', 'a set in the bin: refused');
  ok((await tryU(P, 'gS')).err === 'group' && (await tryU(P, 'aS')).err === 'group', 'a group\'s set / an assignment: refused');
  ok((await tryU(P, 'dS')).err === 'demo', 'the demo: refused');
  ok((await tryU(P, 'nope')).err === 'set_gone', 'a set that is not there: refused');
  ok((await tryU(P, 's3', { del: [0] })).err === 'bad_input', 'a removal alone (no AI) is the phone\'s – not sent here');
  ok((await tryU(P, 's3', { topics: ['x'], more: [{ ch: 0, n: 7 }] })).err === 'bad_input', 'more questions: only +6 / +12 / +18');
  const T = await user('upd-teacher@t.local'), cid = (await call(T, 'createClass', { teach: 'class', name: 'א', grade: 3, subject: 'מתמטיקה' })).classId;
  await put(`families/${cid}/sets/cS`, { set: { ...mkSet('cS', ['א']), kidId: null } });
  ok(cid && !!(await call(T, 'submitUpdate', { famId: cid, setId: 'cS', fake: true, input: { topics: ['x'] } })).err, 'a teacher\'s group: refused');
  const ua = await call(adminM, 'submitUpdate', { famId: fam, setId: 's3', fake: true, test: { stopAt: 'gen' }, input: { topics: ['ג'] } });
  ok(ua && ua.buildId, 'an admin of the family may: ' + JSON.stringify(ua).slice(0, 80));
  await waitB(fam, ua.buildId);

  console.log('7. the family\'s monthly cap in the middle of an update');
  await put(`families/${fam}/sets/s4`, { set: mkSet('s4', ['א', 'ב']) });
  const capU = (test, topics = ['ראשון', 'שני', 'שלישי'], more = []) => call(P, 'submitUpdate', { famId: fam, setId: 's4', fake: true, test, input: { topics, more, scan: { ...scan, files: 1 } } });
  const u7 = await capU({ spendAt: { unit: 1, step: 'review' } }, ['ראשון', 'שני', 'שלישי'], [{ ch: 1, n: 6 }]);
  const b7 = await waitB(fam, u7.buildId);
  const s4 = (await get(`families/${fam}/sets/s4`)).set;
  ok(b7.status === 'done' && b7.res && b7.res.reason === 'cap', 'the update ended with what it finished (reason: cap): ' + b7.status + ' ' + (b7.err || ''));
  ok(b7.res && JSON.stringify(b7.res.added) === JSON.stringify([{ topic: 'ראשון', n: 10 }]) && JSON.stringify(b7.res.left.topics) === JSON.stringify(['שני', 'שלישי'])
    && b7.res.left.more.length === 1 && b7.res.left.more[0].ch === 'ב' && b7.res.left.more[0].n === 6, 'res: what went in and what did not, by name – ' + JSON.stringify(b7.res));
  ok(s4.chapters.map(c => c.title).join(',') === 'א,ב,ראשון' && !s4.questions.some(q => q.topic === 'שני') && s4.questions.filter(q => q.ch === 1).length === 4, 'the set: the finished chapter only – nothing of the unit the cap stopped in the middle');
  ok((await get(`families/${fam}/usage/${MONTH}`)).updates.s4 === 1, 'a partial update counts as an update');
  const pend = await get(`families/${fam}/setPend/s4`);
  ok(pend && pend.topics.join(',') === 'שני,שלישי' && pend.more.length === 1 && pend.more[0].ch === 1 && pend.more[0].n === 6 && pend.saved === false && pend.scan && pend.scan.scope.length && !('files' in pend.scan) && pend.from === u7.buildId,
    'the leftovers wait to be kept (setPend, with what was read from the pages – never the files): ' + JSON.stringify(pend && { t: pend.topics, m: pend.more, saved: pend.saved }));
  await patch(`families/${fam}/usage/${MONTH}`, { usd: 0 });
  // the cap reached before the first unit started: nothing changes, nothing counted, everything "left"
  const before4 = JSON.stringify((await get(`families/${fam}/sets/s4`)).set);
  const u7b = await capU({ spendAt: { unit: 0 } }, ['רביעי']);
  const b7b = await waitB(fam, u7b.buildId);
  ok(b7b.status === 'failed' && b7b.err === 'family_budget' && b7b.res && b7b.res.left.topics.join(',') === 'רביעי' && !b7b.res.added.length, 'stopped before anything: everything "left" – ' + JSON.stringify(b7b.res));
  ok(JSON.stringify((await get(`families/${fam}/sets/s4`)).set) === before4 && (await get(`families/${fam}/usage/${MONTH}`)).updates.s4 === 1, 'the set unchanged, not counted');
  ok(((await get(`families/${fam}/setPend/s4`)) || {}).topics + '' === 'רביעי', 'one request per set: the newer leftovers replace the older');
  // the cap already reached when it is sent (the family's usd stays at its cap from the run above)
  const u7c = await capU({}, ['חמישי']);
  ok(u7c.status === 'failed' && u7c.err === 'family_budget' && u7c.res.left.topics.join(',') === 'חמישי', 'the cap reached already: nothing starts, everything "left" – ' + JSON.stringify(u7c).slice(0, 160));
  const p7c = await get(`families/${fam}/setPend/s4`);
  ok(p7c && p7c.topics.join(',') === 'חמישי' && p7c.scan && (await get(`families/${fam}/usage/${MONTH}`)).updates.s4 === 1, 'its leftovers wait to be kept too; not counted');
  await patch(`families/${fam}/usage/${MONTH}`, { usd: 0 });

  console.log('8. kept for next month, continued in another month: only what was missing, not counted, the request deleted');
  await put(`families/${fam}/setPend/s4`, { ...pend, saved: false });     // back to the first stopped update's leftovers (as the server wrote them)
  const sp = await call(P, 'savePend', { famId: fam, setId: 's4' });
  ok(sp && sp.ok && (await get(`families/${fam}/setPend/s4`)).saved === true, '"לשמור לחודש הבא": kept');
  ok((await call(helper, 'savePend', { famId: fam, setId: 's4' })).err === 'not_admin', 'a helper cannot keep / cancel it');
  const nBefore = (await get(`families/${fam}/sets/s4`)).set.questions.length;
  const u8 = await call(P, 'submitUpdate', { famId: fam, setId: 's4', cont: true, fake: true, test: { month: NEXT } });
  const b8 = await waitB(fam, u8.buildId);
  const s4b = (await get(`families/${fam}/sets/s4`)).set;
  ok(b8.status === 'done' && b8.upd && b8.upd.cont && b8.steps.gen.calls === 3, `continued: only the missing units (${b8.steps && b8.steps.gen && b8.steps.gen.calls} gen calls for 2 topics + 1 chapter)`);
  ok(s4b.chapters.map(c => c.title).join(',') === 'א,ב,ראשון,שני,שלישי' && s4b.questions.length === nBefore + 26, 'the set got exactly what was missing: ' + s4b.chapters.map(c => c.title).join(','));
  ok(!((await get(`families/${fam}/usage/${NEXT}`)) || {}).updates && (await get(`families/${fam}/usage/${MONTH}`)).updates.s4 === 1, 'not counted (neither month)');
  ok(!(await get(`families/${fam}/setPend/s4`)), 'the kept request is deleted once it went in');
  ok((await call(P, 'submitUpdate', { famId: fam, setId: 's4', cont: true, fake: true })).err === 'no_pending', 'nothing kept → nothing to continue');
  ok((await call(P, 'payUpdate', { famId: fam, setId: 's4' })).err === 'pay_off', '"להוסיף עכשיו בתשלום": refused while payments are off');

  console.log('9. "ביטול" deletes the kept request and what was read from the pages');
  await put(`families/${fam}/setPend/s4`, { ...pend, saved: true });
  const cp = await call(P, 'cancelPend', { famId: fam, setId: 's4' });
  ok(cp && cp.ok && !(await get(`families/${fam}/setPend/s4`)), 'cancelled: gone');

  console.log('10. a kept request goes after 60 days, a never-kept one after 7, and with its set');
  const tc = async (only, now) => (await (await fetch(`${FN}/testClean`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { only, now } }) })).json()).result;
  const now = Date.now();
  await put(`families/${fam}/setPend/s4`, { ...pend, saved: true, at: now });
  await put(`families/${fam}/setPend/s3`, { ...pend, saved: false, at: now });
  await put(`families/${fam}/setPend/s2`, { ...pend, saved: true, at: now });
  const c1 = await tc(['pend'], now + 8 * 864e5);
  ok(!(await get(`families/${fam}/setPend/s3`)) && !!(await get(`families/${fam}/setPend/s4`)), 'after 8 days: the never-kept one is gone, the kept one stays ' + JSON.stringify(c1));
  const c2 = await tc(['pend'], now + 61 * 864e5);
  ok(!(await get(`families/${fam}/setPend/s4`)) && !(await get(`families/${fam}/setPend/s2`)), 'after 61 days: gone with its scan ' + JSON.stringify(c2));
  await put(`families/${fam}/setPend/s3`, { ...pend, saved: true, at: now });
  await del(`families/${fam}/sets/s3`);
  let gone = false; for (let k = 0; k < 30 && !gone; k++) { await sleep(500); gone = !(await get(`families/${fam}/setPend/s3`)); }
  ok(gone, 'the set deleted (a phone deletes it) → its kept request is deleted');
  await put(`families/${fam}/sets/s5`, { set: { ...mkSet('s5', ['א']), binAt: now - 31 * 864e5 } });
  await put(`families/${fam}/setPend/s5`, { ...pend, saved: true, at: now });
  await tc(['bin'], now);
  ok(!(await get(`families/${fam}/sets/s5`)) && !(await get(`families/${fam}/setPend/s5`)), 'the bin\'s purge after 30 days takes it too');

  console.log('11. a phone\'s old copy cannot write over the update (firestore.rules)');
  const cur = (await get(`families/${fam}/sets/s1`)).set;
  const stale = JSON.parse(JSON.stringify(set1)); stale.questions = stale.questions.slice(0, 2);
  ok((await put(`families/${fam}/sets/s1`, { set: stale }, P.H)).status === 403, 'a copy from before the update (no updated, not edited): refused');
  ok((await put(`families/${fam}/sets/s1`, { set: { ...stale, edited: true, updated: cur.updated - 1000 } }, P.H)).status === 403, 'a copy with an older updated: refused');
  ok((await put(`families/${fam}/sets/s1`, { set: { ...cur, edited: false } }, P.H)).status === 403, 'a copy that is no longer "edited": refused');
  ok((await put(`families/${fam}/sets/s1`, { set: { ...cur, sname: 'שם חדש' } }, P.H)).ok, 'the up-to-date copy (the same updated) may be written');
  ok((await put(`families/${fam}/sets/s1`, { set: { ...cur, sname: 'שם חדש 2', updated: cur.updated + 5 } }, P.H)).ok, 'a newer change may be written');

  if (process.env.SFF_ADMIN_EMAIL) {
    console.log('12. the admins\' AI usage tells updates apart');
    const au = await call(await user(process.env.SFF_ADMIN_EMAIL), 'adminAiUsage', {});
    const mine = (au.fams || []).find(f => f.email === 'upd-owner@t.local');
    ok(au.upd && au.upd.usd > 0 && au.upd.calls > 0 && au.upd.steps && au.upd.steps.gen, 'the month: updates apart – ' + JSON.stringify(au.upd && { usd: au.upd.usd, calls: au.upd.calls }));
    ok(mine && mine.runs.upd >= 5 && mine.list.some(x => x.upd && x.kind === 'upd') && !mine.builds, 'the family: its updates counted apart, no builds: ' + JSON.stringify(mine && { upd: mine.runs.upd, builds: mine.builds }));
  } else console.log('12. (skipped – set SFF_ADMIN_EMAIL to check the admins\' AI usage screen\'s split)');
  process.exit(process.exitCode || 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
