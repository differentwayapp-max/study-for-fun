// A game left in the middle (✕) is not a whole game (a parent's report: 4 exercises, ✕, "מושלם!" + the day's trophy).
// For choice, match and riddle, he + en: a station's game, 4 answers (one of them wrong), ✕ →
//  - the screen: "עצרת באמצע", no stars / "perfect" / trophy, "continue where I stopped";
//  - the history: part:1, of = the game's questions, n = 4; the station is not passed, not today's trophy count, no league points,
//    no chapter best; the mistake is in focusOf; the answers count for readiness; the streak counts the day;
//  - the set's history sheet: "יצא/ה באמצע · 4/N", not in "N משחקים";
//  - "continue" plays the questions left in the same station, and that game, played to its end, is a whole game (passed, counted).
// Usage: the app served on 8765 → node tools/tests/local_quit_mid.js   (OUT=dir for screenshots)
const { chromium } = require('playwright');
const OUT = process.env.OUT || '';
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
  for (const lang of ['he', 'en']) for (const mode of ['choice', 'match', 'riddle']) {
    console.log(`${lang} · ${mode}`);
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage();
    p.on('pageerror', e => errs.push(`${lang} ${mode}: ${e.message}`));
    await p.addInitScript(l => localStorage.setItem('sff_lang', l), lang);
    await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(1800);
    await p.evaluate(() => { document.getElementById('fbLogin')?.remove(); document.getElementById('sffLoad')?.remove(); });
    const R = await p.evaluate(async mode => {
      const s = await loadShare('en4-nov26'); s.id = 'q1'; s.questions = s.qs; delete s.demo; s.kidId = 'k1'; s.dailyGoal = 1;
      kids.push({ id: 'k1', name: 'עדי', grade: 3, color: '#FF5C8A' }); activeKid = 'k1'; sets.push(s);
      const vis = id => !document.getElementById(id).classList.contains('hidden'), txt = id => document.getElementById(id).innerText;
      const before = { done: chaptersDone(s).size, today: todayCount(s.id), troph: trophyDays(s), ready: examReady(s) };
      const word = q => String(q.options[q.answer]).trim().length > 2;
      const C = getChapters(s), CH = C.findIndex((c, i) => { const P = modePool({ questions: chapterQs(s, i), chapters: s.chapters }, mode); return P.length >= MIN[mode] + 4 && P.filter(word).length >= 3; });   // a station that has this game
      startGame(s, null, mode, CH);
      const got = G.mode, all = G.qs.length;
      const bad = G.qs.find(word) || G.qs[3],   /* a word: a lone letter is never listed in focused practice */ q4 = [...G.qs.filter(q => q !== bad).slice(0, 3), bad], pick = (bad.answer + 1) % bad.options.length;
      G.res = q4.map((q, i) => i < 3 ? { q, ok: true } : { q, ok: false, pick }); G.i = 4; G.score = 30;
      quitGame(); await new Promise(r => setTimeout(r, 400));
      const h = history[0], scr = { end: vis('vEnd'), title: txt('eTitle'), sub: txt('eSub'), stars: document.querySelectorAll('#eStars svg').length,
        trophy: txt('eTrophy'), cont: vis('eCont'), comp: vis('eComp') };
      const after = { done: chaptersDone(s).size, today: todayCount(s.id), troph: trophyDays(s), best: chapterBest(s)[0], pass: passedRound(h), q: lgQual(h), lg: leagueWeek(kidById("k1"), lgWeekOf(Date.now())).games,
        streak: kidStreak(kidById('k1')), focus: focusOf(s).items.map(x => x.label.toLowerCase()), want: String(bad.options[bad.answer]).trim().toLowerCase(), ready: examReady(s) };
      openSetHistory(s.id); await new Promise(r => setTimeout(r, 400)); const hist = document.getElementById('histDlg').innerText; closeSetHistory && closeSetHistory();
      // continue where I stopped: the questions left, the same station; played to its end → a whole game
      show('vEnd'); contGame();
      const cont = { game: vis('vGame'), n: G.qs.length, ch: G.ch, mode: G.mode, none: G.qs.every(q => !q4.includes(q)) };
      G.res = G.qs.map(q => ({ q, ok: true })); G.i = G.qs.length; endGame(); await new Promise(r => setTimeout(r, 300));
      const h2 = history[0], fin = { part: !!h2.part, done: chaptersDone(s).size, today: todayCount(s.id), title: txt('eTitle'), stars: document.querySelectorAll('#eStars svg').length, q: lgQual(h2) };
      return { CH, got, all, h: { part: h.part, of: h.of, n: h.n, right: h.right, ch: h.ch, qr: h.qr.length }, before, scr, after, hist, cont, fin };
    }, mode);
    if (OUT) await p.screenshot({ path: `${OUT}/quit_${lang}_${mode}.png` });
    const he = lang === 'he';
    ok(R.got === mode, `the game is ${mode} (station ${R.CH + 1}, ${R.all} questions)`);
    ok(R.h.part === 1 && R.h.of === R.all && R.h.n === 4 && R.h.right === 3 && R.h.qr === 4 && R.h.ch === R.CH, 'history: part:1, of:' + R.h.of + ', n:4 – the answers kept: ' + JSON.stringify(R.h));
    ok(R.scr.end && (he ? R.scr.title === 'עצרת באמצע' : /stopped in the middle/i.test(R.scr.title)) && R.scr.stars === 0 && !/מושלם|perfect/i.test(R.scr.title + R.scr.sub)
      && !R.scr.trophy.trim() && !R.scr.comp && R.scr.cont, 'the screen: "' + R.scr.title + '" · ' + R.scr.sub.replace(/\s+/g, ' ') + ' – no stars, trophy or points, a continue button');
    ok(he ? /ענית על 4 מתוך/.test(R.scr.sub) : /You answered 4 of/.test(R.scr.sub), 'it says how many were answered');
    ok(R.after.done === R.before.done && R.after.today === R.before.today && R.after.troph === R.before.troph && !R.after.pass && !R.after.q && R.after.best == null && R.after.lg === 0,
      'not passed, not counted for the trophy, no league points, no chapter best');
    ok(R.after.streak >= 1, 'the streak counts the day (a day of practice)');
    ok(R.after.focus.includes(R.after.want), 'the mistake is in focused practice (' + R.after.want + ')');
    ok(R.after.ready.pct > R.before.ready.pct || R.after.ready.pct > 0, 'the answers count for readiness (' + R.before.ready.pct + ' → ' + R.after.ready.pct + ')');
    ok(he ? /יצא\/ה באמצע · 4\/\d+/.test(R.hist) && /(^|\n)0 משחקים ב-14 ימים/.test(R.hist)
          : /Left in the middle · 4\/\d+/.test(R.hist) && /0 games in 14 days/.test(R.hist), 'the set\'s history: "left in the middle · 4/N", 0 games');
    ok(R.cont.game && R.cont.ch === R.CH && R.cont.n === R.all - 4 && R.cont.none, `continue: the ${R.cont.n} questions left of the same station`);
    ok(!R.fin.part && R.fin.done === R.before.done + 1 && R.fin.today === R.before.today + 1 && R.fin.stars > 0 && R.fin.q, 'played to its end: a whole game (passed, counted, stars)');
    await p.close();
  }
  // the owner's other option: fewer than 3 answers → straight to the map, no screen (the answers still kept)
  { const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', e => errs.push('min: ' + e.message));
    await p.addInitScript(() => { localStorage.setItem('sff_lang', 'he'); window.SFF_QUIT_MIN = 3; });
    await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(1800);
    await p.evaluate(() => { document.getElementById('fbLogin')?.remove(); document.getElementById('sffLoad')?.remove(); });
    const R = await p.evaluate(async () => { const s = await loadShare('en4-nov26'); s.id = 'q2'; s.questions = s.qs; delete s.demo; s.kidId = 'k1';
      kids.push({ id: 'k1', name: 'עדי', grade: 3, color: '#FF5C8A' }); sets.push(s);
      startGame(s, null, 'choice', 0); G.res = G.qs.slice(0, 2).map(q => ({ q, ok: true })); G.i = 2; quitGame();
      const a = { road: !document.getElementById('vRoad').classList.contains('hidden'), end: !document.getElementById('vEnd').classList.contains('hidden'), h: history[0] && history[0].part };
      startGame(s, null, 'choice', 0); G.res = G.qs.slice(0, 3).map(q => ({ q, ok: true })); G.i = 3; quitGame();
      return { a, b: !document.getElementById('vEnd').classList.contains('hidden') }; });
    ok(R.a.road && !R.a.end && R.a.h === 1 && R.b, 'QUIT_MIN 3: 2 answers → the map (kept as part), 3 answers → the screen');
    if (OUT) await p.screenshot({ path: `${OUT}/quit_min3.png` });
    await p.close(); }
  console.log(JSON.stringify({ errs })); await b.close(); process.exit(errs.length ? 1 : 0);
})();
