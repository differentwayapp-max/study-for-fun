// The family league (docs/family-league-plan.md, the mockup docs/family-league-mockup.html): leagueWeek – every line of the points
// table, the caps (3 stations, 25 for fixes, 5 games, 80 a day), what never counts (a game left in the middle, memory, a test-level
// game or a retry for a station, under 30%), a station passed before the week = 2, the week's edge in Israel time (Saturday 23:59 /
// Sunday 00:00 – also on a phone in another time zone), the kid's reset; the order and the nudge line; last week's "ghost" up to the
// same moment; a title for every kid, each a different one; the family goal; the parent's challenge (win / tie / lose / ended) and the
// parent's own round never in any history or memory; the league off / a teacher's group → no card; he / en (no Hebrew left but names).
// Its own screen (16.12): nothing of the league on the kid's home; the tab (two names, when it is there, four tabs at 320), the screen (last
// week, how points are earned – from LG_PTS –, nothing yet this week), the tab's dot, the end of a game and the summary lead to it, the
// phone's back, the parent's two links, a "✓" toast never carried over to the next tab.
// OUT=dir: screenshots – the home, the league (a family / a kid alone / nothing yet), the bar with the dot and with four tabs, the end of a game, the week's summary (family / alone) at 320, 360 and 390, he / en.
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
    ok(/^🎯 אתגר בחזרה מנועה: 9\/10 בתחנה 4/.test(R.backNeutral) && /לנסות/.test(R.backNeutral) && /נועה מאתגרת אותך/.test(R.backF) && /נועה מאתגר אותך/.test(R.backM), 'the return challenge on the parent\'s phone: "' + R.backNeutral + '" (בלי מגדר: "אתגר בחזרה מ…", בת: מאתגרת, בן: מאתגר)');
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
    ok(B.other === null && /אתגר בחזרה מנועה: 9\/10 בתחנה 4/.test(B.row), 'the return challenge on the kids screen of the adult who set the challenge only: ' + B.row);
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
  for (const lang of ['he', 'en']) for (const w of [320, 360, 390]) {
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
      GM('k3', 's_k3', 0, 9, 10, il('2026-12-08')); go('kid'); go('league'); });
    await p.waitForTimeout(400);
    const H = await p.evaluate(() => { const L = document.getElementById('vLeague'); return { rows: L.querySelectorAll('.lgrow').length, crown: L.querySelectorAll('.lgcrown').length, me: L.querySelector('.lgrow.me .lgnm')?.textContent || '', goal: L.querySelector('.lggoal')?.innerText.replace(/\s+/g, ' ') || '', nudge: L.querySelector('.lgnudge')?.textContent || '', place: /\b[123]\.|מקום (שני|שלישי|אחרון)|last place|2nd|3rd/i.test(L.innerText), red: [...L.querySelectorAll('*')].some(e => /rgb\(229, 72, 77\)|rgb\(255, 0, 0\)/.test(getComputedStyle(e).color + getComputedStyle(e).backgroundColor)) }; });
    ok(H.rows === 3 && H.crown === 1 && /נועה/.test(H.me) && !H.place && !H.red, `${tag}: the league's screen – a row for each kid, 👑 for the first, no place numbers, nothing red`);
    ok(lang === 'he' ? /ערב פיצה/.test(H.goal) && /מתוך 510/.test(H.goal) : /ערב פיצה/.test(H.goal) && /of 510/.test(H.goal), `${tag}: the family goal with the prize (kept as typed) – ${H.goal}`);
    ok(lang === 'he' ? /ואת עוקפת את יואב/.test(H.nudge) : /to pass \u2068?יואב\u2069?/.test(H.nudge), `${tag}: the nudge – ${H.nudge}`);
    if (lang === 'en') { const left = await heLeft('#vLeague'); ok(!left, `${tag}: the league card in English – no Hebrew left but names (${left})`); }
    ok(!(await over('#vLeague')), `${tag}: the league card fits the width`);
    if (OUT) { await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(150); await p.screenshot({ path: `${OUT}/league_screen_family_${lang}_${w}.png` }); }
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
      GM('k1', 's_k1', 3, 9, 10, il('2026-12-07')); GM('k1', 's_k1', 4, 6, 10, il('2026-12-08')); go('kid'); go('league'); });
    await p.waitForTimeout(400);
    const O = await p.evaluate(() => { const L = document.getElementById('vLeague'); return { rows: L.querySelectorAll('.lgrow').length, ghost: L.querySelectorAll('.lgghost').length, chal: L.querySelector('.lgchal')?.innerText.replace(/\s+/g, ' ') || '', head: L.querySelector('.lgh span')?.textContent || '', top: document.getElementById('topTitle').textContent }; });
    ok(O.rows === 2 && O.ghost === 1 && (lang === 'he' ? O.head === '🏅 הנקודות שלי' : /My points/.test(O.head)) && O.top !== O.head.replace(/^🏅 /, ''), `${tag}: a kid alone – the first card "${O.head}" (the top bar: "${O.top}"): this week with last week's mark, and all of last week`);
    ok(lang === 'he' ? /ניצחת את אמא/.test(O.chal) : /You beat \u2068?אמא\u2069?!/.test(O.chal), `${tag}: …the challenge card – ${O.chal}`);
    if (lang === 'en') { const left = await heLeft('#vLeague'); ok(!left, `${tag}: "my week" in English – no Hebrew left but names (${left})`); }
    ok(!(await over('#vLeague')), `${tag}: "my week" fits the width`);
    if (OUT) { await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(150); await p.screenshot({ path: `${OUT}/league_screen_single_${lang}_${w}.png` }); }
    await p.evaluate(async () => { const now = Date.now(), shift = Date.parse(lgWeekOf(now) + 'T00:00:00+02:00') - Date.parse('2026-12-06T00:00:00+02:00');
      history.forEach(h => { h.at += shift; }); Object.values(LG.chal).forEach(c => { c.at += shift; c.exp += shift; }); window.SFF_LG_NOW = now;
      startStation('s_k1', 5); await new Promise(r => setTimeout(r, 100)); G.res = G.qs.filter(q => !(G.rev && G.rev.has(q))).map((q, i) => ({ q, ok: i !== 0 })); G.qs = G.res.map(r => r.q); G.rev = new Set(); endGame(); await new Promise(r => setTimeout(r, 150)); });
    if (OUT) await p.screenshot({ path: `${OUT}/league_end_single_${lang}_${w}.png` });
    const S3 = await p.evaluate(async () => { window.SFF_LEAGUE_SUM = true; const wk = lgWeekOf(Date.now()); window.SFF_LG_NOW = Date.parse(lgAdd(wk, 7) + 'T09:00:00+02:00'); lsSet('sff_lg_seen_k1_' + wk, null); go('kid'); await new Promise(r => setTimeout(r, 700));
      const el = document.getElementById('lgSum'); return el ? { names: [...el.querySelectorAll('.lgpnm')].map(d => [d.textContent, d.scrollWidth <= d.clientWidth + 1, !!d.parentElement.querySelector('.lgghosta')]), pod: el.querySelectorAll('.lgpod>div').length, aw: [...el.querySelectorAll('.lgaw>div')].map(d => d.innerText.replace(/\s+/g, ' ')) } : null; });
    ok(S3 && S3.pod === 2 && S3.aw.length >= 2, `${tag}: a kid alone – the summary: last week against the week before (${S3 && S3.aw.join(' | ')})`);
    ok(S3 && S3.names.every(x => x[1]) && JSON.stringify(S3.names.map(x => [x[0], x[2]])) === JSON.stringify(lang === 'he' ? [['לפני שבועיים', true], ['השבוע שעבר', false]] : [['2 weeks ago', true], ['Last week', false]]), `${tag}: …the columns: the week that ended with the kid's picture, the one before it with 👻 (${S3 && S3.names.join(' | ')})`);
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
    const P = await p.evaluate(async () => { closeLgSum(); window.SFF_LG_NOW = Date.now(); FAM(2); document.getElementById('bnFam').click(); await new Promise(r => setTimeout(r, 300));
      const set = document.getElementById('lgSet'), inputs = [...set.querySelectorAll('input[type=text],input[type=number],select')].map(i => parseFloat(getComputedStyle(i).fontSize));
      document.getElementById('bnStats').click(); await new Promise(r => setTimeout(r, 300)); const toast = document.querySelectorAll('body>.toast').length, par = document.getElementById('lgPar');
      return { set: !!set, chalBtn: !!document.getElementById('lgChalGo') || true, inputs, toast, par: !!par, champ: /לוח האלופים|Leaderboard/.test(document.getElementById('sBody').innerText) }; });
    ok(P.set && P.inputs.length >= 2 && P.inputs.every(x => x >= 16), `${tag}: the family screen – "🏅 ליגה משפחתית", the prize and the goal (fields 16px+)`);
    ok(P.toast === 0, `${tag}: the "✓" message of the kid's settings is gone once another tab is tapped (never over the next screen's cards)`);
    ok(P.par && !P.champ, `${tag}: מעקב – "השבוע" instead of the old leaderboard`);
    if (OUT) { await p.evaluate(() => document.getElementById('lgPar')?.scrollIntoView({ block: 'center' })); await p.screenshot({ path: `${OUT}/league_parent_stats_${lang}_${w}.png` });
      await p.evaluate(async () => { go('family'); await new Promise(r => setTimeout(r, 300)); document.getElementById('lgSet')?.scrollIntoView({ block: 'center' }); }); await p.screenshot({ path: `${OUT}/league_parent_settings_${lang}_${w}.png` }); }
    await p.context().close();
  }

  // ---------- 4. the league's own screen and its tab: he / en × 320 / 360 / 390 ----------
  for (const lang of ['he', 'en']) for (const w of [320, 360, 390]) {
    const p = await (await b.newContext({ viewport: { width: w, height: 700 }, deviceScaleFactor: OUT ? 2 : 1, timezoneId: 'Asia/Jerusalem' })).newPage(); p.on('pageerror', e => fails.push(`${lang} ${w}: page error ${e.message}`));
    await prep(p, lang); const tag = `${lang} ${w}`, shot = n => OUT ? p.screenshot({ path: `${OUT}/${n}_${lang}_${w}.png` }) : null, wait = ms => p.waitForTimeout(ms);
    const heLeft = sel0 => p.evaluate(sel => { const el = document.querySelector(sel); if (!el) return 'missing ' + sel; let t = el.innerText; (window.sffNames ? sffNames() : []).concat(['אמא', LG.prize].filter(Boolean)).forEach(n => { t = t.split(n).join(''); }); return (t.match(/[֐-׿]+/g) || []).join(' '); }, sel0);
    // the bar as it is drawn: its visible tabs, one line each, nothing cut, its height
    const bar = () => p.evaluate(() => { const n = document.getElementById('kNav'), B = [...n.querySelectorAll('button')].filter(x => x.offsetParent);
      return { h: n.offsetHeight, nh: getComputedStyle(document.documentElement).getPropertyValue('--nh').trim(), ids: B.map(x => x.id).join(','), t: B.map(x => x.innerText.replace(/\s+/g, ' ').trim()), on: B.filter(x => x.classList.contains('on')).map(x => x.id).join(','),
        ok: B.every(x => { const r = document.createRange(); r.selectNodeContents(x); const a = r.getBoundingClientRect(), q = x.getBoundingClientRect(); return a.left >= q.left - .5 && a.right <= q.right + .5 && q.left >= -.5 && q.right <= innerWidth + .5; }), tops: new Set(B.map(x => Math.round(x.getBoundingClientRect().top))).size }; });
    // a) the home has nothing of the league, and is the same with the league on / off
    const H = await p.evaluate(async () => { FAM(3); const il = (d, hm = '12:00') => Date.parse(`${d}T${hm}:00+02:00`); GM('k2', 's_k2', 0, 9, 10, il('2026-12-07')); GM('k1', 's_k1', 0, 9, 10, il('2026-12-07'));
      const T = ms => new Promise(r => setTimeout(r, ms)), m = async () => { go('kid'); await T(350); const home = [document.getElementById('subCar').offsetHeight, document.getElementById('vKid').offsetHeight, document.getElementById('vKid').innerHTML]; go('kids'); await T(350); return [...home, document.getElementById('kidCar').style.getPropertyValue('--kidh')]; };
      const on = await m(); LG.on = false; const off = await m(); LG.on = true; go('kid'); await T(350);
      return { left: document.querySelectorAll('#vKid [class*="lgcard"],#vKid .lggoal,#vKid .lgchal,#vKid #kLeague').length, on: on.filter((x, i) => i !== 2), off: off.filter((x, i) => i !== 2), same: on[2] === off[2] }; });
    ok(H.left === 0 && H.same && JSON.stringify(H.on) === JSON.stringify(H.off), `${tag}: the home – nothing of the league, the same with it on and off (${H.on.join(' / ')})`); await shot('league_none_on_home');
    // b) the tab: four tabs for an adult, three on a kid's phone; one line, nothing cut, the bar's height the same
    const b4 = await bar(); await p.evaluate(() => { LG.on = false; rerender(); }); const b3 = await bar(); await p.evaluate(() => { LG.on = true; rerender(); });
    ok(b4.ids === 'knHome,knLeague,knMe,knParent' && b3.ids === 'knHome,knMe,knParent' && b4.on === 'knHome' && b4.t[1].includes(lang === 'he' ? 'הליגה' : 'League'), `${tag}: the tab order – ${b4.t.join(' · ')}; the league off: ${b3.t.join(' · ')}`);
    { const b3k = await p.evaluate(() => { document.body.classList.add('locked'); lgNav(); const B = [...document.querySelectorAll('#kNav button')].filter(x => x.offsetParent).map(x => x.id).join(','); document.body.classList.remove('locked'); lgNav(); return B; });
      ok(b3k === 'knHome,knLeague,knMe', `${tag}: a kid's phone – three tabs: ${b3k}`); }
    ok(b4.ok && b4.tops === 1 && b3.ok && b4.h === b3.h && b4.nh === b3.nh, `${tag}: four tabs in one line, nothing cut, the bar's height unchanged (${b4.h} / ${b3.h})`);
    ok((w < 360) === (lang === 'he' ? /להורה$/ : /(Parent|parents)$/).test(b4.t[3]) && !/Parent$|להורה$/.test(b3.t[2]), `${tag}: "למסך ההורה" short only with four tabs under 360 – "${b4.t[3]}" / "${b3.t[2]}"`); await shot('league_bar_four_tabs');
    if (lang === 'en') { const left = await heLeft('#kNav'); ok(!left, `${tag}: the bar in English (${left})`); }
    const T = await p.evaluate(() => { const vis = () => { lgNav(); return !document.getElementById('knLeague').classList.contains('hidden'); }, out = {};
      document.body.classList.add('locked'); out.kid = vis() + ':' + document.getElementById('kNav').classList.contains('n4'); document.body.classList.remove('locked');
      const s = sets.slice(); sets.splice(0, sets.length, ...s.filter(x => x.kidId !== 'k1')); out.noSets = vis(); go('league'); out.noSetsGo = !document.getElementById('vKid').classList.contains('hidden'); sets.splice(0, sets.length, ...s);
      const c = window.SFF_KIND; window.SFF_KIND = 'class'; out.cls = vis(); window.SFF_KIND = c; out.back = vis();
      FAM(1); rerender(); out.one = document.getElementById('knLgT').textContent; return out; });
    ok(T.kid === 'true:false' && T.noSets === false && T.noSetsGo && T.cls === false && T.back === true && T.one === (lang === 'he' ? 'השבוע שלי' : 'My week'), `${tag}: the tab – on a kid's phone too; none for a kid with no practice / in a group; one kid: ${T.one} (${JSON.stringify(T)})`);
    // c) the screen: last week, how points are earned; the phone's back → the home
    const L = await p.evaluate(async () => { const il = (d, hm = '12:00') => Date.parse(`${d}T${hm}:00+02:00`), T = ms => new Promise(r => setTimeout(r, ms)); FAM(3); kids[0].g = 'f'; go('kid'); const out = {};
      GM('k1', 's_k1', 0, 9, 10, il('2026-12-07')); go('league'); out.noPrev = !document.getElementById('lgPrev'); go('kid'); await T(80);
      GM('k1', 's_k1', 1, 9, 10, il('2026-12-01')); GM('k2', 's_k2', 0, 9, 10, il('2026-12-01')); GM('k2', 's_k2', 1, 9, 10, il('2026-12-02')); document.getElementById('knLeague').click(); await T(350);
      out.title = document.getElementById('topTitle').textContent; out.head = document.querySelector('#vLeague .lgh span')?.textContent || ''; out.on = [...document.querySelectorAll('#kNav .on')].map(x => x.id).join(); out.prev = document.getElementById('lgPrev')?.innerText.replace(/\s+/g, ' '); out.empty = !!document.getElementById('lgEmpty');
      const how = document.getElementById('lgHow'); out.closed = !how.open; how.open = true; rerender(); out.kept = document.getElementById('lgHow').open;
      out.how = [...document.querySelectorAll('#lgHow li')].map(x => x.innerText.replace(/\s+/g, ' ')); out.pts = LG_KEYS.map(k => LG_PTS[k]); out.w = document.documentElement.scrollWidth;
      out.place = /\b[123]\.|מקום (שני|שלישי|אחרון)|אחרון|last place|2nd|3rd/i.test(document.getElementById('vLeague').innerText);
      await T(1000); window.scrollTo({ top: 99999, behavior: 'instant' }); await T(100); const last = document.getElementById('lgHow').getBoundingClientRect(), nav = document.getElementById('kNav').getBoundingClientRect(); out.clear = last.bottom <= nav.top; out.dbg = [Math.round(last.bottom), Math.round(nav.top), innerHeight, document.documentElement.scrollHeight, scrollY, getComputedStyle(document.documentElement).getPropertyValue('--nh'), nav.height]; return out; });
    await shot('league_screen_how'); if (lang === 'en') { const left = await heLeft('#vLeague'); ok(!left, `${tag}: the league's screen in English – no Hebrew left but names (${left})`); }
    ok(L.title === (lang === 'he' ? 'הליגה המשפחתית' : 'Family league') && L.on === 'knLeague' && !L.empty && !L.place && L.w <= w && L.clear, `${tag}: the screen – its title, its tab marked, nothing under the bar, no places (${JSON.stringify([L.title, L.on, L.w, L.clear, L.dbg])})`);
    ok(L.head === (lang === 'he' ? '🏅 השבוע' : '🏅 This week') && L.head !== L.title, `${tag}: the first card's title is not the top bar's again – "${L.head}" under "${L.title}"`);
    ok(L.noPrev && /👑/.test(L.prev) && /יואב/.test(L.prev) && /\d+/.test(L.prev), `${tag}: "last week" only when there was one – ${L.prev}`);
    ok(L.closed && L.kept && L.how.length === 6 && L.how.every((t, i) => t.endsWith('+' + L.pts[i])) && !/80|תקרה|limit/.test(L.how.join()), `${tag}: how points are earned, from LG_PTS – ${L.how.join(' | ')}`);
    const A = await p.evaluate(async () => { const T = ms => new Promise(r => setTimeout(r, ms)), at = () => ['vLeague', 'vKid', 'vFamily', 'vStats', 'vRoad'].find(x => !document.getElementById(x).classList.contains('hidden')), out = {};
      document.getElementById('lgPrev').click(); await T(250); out.sum = !!document.getElementById('lgSum'); document.getElementById('lgSumGo').click(); await T(350); out.closed = !document.getElementById('lgSum') && at();
      window.history.back(); await T(350); out.back = at(); go('league'); await T(100); document.getElementById('knMe').click(); await T(300); out.ovl = OVL.length; go('kid'); go('league'); await T(300); goBack(); await T(300); out.top = at(); out.ovl2 = OVL.length; return out; });
    ok(A.sum && A.closed === 'vLeague', `${tag}: "last week" opens its summary again, its button comes back to the league (${A.closed})`);
    ok(A.back === 'vKid' && A.top === 'vKid' && A.ovl === 0 && A.ovl2 === 0, `${tag}: the phone's back / the top bar's back → the kid's home (${JSON.stringify(A)})`);
    // d) nothing yet this week
    const E = await p.evaluate(async () => { const T = ms => new Promise(r => setTimeout(r, ms)), at = () => ['vLeague', 'vKid', 'vRoad'].find(x => !document.getElementById(x).classList.contains('hidden')), out = {};
      FAM(2); kids[0].g = 'f'; go('kid'); go('league'); await T(300); out.t = document.getElementById('lgEmpty')?.innerText.replace(/\s+/g, ' '); out.pts = [...document.querySelectorAll('#vLeague .lgpts')].map(x => x.textContent).join(); out.prev = !!document.getElementById('lgPrev'); return out; });
    await shot('league_screen_empty');
    const E2 = await p.evaluate(async () => { const T = ms => new Promise(r => setTimeout(r, ms)), at = () => ['vLeague', 'vKid', 'vRoad'].find(x => !document.getElementById(x).classList.contains('hidden')), out = {};
      document.querySelector('#lgEmpty .btn').click(); await T(200); out.home = at(); GM('k1', 's_k1', 0, 9, 10, Date.parse('2026-11-20T12:00:00+02:00')); go('kid'); go('league'); await T(100); document.querySelector('#lgEmpty .btn').click(); await T(200); out.map = at(); out.ovl = OVL.filter(o => o.id === 'league').length; return out; });
    ok((lang === 'he' ? /שחקי משחק אחד כדי לפתוח את השבוע/ : /Play one game to start the week/).test(E.t) && E.pts === '0,0' && !E.prev && E2.home === 'vKid' && E2.map === 'vRoad' && E2.ovl === 0, `${tag}: nothing yet – 0 points, "${E.t}" → the set played last (none: the home)`);
    // e) the dot: a new challenge / someone passed me / the goal; gone after a visit; none without storage
    const D = await p.evaluate(async () => { const il = (d, hm = '12:00') => Date.parse(`${d}T${hm}:00+02:00`), out = {}, dot = () => { rerender(); return !document.getElementById('knDot').classList.contains('hidden'); }, visit = () => { go('league'); go('kid'); };
      document.querySelectorAll('.toast').forEach(t => t.remove()); ['k1', 'k2'].forEach(k => lsSet('sff_lg_dot_' + k, null)); FAM(2); LG = lgClean({ goal: 200 }); go('kid'); out.first = dot(); visit();
      const c = { setId: 's_k1', ch: 3, right: 8, n: 10, by: 'אמא', at: il('2026-12-08'), exp: il('2026-12-15') }; LG = lgClean({ goal: 200, chal: { k1: c } }); out.chal = dot(); visit(); out.chal0 = dot();
      LG = lgClean({ goal: 200, chal: { k1: { ...c, back: { right: 9, n: 10, at: il('2026-12-09', '08:00') } } } }); out.backR = dot(); visit(); out.back0 = dot();
      GM('k1', 's_k1', 0, 9, 10, il('2026-12-07')); out.me = dot(); visit(); GM('k2', 's_k2', 0, 9, 10, il('2026-12-07')); out.tie = dot(); GM('k2', 's_k2', 1, 9, 10, il('2026-12-07', '14:00')); out.pass = dot(); out.label = document.getElementById('knDot').getAttribute('aria-label');
      return out; });
    await shot('league_bar_dot');
    const D2 = await p.evaluate(() => { const il = (d, hm = '12:00') => Date.parse(`${d}T${hm}:00+02:00`), out = {}, dot = () => { rerender(); return !document.getElementById('knDot').classList.contains('hidden'); }, visit = () => { go('league'); go('kid'); };
      visit(); out.pass0 = dot(); [1, 2].forEach(c => GM('k1', 's_k1', c, 9, 10, il('2026-12-08', '1' + c + ':00'))); out.ahead = dot(); [2, 3, 4].forEach(c => GM('k2', 's_k2', c, 9, 10, il('2026-12-08', '1' + c + ':30'))); out.again = dot(); visit(); out.again0 = dot();
      LG = lgClean({ ...LG, goal: 99990 }); visit(); LG = lgClean({ ...LG, goal: 50 }); out.goal = dot(); visit(); out.goal0 = dot(); window.SFF_NO_STORAGE = 'l'; LG = lgClean({ ...LG, chal: { k1: { setId: 's_k1', ch: 3, right: 8, n: 10, by: 'אמא', at: il('2026-12-09', '10:00'), exp: il('2026-12-16') } } }); out.noStore = dot(); window.SFF_NO_STORAGE = ''; out.store = dot(); return out; });
    const DD = { ...D, ...D2 }; ok(['chal', 'backR', 'pass', 'again', 'goal', 'store'].every(k => DD[k] === true) && ['first', 'chal0', 'back0', 'me', 'tie', 'pass0', 'ahead', 'again0', 'goal0', 'noStore'].every(k => DD[k] === false) && DD.label === (lang === 'he' ? 'יש חדש בליגה' : "There's something new in the league"), `${tag}: the dot – ${JSON.stringify(DD)}`);
    // f) the end of a game: the "עוד N נקודות" line is a button → the league
    const G1 = await p.evaluate(async () => { const T = ms => new Promise(r => setTimeout(r, ms)); Date.now = () => Date.parse('2026-12-09T12:00:00+02:00'); FAM(2); kids[0].g = 'f'; LG = lgClean(null); const il = (d, hm = '12:00') => Date.parse(`${d}T${hm}:00+02:00`);
      [0, 1, 2].forEach(c => GM('k2', 's_k2', c, 9, 10, il('2026-12-07', '1' + c + ':00'))); GM('k2', 's_k2', 3, 9, 10, il('2026-12-08')); startStation('s_k1', 0); await T(100); G.res = G.qs.map(q => ({ q, ok: true })); endGame(); await T(200);
      const e = document.getElementById('eLgGo'); e?.scrollIntoView({ block: 'center' }); return { t: e && e.innerText.replace(/\s+/g, ' '), tag: e && e.tagName, h: e && e.offsetHeight }; });
    await shot('league_end_link'); const G2 = await p.evaluate(async () => { document.getElementById('eLgGo')?.click(); await new Promise(r => setTimeout(r, 300)); return [!document.getElementById('vLeague').classList.contains('hidden'), activeKid, document.body.classList.contains('ingame')].join(); });
    ok(G1.tag === 'BUTTON' && /›/.test(G1.t) && G1.h >= 44 && (lang === 'he' ? /ואת עוקפת את יואב/ : /to pass/).test(G1.t) && G2 === 'true,k1,false', `${tag}: the end of a game – "${G1.t}" → the league (${G2})`);
    // g) the week's summary over the home: its button → the league
    const W = await p.evaluate(async () => { const T = ms => new Promise(r => setTimeout(r, ms)); window.SFF_LEAGUE_SUM = true; window.SFF_LG_NOW = Date.parse('2026-12-13T09:00:00+02:00'); lsSet('sff_lg_seen_k1_2026-12-06', null); go('kid'); await T(700); const o = !!document.getElementById('lgSum'); document.getElementById('lgSumGo')?.click(); await T(400);
      const l = !document.getElementById('vLeague').classList.contains('hidden'); window.history.back(); await T(350); const h = !document.getElementById('vKid').classList.contains('hidden'); await T(500); const again = !!document.getElementById('lgSum'); window.SFF_LEAGUE_SUM = false; return [o, l, h, again].join(); });
    ok(W === 'true,true,true,false', `${tag}: the summary opens once over the home, its button → the league, back → the home (${W})`);
    // h) the parent's two links – only for an adult who manages
    const P = await p.evaluate(async () => { const T = ms => new Promise(r => setTimeout(r, ms)), at = () => ['vLeague', 'vKid', 'vFamily', 'vStats'].find(x => !document.getElementById(x).classList.contains('hidden')), out = {}; window.SFF_LG_NOW = Date.parse('2026-12-09T12:00:00+02:00'); activeKid = 'k2';
      go('stats'); await T(250); document.getElementById('lgToSet').click(); await T(700); const r = document.getElementById('lgSet').getBoundingClientRect(), hh = document.querySelector('header').offsetHeight; out.set = at(); out.seen = r.top >= hh - 1 && r.top < innerHeight - 120;
      document.getElementById('lgPeek').click(); await T(350); out.peek = at() + ':' + activeKid; out.parentTab = !!document.getElementById('knParent').offsetParent; window.history.back(); await T(350); out.back = at(); out.side = document.body.classList.contains('kidside');
      const cm = window.SFF_ROLE; window.SFF_ROLE = 'helper'; go('stats'); await T(250); out.helper = !!document.getElementById('lgToSet') || !!lgSettingsHtml(); window.SFF_ROLE = cm; return out; });
    ok(P.set === 'vFamily' && P.seen && P.peek === 'vLeague:k1' && P.parentTab && P.back === 'vFamily' && !P.side && P.helper === false, `${tag}: the parent's links – "הגדרות הליגה" / "איך זה נראה לילדים" and back; none for a helper (${JSON.stringify(P)})`);
    if (lang === 'en') { await p.evaluate(() => go('family')); await wait(300); const left = await heLeft('#lgSet'); ok(!left, `${tag}: the settings in English (${left})`); await p.evaluate(() => go('stats')); await wait(300); const l2 = await heLeft('#lgPar'); ok(!l2, `${tag}: מעקב's card in English (${l2})`); }
    await p.context().close();
  }

  // ---------- 5. the parent's challenge box (17.12): a row per kid, the kid's sheet, cancel, "how it works" – he / en × 320 / 360 / 390 ----------
  for (const lang of ['he', 'en']) for (const w of [320, 360, 390]) {
    const p = await (await b.newContext({ viewport: { width: w, height: 760 }, deviceScaleFactor: OUT ? 2 : 1, timezoneId: 'Asia/Jerusalem' })).newPage(); p.on('pageerror', e => fails.push(`${lang} ${w}: page error ${e.message}`));
    await prep(p, lang); const tag = `${lang} ${w}`, shot = n => OUT ? p.screenshot({ path: `${OUT}/${n}_${lang}_${w}.png` }) : null, wait = ms => p.waitForTimeout(ms);
    const heLeft = sel0 => p.evaluate(sel => { const el = document.querySelector(sel); if (!el) return 'missing ' + sel; let t = el.innerText; (window.sffNames ? sffNames() : []).concat(['אמא', 'אבא', 'מיכאלה־אלכסנדרה']).forEach(n => { t = t.split(n).join(''); }); return (t.match(/[֐-׿]+/g) || []).join(' '); }, sel0);
    // five kids: k1 no challenge · k2 mine, not played · k3 mine, the kid won → "תורך" · k4 another adult's, the kid won → "● פעיל" · k5 no practice set → not listed
    const rows = () => p.evaluate(() => [...document.querySelectorAll('#lgChBox .lgcrow')].map(r => { const m = r.querySelector('.lgcmid b'), e = r.querySelector('.lgcend'), rr = r.getBoundingClientRect();
      return { id: r.id, st: r.dataset.st, name: m.innerText, line: r.querySelector('.lgcmid small').innerText, end: e.innerText.replace(/\s+/g, ' ').trim(), endH: e.offsetHeight, endW: e.scrollWidth <= e.clientWidth + 1, cut: m.scrollWidth > m.clientWidth + 1, fits: rr.left >= -1 && rr.right <= innerWidth + 1, oneLine: (s => s.offsetHeight <= parseFloat(getComputedStyle(s).lineHeight) * 1.4 && s.scrollHeight <= s.clientHeight + 1)(r.querySelector('.lgcmid small')),
        red: [...r.querySelectorAll('*')].some(x => /rgb\((2[0-5]\d|1\d\d), ([0-6]?\d), ([0-6]?\d)\)/.test(getComputedStyle(x).color) && getComputedStyle(x).color !== 'rgb(0, 0, 0)') }; }));
    await p.evaluate(async () => { const il = (d, hm = '12:00') => Date.parse(`${d}T${hm}:00+02:00`); window.SFF_LG_NOW = il('2026-12-09'); window.SFF_UID = 'u_mom';
      FAM(5); kids[0].name = 'מיכאלה־אלכסנדרה'; kids[2].g = 'f'; sets.splice(sets.findIndex(s => s.kidId === 'k5'), 1); const at = il('2026-12-07', '08:00'), exp = at + 7 * 864e5;
      LG = lgClean({ names: { u_mom: 'אמא' }, chal: { k2: { setId: 's_k2', ch: 3, right: 8, n: 10, by: 'אמא', at, exp, uid: 'u_mom' }, k3: { setId: 's_k3', ch: 1, right: 7, n: 10, by: 'אמא', at, exp, uid: 'u_mom' }, k4: { setId: 's_k4', ch: 2, right: 6, n: 10, by: 'אבא', at, exp, uid: 'u_dad' } } });
      GM('k3', 's_k3', 1, 9, 10, il('2026-12-08')); GM('k4', 's_k4', 2, 9, 10, il('2026-12-08'));
      go('family'); await new Promise(r => setTimeout(r, 400)); document.getElementById('intro')?.remove(); document.getElementById('lgChBox').scrollIntoView({ block: 'center' }); });
    await wait(200);
    const R = await rows(), box = await p.evaluate(() => { const x = document.getElementById('lgChBox'); return { txt: x.innerText.replace(/\s+/g, ' '), sw: x.querySelectorAll('input,[role=switch]').length, old: !!document.getElementById('lgChalGo'), how: !!document.getElementById('lgChHow'), peek: !!document.getElementById('lgPeek'), w: document.documentElement.scrollWidth }; });
    const by = Object.fromEntries(R.map(r => [r.id.replace('lgCh_', ''), r]));
    ok(R.map(r => r.id).join() === 'lgCh_k1,lgCh_k2,lgCh_k3,lgCh_k4' && !by.k5, `${tag}: the box – a row per kid with a practice set, none for a kid without (${R.map(r => r.id).join()})`);
    ok(by.k1.st === 'none' && (lang === 'he' ? by.k1.line === 'אין אתגר' && by.k1.end === 'לאתגר' : by.k1.line === 'No challenge' && by.k1.end === 'Challenge'), `${tag}: no challenge – "${by.k1.line}" + "${by.k1.end}"`);
    ok(by.k2.st === 'on' && (lang === 'he' ? by.k2.line === 'נשארו 5 ימים' && by.k2.end === '● פעיל ›' : by.k2.line === '5 days left' && by.k2.end === '● Active ›'), `${tag}: a challenge not won yet – "${by.k2.line}" + "${by.k2.end}"`);
    ok(by.k3.st === 'turn' && (lang === 'he' ? by.k3.line === 'ניצחה אותך 9/10' && by.k3.end === 'תורך ›' : by.k3.line === 'Beat you 9/10' && by.k3.end === 'Your turn ›'), `${tag}: the kid beat me – "${by.k3.line}" + "${by.k3.end}"`);
    ok(by.k4.st === 'on' && (lang === 'he' ? by.k4.line === 'ניצחון על אבא 9/10' : /^Beat ⁨?אבא⁩? 9\/10$/.test(by.k4.line)) && /●/.test(by.k4.end), `${tag}: another adult's challenge the kid beat – "${by.k4.line}" + "${by.k4.end}" (not "תורך")`);
    ok(R.every(r => r.endH < 42 && r.endW && r.fits && !r.red) && (w > 340 || by.k1.cut), `${tag}: every row fits, the label / button on one line, nothing red; the long name shortened with … at 320 (${R.map(r => [r.endH, r.endW, r.fits, r.cut, r.red].join(':')).join(' ')})`);
    ok(R.every(r => r.oneLine), `${tag}: the small line under the name is one line high in every row (${R.map(r => r.oneLine).join()})`);
    { const LN = await p.evaluate(async () => { const c = LG.chal.k4, keep = c.by; c.by = 'אבא־דוד־משה־אלכסנדרו'; lgSetSync(); await new Promise(r => setTimeout(r, 50)); const s = document.querySelector('#lgCh_k4 .lgcmid small');
        const out = { len: c.by.length, h: s.offsetHeight, lh: parseFloat(getComputedStyle(s).lineHeight), cut: s.scrollWidth > s.clientWidth + 1, endH: document.querySelector('#lgCh_k4 .lgcend').offsetHeight }; c.by = keep; lgSetSync(); return out; });
      ok(LN.len === 20 && LN.h <= LN.lh * 1.4 && LN.endH < 42, `${tag}: a 20-character setter name – still one line${LN.cut ? ', ending in …' : ''} (${JSON.stringify(LN)})`); }
    ok(box.sw === 0 && !box.old && box.how && box.peek && box.w <= w, `${tag}: no switch, no old button, "איך זה עובד?" and "איך זה נראה לילדים ›" (${JSON.stringify(box)})`);
    if (lang === 'en') { const left = await heLeft('#lgChBox'); ok(!left, `${tag}: the box in English – no Hebrew left but names (${left})`); }
    await shot('league_chal_box');
    // "איך זה עובד?": opens, three lines, the phone's back closes it
    const HW = await p.evaluate(async () => { const T = ms => new Promise(r => setTimeout(r, ms)); document.getElementById('lgChHow').click(); await T(200); const d = document.getElementById('lgHowDlg');
      return { open: !!d, li: d ? d.querySelectorAll('li').length : 0, txt: d ? d.innerText.replace(/\s+/g, ' ') : '' }; });
    await shot('league_chal_how');
    if (lang === 'en') { const left = await heLeft('#lgHowDlg'); ok(!left, `${tag}: "how it works" in English (${left})`); }
    const HW2 = await p.evaluate(async () => { window.history.back(); await new Promise(r => setTimeout(r, 400)); return { gone: !document.getElementById('lgHowDlg'), fam: !document.getElementById('vFamily').classList.contains('hidden'), ovl: OVL.length }; });
    ok(HW.open && HW.li === 3 && (lang === 'he' ? /ניצח\? האתגר חוזר אליך/.test(HW.txt) && /המשחק שלך לא נכנס להתקדמות/.test(HW.txt) : /comes back to you/.test(HW.txt)) && HW2.gone && HW2.fam && HW2.ovl === 0, `${tag}: "איך זה עובד?" – three lines and a sentence, the phone's back closes it (${JSON.stringify(HW2)})`);
    // the kid's sheet: active (mine, not played) / "תורך" / another adult's
    const sheet = id => p.evaluate(async id => { document.getElementById('lgCh_' + id).click(); await new Promise(r => setTimeout(r, 250)); const d = document.getElementById('lgKidDlg'); if (!d) return null;
      return { big: d.querySelector('.lgkbig').innerText, who: d.querySelector('.lgkwho').innerText.replace(/\s+/g, ' '), what: d.querySelector('.lgkwhat').innerText.replace(/\s+/g, ' '), head: d.querySelector('.rshead b').innerText, tryB: !!document.getElementById('lgKTry'), newB: !!document.getElementById('lgKNew'), del: !!document.getElementById('lgKDel'), fits: d.querySelector('.rsheet').scrollWidth <= d.querySelector('.rsheet').clientWidth + 1,
        gap: Math.round(((document.getElementById('lgKNew') || document.getElementById('lgKTry')).getBoundingClientRect().top - d.querySelector('.lgkwhat').getBoundingClientRect().bottom) * 10) / 10 }; }, id);
    const closeSheet = () => p.evaluate(async () => { window.history.back(); await new Promise(r => setTimeout(r, 400)); return !document.getElementById('lgKidDlg') && OVL.length === 0 && !document.getElementById('vFamily').classList.contains('hidden'); });
    const S2 = await sheet('k2'); await shot('league_chal_sheet_active'); const left2 = lang === 'en' ? await heLeft('#lgKidDlg') : ''; const c2 = await closeSheet();
    ok(S2 && S2.big === '8/10' && (lang === 'he' ? /^התוצאה שלך בתחנה 4 · /.test(S2.who) && S2.what === 'עוד אין ניסיון של יואב · נשארו 5 ימים' && S2.head === '🎯 האתגר של יואב' : /^Your score at station 4 · /.test(S2.who) && /hasn't tried yet · 5 days left/.test(S2.what)) && S2.newB && !S2.tryB && S2.del && S2.fits && c2, `${tag}: the sheet (active) – ${S2 && [S2.head, S2.big, S2.who, S2.what].join(' | ')}; "אתגר חדש"; back closes it`);
    if (lang === 'en') ok(!left2, `${tag}: the sheet in English (${left2})`);
    ok(S2 && S2.gap >= 14 && S2.gap <= 16, `${tag}: the sheet (active) – ${S2 && S2.gap}px between the status line and the button`);
    const S3 = await sheet('k3'); await shot('league_chal_sheet_turn'); const c3 = await closeSheet();
    ok(S3 && S3.big === '7/10' && (lang === 'he' ? /^ניצחה: 9\/10 · נשארו 5 ימים$/.test(S3.what) : /^Won: 9\/10 · 5 days left$/.test(S3.what)) && S3.tryB && !S3.newB && c3, `${tag}: the sheet ("תורך") – ${S3 && S3.what}; "לנסות"`);
    ok(S3 && S3.gap >= 14 && S3.gap <= 16, `${tag}: the sheet ("תורך") – ${S3 && S3.gap}px between the status line and the button`);
    const S4 = await sheet('k4'); const c4 = await closeSheet();
    ok(S4 && S4.big === '6/10' && (lang === 'he' ? /^התוצאה של אבא בתחנה 3 · /.test(S4.who) : /^⁨?אבא⁩?'s score at station 3 · /.test(S4.who)) && S4.newB && !S4.tryB && c4, `${tag}: the sheet (another adult's) – ${S4 && S4.who}`);
    // a kid with no gender: no "/" in any text of the challenge (but a score like 9/10); with a gender – the gendered wording (18.12)
    const NG = await p.evaluate(async () => { const T = ms => new Promise(r => setTimeout(r, ms)), out = {};
      const txt = id => { document.getElementById('lgCh_' + id).click(); return T(250).then(() => { const d = document.getElementById('lgKidDlg'); const t = d ? d.innerText.replace(/\s+/g, ' ') : ''; window.history.back(); return T(400).then(() => t); }); };
      const row = id => (document.getElementById('lgCh_' + id) || {}).innerText || '';
      const k3 = kidById('k3'), g3 = k3.g; delete k3.g; lgSetSync(); await T(150);
      out.ng = [row('k2'), await txt('k2'), row('k3'), await txt('k3'), row('k4'), await txt('k4'), (typeof lgBackRowFor === 'function' ? (h => { const e = document.createElement('div'); e.innerHTML = h || ''; return e.innerText; })(lgBackRowFor(k3)) : '')].join(' ‖ ');
      k3.g = g3; const k2 = kidById('k2'); k2.g = 'm'; lgSetSync(); await T(150);
      out.m = await txt('k2'); delete k2.g; lgSetSync(); await T(150); out.f = await txt('k3');
      return out; });
    const slash = String(NG.ng).replace(/\d+\/\d+/g, '').match(/[^\s]*\/[^\s]*/g);
    ok(!slash, `${tag}: a kid with no gender – no "/" in the box, the sheet or the challenge back${slash ? ': ' + slash.join(' ') : ''}`);
    if (lang === 'he') ok(/עוד אין ניסיון של יואב/.test(NG.ng) && /ניצחון עליך 9\/10|ניצחון: 9\/10/.test(NG.ng) && /יואב עוד לא ניסה ·/.test(NG.m) && /ניצחה: 9\/10/.test(NG.f), `${tag}: no gender → "עוד אין ניסיון של יואב", "ניצחון"; a boy → "יואב עוד לא ניסה"; a girl → "ניצחה" (${NG.m.slice(0, 60)})`);
    else ok(/hasn't tried yet/.test(NG.ng) && /Beat you 9\/10|Won: 9\/10/.test(NG.ng), `${tag}: English unchanged for a kid with no gender (${NG.ng.slice(0, 160)})`);
    if (lang === 'he') { await p.evaluate(async () => { document.getElementById('lgCh_k2').click(); await new Promise(r => setTimeout(r, 300)); }); await shot('league_chal_sheet_nogender');
      await p.evaluate(async () => { window.history.back(); await new Promise(r => setTimeout(r, 400)); }); }
    // "לאתגר": that kid, no picker → the round → back at the box, the row "● פעיל"
    const N = await p.evaluate(async () => { const T = ms => new Promise(r => setTimeout(r, ms)); document.getElementById('lgCh_k1').click(); await T(200); const d = document.getElementById('lgChalDlg');
      const out = { open: !!d, picker: !!document.getElementById('lgChKids'), head: d ? d.querySelector('.rshead b').innerText : '', kid: CH && CH.kid, by: document.getElementById('lgChBy')?.value };
      chalPlay(); const n = G.qs.length; G.res = G.qs.map((q, i) => ({ q, ok: i < n - 2 })); endGame(); await T(100); chalDone(); await T(700);
      const box = document.getElementById('lgChBox').getBoundingClientRect(), r = document.getElementById('lgCh_k1');
      out.fam = !document.getElementById('vFamily').classList.contains('hidden'); out.st = r && r.dataset.st; out.seen = box.top < innerHeight && box.bottom > 0; out.chal = LG.chal.k1 && [LG.chal.k1.right, LG.chal.k1.n].join('/'); out.n = n; return out; });
    ok(N.open && !N.picker && N.kid === 'k1' && /מיכאלה/.test(N.head) && N.by === 'אמא' && N.fam && N.st === 'on' && N.seen && N.chal === `${N.n - 2}/${N.n}`, `${tag}: "לאתגר" – that kid, no picker ("${N.head}"), the round → back at the box, the row "● פעיל" (${JSON.stringify(N)})`);
    // the box follows the cloud while the family screen is open – never a field being typed in
    const CL = await p.evaluate(async () => { const f = document.getElementById('lgPrize'); f.focus(); f.value = 'מכתב'; const d = JSON.parse(JSON.stringify(LG)); delete d.chal.k2; d.prize = 'אחר';
      lgFromCloud(d); await new Promise(r => setTimeout(r, 50)); const out = { st: document.getElementById('lgCh_k2').dataset.st, typed: document.getElementById('lgPrize').value }; f.blur(); return out; });
    ok(CL.st === 'none' && CL.typed === 'מכתב', `${tag}: a cloud change redraws the rows, never the field being typed in (${JSON.stringify(CL)})`);
    // cancel: askSure → the row "אין אתגר", the kids screen's row and the kid's card go
    const X = await p.evaluate(async () => { const T = ms => new Promise(r => setTimeout(r, ms)); go('kids'); await T(300); const before = !!document.getElementById('lgBack_k3'); go('family'); await T(400);
      document.getElementById('lgCh_k3').click(); await T(250); document.getElementById('lgKDel').click(); await T(150); const q = document.getElementById('sureP')?.innerText || ''; document.getElementById('sureYes').click(); await T(400);
      const out = { before, q, st: document.getElementById('lgCh_k3')?.dataset.st, sheet: !!document.getElementById('lgKidDlg'), chal: 'k3' in LG.chal, ovl: OVL.length };
      go('kids'); await T(300); out.kidsRow = !!document.getElementById('lgBack_k3'); window.SFF_KID_DEVICE = true; out.card = lgChalCard(kidById('k3')); window.SFF_KID_DEVICE = undefined; go('family'); await T(300); return out; });
    ok(X.before && (lang === 'he' ? /האתגר ייעלם מהמסך של תמר/.test(X.q) : /disappear from ⁨?תמר⁩?'s screen/.test(X.q)) && X.st === 'none' && !X.sheet && !X.chal && X.ovl === 0 && !X.kidsRow && X.card === '', `${tag}: cancel – "${X.q}", the row "אין אתגר", gone from the kids screen and the kid's card (${JSON.stringify(X)})`);
    // an expired challenge → "אין אתגר"; one kid → one row; a helper sees no box
    const E = await p.evaluate(async () => { const out = {}; window.SFF_LG_NOW = Date.parse('2026-12-15T12:00:00+02:00'); lgSetSync(); out.k4 = document.getElementById('lgCh_k4')?.dataset.st;
      window.SFF_LG_NOW = Date.parse('2026-12-09T12:00:00+02:00'); FAM(1); go('family'); await new Promise(r => setTimeout(r, 400)); out.one = document.querySelectorAll('#lgChBox .lgcrow').length;
      const cm = window.SFF_ROLE; window.SFF_ROLE = 'helper'; out.helper = !!lgSettingsHtml(); window.SFF_ROLE = cm; return out; });
    ok(E.k4 === 'none' && E.one === 1 && E.helper === false, `${tag}: an expired challenge → "אין אתגר"; one kid → one row; no box for a helper (${JSON.stringify(E)})`);
    await p.context().close();
  }

  console.log(JSON.stringify({ fails: fails.length })); if (fails.length) console.log(fails.join('\n'));
  await b.close(); process.exit(fails.length ? 1 : 0);
})();
