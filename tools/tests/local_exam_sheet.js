// The test-date window (openExamSheet) and its field (examField*), the owner's decisions of 14.12:
// the date in the APP's language whatever the phone's language (en-US / he-IL give the same text), the picked chip marked;
// 39 chapters + 3 days → the orange "10 מתוך 39" + "מבחן מאוחר יותר" moves to the first date they all fit (the line turns normal);
// 12 chapters left (27 passed) + 14 days → a normal line "נשארו 12 פרקים"; tomorrow / today; "אין מבחן לתרגול הזה" only with
// a date – deletes it, the daily goal back to 2; ✕ / a tap outside / the phone's back close without saving; "שמירה" off with no
// change and for a past date; no toast under the open sheet, the save's toast after it closed; the cards (vReview, the parent's
// kid card) show "10 מתוך 39 עד המבחן" only when the pace does not reach the chapters left; 320 px: no page scroll sideways, the
// sheet itself does not scroll.   Usage: the app served on 8765 (APP=… for another) → node tools/tests/local_exam_sheet.js
const { chromium } = require('playwright');
const APP = process.env.APP || 'http://localhost:8765/', OUT = process.env.OUT || '';
(async () => {
  const b = await chromium.launch(); const errs = [], days = {};
  const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
  for (const lang of ['he', 'en']) for (const [locale, w] of [['en-US', 390], ['he-IL', 320]]) {
    const tag = `${lang} ${locale} ${w}`; console.log(tag);
    const p = await (await b.newContext({ viewport: { width: w, height: 740 }, locale, deviceScaleFactor: OUT ? 2 : 1 })).newPage();
    const pe = []; p.on('pageerror', e => pe.push(e.message));
    await p.addInitScript(l => localStorage.setItem('sff_lang', l), lang);
    await p.goto(APP, { waitUntil: 'load' }); await p.waitForTimeout(1800);
    await p.evaluate(() => { document.getElementById('fbLogin')?.remove(); document.getElementById('sffLoad')?.remove(); });
    const wait = ms => p.waitForTimeout(ms);
    await p.evaluate(async () => {
      const s = await loadShare('math8'); s.id = 'ex1'; s.questions = s.qs; s.kidId = 'k1'; s.examDate = isoDay(3); s.dailyGoal = 5; s.created = Date.now();
      kids.push({ id: 'k1', name: 'נועה', grade: 7, color: '#FF5C8A' }); sets.push(s); activeKid = 'k1'; curSet = s; renderReview(s); show('vReview'); });
    const st = () => p.evaluate(() => { const box = document.querySelector('#exf_exIn'), m = box && box.querySelector('.exmean');
      return { open: !!document.getElementById('exSheet'), day: box && box.querySelector('.exday').textContent, sub: box && box.querySelector('.exsub').textContent,
        on: box ? [...box.querySelectorAll('.exchips button.on')].map(x => x.textContent) : [], short: !!(m && m.classList.contains('short')), mean: m ? m.innerText.replace(/\s+/g, ' ') : '',
        later: !!(box && [...box.querySelectorAll('.exacts button')].length), none: !!document.getElementById('exNone'), saveOff: !!(document.getElementById('exSave') || {}).disabled,
        toasts: [...document.querySelectorAll('.toast')].map(t => t.textContent), exam: curSet.examDate, goal: curSet.dailyGoal,
        docW: document.documentElement.scrollWidth, sheetScroll: (() => { const r = document.querySelector('#exSheet .rsheet'); return r ? r.scrollHeight - r.clientHeight : 0; })() }; });
    // the card: the orange line, a toast that must go when the sheet opens
    const card = await p.evaluate(() => (document.querySelector('#rSub .exshort') || {}).textContent || '');
    ok(lang === 'he' ? card === '10 מתוך 39 עד המבחן' : card === '10 of 39 by the test', `${tag}: the card says "${card}"`);
    await p.evaluate(() => toast('✓ משהו')); await p.click('#rSub .exshort'); await wait(450);
    let r = await st();
    ok(r.open && !r.toasts.length, `${tag}: the card opens the sheet; no toast under it`);
    ok(lang === 'he' ? /^יום \S+, \d{1,2}\.\d{1,2}$/.test(r.day) : /^[A-Z][a-z]+day, [A-Z][a-z]{2} \d{1,2}$/.test(r.day), `${tag}: the date in the app's language – "${r.day}"`);
    (days[lang] = days[lang] || []).push(r.day);
    ok(r.on.length === 1 && /3/.test(r.on[0]), `${tag}: the "3 days" chip is marked`);
    ok(r.short && (lang === 'he' ? /יספיקו 10 מתוך 39 עד המבחן/.test(r.mean) : /10 of 39 will be done by the test/.test(r.mean)) && r.later, `${tag}: 39 chapters + 3 days → orange "10 / 39" + the two ways out`);
    ok(r.none && r.saveOff, `${tag}: "אין מבחן" shown (it has a date); "שמירה" off with no change`);
    ok(r.docW <= w && r.sheetScroll <= 1, `${tag}: no sideways page scroll (${r.docW}), the sheet does not scroll (${r.sheetScroll})`);
    if (OUT) await p.screenshot({ path: `${OUT}/exsheet_short_${lang}${w}.png` });
    // "מבחן מאוחר יותר" → the first date all 39 fit (ceil(39/5)+1 = 9 days)
    await p.click('.exacts button:first-child'); await wait(200); r = await st();
    const d9 = await p.evaluate(() => isoDay(9));
    ok(!r.short && (await p.evaluate(() => $('exIn').value)) === d9 && !r.saveOff, `${tag}: "a later test" → ${d9}, a normal line: ${r.mean}`);
    if (OUT) await p.screenshot({ path: `${OUT}/exsheet_ok_${lang}${w}.png` });
    // "להסתפק בזה" closes the warning, keeps the date
    await p.evaluate(() => examPick('exIn', 3)); await wait(150); await p.click('.exacts button:last-child'); await wait(150); r = await st();
    ok(!r.short && !r.later && (await p.evaluate(() => $('exIn').value)) === await p.evaluate(() => isoDay(3)), `${tag}: "that will do" keeps the date, no warning`);
    // ✕, a tap outside, the phone's back: closed, nothing saved
    const ex0 = r.exam;
    await p.evaluate(() => examPick('exIn', 14)); await p.click('#exSheet .rsx'); await wait(350); r = await st(); const x1 = !r.open && r.exam === ex0;
    await p.evaluate(() => openExamSheet(curSet)); await wait(300); await p.evaluate(() => examPick('exIn', 14)); await p.mouse.click(w / 2, 30); await wait(350); r = await st(); const x2 = !r.open && r.exam === ex0;
    await p.evaluate(() => openExamSheet(curSet)); await wait(300); await p.evaluate(() => examPick('exIn', 14)); await p.evaluate(() => window.history.back()); await wait(500); r = await st(); const x3 = !r.open && r.exam === ex0;
    ok(x1 && x2 && x3, `${tag}: ✕ ${x1} / outside ${x2} / back ${x3} – closed, nothing saved`);
    // a past date: the field's min is today; typed anyway → "שמירה" stays off
    await p.evaluate(() => openExamSheet(curSet)); await wait(300);
    const min = await p.evaluate(() => $('exIn').min === isoDay(0));
    await p.evaluate(() => { $('exIn').value = isoDay(-2); $('exIn').dispatchEvent(new Event('input')); }); await wait(100); r = await st();
    ok(min && r.saveOff, `${tag}: a past date cannot be saved (min = today)`);
    // tomorrow / today
    await p.evaluate(() => examPick('exIn', 1)); await wait(100); r = await st(); const tm = r.mean;
    await p.evaluate(() => { $('exIn').value = isoDay(0); $('exIn').dispatchEvent(new Event('input')); }); await wait(100); r = await st(); const td = r.mean;
    ok(lang === 'he' ? tm === 'המבחן מחר – חזרה על מה שכבר תורגל' && td === 'המבחן היום – חזרה על מה שכבר תורגל' && r.sub === 'היום'
      : /tomorrow/.test(tm) && /today/.test(td), `${tag}: tomorrow "${tm}" / today "${td}"`);
    // save → closed, then the toast
    await p.evaluate(() => examPick('exIn', 7)); await p.click('#exSave'); await wait(400); r = await st();
    ok(!r.open && r.exam === await p.evaluate(() => isoDay(7)) && r.toasts.some(t => /17|\d+\.\d+|Test on/.test(t)), `${tag}: saved ${r.exam}, goal ${r.goal}; toast after it closed: ${r.toasts.join(' | ')}`);
    // 27 chapters passed → 12 left; 14 days → a normal line, no card line
    await p.evaluate(() => { for (let i = 0; i < 27; i++) history.unshift({ at: Date.now() - 1000 * i, kidId: 'k1', setId: 'ex1', ch: i, right: 10, n: 10, mode: 'choice', topics: {} });
      curSet.examDate = isoDay(14); curSet.dailyGoal = 1; renderReview(curSet); });
    await p.evaluate(() => openExamSheet(curSet)); await wait(300); r = await st();
    ok(!r.short && (lang === 'he' ? /^נשארו 12 פרקים · 13 ימים · פרק ביום, וחזרה ביום שלפני המבחן$/.test(r.mean) : /^12 chapters left · 13 days · 1 chapter a day/.test(r.mean)), `${tag}: 12 left + 14 days → "${r.mean}"`);
    await p.click('#exSheet .rsx'); await wait(300);
    ok(!(await p.evaluate(() => !!document.querySelector('#rSub .exshort'))), `${tag}: no card line when the pace reaches the chapters left`);
    // the parent's kid card: the line only when short
    await p.evaluate(() => { history.splice(0, history.length, ...history.filter(h => h.setId !== 'ex1')); curSet.examDate = isoDay(3); curSet.dailyGoal = 5; go('kids'); renderKids(); }); await wait(300);
    const kc = await p.evaluate(() => (document.querySelector('#kidCar .prow .exshort') || {}).textContent || '');
    ok(lang === 'he' ? kc === '10 מתוך 39 עד המבחן' : kc === '10 of 39 by the test', `${tag}: the kid card says "${kc}"`);
    if (OUT) await p.screenshot({ path: `${OUT}/exsheet_kidcard_${lang}${w}.png` });
    await p.click('#kidCar .prow .exshort'); await wait(400);
    ok(await p.evaluate(() => !!document.getElementById('exSheet') && $('vKids') && !$('vKids').classList.contains('hidden')), `${tag}: the kid card's line opens the sheet (not the set)`);
    // "אין מבחן לתרגול הזה" deletes the date, the goal back to 2; then no link for a set with no date
    await p.click('#exNone'); await wait(400); r = await st();
    ok(!r.open && r.exam === '' && r.goal === 2, `${tag}: "no test" → no date, goal ${r.goal}`);
    await p.evaluate(() => openExamSheet(curSet)); await wait(300); r = await st();
    ok(!r.none && (lang === 'he' ? r.day === 'בחרו תאריך' : r.day === 'Pick a date') && !r.on.length && !r.mean, `${tag}: no date → "${r.day}", no link, no line`);
    if (OUT) await p.screenshot({ path: `${OUT}/exsheet_nodate_${lang}${w}.png` });
    const miss = (await p.evaluate(() => window.__i18nMissing ? [...window.__i18nMissing] : [])).filter(x => /מבחן|תאריך|פרק|בעוד|להסתפק/.test(x));
    if (lang === 'en') ok(!miss.length, `${tag}: every text translated ${JSON.stringify(miss.slice(0, 4))}`);
    ok(!pe.length, `${tag}: no page errors ${JSON.stringify(pe.slice(0, 2))}`);
    await p.close();
  }
  ok(days.he[0] === days.he[1] && days.en[0] === days.en[1], `the phone's language changes nothing: ${JSON.stringify(days)}`);
  console.log(JSON.stringify({ errs })); await b.close(); process.exit(errs.length ? 1 : 0);
})();
