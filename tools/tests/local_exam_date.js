// "תאריך המבחן" in a set's ⋯ menu (editExamDate): set a date on a set that has none, move it, refuse a past date, delete it;
// the daily goal follows (defGoalCh), the set's line and the map follow; a test that had passed comes back with a new date;
// not shown for a demo set or a teacher's assignment; English.
// Usage: the app served on 8765 (APP=… for another) → node tools/tests/local_exam_date.js
const { chromium } = require('playwright');
const APP = process.env.APP || 'http://localhost:8765/', OUT = process.env.OUT || '';
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const lang of ['he', 'en']) {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    p.on('pageerror', e => errs.push(lang + ': ' + e.message));
    await p.addInitScript(l => localStorage.setItem('sff_lang', l), lang);
    await p.goto(APP, { waitUntil: 'load' }); await p.waitForTimeout(1800);
    await p.evaluate(() => { document.getElementById('fbLogin')?.remove(); document.getElementById('sffLoad')?.remove(); });
    const wait = ms => p.waitForTimeout(ms);
    // a set with no test date, open on its page
    await p.evaluate(async () => {
      const s = await loadShare('math8'); s.id = 'ex1'; s.questions = s.qs; s.kidId = 'k1'; s.examDate = ''; s.dailyGoal = 2; s.created = Date.now();
      kids.push({ id: 'k1', name: 'נועה', grade: 7, color: '#FF5C8A' }); sets.push(s); activeKid = 'k1';
      curSet = s; renderReview(s); show('vReview'); });
    const iso = n => p.evaluate(n => isoDay(n), n);
    const pick = async (val, yes = true) => {          // open ⋯ → תאריך המבחן, type a date (or clear it), save / cancel
      await p.evaluate(() => openMore()); await wait(150);
      const shown = await p.evaluate(() => !$('rExam').classList.contains('hidden'));
      await p.click('#rExam'); await wait(200);
      const dlg = await p.evaluate(() => ({ title: $('sureT').textContent, text: $('sureP').textContent, type: $('sureIn').type, min: $('sureIn').min, value: $('sureIn').value }));
      await p.fill('#sureIn', val); await p.click(yes ? '#sureYes' : '#sureNo'); await wait(300);
      const st = await p.evaluate(() => ({ exam: curSet.examDate, goal: curSet.dailyGoal, sub: $('rSub').textContent, toast: (document.querySelector('.toast,#toast')||{}).textContent || '' }));
      return { shown, dlg, ...st };
    };
    const r = {};
    r.set = await pick(await iso(10));
    r.goal10 = await p.evaluate(() => defGoalCh(roundsTotal(curSet), curSet.examDate).goal);
    r.move = await pick(await iso(3));
    r.goal3 = await p.evaluate(() => defGoalCh(roundsTotal(curSet), curSet.examDate).goal);
    r.plan = await p.evaluate(() => roadPlan(curSet).dl);
    if (OUT) { await p.evaluate(() => openMore()); await wait(100); await p.click('#rExam'); await wait(100); await wait(200); await p.screenshot({ path: `${OUT}/exam_date_${lang}.png` }); await p.click('#sureNo'); await wait(100); }
    r.past = await pick(await iso(-2));
    r.cancel = await pick(await iso(20), false);
    r.del = await pick('');
    // "🚫 בלי מבחן": only with a date; one tap leaves no test
    r.noAltWithout = await p.evaluate(async () => { openMore(); $('rExam').click(); await new Promise(r => setTimeout(r, 150)); const h = $('sureAlt').classList.contains('hidden'); sureAns(false); return h; });
    await p.evaluate(() => { curSet.examDate = isoDay(6); });
    r.alt = await p.evaluate(async () => { openMore(); $('rExam').click(); await new Promise(r => setTimeout(r, 150));
      const shown = !$('sureAlt').classList.contains('hidden'), label = $('sureAlt').textContent; $('sureAlt').click(); await new Promise(r => setTimeout(r, 250));
      return { shown, label, exam: curSet.examDate, goal: curSet.dailyGoal, closed: $('sureDlg').classList.contains('hidden') }; });
    r.altGone = await p.evaluate(() => { askSure({ title: 'x' }); const h = $('sureAlt').classList.contains('hidden'); sureAns(false); return h; });
    // a set whose test passed: a new date brings it back
    r.revive = await p.evaluate(() => { curSet.examDate = isoDay(-1); return setDone(curSet); });
    r.revived = await pick(await iso(5));
    r.reviveDone = await p.evaluate(() => setDone(curSet));
    // not for a demo or a teacher's assignment
    r.hidden = await p.evaluate(() => { const out = []; for (const extra of [{ demo: true }, { ass: { by: 'u', at: 1 } }]) {
      const s = { ...curSet, id: 'x' + out.length, ...extra }; curSet = s; openMore(); out.push($('rExam').classList.contains('hidden')); closeMore(); } return out; });
    r.miss = (await p.evaluate(() => window.__i18nMissing ? [...window.__i18nMissing] : [])).filter(x => /מבחן|תאריך/.test(x));
    console.log(lang, JSON.stringify(r, null, 1));
    const ok = r.set.shown && r.set.dlg.type === 'date' && r.set.dlg.value === '' && r.set.dlg.min && r.set.exam && r.set.goal === r.goal10
      && r.move.dlg.value === r.set.exam && r.move.exam !== r.set.exam && r.move.goal === r.goal3 && r.plan === 3
      && r.past.exam === r.move.exam && r.cancel.exam === r.move.exam
      && r.del.exam === '' && r.del.goal === 2
      && r.noAltWithout && r.alt.shown && r.alt.exam === '' && r.alt.goal === 2 && r.alt.closed && r.altGone
      && (lang === 'he' ? r.alt.label === '🚫 בלי מבחן' : r.alt.label === '🚫 No test')
      && r.revive === 'exam' && r.revived.exam && r.reviveDone !== 'exam'
      && r.hidden.every(Boolean)
      && (lang === 'he' ? /מבחן ב-/.test(r.set.sub) && r.set.dlg.title === 'תאריך המבחן'
                        : r.set.dlg.title === 'Test date' && !r.miss.length);
    if (!ok) errs.push('exam date ' + lang);
    await p.close();
  }
  console.log(JSON.stringify({ errs })); await b.close(); process.exit(errs.length ? 1 : 0);
})();
