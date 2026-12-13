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
//    13–20. the phone (Playwright, the app served on 8765): the screen and its summary, the removal's question, the progress card,
//    the finish, the partial card (he/en, a long list), kept for next month → the cards on the 1st, "להוסיף עכשיו", "ביטול", no paid
//    button; never for a helper / a kid's phone / a focused set / the bin / a group; another adult's phone and the kid's phones
//    (SDK and kid-rest.js) get the new version and move the kid's games; an older copy (offline) does not write over it.
//    OUT=<dir> – screenshots (390 and 320, he and en).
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
  ok(Array.isArray(s1.chMap) && s1.chMap.length === 1 && s1.chMap[0].m.join(',') === '0,-1,1' && s1.chMap[0].at === s1.updated, 'the change is recorded on the set (chMap) for the phones: ' + JSON.stringify(s1.chMap));
  ok(s1.uv === 1 && s1.uat === s1.updated && s1.chapters.slice(2).every(c => c.nu === s1.updated) && !s1.chapters[0].nu, 'uv / uat on the set; the new chapters marked "nu" (the map\'s "חדש")');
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

  console.log('1b. a set with a general review chapter: new chapters go before it, it gets review questions on them, and loses those only about a removed chapter');
  const setR = mkSet('sR', ['חיבור', 'חיסור', 'כפל'], 4);
  setR.chapters.push({ title: 'חזרה כללית', topics: ['חיבור', 'חיסור', 'כפל'], count: 6 });
  ['חיבור', 'חיסור', 'כפל', 'חיבור', 'חיסור', 'כפל'].forEach((t, k) => setR.questions.push(Q(t, 3, 500 + k)));
  setR.qs2 = [{ ...Q('כפל', 3, 990), lvl: 2 }];
  await put(`families/${fam}/sets/sR`, { set: setR });
  const tR = Date.now() - 2 * 36e5;
  await put(`families/${fam}/progress/k2`, { history: [0, 1, 2, 3].map(ch => ({ at: tR + ch, kidId: 'k2', setId: 'sR', ch, right: 6, n: 6, mode: 'choice', qr: [], topics: {} })) });
  await put(`families/${fam}/sets/sR`, { set: { ...setR, kidId: 'k2' } });
  const uR = await call(P, 'submitUpdate', { famId: fam, setId: 'sR', fake: true, input: { topics: ['שברים', 'זמן'], del: [1] } });
  const bR = await waitB(fam, uR.buildId);
  const sR = (await get(`families/${fam}/sets/sR`)).set;
  ok(bR.status === 'done', 'done: ' + bR.status + ' ' + (bR.err || ''));
  ok(sR.chapters.map(c => c.title).join(',') === 'חיבור,כפל,שברים,זמן,חזרה כללית', 'the new chapters before the review chapter: ' + sR.chapters.map(c => c.title).join(' | '));
  const rq = sR.questions.filter(q => q.ch === 4);
  ok(!rq.some(q => q.topic === 'חיסור') && rq.filter(q => q.topic === 'חיבור' || q.topic === 'כפל').length === 4, 'the review chapter lost only its questions about the removed chapter\'s topic');
  ok(rq.filter(q => q.topic === 'שברים' || q.topic === 'זמן').length === 4 && bR.res.revAdded === 4, `review questions on the new topics (2 each – its share of a topic): ${bR.res.revAdded}`);
  ok(JSON.stringify(sR.chapters[4].topics) === JSON.stringify(['חיבור', 'כפל', 'שברים', 'זמן']) && sR.chapters[4].count === rq.length && sR.qs2.length === 1 && sR.qs2[0].ch === 4, 'its topics and count follow; its test-level question moved with it');
  ok(JSON.stringify(sR.chMap[0].m) === JSON.stringify([0, -1, 1, 4]), 'chMap: the review chapter 3 → 4, chapter 1 removed: ' + JSON.stringify(sR.chMap));
  const hR = (await get(`families/${fam}/progress/k2`)).history.sort((a, c) => a.at - c.at);
  ok(hR.map(x => x.ch).join(',') === '0,-1,1,4' && hR.every(x => x.cn === sR.chMap[0].at), 'the kid\'s games follow: ' + hR.map(x => x.ch).join(','));
  { const h2 = { at: tR, ch: 3 }; core.chRemap(h2, sR); const h3 = { at: tR, ch: 4, cn: sR.chMap[0].at }; core.chRemap(h3, sR); const h4 = { at: sR.chMap[0].at + 5, ch: 4 }; core.chRemap(h4, sR);
    ok(h2.ch === 4 && h3.ch === 4 && h4.ch === 4, 'chRemap: an old copy moves once, never twice; a game after the change stays'); }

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
  { const u7d = await call(P, 'submitUpdate', { famId: fam, setId: 's4', fake: true, test: { spendAt: { unit: 0 } }, input: { topics: ['שישי'], del: [0], examDate: '2027-03-03' } });
    const b7d = await waitB(fam, u7d.buildId);
    ok(b7d.status === 'failed' && b7d.res && b7d.res.ask && b7d.res.ask.del.length === 1 && b7d.res.ask.del[0].title === 'א' && b7d.res.ask.examDate === '2027-03-03', 'what needs no AI (removal, date) comes back in res.ask for the phone: ' + JSON.stringify(b7d.res && b7d.res.ask)); }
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
  ok((await call(helper, 'dropPendScan', { famId: fam, setId: 's4' })).err === 'not_admin' && (await get(`families/${fam}/setPend/s4`)).scan, 'a helper cannot delete what was read from the pages');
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

  console.log('10. a kept request (chosen or not) goes after 60 days, and with its set');
  const tc = async (only, now) => (await (await fetch(`${FN}/testClean`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { only, now } }) })).json()).result;
  const now = Date.now();
  await put(`families/${fam}/setPend/s4`, { ...pend, saved: true, at: now });
  await put(`families/${fam}/setPend/s3`, { ...pend, saved: false, at: now });
  await put(`families/${fam}/setPend/s2`, { ...pend, saved: true, at: now });
  const c1 = await tc(['pend'], now + 8 * 864e5);
  ok(!!(await get(`families/${fam}/setPend/s3`)) && !!(await get(`families/${fam}/setPend/s4`)), 'after 8 days: both stay – one never chosen is kept like a saved one (nothing lost) ' + JSON.stringify(c1));
  const c2 = await tc(['pend'], now + 61 * 864e5);
  ok(!(await get(`families/${fam}/setPend/s4`)) && !(await get(`families/${fam}/setPend/s2`)) && !(await get(`families/${fam}/setPend/s3`)), 'after 61 days: gone with its scan ' + JSON.stringify(c2));
  // a continued update kept again: the request is new, but what was read from the pages keeps its first day – 60 days at most
  await put(`families/${fam}/setPend/s4`, { ...pend, saved: true, at: now, scanAt: now - 50 * 864e5 });
  await tc(['pend'], now + 11 * 864e5);
  { const p4 = await get(`families/${fam}/setPend/s4`); ok(p4 && !p4.scan && p4.scanDropped === true && p4.topics.length === pend.topics.length, 'the pages\' description goes 60 days after it was first kept; the request stays ' + JSON.stringify(p4).slice(0, 120)); }
  await del(`families/${fam}/setPend/s4`);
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
  ok((await put(`families/${fam}/sets/s1`, { set: { ...cur, uv: 0, updated: cur.updated + 99 } }, P.H)).status === 403, 'a copy from before the server\'s update (an older uv), even with a later updated: refused');
  ok((await put(`families/${fam}/sets/s1`, { set: { ...cur, sname: 'שם חדש' } }, P.H)).ok, 'the up-to-date copy (the same updated) may be written');
  ok((await put(`families/${fam}/sets/s1`, { set: { ...cur, sname: 'שם חדש 2', updated: cur.updated + 5 } }, P.H)).ok, 'a newer change may be written');

  if (process.env.SFF_ADMIN_EMAIL) {
    console.log('12. the admins\' AI usage tells updates apart');
    const au = await call(await user(process.env.SFF_ADMIN_EMAIL), 'adminAiUsage', {});
    const mine = (au.fams || []).find(f => f.email === 'upd-owner@t.local');
    ok(au.upd && au.upd.usd > 0 && au.upd.calls > 0 && au.upd.steps && au.upd.steps.gen, 'the month: updates apart – ' + JSON.stringify(au.upd && { usd: au.upd.usd, calls: au.upd.calls }));
    ok(mine && mine.runs.upd >= 5 && mine.list.some(x => x.upd && x.kind === 'upd') && !mine.builds, 'the family: its updates counted apart, no builds: ' + JSON.stringify(mine && { upd: mine.runs.upd, builds: mine.builds }));
  } else console.log('12. (skipped – set SFF_ADMIN_EMAIL to check the admins\' AI usage screen\'s split)');
  await phone();
  process.exit(process.exitCode || 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });

// ---------------------------------------------------------------- the phone ----------------------------------------------------------------
async function phone() {
  const PSCAN = { detected_topics: ["מדידות"], styles: "תרגילים קצרים", difficulty: "רגיל", scope: [{ topic: "מדידות", what: "סנטימטר ומטר", not_in: "אין קילומטר", examples: ["3 מ׳ = ? ס״מ"] }] };
  const { chromium } = require('playwright'), BASE = 'http://localhost:8765', OUT = process.env.OUT || '', errs = [];
  const fs = require('fs'); if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const br = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const shot = async (pg, name) => { if (OUT) { await pg.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await pg.screenshot({ path: `${OUT}/${name}.png`, fullPage: false }); } };
  const adult = async (sub, lang = 'he', vp = { width: 390, height: 844 }) => {
    const c = await br.newContext({ viewport: vp, deviceScaleFactor: 2 }), pg = await c.newPage(); pg.on('pageerror', e => errs.push(sub + ': ' + e.message));
    await c.addInitScript(([s, l]) => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; window.SFF_FAKE_AI = true; window.SFF_AI_ENABLED = true;
      window.SFF_TEST_GOOGLE = { sub: s, email: s + '@t.local', email_verified: true, name: 'הורה' }; localStorage.setItem('sff_lang', l); }, [sub, lang]);
    await pg.goto(BASE + '/', { waitUntil: 'load' }); await pg.waitForTimeout(2500); if (await pg.$('#fbGo')) await pg.click('#fbGo');
    await pg.waitForFunction(() => window.SFF_ROLE && window.__sffAI && typeof sample !== 'undefined' && sample && window.__sffFamily && window.__sffFamily.famId, null, { timeout: 30000 });
    await pg.evaluate(() => { document.getElementById('onb')?.remove(); document.getElementById('intro')?.remove(); }); await pg.waitForTimeout(800);
    return pg; };
  const A = await adult('updphone'), fam = await A.evaluate(() => window.__sffFamily.famId);
  // a wizard-built set with a general review chapter, and a kid who played it
  const mkR = id => { const st = mkSet(id, ['חיבור', 'חיסור', 'כפל', 'חילוק'], 4); st.chapters.push({ title: 'חזרה כללית', topics: ['חיבור', 'חיסור', 'כפל', 'חילוק'], count: 4 });
    ['חיבור', 'חיסור', 'כפל', 'חילוק'].forEach((t, k) => st.questions.push(Q(t, 4, 700 + k))); st.qs2 = []; st.sname = 'חשבון ' + id; return st; };
  await put(`families/${fam}/fam/kids`, { list: [{ id: 'k1', name: 'נועה', grade: 3, color: '#2F6BFF' }] });
  for (const id of ['p1', 'p2', 'p3']) await put(`families/${fam}/sets/${id}`, { set: mkR(id) });
  const tH = Date.now() - 5 * 36e5;
  await put(`families/${fam}/progress/k1`, { history: [2, 3, 4].map((ch, k) => ({ at: tH + k, kidId: 'k1', setId: 'p1', ch, right: 4, n: 4, mode: 'choice', qr: [], topics: {} })) });
  await A.waitForFunction(() => sets.length >= 3 && history.filter(h => h.setId === 'p1').length === 3, null, { timeout: 20000 });
  const openSet = (pg, id) => pg.evaluate(id => { go('kids'); curSet = getSet(id); renderReview(curSet); show('vReview'); }, id);

  // the kid's phones (connected before the update: they hold the old chapters and the old history)
  const { openKid } = require('./_pair.js');
  const K1 = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage(); K1.on('pageerror', e => errs.push('kid: ' + e.message));
  await K1.addInitScript(() => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; localStorage.setItem('sff_lang', 'he'); });
  await openKid(K1, BASE + '/', fam, 'k1');
  const KR = await (await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage(); KR.on('pageerror', e => errs.push('kid-rest: ' + e.message));
  await KR.addInitScript(() => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; localStorage.setItem('sff_lang', 'he'); delete window.WebAssembly; });
  await KR.route(BASE + '/**', async r => { if (r.request().resourceType() !== 'document') return r.continue(); const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('<script type="module">', '<script type="text/x-blocked">') }); });
  await openKid(KR, BASE + '/', fam, 'k1', 40000);
  const kidHas = pg => pg.waitForFunction(() => typeof getSet === 'function' && getSet('p1') && history.filter(h => h.setId === 'p1').length === 3, null, { timeout: 60000 }).then(() => true).catch(() => false);
  ok(await kidHas(K1) && await kidHas(KR), 'the kid\'s phones (SDK and kid-rest.js) hold the set and its games');
  ok(await K1.evaluate(() => !updable(getSet('p1')) && !document.querySelector('#rAdd:not(.hidden)')), 'a kid\'s phone: no update (updable false, no button)');
  // another adult phone of the family (the same parent on a second phone) – offline before the update, edits on its old copy
  const B = await adult('updphone');
  await B.waitForFunction(() => getSet('p1'), null, { timeout: 20000 });

  console.log('13. the set screen: "＋ להוסיף חומר" and "✏️ עדכון התרגול"');
  await openSet(A, 'p1');
  ok(await A.evaluate(() => !$('rAdd').classList.contains('hidden') && /להוסיף חומר/.test($('rAdd').textContent)), 'the button beside "▶ לשחק"');
  await A.evaluate(() => openMore()); ok(await A.evaluate(() => !$('rEdit').classList.contains('hidden') && /עדכון התרגול/.test($('rEdit').textContent)), '⋯ → "✏️ עדכון התרגול"'); await A.evaluate(() => closeMore());
  await A.evaluate(() => { const s = { ...getSet('p1'), id: 'x' }; window.__t = [updable({ ...s, demo: true }), updable({ ...s, reinf: 'p1' }), updable({ ...s, binAt: 1 }), updable({ ...s, grp: 1 }), updable({ ...s, to: 'all' }), updable({ ...s, ass: {} })]; });
  ok((await A.evaluate(() => window.__t)).every(x => !x), 'never for the demo, a focused set, the bin, a group\'s set, an assignment');
  await A.evaluate(() => { window.SFF_ROLE = 'helper'; renderReview(curSet); });
  ok(await A.evaluate(() => $('rAdd').classList.contains('hidden')), 'a helper: no button'); await A.evaluate(() => { window.SFF_ROLE = 'owner'; renderReview(curSet); });
  await A.click('#rAdd'); await A.waitForTimeout(400);
  ok(await A.evaluate(() => !$('vUpd').classList.contains('hidden') && $('uGo').disabled && /בחרו מה לעדכן/.test($('uSum').textContent)), 'the screen opens empty: the button off');
  ok(await A.evaluate(() => !!document.querySelector('#uMat .srcgrid') && !document.querySelector('.wstep[data-step="3"] .srcgrid')), 'the wizard\'s own material part is on it');
  await shot(A, 'upd_empty_390_he');

  console.log('14. the summary, the pinned bar, the removal\'s question');
  for (const t of ['שברים', 'אחוזים']) { await A.fill('#uTopic', t); await A.click('#vUpd .edrow .btn.small'); }
  ok(await A.evaluate(() => UPD.topics.join(',') === 'שברים,אחוזים' && document.querySelectorAll('#uTopics .scanchip').length === 2), 'topics: a field + "הוספה" → tags with ✕');
  await A.evaluate(() => { updMore(0, true); updMoreN(0, 12); updMore(1, true); $('uDelBox').open = true; updDel(2, true); updExam('2027-01-20'); $('uExam').value = '2027-01-20'; });
  const sum = await A.textContent('#uSum');
  ok(sum.replace(/\s+/g, ' ').trim() === 'נוספים 2 פרקים · עוד 18 שאלות ב-2 פרקים · יוסר פרק אחד · מבחן ב-20.1', 'the line: ' + sum);
  ok(/עדכון לא נספר כבנייה/.test(await A.textContent('#uQuota')) && /נשארו 2 עדכונים/.test(await A.textContent('#uQuota')) && !(await A.evaluate(() => $('uGo').disabled)), 'under it: not a build · 2 left this month');
  await A.evaluate(() => { toggleSrc('srcText'); $('fText').value = 'תרגילים לדוגמה'; $('fText').dispatchEvent(new Event('input')); });
  ok(await A.evaluate(() => !$('uScanBtn').classList.contains('hidden')), 'pasted text: "🔎 לקרוא את הדפים"');
  await A.evaluate(() => updScan()); await A.waitForFunction(() => !$('uScan').classList.contains('hidden'), null, { timeout: 30000 });
  ok(/כבר בתרגול/.test(await A.textContent('#uScan')), 'the pages read on the phone: the topics the set has are "כבר בתרגול"');
  const cover = await A.evaluate(() => { scrollTo(0, document.body.scrollHeight); const last = $('uExam').getBoundingClientRect(), bar = $('uBar').getBoundingClientRect(); return { last: last.bottom, bar: bar.top }; });
  ok(cover.last <= cover.bar, `the pinned summary never covers the last field (${Math.round(cover.last)} ≤ ${Math.round(cover.bar)})`);
  await A.evaluate(() => scrollTo(0, 0)); await shot(A, 'upd_full_390_he');
  const go1 = A.evaluate(() => updGo()); await A.waitForSelector('#sureDlg:not(.hidden)');
  const sure = await A.evaluate(() => ({ t: $('sureT').textContent, p: $('sureP').textContent }));
  ok(sure.t === 'להסיר את הפרק?' && /כפל/.test(sure.p) && /ההתקדמות בהם תימחק/.test(sure.p), 'ONE question with the chapter\'s name: ' + JSON.stringify(sure));
  await B.context().setOffline(true);
  await A.click('#sureYes'); await go1;

  console.log('15. while it runs: the progress card, the set locked; the end: the message');
  await A.waitForFunction(() => /מעדכנים את התרגול/.test($('rUpd').textContent), null, { timeout: 20000 });
  ok(await A.evaluate(() => !$('vReview').classList.contains('hidden') && /אפשר לסגור את האפליקציה/.test($('rUpd').textContent) && document.body.classList.contains('updlock')), 'the progress card on the set screen; editing locked');
  await shot(A, 'upd_progress_390_he');
  // the second phone, offline: deletes a question and renames the set on its old copy
  const delKey = await B.evaluate(() => { curSet = getSet('p1'); const i = curSet.questions.findIndex(q => q.question === 'חיבור · קיים 1'); const k = tkey(curSet.questions[i].question); delQ(i); curSet.sname = 'שם מהטלפון השני'; edLog(curSet, 'sname', { v: curSet.sname }); curSet.snameP = true; curSet.updated = updNow(curSet); store.save(); return k; });
  await A.waitForFunction(() => /התרגול עודכן: נוספו 2 פרקים/.test($('rUpd').textContent), null, { timeout: 240000 });
  const fin = await A.textContent('#rUpd');
  ok(/✅?\s*התרגול עודכן: נוספו 2 פרקים \(38 שאלות\)/.test(fin) && /לצפייה/.test(fin), 'the end: ' + fin.replace(/\s+/g, ' ').trim());
  await shot(A, 'upd_done_390_he');
  const P1 = (await get(`families/${fam}/sets/p1`)).set;
  ok(P1.chapters.map(c => c.title).join(',') === 'חיבור,חיסור,חילוק,שברים,אחוזים,חזרה כללית' && P1.examDate === '2027-01-20', 'the set: the new chapters before the review chapter, כפל gone, the date: ' + P1.chapters.map(c => c.title).join(' | '));
  ok(P1.questions.filter(q => q.ch === 5 && (q.topic === 'שברים' || q.topic === 'אחוזים')).length > 0 && !P1.questions.some(q => q.ch === 5 && q.topic === 'כפל'), 'the review chapter: questions on the new topics, none on the removed one');
  await A.click('#rUpd .btn.small'); await A.waitForTimeout(500);
  ok(await A.evaluate(() => (REV_OPEN[curSet.id] ?? -1) === 3 && !!document.querySelector('#revChs .chnew')), '"לצפייה": the first new chapter open, marked "חדש"');
  await A.evaluate(() => openRoad('p1')); await A.waitForTimeout(800);
  ok(await A.evaluate(() => document.querySelectorAll('#rdMap .stnew').length === 2), 'the map: the two new chapters marked "חדש"');
  await shot(A, 'upd_map_new_390_he');
  const hist = pg => pg.evaluate(() => history.filter(h => h.setId === 'p1').sort((a, b) => a.at - b.at).map(h => h.ch).join(','));
  ok(await hist(A) === '-1,2,5', 'this phone: the kid\'s games follow (כפל → -1, חילוק 3 → 2, the review chapter 4 → 5): ' + await hist(A));
  const kidOk = async (pg, name) => { const got = await pg.waitForFunction(() => getSet('p1') && getSet('p1').chapters.length === 6, null, { timeout: 90000 }).then(() => true).catch(() => false);
    ok(got && await hist(pg) === '-1,2,5', `${name}: the new version, and its own copy of the games moved: ${await hist(pg)}`); };
  await kidOk(K1, 'the kid\'s phone (SDK)'); await kidOk(KR, 'the kid\'s phone (kid-rest.js)');
  ok(await K1.evaluate(() => { openRoad('p1'); return document.querySelectorAll('#rdMap .stnew').length; }) === 2, 'the kid\'s map: "חדש" on the two new chapters');
  // the second phone comes back: its old copy never writes over the update – it takes the cloud's and puts its own edits back on it
  await B.context().setOffline(false);
  let P1b = null; for (let k = 0; k < 40; k++) { await sleep(1000); P1b = (await get(`families/${fam}/sets/p1`)).set; if (P1b.sname === 'שם מהטלפון השני') break; }
  ok(P1b.chapters.length === 6 && P1b.chapters[3].title === 'שברים' && P1b.uv === 1, 'an older copy (offline) did not write over the update');
  ok(P1b.sname === 'שם מהטלפון השני' && !P1b.questions.some(q => core.tkey(q.question) === delKey), 'its own small edits went back on top: the name, the deleted question');
  ok(await B.evaluate(() => getSet('p1').chapters.length === 6), 'and the second phone shows the new version');

  console.log('16. removing a chapter alone: at once on the phone, no AI, not counted');
  const nb = (await list(`families/${fam}/builds`)).length, us0 = ((await get(`families/${fam}/usage/${MONTH}`)) || {}).updates || {};
  await A.evaluate(() => { curSet = getSet('p3'); renderReview(curSet); show('vReview'); openUpd(curSet); updDel(0, true); });
  ok((await A.textContent('#uSum')).trim() === 'יוסר פרק אחד' && /בלי AI/.test(await A.textContent('#uQuota')), 'the line, and "מיד, בלי AI"');
  const go2 = A.evaluate(() => updGo()); await A.waitForSelector('#sureDlg:not(.hidden)'); await A.click('#sureYes'); await go2; await sleep(2500);
  const P3 = (await get(`families/${fam}/sets/p3`)).set;
  ok(P3.chapters.map(c => c.title).join(',') === 'חיסור,כפל,חילוק,חזרה כללית' && P3.chMap && P3.chMap.length === 1 && P3.uv === 1 && !P3.questions.some(q => q.topic === 'חיבור'), 'the set: the chapter and the review chapter\'s questions on it gone, chMap kept');
  ok((await list(`families/${fam}/builds`)).length === nb && JSON.stringify(((await get(`families/${fam}/usage/${MONTH}`)) || {}).updates || {}) === JSON.stringify(us0), 'no build, not counted');

  console.log('17. the month\'s cap in the middle: the partial card (a long list), kept for next month');
  await A.evaluate(() => { window.SFF_BUILD_TEST = { spendAt: { unit: 1, step: 'review' } }; curSet = getSet('p2'); renderReview(curSet); show('vReview'); openUpd(curSet);
    UPD.topics = ['גאומטריה', 'מדידות', 'בעיות מילוליות', 'זמן', 'כסף', 'שעון']; updMore(0, true); updMore(1, true); renderUpd(); });
  await A.evaluate(() => updGo());
  await A.waitForFunction(() => /התרגול עודכן חלקית/.test($('rUpd').textContent), null, { timeout: 240000 });
  await A.evaluate(() => { window.SFF_BUILD_TEST = null; });
  const part = await A.evaluate(() => ({ t: $('rUpd').textContent.replace(/\s+/g, ' '), h: $('rUpd').innerHTML }));
  ok(/✓\s*נוספו: גאומטריה \(10 שאלות\)/.test(part.t) && /⏳\s*עדיין לא נוספו: מדידות · בעיות מילוליות · זמן ועוד 2/.test(part.t) && /ועוד שאלות בפרקים: חיבור · חיסור/.test(part.t), 'the card: what went in, what did not (3 + "ועוד 2"): ' + part.t.slice(0, 220));
  ok(/הגעתם למכסת השימוש של החודש/.test(part.t) && !/דולר|\$/.test(part.t) && /לשמור לחודש הבא/.test(part.t) && /לא צריך/.test(part.t), 'the month\'s usage cap (never an amount), "לשמור לחודש הבא" / "לא צריך"');
  ok(!/בתשלום/.test(part.h), 'no "להוסיף עכשיו בתשלום" in the page while payments are off');
  await shot(A, 'upd_partial_390_he');
  await A.click('#rUpd .umoren'); ok(/כסף · שעון/.test(await A.textContent('#rUpd')), '"ועוד 2" opens the rest');
  await shot(A, 'upd_partial_long_390_he');
  // the owner (13.12): the parent decides whether what was read from the pages is kept – the choice only when the update had pages
  ok(!(await A.$('#rUpd .uscanc')), 'no pages in this update: no choice about them');
  await patch(`families/${fam}/setPend/p2`, { scan: PSCAN });
  await A.waitForSelector('#rUpd .uscanc', { timeout: 20000 });
  ok(await A.evaluate(() => { const r = document.querySelectorAll('#rUpd .uscanc input'); return /מה שנקרא מהדפים:/.test($('rUpd').textContent) && /לשמור – כדי לא לצלם שוב/.test($('rUpd').textContent) && /למחוק עכשיו/.test($('rUpd').textContent) && r.length === 2 && r[0].checked && !r[1].checked; }), 'with pages: "מה שנקרא מהדפים:" ◉ לשמור (the default) ○ למחוק עכשיו');
  await shot(A, 'upd_partial_scan_390_he');
  await A.click('#rUpd .uscanc label:nth-of-type(2)'); await sleep(1500);
  { const pd = await get(`families/${fam}/setPend/p2`);
    ok(pd && !pd.scan && pd.scanDropped === true && pd.topics.length === 5 && pd.more.length === 2 && pd.saved === false, '"למחוק עכשיו": the scan deleted on the server at once, the request stays ' + JSON.stringify(pd).slice(0, 160)); }
  ok(await A.evaluate(() => { const r = document.querySelectorAll('#rUpd .uscanc input'); return r[1].checked && r[0].disabled; }), 'the card shows it deleted');
  await patch(`families/${fam}/setPend/p2`, { scan: PSCAN, scanDropped: null });     // as if kept (the default)
  await A.waitForFunction(() => PENDS.p2 && PENDS.p2.scan, null, { timeout: 20000 });
  await A.click('#rUpd button:has-text("לשמור לחודש הבא")'); await sleep(1500);
  ok(((await get(`families/${fam}/setPend/p2`)) || {}).scan && /כולל מה שנקרא מהדפים/.test(await A.textContent('#rUpd')) && /למחוק את מה שנקרא מהדפים/.test(await A.textContent('#rUpd')), '"לשמור": kept with the scan, and the saved card says so');
  await shot(A, 'upd_saved_scan_390_he');
  { const d = A.evaluate(() => pendDropScan('p2', true)); await A.waitForSelector('#sureDlg:not(.hidden)'); await A.click('#sureYes'); await d; await sleep(1500);
    const pd = await get(`families/${fam}/setPend/p2`);
    ok(pd && !pd.scan && pd.saved === true && pd.topics.length === 5 && /בלי הדפים/.test(await A.textContent('#rUpd')) && !/למחוק את מה שנקרא מהדפים/.test(await A.textContent('#rUpd')), 'deleted later from the saved card: the scan gone, the request kept ("· בלי הדפים")'); }
  ok(((await get(`families/${fam}/setPend/p2`)) || {}).saved === true && /נשמר\. נוכל להוסיף מ-1\.\d+/.test(await A.textContent('#rUpd')) && /ביטול הבקשה/.test(await A.textContent('#rUpd')), 'kept: "נשמר. נוכל להוסיף מ-1.x" + "ביטול הבקשה"');
  await shot(A, 'upd_saved_390_he');
  // English: the same card
  const E = await adult('updphone', 'en');
  await E.waitForFunction(() => PENDS.p2 && UPDS.some(b => b.upd && b.upd.setId === 'p2'), null, { timeout: 20000 });
  await openSet(E, 'p2'); await E.waitForTimeout(600);
  const pe = (await E.textContent('#rUpd')).replace(/\s+/g, ' ');
  ok(/The practice was partly updated/.test(pe) && /Added:/.test(pe) && /Not added yet:/.test(pe) && /usage limit/.test(pe) && /גאומטריה/.test(pe), 'English: the card translated, the names as written: ' + pe.slice(0, 160));
  await shot(E, 'upd_partial_390_en');

  console.log('18. the 1st of the next month: the card on the set screen and a line on the kid\'s card; "להוסיף עכשיו"');
  await patch(`families/${fam}/usage/${MONTH}`, { usd: 0 });
  await patch(`families/${fam}/setPend/p2`, { at: Date.now() - 35 * 864e5 });         // kept last month
  await A.waitForFunction(() => PENDS.p2 && pendReady(PENDS.p2), null, { timeout: 20000 });
  await A.evaluate(() => updDismiss(UPDS.find(b => b.upd.setId === 'p2').id)); await openSet(A, 'p2');
  ok(/נושאים מחכים להוספה/.test(await A.textContent('#rUpd')) && /להוסיף עכשיו/.test(await A.textContent('#rUpd')), 'the set screen: "N נושאים מחכים להוספה" + "להוסיף עכשיו"');
  await shot(A, 'upd_waiting_390_he');
  await A.evaluate(() => go('kids')); await A.waitForTimeout(600);
  ok(await A.evaluate(() => !!document.querySelector('#vKids .kpend') && /מחכים להוספה/.test(document.querySelector('#vKids .kpend').textContent)), 'the kids screen: a line on the kid\'s card');
  await shot(A, 'upd_waiting_kids_390_he');
  const before2 = (await get(`families/${fam}/sets/p2`)).set.chapters.length, cnt2 = (((await get(`families/${fam}/usage/${MONTH}`)) || {}).updates || {}).p2;
  await A.click('#vKids .kpend .btn.small');
  let P2 = null; for (let k = 0; k < 240; k++) { await sleep(1000); P2 = (await get(`families/${fam}/sets/p2`)).set; if (P2.chapters.length >= before2 + 5 && !(await get(`families/${fam}/setPend/p2`))) break; }
  ok(P2.chapters.length === before2 + 5 && !(await get(`families/${fam}/setPend/p2`)), `"להוסיף עכשיו": the rest went in (${before2} → ${P2.chapters.length} chapters), the request gone`);
  ok((((await get(`families/${fam}/usage/${MONTH}`)) || {}).updates || {}).p2 === cnt2, 'not counted again');

  console.log('19. "ביטול": the request is gone; the cap before anything: the removal and the date done on the phone');
  await put(`families/${fam}/setPend/p2`, { topics: ['אחר'], more: [], at: Date.now() - 35 * 864e5, from: 'x', saved: true });
  await A.waitForFunction(() => !!PENDS.p2, null, { timeout: 20000 }); await openSet(A, 'p2');
  const c19 = A.evaluate(() => pendCancel('p2')); await A.waitForSelector('#sureDlg:not(.hidden)'); await A.click('#sureYes'); await c19; await sleep(1500);
  ok(!(await get(`families/${fam}/setPend/p2`)), 'cancelled: the request (with what was read from the pages) is deleted');
  const c0 = (await get(`families/${fam}/sets/p3`)).set;
  await A.evaluate(() => { window.SFF_BUILD_TEST = { spendAt: { unit: 0 } }; curSet = getSet('p3'); renderReview(curSet); show('vReview'); openUpd(curSet); UPD.topics = ['ציור']; updDel(0, true); updExam('2027-02-02'); });
  const go3 = A.evaluate(() => updGo()); await A.waitForSelector('#sureDlg:not(.hidden)'); await A.click('#sureYes'); await go3;
  await A.waitForFunction(() => /התרגול עודכן חלקית/.test($('rUpd').textContent) && /הוסרו/.test($('rUpd').textContent), null, { timeout: 120000 }).catch(() => {});
  await A.evaluate(() => { window.SFF_BUILD_TEST = null; }); await sleep(2500);
  const c1 = (await get(`families/${fam}/sets/p3`)).set, t19 = (await A.textContent('#rUpd')).replace(/\s+/g, ' ');
  ok(c1.chapters.length === c0.chapters.length - 1 && c1.examDate === '2027-02-02' && /הוסרו: חיסור/.test(t19) && /תאריך המבחן עודכן: 2\.2/.test(t19) && /עדיין לא נוספו: ציור/.test(t19), 'the AI waits; the removal and the date were done at once – and the card says so: ' + t19.slice(0, 200));
  await patch(`families/${fam}/usage/${MONTH}`, { usd: 0 });

  console.log('20. the 3rd update of a set in a month: the screen says so');
  await patch(`families/${fam}/usage/${MONTH}`, { updates: { p1: 2 } });
  await A.evaluate(() => { curSet = getSet('p1'); renderReview(curSet); show('vReview'); openUpd(curSet); UPD.topics = ['עוד']; renderUpd(); });
  await A.waitForFunction(() => UPD && UPD.used === 2, null, { timeout: 10000 });
  ok(/כבר עודכן פעמיים החודש\. אפשר לבנות תרגול חדש, או לעדכן שוב ב-1 בחודש\./.test(await A.textContent('#uQuota')) && await A.evaluate(() => $('uGo').disabled), 'the message, the button off');
  await A.evaluate(() => goBack());
  // 320 px, he / en – the screen empty and full
  for (const [lang, W] of [['he', 320], ['en', 320], ['en', 390]]) { const S = await adult('updphone', lang, { width: W, height: W === 320 ? 640 : 844 });
    await S.waitForFunction(() => getSet('p3'), null, { timeout: 20000 }); await openSet(S, 'p3'); await S.evaluate(() => openUpd(curSet)); await S.waitForTimeout(400);
    await shot(S, `upd_empty_${W}_${lang}`);
    await S.evaluate(() => { UPD.topics = ['גאומטריה', 'מדידות']; updMore(0, true); updMoreN(0, 18); $('uDelBox').open = true; updDel(1, true); updExam('2027-03-10'); renderUpd(); });
    await S.waitForTimeout(300); await shot(S, `upd_full_${W}_${lang}`);
    const cv = await S.evaluate(() => { scrollTo(0, document.body.scrollHeight); return { last: $('uExam').getBoundingClientRect().bottom, bar: $('uBar').getBoundingClientRect().top, w: document.documentElement.scrollWidth }; });
    ok(cv.last <= cv.bar && cv.w <= W, `${W} px ${lang}: nothing under the summary, no side scroll (${Math.round(cv.last)} ≤ ${Math.round(cv.bar)}, ${cv.w})`);
    if (lang === 'en') { const miss = await S.evaluate(() => [...(window.__i18nMissing || [])].filter(x => /[֐-׿]/.test(x))); ok(!miss.filter(x => !/גאומטריה|מדידות|חשבון|חיבור|חיסור|כפל|חילוק|חזרה כללית|נועה/.test(x)).length, 'English: nothing left untranslated on the screen ' + JSON.stringify(miss).slice(0, 300)); }
    if (lang === 'en') { await openSet(S, 'p1'); await S.waitForTimeout(400); }
  }
  for (const pg of [A, E]) { await pg.evaluate(() => { const b = UPDS.find(x => x.upd && x.upd.setId === 'p1'); if (b) { b.hidden = false; localStorage.removeItem('sff_updseen'); } curSet = getSet('p1'); renderReview(curSet); show('vReview'); }); }
  ok(!errs.length, 'no page errors ' + JSON.stringify(errs).slice(0, 400));
  await br.close();
}
