// תרגול ממוקד – when the kid's card at home shows (focusCardFor / focusMoment / FC), one case at a time, an adult's home (he + en):
// a. no games → none; b. the start of a set (one station, a few mistakes) → none; c. two stations, 3 words still wrong → "N לחזק";
// d. the words fixed since (the last try right) → none; e. a test in 2 days: one station + two open words → the card, with "המבחן בעוד 2 ימים";
// f. old mistakes only (3 weeks) → none; g. a new set added after the mistakes, still at its start → none (the home leads with it);
// h. a set that ended: "התרגול הסתיים!" – not after FC.finDays, not with a handful of answers, not once a newer set of its subject was added.
// Usage: the app served on 8765 → node tools/tests/local_focus_moment.js
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
  for (const lang of ['he', 'en']) {
    console.log(lang);
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage();
    p.on('pageerror', e => errs.push(lang + ': ' + e.message));
    await p.addInitScript(l => localStorage.setItem('sff_lang', l), lang);
    await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(1800); await p.evaluate(() => document.getElementById('fbLogin')?.remove());
    const R = await p.evaluate(async () => {
      const day = 864e5, iso = t => new Date(t).toISOString().slice(0, 10), out = {};
      kids.push({ id: 'k1', name: 'נועה', grade: 4, color: '#FF5C8A' }); activeKid = 'k1';
      const base = await loadShare('en4');
      const mk = (id, sub, o = {}) => { const s = JSON.parse(JSON.stringify(base)); Object.assign(s, { id, questions: s.qs, kidId: 'k1', subject: sub, created: Date.now() - 5 * day }, o); delete s.demo; return s; };
      // a game of chapter ch: the first `bad` questions wrong (or the listed ones), at `at`
      const game = (s, ch, bad, at) => { const qs = getChapters(s)[ch].qs, wrong = q => Array.isArray(bad) ? bad.includes(q) : qs.indexOf(q) < bad;
        history.unshift({ at, kidId: 'k1', setId: s.id, ch, right: qs.filter(q => !wrong(q)).length, n: qs.length, mode: 'choice', retry: false,
          qr: qs.map(q => s.questions.indexOf(q) + '.' + (wrong(q) ? '0.' + (q.answer + 1) % q.options.length : '1')),
          qk: qs.map(q => tkey(q.question) + (wrong(q) ? ':' + tkey(q.options[(q.answer + 1) % q.options.length]) : '')), topics: { [qs[0].topic]: { r: qs.length - qs.filter(wrong).length, n: qs.length } } }); };
      const state = () => { const h = focusCardFor(kidById('k1')), d = document.createElement('div'); d.innerHTML = h; const c = d.querySelector('.fcard');
        return c ? (c.classList.contains('f1') ? 'fin' : 'open') + ' | ' + (window.sffT ? '' : '') + c.textContent.replace(/\s+/g, ' ').trim().slice(0, 120) : ''; };
      const reset = (...S) => { sets.length = 0; history.length = 0; sets.push(...S); };
      const A = mk('fA', 'אנגלית א');
      reset(A); out.a = state();
      const now = Date.now();
      reset(A); game(A, 0, 3, now - 3600e3); out.b = state();
      game(A, 1, 0, now - 3000e3); out.c = state();
      // d. the same words right in a later game
      { const qs = getChapters(A)[0].qs; game(A, 0, 0, now - 1000e3); out.d = state(); }
      // e. a test in 2 days: one station, one mistake
      const E = mk('fE', 'אנגלית ב', { examDate: iso(now + 2 * day) }); reset(E); game(E, 0, 1, now - 3600e3); out.e1 = state();
      reset(E); game(E, 0, 2, now - 3600e3); out.e = state();
      // i. a math set: the card, with no bare numbers as chips
      const mb = await loadShare('math4'), M = JSON.parse(JSON.stringify(mb)); Object.assign(M, { id: 'fM', questions: M.qs, kidId: 'k1', subject: 'חשבון', created: now - 5 * day }); delete M.demo;
      reset(M); { const C = getChapters(M), num = q => !/\p{L}/u.test(String(q.options[q.answer]));
        const pick = ch => C[ch].qs.filter(num).slice(0, 2); game(M, 0, pick(0), now - 3600e3); game(M, 1, pick(1), now - 3000e3);
        const d = document.createElement('div'); d.innerHTML = focusCardFor(kidById('k1')); out.iCard = !!d.querySelector('.fcard'); out.iChips = d.querySelectorAll('.fwords span').length; }
      // f. old mistakes only
      reset(A); game(A, 0, 3, now - 22 * day); game(A, 1, 1, now - 21 * day); out.f = state();
      // g. a new set added after the mistakes, still at its start
      const N = mk('fN', 'מתמטיקה', { created: now - 1800e3 }); reset(A, N); game(A, 0, 3, now - 3 * 3600e3); game(A, 1, 1, now - 2 * 3600e3); out.g = state();
      N.created = now - 3 * day; out.g2 = state();
      // h. a set that ended
      const F = mk('fF', 'אנגלית ג'); const nCh = getChapters(F).length;
      reset(F); for (let ch = 0; ch < nCh; ch++) game(F, ch, ch < 2 ? 2 : 0, now - 3600e3 + ch); out.h = state();
      out.hN = nCh;
      reset(F); for (let ch = 0; ch < nCh; ch++) game(F, ch, ch < 2 ? 2 : 0, now - 9 * day + ch); out.hOld = state();
      const F2 = mk('fF2', 'אנגלית ג', { created: now - 1800e3 }); reset(F, F2); for (let ch = 0; ch < nCh; ch++) game(F, ch, ch < 2 ? 2 : 0, now - 3600e3 + ch); out.hNew = state();
      const G = mk('fG', 'אנגלית ד', { examDate: iso(now - day) }); reset(G); { const q = getChapters(G)[0].qs; history.unshift({ at: now - 2 * day, kidId: 'k1', setId: 'fG', ch: 0, right: 1, n: 3, mode: 'choice', qr: q.slice(0, 3).map((x, i) => G.questions.indexOf(x) + (i ? '.0.' + (x.answer + 1) % x.options.length : '.1')), qk: [], topics: {} }); } out.hFew = state();
      return out;
    });
    console.log(JSON.stringify(R, null, 1));
    const W = lang === 'he' ? { str: /לחזק/, soon: /המבחן בעוד 2 ימים · מהטעויות של/, fin: /התרגול הסתיים!/ } : { str: /to strengthen/, soon: /The test is in 2 days · from/, fin: /Practice set done!|done!/i };
    ok(R.a === '', 'a. no games → no card');
    ok(R.b === '', 'b. the start of a set (one station, 3 mistakes) → no card');
    ok(/^open/.test(R.c) && W.str.test(R.c), 'c. two stations, 3 words still wrong → "N to strengthen"');
    ok(R.d === '', 'd. the words fixed since → no card');
    ok(R.e1 === '', 'e. a test in 2 days with one question to strengthen → no card (never a practice of one question)');
    ok(R.iCard && R.iChips === 0, 'i. a math set: the card, with no bare numbers ("11") as chips');
    ok(/^open/.test(R.e) && W.soon.test(R.e), 'e. a test in 2 days, one station + two open words → the card, with the days');
    ok(R.f === '', 'f. old mistakes only (3 weeks) → no card');
    ok(R.g === '', 'g. a new set at its start, added after the mistakes → no card');
    ok(/^open/.test(R.g2), '…and back once the new set is a few days old');
    ok(/^fin/.test(R.h) && (lang === 'en' || W.fin.test(R.h)), 'h. a set that ended → "התרגול הסתיים!"');
    ok(R.hOld === '', '…not 9 days after its last game');
    ok(R.hNew === '', '…not once a newer set of its subject was added');
    ok(R.hFew === '', '…not a test that passed after a handful of answers');
  }
  console.log(JSON.stringify({ errs })); await b.close(); process.exit(errs.length ? 1 : 0);
})();
