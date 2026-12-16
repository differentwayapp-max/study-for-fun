// The per-question memory (spaced repetition, docs/year-practice-plan.md stage 4): boxes 1–5 due after 1 / 3 / 7 / 21 / 60 days.
// a. right when new → box 1; right before it is due → nothing changes; right when due → one box up (never past 5); wrong → box 1, today.
// b. made the first time from the history (qk keys, old games with only qr indices, test-level q2), oldest game first.
// c. memDue: only the questions whose day has come, the most overdue first. d. memChapters: learned (all answered) / embedded (80% in box 3+).
// e. a finished game (recordSession) updates it and it goes to progress/{kid}.mem as "box.day"; f. a copy from another phone merges
// (the later day wins, the same day → the lower box; bad entries ignored); g. a reset kid starts empty, and an older copy is not taken back.
// Usage: the app served on 8765 (PORT=… for another) → node tools/tests/local_spaced.js
const { chromium } = require('playwright');
const PORT = process.env.PORT || 8765;
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const pageErrs = []; p.on('pageerror', e => pageErrs.push(e.message));
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: 'load' }); await p.waitForTimeout(1800); await p.evaluate(() => document.getElementById('fbLogin')?.remove());
  const R = await p.evaluate(async () => {
    const out = {}, D = 864e5, T0 = Date.now();
    // a. the steps
    const st = []; let c; c = memStep(undefined, true, 100); st.push(c.join());
    c = memStep(c, true, 100); st.push(c.join());               // the same day: not due yet
    c = memStep(c, true, 101); st.push(c.join());               // 1 day later: due → box 2
    c = memStep(c, true, 103); st.push(c.join());               // 2 days later: box 2 waits 3 → unchanged
    c = memStep(c, true, 104); st.push(c.join());               // due → 3
    c = memStep(c, true, 111); st.push(c.join());               // → 4
    c = memStep(c, true, 132); st.push(c.join());               // → 5
    c = memStep(c, true, 192); st.push(c.join());               // stays 5
    c = memStep(c, false, 200); st.push(c.join());              // wrong → 1
    out.steps = st.join(' | ');
    // b. from the history
    kids.push({ id: 'k1', name: 'נועה', grade: 4, color: '#FF5C8A' }); activeKid = 'k1';
    const base = await loadShare('math4'); const s = JSON.parse(JSON.stringify(base)); Object.assign(s, { id: 'sA', questions: s.qs, kidId: 'k1', created: T0 - 30 * D }); delete s.demo;
    sets.length = 0; history.length = 0; sets.push(s); MEM = {};
    const ch = getChapters(s), q = ch[0].qs, K = x => tkey(x.question), I = x => s.questions.indexOf(x);
    const game = (qs, wrong, at, old) => history.unshift({ at, kidId: 'k1', setId: 'sA', ch: 0, right: 0, n: qs.length, mode: 'choice', retry: false,
      qr: qs.map(x => I(x) + '.' + (wrong.includes(x) ? '0' : '1')), ...(old ? {} : { qk: qs.map(x => K(x) + (wrong.includes(x) ? ':zz' : '')) }), topics: {} });
    game(q, [q[1]], T0 - 10 * D);                    // 10 days ago: all right but q1
    game(q.slice(0, 3), [], T0 - 8 * D, true);       // 8 days ago (an old game, indices only): q0..q2 right → q0 box 2 (due after 1), q1 box 1 again? (wrong before → right, due) → 2
    game([q[0]], [q[0]], T0 - 2 * D);                // 2 days ago: q0 wrong → box 1
    const m = memOf('k1'); const box = x => (m.s.sA[K(x)] || [0])[0];
    out.hist = [box(q[0]), box(q[1]), box(q[2]), box(q[3]), box(ch[1] ? ch[1].qs[0] : {question: 'none'})].join(',');
    out.derived = !!m.h;
    // c. due today: q0 (box 1, 2 days ago – due), q2 (box 2 from 8 days ago – due), q3 (box 1, 10 days ago – due); not a question never answered
    const due = memDue('k1', s).map(x => q.indexOf(x));
    out.due = [due.length === q.length, due[due.length - 1], due.slice(-3, -1).sort().join()].join(' | ');
    // d. chapters
    const cs = memChapters('k1', s); out.ch0 = [cs[0].n, cs[0].seen, cs[0].learned, cs[0].embedded].join(','); out.ch1 = [cs[1].seen, cs[1].learned].join(',');
    // e. a finished game updates the memory and it is sent with the progress
    let sent = null; const DB0 = DB; DB = { collection: () => ({ doc: () => ({ set: body => { sent = body; return Promise.resolve(); } }) }) };
    G = { set: s, res: q.map(x => ({ q: x, ok: true })), rev: new Set(), mode: 'choice', ch: 0, topic: null, score: 0 };
    try { qwrite = (k, f) => f(); } catch (e) {}
    recordSession({}, q.length, q.length);
    out.after = [box(q[0]), box(q[3])].join(',');     // q0: due (box 1, 2 days) → 2; q3: due → 2
    out.derivedAfter = !!memOf('k1').h;
    out.sent = sent && sent.mem ? sent.mem.s.sA[K(q[0])] : 'none';
    out.today = memDay();
    DB = DB0;
    // f. merge from another phone
    const k5 = K(ch[1].qs[0]), before5 = (m.s.sA[k5] || []).join() || 'new';
    const ch1 = memIn('k1', { r: 0, s: { sA: { [K(q[0])]: '5.' + (memDay() - 1), [k5]: '4.' + memDay(), bad: 'x', [K(q[2])]: '9.5' }, 'sB': { abc: '3.' + memDay() } } });
    out.merge = [ch1, memOf('k1').s.sA[K(q[0])].join(), memOf('k1').s.sA[k5].join(), before5, memOf('k1').s.sB ? memOf('k1').s.sB.abc.join() : 'none', !!memOf('k1').s.sA.bad].join(' | ');
    const ch2 = memIn('k1', { r: 0, s: { sA: { [k5]: '2.' + memDay() } } }); out.sameDay = [ch2, memOf('k1').s.sA[k5].join()].join(' | ');
    out.stored = !!JSON.parse(localStorage.getItem('sff_mem') || '{}').k1;
    // g. reset
    await new Promise(r => setTimeout(r, 5));   // the game above is never in the reset's own millisecond (the reset keeps h.at >= resetAt)
    resetArm = 'k1'; resetKid('k1');
    out.reset = JSON.stringify((MEM.k1 && MEM.k1.s) || null);
    const ch3 = memIn('k1', { r: 0, s: { sA: { [K(q[0])]: '5.' + memDay() } } });
    out.resetOld = [ch3, JSON.stringify(memOf('k1').s)].join(' | ');
    return out;
  });
  const t = R.today;
  ok(R.steps === '1,100 | 1,100 | 2,101 | 2,101 | 3,104 | 4,111 | 5,132 | 5,192 | 1,200', `the boxes: ${R.steps}`);
  ok(R.hist === '1,2,2,1,0', `from the history (q0 wrong lately → 1, q1 wrong then right → 2, q2 → 2, q3 once → 1, never answered → 0): ${R.hist}`);
  ok(R.derived, 'made from the history only (rebuilt when more history comes)');
  ok(R.due === 'true | 0 | 1,2', `due today: every answered question of chapter 1, the most overdue first – q1/q2 (box 2, 8 days) before q0 (box 1, 2 days) last (${R.due})`);
  ok(R.ch0.startsWith(`${R.ch0.split(',')[0]},${R.ch0.split(',')[0]},true,false`), `chapter 1: all answered = learned, not embedded yet (${R.ch0})`);
  ok(R.ch1 === '0,false', `chapter 2: never played (${R.ch1})`);
  ok(R.after === '2,2', `a finished game: due questions one box up (${R.after})`);
  ok(!R.derivedAfter, 'after a game it is the kid\'s own (not rebuilt from the history)');
  ok(R.sent === `2.${t}`, `sent with the progress as "box.day" (${R.sent})`);
  ok(R.merge === `true | 2,${t} | 4,${t} | new | 3,${t} | false`, `merged: an older day is not taken, a new question and a new set are, bad entries ignored (${R.merge})`);
  ok(R.sameDay === `true | 2,${t}`, `the same day → the lower box (${R.sameDay})`);
  ok(R.reset === 'null', `a reset kid starts empty (${R.reset})`);
  ok(R.resetOld.startsWith('false | {}'), `a copy made before the reset is not taken back (${R.resetOld})`);
  ok(R.stored, 'kept on the phone (sff_mem)');
  ok(!pageErrs.length, `no page errors ${pageErrs.join(' | ')}`);
  await b.close(); if (errs.length) process.exitCode = 1;
})().catch(e => { console.error('FAIL', e); process.exit(1); });
