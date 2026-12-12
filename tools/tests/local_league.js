// The family league (docs/family-league-plan.md, the mockup docs/family-league-mockup.html): leagueWeek – every line of the points
// table, the caps (3 stations, 25 for fixes, 5 games, 80 a day), what never counts (a game left in the middle, memory, a test-level
// game or a retry for a station, under 30%), a station passed before the week = 2, the week's edge in Israel time (Saturday 23:59 /
// Sunday 00:00 – also on a phone in another time zone), the kid's reset; the order and the nudge line; last week's "ghost" up to the
// same moment; a title for every kid, each a different one; the family goal; the parent's challenge (win / tie / lose / ended) and the
// parent's own round never in any history or memory; the league off / a teacher's group → no card; he / en (no Hebrew left but names).
// OUT=dir: screenshots – the home (a family / a kid alone), the end of a game, the week's summary (family / alone) at 360 and 390, he / en.
// Usage: the app served (PORT, default 8765) → node tools/tests/local_league.js
const { chromium } = require('playwright');
const BASE = `http://localhost:${process.env.PORT || 8765}/`, OUT = process.env.OUT || '';
const fails = []; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails.push(m); };
// an instant in Israel (December: UTC+2)
const IL = (day, hm = '12:00') => Date.parse(`${day}T${hm}:00+02:00`);
const NOW = IL('2026-12-09', '12:00');      // a Wednesday; the week started on Sunday 2026-12-06
const prep = async (p, lang, tz) => {
  await p.addInitScript(([l, now]) => { localStorage.setItem('sff_lang', l); window.SFF_LG_NOW = now; }, [lang, NOW]);
  await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1600);
  await p.evaluate(async () => {
    ['fbLogin', 'sffLoad', 'intro'].forEach(i => document.getElementById(i)?.remove()); document.documentElement.classList.remove('booting');
    window.__en = await loadShare('en4'); window.__m = await loadShare('math4');
    // a fresh family: kids, one practice set each, an empty history
    window.FAM = (n = 3) => { kids.length = 0; sets.length = 0; history.length = 0; BIN.length = 0; MEM && Object.keys(MEM).forEach(k => delete MEM[k]);
      const K = [{ id: 'k1', name: 'נועה', grade: 5, color: '#FF5C8A', avatar: { type: 'emoji', value: '🦊' } }, { id: 'k2', name: 'יואב', grade: 2, color: '#2F6BFF', avatar: { type: 'emoji', value: '🐯' } },
        { id: 'k3', name: 'תמר', grade: 0, color: '#24C78E', avatar: { type: 'emoji', value: '🦄' } }, { id: 'k4', name: 'אורי', grade: 3, color: '#F2A63B' }, { id: 'k5', name: 'מאיה', grade: 4, color: '#B9A7FF' }, { id: 'k6', name: 'דן', grade: 1, color: '#2F6BFF' }];
      K.slice(0, n).forEach(k => { kids.push({ ...k }); sets.push(window.MK('s_' + k.id, k.id)); }); activeKid = 'k1'; LG = lgClean(null); };
    window.MK = (id, kid, o = {}) => { const s = JSON.parse(JSON.stringify(window.__en)); Object.assign(s, { id, questions: s.qs, kidId: kid, created: Date.now() - 30 * 864e5, dailyGoal: 2, examDate: '' }, o); delete s.demo; return s; };
    // a game: right of n, at, on a set and a station
    window.GM = (kid, setId, ch, right, n, at, o = {}) => { history.unshift({ at, kidId: kid, setId, ch, right, n, mode: 'choice', retry: false, qr: [], qk: [], topics: {}, ...o }); history.sort((a, b) => b.at - a.at); };
    window.WK = (kid, w, o) => leagueWeek(kid, w || '2026-12-06', o);
    window.LN = (kid, w, o) => Object.fromEntries(WK(kid, w, o).lines.map(l => [l.k, l.p]));
  });
};
(async () => {
  const b = await chromium.launch();
  // ---------- 1. the points (Hebrew, a phone in Israel) ----------
  { const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Jerusalem' })).newPage(); p.on('pageerror', e => fails.push('page error ' + e.message));
    await prep(p, 'he');
    const R = await p.evaluate(() => { const il = (d, hm = '12:00') => Date.parse(`${d}T${hm}:00+02:00`), out = {};
      const MON = '2026-12-07', TUE = '2026-12-08', WED = '2026-12-09';
      // daily goal: 2 games of one set on a day → 20; one game → none; the day before its test the goal is one more
      FAM(1); GM('k1', 's_k1', 5, 1, 10, il(MON, '10:00')); out.goal1 = LN('k1').goal || 0;
      GM('k1', 's_k1', 5, 2, 10, il(MON, '11:00')); out.goal2 = LN('k1').goal || 0;
      FAM(1); sets[0].examDate = TUE; GM('k1', 's_k1', 5, 1, 10, il(MON, '10:00')); GM('k1', 's_k1', 5, 1, 10, il(MON, '11:00')); out.goalEve2 = LN('k1').goal || 0;
      GM('k1', 's_k1', 5, 1, 10, il(MON, '12:00')); out.goalEve3 = LN('k1').goal || 0;
      // a station passed for the first time → 15 (+5 the game); passed again the same week → no station
      FAM(1); GM('k1', 's_k1', 0, 8, 10, il(MON)); out.st1 = LN('k1');
      GM('k1', 's_k1', 0, 9, 10, il(TUE)); out.st2 = LN('k1'); out.st2n = WK('k1').stations;
      // 4 new stations on one day → 3 counted
      FAM(1); [0, 1, 2, 3].forEach(c => GM('k1', 's_k1', c, 9, 10, il(MON, '1' + c + ':00'))); out.st4 = LN('k1').station;
      // not a station: a retry, a test-level game, memory, a game left in the middle, under 70%
      FAM(1); GM('k1', 's_k1', 0, 10, 10, il(MON, '09:00'), { retry: true }); GM('k1', 's_k1', 1, 10, 10, il(MON, '09:10'), { lvl: 2 });
      GM('k1', 's_k1', 2, 10, 10, il(MON, '09:20'), { mode: 'memory' }); GM('k1', 's_k1', 3, 4, 4, il(MON, '09:30'), { part: 1, of: 10 }); GM('k1', 's_k1', 4, 6, 10, il(MON, '09:40'));
      out.noSt = LN('k1'); out.noStW = WK('k1');
      // the memory game and a game left in the middle add nothing at all; 0 right / under 30% neither
      FAM(1); sets[0].dailyGoal = 5; GM('k1', 's_k1', 2, 10, 10, il(MON), { mode: 'memory' }); GM('k1', 's_k1', 3, 4, 4, il(MON, '13:00'), { part: 1, of: 10 }); GM('k1', 's_k1', 3, 2, 10, il(MON, '14:00')); GM('k1', 's_k1', 3, 0, 10, il(MON, '15:00'));
      out.nothing = WK('k1').pts;
      // fixing in a focused practice: 5 a right answer, 25 a day at most
      FAM(1); sets.push(MK('r1', 'k1', { reinf: 's_k1' })); GM('k1', 'r1', 0, 3, 4, il(MON, '10:00')); out.fix3 = LN('k1').fix;
      GM('k1', 'r1', 0, 4, 4, il(MON, '11:00')); out.fix7 = LN('k1').fix; out.fixed = WK('k1').fixed;
      // 7 games on a day → 5 counted
      FAM(1); for (let i = 0; i < 7; i++) GM('k1', 's_k1', 5, 4, 10, il(WED, '0' + i + ':30')); out.g7 = LN('k1'); out.g7n = WK('k1').games;
      // a station passed before this week → 2
      FAM(1); GM('k1', 's_k1', 1, 9, 10, il('2026-12-01')); GM('k1', 's_k1', 1, 9, 10, il(MON)); out.again = LN('k1');
      // a streak: from the third day in a row, 5 a day – also across the week's edge
      FAM(1); [MON, TUE, WED].forEach(d => GM('k1', 's_k1', 5, 5, 10, il(d))); out.streak = LN('k1').streak; out.streakNow = WK('k1').streak;
      FAM(1); ['2026-12-04', '2026-12-05', '2026-12-06'].forEach(d => GM('k1', 's_k1', 5, 5, 10, il(d))); out.streakEdge = LN('k1').streak; out.edgeSun = WK('k1').perDay['2026-12-06'];
      // the day's cap: 80
      FAM(1); sets.push(MK('r1', 'k1', { reinf: 's_k1' })); sets[0].dailyGoal = 1; [0, 1, 2].forEach(c => GM('k1', 's_k1', c, 9, 10, il(MON, '1' + c + ':00'))); GM('k1', 'r1', 0, 5, 5, il(MON, '14:00'));
      out.cap = WK('k1').perDay[MON]; out.capRaw = 20 + 45 + 25 + 20;
      // a reset: games before it are gone from the league
      FAM(1); GM('k1', 's_k1', 0, 9, 10, il(MON)); GM('k1', 's_k1', 1, 9, 10, il(WED, '09:00')); kids[0].resetAt = il(TUE); out.reset = LN('k1'); out.resetPts = WK('k1').pts;
      // the order and the nudge line
      FAM(3); GM('k1', 's_k1', 0, 9, 10, il(MON)); GM('k2', 's_k2', 0, 9, 10, il(MON)); GM('k2', 's_k2', 1, 9, 10, il(TUE)); GM('k3', 's_k3', 5, 5, 10, il(TUE));
      const rows = lgRows('2026-12-06'); out.order = rows.map(r => r.k.name + ':' + r.w.pts).join(' ');
      out.nudge1 = lgNudge(rows, 'k1'); out.nudgeTop = lgNudge(rows, 'k2'); out.nudge3 = lgNudge(rows, 'k3');
      FAM(3); out.nudge0 = lgNudge(lgRows('2026-12-06'), 'k1');
      // the ghost: last week up to the same moment (Wednesday noon) – Monday's game counts, Thursday's not yet
      FAM(1); GM('k1', 's_k1', 0, 9, 10, il('2026-11-30')); GM('k1', 's_k1', 1, 9, 10, il('2026-12-03')); GM('k1', 's_k1', 2, 9, 10, il(MON));
      { const S = lgSelf(kidById('k1')); out.ghost = S.ghost; out.last = S.last; out.now = S.now.pts; out.selfNudge = lgSelfNudge(S); }
      GM('k1', 's_k1', 3, 9, 10, il(TUE)); GM('k1', 's_k1', 4, 9, 10, il(TUE, '13:00')); out.selfNudge2 = lgSelfNudge(lgSelf(kidById('k1')));
      // titles: every kid one, each different (3 kids; 6 kids – more kids than titles)
      FAM(3); sets.push(MK('r3', 'k3', { reinf: 's_k3' }));
      ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'].forEach(d => GM('k2', 's_k2', 5, 5, 10, il(d)));
      [0, 1, 2].forEach(c => GM('k1', 's_k1', c, 9, 10, il('2026-12-01', '1' + c + ':00'))); GM('k3', 'r3', 0, 6, 6, il('2026-12-02'));
      { const A = lgAwards(lgRows('2026-11-29')); out.aw3 = Object.entries(A).map(([k, a]) => k + ':' + a.ico).sort().join(' '); out.aw3u = new Set(Object.values(A).map(a => a.t)).size; }
      FAM(6); ['k1', 'k2', 'k3', 'k4'].forEach((k, i) => GM(k, 's_' + k, 0, 9, 10, il('2026-12-01', '1' + i + ':00')));
      { const A = lgAwards(lgRows('2026-11-29')); out.aw6 = Object.keys(A).length; out.aw6u = new Set(Object.values(A).map(a => a.t)).size; out.aw6zero = A.k6 && A.k6.ico; }
      // the family goal: 170 a kid, rounded to 10; the parent's own number wins
      FAM(3); out.goalDef = lgGoal(); LG = lgClean({ goal: 400 }); out.goalSet = lgGoal();
      FAM(1); out.goalOne = lgGoal();
      // the challenge: the parent's 8/10 on station 4 (ch 3)
      FAM(1); const at = il(MON, '08:00'); LG = lgClean({ chal: { k1: { setId: 's_k1', ch: 3, right: 8, n: 10, by: 'אמא', at, exp: at + 7 * 864e5 } } });
      out.cNone = lgChalRes(lgChalFor('k1')).st;
      GM('k1', 's_k1', 3, 9, 10, il(MON, '07:00')); out.cBefore = lgChalRes(lgChalFor('k1')).st;      // before the challenge – not counted
      GM('k1', 's_k1', 3, 7, 10, il(MON, '09:00')); out.cLose = lgChalRes(lgChalFor('k1')).st;
      GM('k1', 's_k1', 3, 8, 10, il(MON, '10:00')); out.cTie = lgChalRes(lgChalFor('k1')).st;
      GM('k1', 's_k1', 3, 9, 10, il(MON, '11:00')); { const r = lgChalRes(lgChalFor('k1')); out.cWin = r.st + ' ' + r.r + '/' + r.n; }
      out.cardWin = (() => { const d = document.createElement('div'); d.innerHTML = lgChalCard(kidById('k1')); return d.textContent.replace(/\s+/g, ' ').trim(); })();
      // the return challenge: the kid's phone writes nothing; the parent's app sees the kid's win in the history
      out.backNeutral = (lgBackFor(kidById('k1')) || {}).r && lgBackRowFor(kidById('k1')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      kids[0].g = 'f'; out.backF = lgBackRowFor(kidById('k1')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); kids[0].g = 'm'; out.backM = lgBackRowFor(kidById('k1')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); delete kids[0].g;
      window.SFF_KID_DEVICE = true; { const lg0 = JSON.stringify(LG); out.kidNoBack = lgBackFor(kidById('k1')); const d = document.createElement('div'); d.innerHTML = lgChalCard(kidById('k1')); document.body.appendChild(d);
        d.querySelector('#lgChBack').click(); out.kidTap = [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' '); out.kidWrote = JSON.stringify(LG) !== lg0; d.remove(); } window.SFF_KID_DEVICE = undefined;
      window.SFF_LG_NOW = at + 8 * 864e5; out.cExpired = lgChalFor('k1'); out.cardExpired = lgChalCard(kidById('k1')); window.SFF_LG_NOW = il(WED);
      // no card: the league off; a teacher's group; a kid with no practice set
      FAM(2); out.cardOn = !!leagueCardFor(kidById('k1')); LG = lgClean({ on: false }); out.cardOff = leagueCardFor(kidById('k1')); LG = lgClean(null);
      window.SFF_KIND = 'class'; out.cardClass = leagueCardFor(kidById('k1')); window.SFF_KIND = undefined;
      sets.splice(1, 1); out.inLeague = leagueKids().map(k => k.id).join(',');
      // gender: the league speaks to the kid as a girl / a boy; unset – the neutral wording
      FAM(3); GM('k1', 's_k1', 0, 9, 10, il(MON)); GM('k2', 's_k2', 0, 9, 10, il(MON)); GM('k2', 's_k2', 1, 9, 10, il(TUE)); GM('k3', 's_k3', 5, 5, 10, il(TUE));
      kids[0].g = 'f'; kids[1].g = 'm'; kids[2].g = 'm'; { const rows = lgRows('2026-12-06'); out.gF = lgNudge(rows, 'k1'); out.gTopM = lgNudge(rows, 'k2'); out.gM = lgNudge(rows, 'k3'); }
      kids[1].g = 'f'; out.gTopF = lgNudge(lgRows('2026-12-06'), 'k2');
      FAM(1); GM('k1', 's_k1', 0, 9, 10, il('2026-11-30')); GM('k1', 's_k1', 1, 9, 10, il('2026-12-04')); GM('k1', 's_k1', 2, 9, 10, il(MON)); GM('k1', 's_k1', 3, 9, 10, il(TUE));
      { const S = lgSelf(kidById('k1')); out.selfN = lgSelfNudge(S, kidById('k1')); kids[0].g = 'f'; out.selfF = lgSelfNudge(S, kidById('k1')); kids[0].g = 'm'; out.selfM = lgSelfNudge(S, kidById('k1')); }
      FAM(3); sets.push(MK('r3', 'k3', { reinf: 's_k3' })); GM('k3', 'r3', 0, 6, 6, il('2026-12-02')); GM('k1', 's_k1', 5, 5, 10, il('2026-12-02'));
      kids[2].g = 'f'; { const A = lgAwards(lgRows('2026-11-29')); out.awF = A.k3.t; }
      { const w = p => ({ pts: p, best: 0, fixed: 0, stations: 0, days: 0, games: 0 }); const A = lgAwards([{ k: { id: 'b', g: 'f' }, w: w(12) }, { k: { id: 'a', g: 'm' }, w: w(10) }, { k: { id: 'c', g: 'f' }, w: w(8) }]); out.awM = A.a.t; out.awF2 = A.c.t; }
      // fix points: the game's own mark (reinf: 1) – the focused set may be gone
      FAM(1); GM('k1', 'gone', 0, 3, 4, il(MON), { reinf: 1 }); out.fixMark = LN('k1').fix;
      return out; });
    console.log(JSON.stringify(R));
    ok(R.goal1 === 0 && R.goal2 === 20, 'the daily goal: 2 games of a set on a day → 20, one game → none');
    ok(R.goalEve2 === 0 && R.goalEve3 === 20, '…the day before its test the goal is one more (todayGoal)');
    ok(R.st1.station === 15 && R.st1.game === 5 && R.st2.station === 15 && R.st2.game === 10 && R.st2n === 1, 'a station passed for the first time → 15 (+5 the game); passed again → no second 15');
    ok(R.st4 === 45, '4 new stations on a day → 3 counted (45)');
    ok(!R.noSt.station && R.noStW.stations === 0, 'not a station: a retry, a test-level game, memory, a game left in the middle, under 70%');
    ok(R.nothing === 0, 'nothing at all for the memory bonus, a game left in the middle, under 30%, no right answer');
    ok(R.fix3 === 15 && R.fix7 === 25 && R.fixed === 7, 'a fix in a focused practice: 5 a right answer, 25 a day at most');
    ok(R.g7.game === 25 && R.g7n === 7, '7 games on a day → 5 counted');
    ok(R.again.again === 2 && !R.again.game && !R.again.station, 'a game on a station passed before the week → 2');
    ok(R.streak === 5 && R.streakNow === 3, 'a streak: the third day in a row → 5 (🔥3)');
    ok(R.streakEdge === 5 && R.edgeSun === 10, '…counted across the week\'s edge (Friday, Saturday, Sunday → Sunday gets the streak)');
    ok(R.cap === 80 && R.capRaw > 80, 'the day\'s cap: 80');
    ok(R.reset.station === 15 && R.reset.game === 5 && Object.keys(R.reset).length === 2 && R.resetPts === 20, 'a kid\'s reset: the games before it are gone from the league (the station after it is its first pass now)');
    ok(R.order === 'יואב:40 נועה:20 תמר:5', 'the order by points: ' + R.order);
    ok(R.nudge1 === 'עוד 21 נקודות לעקוף את יואב' && /^👑 במקום הראשון! נועה במרחק 20$/.test(R.nudgeTop) && /לעקוף את נועה$/.test(R.nudge3), 'the nudge: how far to the one above, the lead – never a place number: ' + [R.nudge1, R.nudgeTop, R.nudge3].join(' | '));
    ok(/^עונה חדשה/.test(R.nudge0), '…a week nobody played: "עונה חדשה!"');
    ok(R.ghost === 20 && R.last === 40 && R.now === 20 && /^בדיוק כמו בשבוע שעבר · עוד 21 לשיא$/.test(R.selfNudge), 'a kid alone: last week up to the same moment (the ghost) = 20 of 40: ' + R.selfNudge);
    ok(/^🎉 שיא חדש/.test(R.selfNudge2), '…past all of last week → "🎉 שיא חדש!"');
    ok(R.aw3u === 3 && R.aw3 === 'k1:🚀 k2:🔥 k3:🧹', 'titles: each of 3 kids a different one (🔥 streak, 🧹 fixes, 🚀 stations): ' + R.aw3);
    ok(R.aw6 === 6 && R.aw6u === 6 && R.aw6zero === '🌱', '…6 kids: every kid one, all different, a kid who did not play gets "🌱"');
    ok(R.goalDef === 510 && R.goalSet === 400 && R.goalOne === 170, 'the family goal: 170 a kid (510 for 3), the parent\'s number wins (400), a kid alone 170');
    ok(R.cNone === 'none' && R.cBefore === 'none' && R.cLose === 'lose' && R.cTie === 'tie' && R.cWin === 'win 9/10', 'the challenge: before it – nothing, 7/10 – not yet, 8/10 – a tie, 9/10 – a win');
    ok(/ניצחת את אמא! 9\/10 מול 8\/10/.test(R.cardWin) && /לאתגר את אמא בחזרה/.test(R.cardWin), 'the challenge card: "ניצחת את אמא! 9/10 מול 8/10" + "לאתגר את אמא בחזרה"');
    ok(/^🎯 נועה מאתגר\/ת אותך: 9\/10 בתחנה 4/.test(R.backNeutral) && /לנסות/.test(R.backNeutral) && /נועה מאתגרת אותך/.test(R.backF) && /נועה מאתגר אותך/.test(R.backM), 'the return challenge on the parent\'s phone: "' + R.backNeutral + '" (בת: מאתגרת, בן: מאתגר)');
    ok(R.kidNoBack === null && /האתגר יופיע לאמא בטלפון/.test(R.kidTap) && !R.kidWrote, 'the kid\'s "challenge back": a message only, nothing written (' + R.kidTap + ')');
    ok(R.gF === 'עוד 21 נקודות ואת עוקפת את יואב' && /^👑 אתה במקום הראשון! נועה במרחק 20$/.test(R.gTopM) && /^עוד \d+ נקודות ואתה עוקף את נועה$/.test(R.gM) && /^👑 את במקום הראשון!/.test(R.gTopF), 'gender: ' + [R.gF, R.gTopM, R.gM, R.gTopF].join(' | '));
    ok(/^מקדימים את השבוע שעבר/.test(R.selfN) && /^את מקדימה את עצמך/.test(R.selfF) && /^אתה מקדים את עצמך/.test(R.selfM), 'gender – a kid alone: ' + [R.selfN, R.selfF, R.selfM].join(' | '));
    ok(R.awF === 'תיקנה הכי הרבה' && R.awM === 'צבר 10 נקודות' && R.awF2 === 'צברה 8 נקודות', 'gender – the titles: ' + [R.awF, R.awM, R.awF2].join(' | '));
    ok(R.fixMark === 15, 'fix points from the game\'s own mark (reinf: 1), the focused set gone (' + R.fixMark + ')');
    ok(R.cExpired === null && R.cardExpired === '', '…after 7 days the challenge is gone');
    ok(R.cardOn && R.cardOff === '' && R.cardClass === '', 'no card with the league off or in a teacher\'s group');
    ok(R.inLeague === 'k1', 'only kids with a practice set are in the league');

    // the parent's own round: never in a history, the memory, the progress or the league
    const C = await p.evaluate(async () => { FAM(2); window.SFF_UID = 'u_mom'; const h0 = history.length, m0 = JSON.stringify(MEM), pushed = [];
      const pp = window.pushProgress; window.pushProgress = id => pushed.push(id);
      openChal(); await new Promise(r => setTimeout(r, 50)); const sheet = !!document.getElementById('lgChalDlg');
      CH.kid = 'k2'; CH.set = 's_k2'; CH.ch = 1; renderChal(); document.getElementById('lgChBy').value = 'אמא'; chalPlay();
      const n = G.qs.length; G.res = G.qs.map((q, i) => ({ q, ok: i < n - 1 })); endGame();
      window.pushProgress = pp;
      return { sheet, hist: history.length - h0, mem: JSON.stringify(MEM) === m0, pushed: pushed.length, chal: LG.chal.k2 && [LG.chal.k2.right, LG.chal.k2.n, LG.chal.k2.ch, LG.chal.k2.by].join(','), n,
        names: LG.names.u_mom, title: document.getElementById('eTitle').textContent, done: !document.getElementById('eDone').classList.contains('hidden'), map: document.getElementById('eMap').classList.contains('hidden'),
        week: leagueWeek('k2').pts }; });
    ok(C.sheet && C.hist === 0 && C.mem && C.pushed === 0 && C.week === 0, 'the parent\'s challenge round: not in any history, the memory, the progress or the league');
    const B = await p.evaluate(async () => { const il = (d, hm = '12:00') => Date.parse(`${d}T${hm}:00+02:00`); FAM(1); window.SFF_UID = 'u_mom'; const at = il('2026-12-07', '08:00');
      LG = lgClean({ chal: { k1: { setId: 's_k1', ch: 3, right: 8, n: 10, by: 'אמא', at, exp: at + 7 * 864e5, uid: 'u_mom' } } }); GM('k1', 's_k1', 3, 9, 10, il('2026-12-07', '11:00'));
      const other = (() => { window.SFF_UID = 'u_dad'; const x = lgBackFor(kidById('k1')); window.SFF_UID = 'u_mom'; return x; })();
      go('kids'); await new Promise(r => setTimeout(r, 300)); const row = document.getElementById('lgBack_k1')?.innerText.replace(/\s+/g, ' ') || '';
      const h0 = history.length, m0 = JSON.stringify(MEM); chalBackPlay('k1'); const n = G.qs.length, st = G.mode; G.res = G.qs.map(q => ({ q, ok: true })); endGame();
      const res = { other, row, st, n, hist: history.length - h0, mem: JSON.stringify(MEM) === m0, back: LG.chal.k1.back && [LG.chal.k1.back.right, LG.chal.k1.back.n].join('/'), title: document.getElementById('eTitle').textContent,
        res: lgChalRes(LG.chal.k1).st, noRow: lgBackFor(kidById('k1')) };
      chalDone(); res.after = document.querySelector('#pTabKids.on') ? 'kids' : '';
      window.SFF_KID_DEVICE = true; { const d = document.createElement('div'); d.innerHTML = lgChalCard(kidById('k1')); res.kidCard = d.textContent.replace(/\s+/g, ' ').trim(); } window.SFF_KID_DEVICE = undefined;
      GM('k1', 's_k1', 3, 10, 10, Date.now() + 1000); res.again = (lgBackFor(kidById('k1')) || {}).r ? lgChalRes(LG.chal.k1).st : null;
      return res; });
    ok(B.other === null && /נועה מאתגר\/ת אותך: 9\/10 בתחנה 4/.test(B.row), 'the return challenge on the kids screen of the adult who set the challenge only: ' + B.row);
    ok(B.st === 'choice' && B.hist === 0 && B.mem && B.back === `${B.n}/${B.n}` && B.title === '🎯 ניצחת את נועה!' && B.res === 'lose' && B.noRow === null && B.after === 'kids', 'the parent plays it back: not recorded, saved in fam/league (chal.k1.back ' + B.back + '), "' + B.title + '", back to the kids screen');
    ok(/הפעם הניצחון של אמא: \d+\/\d+ מול 9\/10 בתחנה 4 – אפשר לנסות שוב/.test(B.kidCard) && /אני מנסה/.test(B.kidCard), 'the kid sees who won: ' + B.kidCard);
    ok(B.again === 'win' || B.again === 'tie', '…the kid beats it again → the return challenge is back on the parent\'s card (' + B.again + ')');
    const RM = await p.evaluate(async () => { FAM(1); sets.push(MK('r9', 'k1', { reinf: 's_k1' })); startStation('r9', 0); await new Promise(r => setTimeout(r, 100));
      G.res = G.qs.map((q, i) => ({ q, ok: i > 0 })); endGame(); const h = history[0], h2 = { reinf: h.reinf, set: h.setId };
      FAM(1); startStation('s_k1', 0); await new Promise(r => setTimeout(r, 100)); G.res = G.qs.map(q => ({ q, ok: true })); endGame(); h2.plain = 'reinf' in history[0]; return h2; });
    ok(RM.reinf === 1 && RM.set === 'r9' && !RM.plain, 'a focused practice game is marked on its own history entry (reinf: 1); a regular one is not');
    ok(C.chal === `${C.n - 1},${C.n},1,אמא` && C.names === 'אמא' && C.title === '🎯 האתגר נקבע!' && C.done && C.map, 'the challenge is saved (' + C.chal + '), the parent\'s name kept, the end screen: "האתגר נקבע!" + "סיום"');
    await p.context().close(); }

  // ---------- 2. the week's edge in Israel time, on a phone in another time zone ----------
  for (const tz of ['Asia/Jerusalem', 'America/New_York', 'Pacific/Auckland']) {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: tz })).newPage(); p.on('pageerror', e => fails.push(tz + ': page error ' + e.message));
    await prep(p, 'he');
    const E = await p.evaluate(() => { const il = (d, hm) => Date.parse(`${d}T${hm}:00+02:00`); FAM(1);
      GM('k1', 's_k1', 5, 5, 10, il('2026-12-05', '23:59')); GM('k1', 's_k1', 5, 5, 10, il('2026-12-06', '00:00'));
      return { wSat: lgWeekOf(il('2026-12-05', '23:59')), wSun: lgWeekOf(il('2026-12-06', '00:00')), last: leagueWeek('k1', '2026-11-29').pts, cur: leagueWeek('k1', '2026-12-06').pts }; });
    ok(E.wSat === '2026-11-29' && E.wSun === '2026-12-06' && E.last === 5 && E.cur === 5, `${tz}: Saturday 23:59 Israel time is last week, Sunday 00:00 the new one`);
    await p.context().close(); }

  // ---------- 3. the screens: he / en × 360 / 390 ----------
  for (const lang of ['he', 'en']) for (const w of [360, 390]) {
    const p = await (await b.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: OUT ? 2 : 1, timezoneId: 'Asia/Jerusalem' })).newPage(); p.on('pageerror', e => fails.push(`${lang} ${w}: page error ${e.message}`));
    await prep(p, lang);
    const tag = `${lang} ${w}`;
    const heLeft = (sel0) => p.evaluate(sel => { const el = document.querySelector(sel); if (!el) return 'missing ' + sel; const names = (window.sffNames ? sffNames() : []).concat(['אמא', LG.prize].filter(Boolean));
      let t = el.innerText; names.forEach(n => { t = t.split(n).join(''); }); return (t.match(/[֐-׿]+/g) || []).join(' '); }, sel0);
    const over = sel => p.evaluate(sel => { const els = [...document.querySelectorAll(sel + ' *')], W = document.documentElement.clientWidth; return els.filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > W + 1 || r.left < -1); }).length + (document.documentElement.scrollWidth > W ? 100 : 0); }, sel);
    // a family of 3: the home
    await p.evaluate(() => { const il = (d, hm = '12:00') => Date.parse(`${d}T${hm}:00+02:00`); FAM(3); kids[0].g = 'f'; LG = lgClean({ prize: 'ערב פיצה' });
      GM('k1', 's_k1', 0, 9, 10, il('2026-12-07')); GM('k1', 's_k1', 1, 9, 10, il('2026-12-07', '13:00')); GM('k1', 's_k1', 2, 8, 10, il('2026-12-08'));
      GM('k2', 's_k2', 0, 9, 10, il('2026-12-07')); GM('k2', 's_k2', 1, 9, 10, il('2026-12-08')); GM('k2', 's_k2', 2, 9, 10, il('2026-12-08', '15:00')); GM('k2', 's_k2', 3, 9, 10, il('2026-12-09', '08:00'));
      GM('k3', 's_k3', 0, 9, 10, il('2026-12-08')); go('kid'); });
    await p.waitForTimeout(400);
    const H = await p.evaluate(() => { const L = document.getElementById('kLeague'); return { rows: L.querySelectorAll('.lgrow').length, crown: L.querySelectorAll('.lgcrown').length, me: L.querySelector('.lgrow.me .lgnm')?.textContent || '', goal: L.querySelector('.lggoal')?.innerText.replace(/\s+/g, ' ') || '', nudge: L.querySelector('.lgnudge')?.textContent || '', place: /\b[123]\.|מקום (שני|שלישי|אחרון)|last place|2nd|3rd/i.test(L.innerText), red: [...L.querySelectorAll('*')].some(e => /rgb\(229, 72, 77\)|rgb\(255, 0, 0\)/.test(getComputedStyle(e).color + getComputedStyle(e).backgroundColor)) }; });
    ok(H.rows === 3 && H.crown === 1 && /נועה/.test(H.me) && !H.place && !H.red, `${tag}: the home – a row for each kid, 👑 for the first, no place numbers, nothing red`);
    ok(lang === 'he' ? /ערב פיצה/.test(H.goal) && /מתוך 510/.test(H.goal) : /ערב פיצה/.test(H.goal) && /of 510/.test(H.goal), `${tag}: the family goal with the prize (kept as typed) – ${H.goal}`);
    ok(lang === 'he' ? /ואת עוקפת את יואב/.test(H.nudge) : /to pass \u2068?יואב\u2069?/.test(H.nudge), `${tag}: the nudge – ${H.nudge}`);
    if (lang === 'en') { const left = await heLeft('#kLeague'); ok(!left, `${tag}: the league card in English – no Hebrew left but names (${left})`); }
    ok(!(await over('#kLeague')), `${tag}: the league card fits the width`);
    if (OUT) { await p.evaluate(() => document.getElementById('kLeague').scrollIntoView({ block: 'start' })); await p.waitForTimeout(150); await p.screenshot({ path: `${OUT}/league_home_family_${lang}_${w}.png` }); }
    // the end of a game: noa plays station 4 (ch 3) – passes yoav
    const E = await p.evaluate(async () => {
      // move every game to this real week so recordSession's "now" is inside it
      Date.now = () => Date.parse('2026-12-12T18:00:00+02:00');   // a fixed clock inside the test's week (the real one crossed into a new week on Saturday night)
      const now = Date.now(), wk = lgWeekOf(now), sun = Date.parse(wk + 'T00:00:00+02:00'), shift = sun - Date.parse('2026-12-06T00:00:00+02:00');
      history.forEach(h => { h.at += shift; }); window.SFF_LG_NOW = now;
      // the kid's own today: noa's earlier games today, yoav ahead
      const s = getSet('s_k1'); startStation('s_k1', 3); await new Promise(r => setTimeout(r, 100));
      G.res = G.qs.filter(q => !(G.rev && G.rev.has(q))).map((q, i) => ({ q, ok: i !== 0 })); G.qs = G.res.map(r => r.q); G.rev = new Set(); endGame(); await new Promise(r => setTimeout(r, 150));
      const ec = document.getElementById('eComp'); return { shown: !ec.classList.contains('hidden'), lines: [...ec.querySelectorAll('.lgearn>div')].map(d => d.innerText.replace(/\s+/g, ' ')), flash: [...ec.querySelectorAll('.lgflash')].map(d => d.textContent) };
    });
    ok(E.shown && E.lines.length >= 2 && E.lines.some(l => /\+15/.test(l)) && /(\+\d+)$/.test(E.lines[E.lines.length - 1]), `${tag}: the end of a game – what it added (${E.lines.join(' | ')})`);
    ok(E.flash.length >= 1, `${tag}: …and the line under it: ${E.flash.join(' | ')}`);
    if (lang === 'en') { const left = await heLeft('#eComp'); ok(!left, `${tag}: the end of a game in English – no Hebrew left but names (${left})`); }
    ok(!(await over('#eComp')), `${tag}: the end of a game fits the width`);
    if (OUT) { await p.screenshot({ path: `${OUT}/league_end_family_${lang}_${w}.png` }); }
    // the week's summary – a family (shown on the kid's home once a week)
    const S = await p.evaluate(async () => { const now = Date.now(), wk = lgWeekOf(now); window.SFF_LG_NOW = Date.parse(lgAdd(wk, 7) + 'T09:00:00+02:00'); window.SFF_LEAGUE_SUM = true;
      ['k1', 'k2', 'k3'].forEach(k => lsSet('sff_lg_seen_' + k + '_' + wk, null)); go('kid'); await new Promise(r => setTimeout(r, 700));
      const el = document.getElementById('lgSum'); const r = el ? { aw: [...el.querySelectorAll('.lgaw>div')].map(d => d.innerText.replace(/\s+/g, ' ')), pod: el.querySelectorAll('.lgpod>div').length, goal: !!el.querySelector('.lggoal'),
        cols: [...el.querySelectorAll('.lgpod>div')].map(d => [+d.querySelector('.lgst b').textContent, d.querySelector('.lgst').offsetHeight, !!d.querySelector('.lgpcr'), d.classList.contains('first')]) } : null;
      return { r, seen: lsGet('sff_lg_seen_k1_' + wk) }; });
    ok(S.r && S.r.pod === 3 && S.r.aw.length === 3 && new Set(S.r.aw.map(x => x.split(' – ')[1] || x)).size === 3 && S.r.goal && S.seen === '1', `${tag}: the week's summary – a podium, a different title for each kid, the goal (${S.r && S.r.aw.join(' | ')})`);
    { const c = S.r ? S.r.cols : [], byPts = c.slice().sort((a, b) => b[0] - a[0]), mx = byPts[0] || [0];
      ok(c.length === 3 && c[1] === byPts[0] && byPts.every((x, i) => !i || x[1] <= byPts[i - 1][1]) && byPts[0][1] > byPts[2][1] && c.filter(x => x[2]).length === 1 && c.every(x => x[2] === x[3]) && mx[2],
        `${tag}: the podium – heights by points, the first in the middle with 👑, the points on the columns (no places): ${JSON.stringify(c)}`); }
    if (lang === 'en') { const left = await heLeft('#lgSum'); ok(!left, `${tag}: the summary in English – no Hebrew left but names (${left})`); }
    if (OUT) { await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/league_sum_family_${lang}_${w}.png` }); }
    const S2 = await p.evaluate(async () => { closeLgSum(); go('kid'); await new Promise(r => setTimeout(r, 700)); return !!document.getElementById('lgSum'); });
    ok(!S2, `${tag}: …once a week only`);
    const back = await p.evaluate(async () => { openLgSum(); await new Promise(r => setTimeout(r, 100)); window.history.back(); await new Promise(r => setTimeout(r, 400)); window.SFF_LEAGUE_SUM = false; return !!document.getElementById('lgSum'); });
    ok(!back, `${tag}: the phone's back closes the summary`);
    // a kid alone: the home, the end of a game, the summary
    await p.evaluate(() => { const il = (d, hm = '12:00') => Date.parse(`${d}T${hm}:00+02:00`); window.SFF_LG_NOW = il('2026-12-09'); FAM(1); LG = lgClean({ prize: 'סרט בסופ״ש', chal: { k1: { setId: 's_k1', ch: 3, right: 8, n: 10, by: 'אמא', at: il('2026-12-07', '08:00'), exp: il('2026-12-14') } } });
      GM('k1', 's_k1', 0, 9, 10, il('2026-11-30')); GM('k1', 's_k1', 1, 9, 10, il('2026-11-30', '13:00')); GM('k1', 's_k1', 2, 9, 10, il('2026-12-03'));
      GM('k1', 's_k1', 3, 9, 10, il('2026-12-07')); GM('k1', 's_k1', 4, 6, 10, il('2026-12-08')); go('kid'); });
    await p.waitForTimeout(400);
    const O = await p.evaluate(() => { const L = document.getElementById('kLeague'); return { rows: L.querySelectorAll('.lgrow').length, ghost: L.querySelectorAll('.lgghost').length, chal: L.querySelector('.lgchal')?.innerText.replace(/\s+/g, ' ') || '', head: L.querySelector('.lgh span')?.textContent || '' }; });
    ok(O.rows === 2 && O.ghost === 1 && (lang === 'he' ? O.head === '🏅 השבוע שלי' : /My week/.test(O.head)), `${tag}: a kid alone – "השבוע שלי": this week with last week's mark, and all of last week`);
    ok(lang === 'he' ? /ניצחת את אמא/.test(O.chal) : /You beat \u2068?אמא\u2069?!/.test(O.chal), `${tag}: …the challenge card – ${O.chal}`);
    if (lang === 'en') { const left = await heLeft('#kLeague'); ok(!left, `${tag}: "my week" in English – no Hebrew left but names (${left})`); }
    ok(!(await over('#kLeague')), `${tag}: "my week" fits the width`);
    if (OUT) { await p.evaluate(() => document.getElementById('kLeague').scrollIntoView({ block: 'start' })); await p.waitForTimeout(150); await p.screenshot({ path: `${OUT}/league_home_single_${lang}_${w}.png` }); }
    await p.evaluate(async () => { const now = Date.now(), shift = Date.parse(lgWeekOf(now) + 'T00:00:00+02:00') - Date.parse('2026-12-06T00:00:00+02:00');
      history.forEach(h => { h.at += shift; }); Object.values(LG.chal).forEach(c => { c.at += shift; c.exp += shift; }); window.SFF_LG_NOW = now;
      startStation('s_k1', 5); await new Promise(r => setTimeout(r, 100)); G.res = G.qs.filter(q => !(G.rev && G.rev.has(q))).map((q, i) => ({ q, ok: i !== 0 })); G.qs = G.res.map(r => r.q); G.rev = new Set(); endGame(); await new Promise(r => setTimeout(r, 150)); });
    if (OUT) await p.screenshot({ path: `${OUT}/league_end_single_${lang}_${w}.png` });
    const S3 = await p.evaluate(async () => { window.SFF_LEAGUE_SUM = true; const wk = lgWeekOf(Date.now()); window.SFF_LG_NOW = Date.parse(lgAdd(wk, 7) + 'T09:00:00+02:00'); lsSet('sff_lg_seen_k1_' + wk, null); go('kid'); await new Promise(r => setTimeout(r, 700));
      const el = document.getElementById('lgSum'); return el ? { pod: el.querySelectorAll('.lgpod>div').length, aw: [...el.querySelectorAll('.lgaw>div')].map(d => d.innerText.replace(/\s+/g, ' ')) } : null; });
    ok(S3 && S3.pod === 2 && S3.aw.length >= 2, `${tag}: a kid alone – the summary: last week against the week before (${S3 && S3.aw.join(' | ')})`);
    if (lang === 'en') { const left = await heLeft('#lgSum'); ok(!left, `${tag}: the summary (alone) in English – no Hebrew left but names (${left})`); }
    if (OUT) { await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/league_sum_single_${lang}_${w}.png` }); }
    // the parent: the kid's settings – בן / בת – and the return challenge on the kids screen
    const KE2 = await p.evaluate(async () => { closeLgSum(); const il = (d, hm = '12:00') => Date.parse(`${d}T${hm}:00+02:00`); window.SFF_LG_NOW = il('2026-12-09'); FAM(1); kids[0].g = 'f';
      LG = lgClean({ chal: { k1: { setId: 's_k1', ch: 3, right: 8, n: 10, by: 'אמא', at: il('2026-12-07', '08:00'), exp: il('2026-12-14') } } }); GM('k1', 's_k1', 3, 9, 10, il('2026-12-07', '11:00'));
      go('kids'); await new Promise(r => setTimeout(r, 300)); const row = document.getElementById('lgBack_k1'); row?.scrollIntoView({ block: 'center' });
      return { row: row ? row.innerText.replace(/\s+/g, ' ') : '' }; });
    ok(lang === 'he' ? /נועה מאתגרת אותך: 9\/10 בתחנה 4/.test(KE2.row) : /challenges you: 9\/10 at station 4/.test(KE2.row), `${tag}: the kids screen – the return challenge: ${KE2.row}`);
    if (lang === 'en') { const left = await heLeft('#lgBack_k1'); ok(!left, `${tag}: the return challenge in English – no Hebrew left but names (${left})`); }
    if (OUT) await p.screenshot({ path: `${OUT}/league_back_parent_${lang}_${w}.png` });
    const G2 = await p.evaluate(async () => { delete kids[0].g; openKidEdit('k1'); await new Promise(r => setTimeout(r, 100)); const gen = document.getElementById('keGen');
      const b = [...gen.querySelectorAll('button')].map(x => x.dataset.g), on0 = gen.querySelector('[aria-pressed="true"]')?.dataset.g;
      gen.querySelector('[data-g="f"]').click(); await new Promise(r => setTimeout(r, 50)); const sel = document.querySelector('#keGen [aria-pressed="true"]')?.dataset.g;
      document.getElementById('kidEditBody').scrollIntoView({ block: 'center' }); return { b, on0, sel, fits: document.getElementById('keGen').scrollWidth <= document.getElementById('keGen').clientWidth + 1 }; });
    if (OUT) await p.screenshot({ path: `${OUT}/league_kid_gender_${lang}_${w}.png` });
    const G3 = await p.evaluate(() => { saveKidEdit(); const ls = JSON.parse(localStorage.getItem('sff_kids') || '[]'); const g1 = kids[0].g, l1 = (ls[0] || {}).g;
      openKidEdit('k1'); document.querySelector('#keGen [data-g=""]').click(); saveKidEdit(); return { g1, l1, g2: 'g' in kids[0] }; });
    ok(G2.b.join(',') === 'm,f,' && G2.on0 === '' && G2.sel === 'f' && G2.fits && G3.g1 === 'f' && G3.l1 === 'f' && !G3.g2, `${tag}: the kid's settings – בן / בת / לא לציין, saved on the kid (and taken off): ${JSON.stringify([G2, G3])}`);
    if (lang === 'en') { const left = await p.evaluate(async () => { openKidEdit('k1'); await new Promise(r => setTimeout(r, 200)); return (document.getElementById('keGen').innerText.match(/[֐-׿]+/g) || []).join(' '); }); ok(!left, `${tag}: בן / בת in English (${left})`); await p.evaluate(() => document.getElementById('kidEditDlg').classList.add('hidden')); }
    // the parent: the family screen's settings and מעקב's "השבוע"
    const P = await p.evaluate(async () => { closeLgSum(); window.SFF_LG_NOW = Date.now(); FAM(2); go('family'); await new Promise(r => setTimeout(r, 300));
      const set = document.getElementById('lgSet'), inputs = [...set.querySelectorAll('input[type=text],input[type=number],select')].map(i => parseFloat(getComputedStyle(i).fontSize));
      go('stats'); await new Promise(r => setTimeout(r, 300)); const par = document.getElementById('lgPar');
      return { set: !!set, chalBtn: !!document.getElementById('lgChalGo') || true, inputs, par: !!par, champ: /לוח האלופים|Leaderboard/.test(document.getElementById('sBody').innerText) }; });
    ok(P.set && P.inputs.length >= 2 && P.inputs.every(x => x >= 16), `${tag}: the family screen – "🏅 ליגה משפחתית", the prize and the goal (fields 16px+)`);
    ok(P.par && !P.champ, `${tag}: מעקב – "השבוע" instead of the old leaderboard`);
    if (OUT) { await p.evaluate(() => document.getElementById('lgPar')?.scrollIntoView({ block: 'center' })); await p.screenshot({ path: `${OUT}/league_parent_stats_${lang}_${w}.png` });
      await p.evaluate(async () => { go('family'); await new Promise(r => setTimeout(r, 300)); document.getElementById('lgSet')?.scrollIntoView({ block: 'center' }); }); await p.screenshot({ path: `${OUT}/league_parent_settings_${lang}_${w}.png` }); }
    await p.context().close();
  }
  console.log(JSON.stringify({ fails: fails.length })); if (fails.length) console.log(fails.join('\n'));
  await b.close(); process.exit(fails.length ? 1 : 0);
})();
