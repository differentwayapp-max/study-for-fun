// The kid's daily reminder (notifications stage 2, docs/notifications-plan.md §2) – a made-up LocalNotifications (SFF_FAKE_LN counts
// schedule / cancel), the phone in New York (the hour is Israel's), he + en:
//  a. no setting → nothing asked, nothing scheduled; b. on → the kid is asked once ("ההורה ביקש להזכיר לך לתרגל") → the permission →
//     the next 14 days at the parent's hour, Sun–Thu only, never on Shabbat / a holiday, one a day; c. a test in 3 days → "המבחן בעוד 3 ימים";
//  d. the kid played today → today's is gone; e. the parent turns it off → all cancelled ('off'); f. the kid says no → nothing, not
//     asked again – asked again after the parent's next change; g. the phone blocks notifications → 'denied'; h. a browser → 'web';
//  i. the old iPhone reminder (sff_remind_asked = yes, no setting) → kept at 17:00 by the same rules; j. remPlan across Rosh Hashana,
//     Yom Kippur, Sukkot (5787) and Pesach (5787); k. the parent's form: on + 18:00 → kids[].remind = {on, at, t}, every text translated.
// Usage: the app served on 8765 → node tools/tests/local_kid_remind.js
const { chromium } = require('playwright');
const core = require('../../public/build-core.js');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
  for (const lang of ['he', 'en']) {
    console.log(lang);
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, timezoneId: 'America/New_York' })).newPage();
    p.on('pageerror', e => errs.push(lang + ': ' + e.message));
    await p.addInitScript(l => { localStorage.setItem('sff_lang', l);
      window.SFF_FAKE_LN = { perm: 'prompt', grant: 'granted', log: [], pending: [],
        checkPermissions() { return Promise.resolve({ display: this.perm }); },
        requestPermissions() { this.log.push(['req']); this.perm = this.grant; return Promise.resolve({ display: this.perm }); },
        schedule(o) { this.log.push(['schedule', o.notifications.length]); this.pending = o.notifications.map(n => ({ id: n.id, at: +n.schedule.at, body: n.body, title: n.title })); return Promise.resolve({}); },
        cancel(o) { this.log.push(['cancel', o.notifications.length]); this.pending = []; return Promise.resolve(); } }; }, lang);
    await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(1800);
    await p.evaluate(async () => { document.getElementById('fbLogin')?.remove(); document.getElementById('sffLoad')?.remove();
      kids.push({ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A' }); activeKid = 'k1'; LOCK = 'k1'; window.SFF_KID_DEVICE = true;
      const s = await loadShare('math4'); s.id = 'z1'; s.questions = s.qs; delete s.demo; s.kidId = 'k1'; s.examDate = ''; sets.push(s); });
    const LN = () => p.evaluate(() => { const L = window.SFF_FAKE_LN; return { log: L.log.slice(), pending: L.pending.slice(), perm: L.perm, rst: kidById('k1').rst || null }; });
    const run = async (answer) => { await p.evaluate(() => { window.SFF_FAKE_LN.log = []; REM_SIG = ''; remindRun(); });
      await p.waitForTimeout(400); const asked = await p.evaluate(() => !document.getElementById('sureDlg').classList.contains('hidden') ? document.getElementById('sureT').textContent + ' | ' + document.getElementById('sureP').textContent : '');
      if (asked) await p.click(answer === false ? '#sureNo' : '#sureYes'); await p.waitForTimeout(400); return { asked, ...(await LN()) }; };
    const days = pend => pend.map(x => core.ilAt(x.at));

    let R = await run();
    ok(!R.asked && !R.log.some(x => x[0] === 'schedule') && R.rst === null, 'a. no setting: nothing asked, nothing scheduled');

    await p.evaluate(() => { kidById('k1').remind = { on: true, at: '16:30', t: 1 }; });
    R = await run(true);
    ok(lang === 'he' ? /ההורה ביקש להזכיר לך לתרגל/.test(R.asked) && /16:30/.test(R.asked) : /Your parent asked to remind you/.test(R.asked) && /16:30/.test(R.asked) && !/[א-ת]/.test(R.asked), 'b. the kid is asked: ' + R.asked);
    ok(R.log.some(x => x[0] === 'req') && R.perm === 'granted' && R.rst === 'on', 'b. the permission, then "on"');
    const D = days(R.pending), now = Date.now(), span = Math.max(...R.pending.map(x => x.at)) - now;
    ok(R.pending.length >= 8 && R.pending.length <= 14 && span < 14 * 864e5, `b. ${R.pending.length} reminders in the next 14 days`);
    ok(D.every(d => d.min === 16 * 60 + 30), 'b. every one at 16:30 Israel time (the phone is in New York)');
    ok(D.every(d => d.wd >= 0 && d.wd <= 4) && R.pending.every(x => !core.heHoliday(x.at)), 'b. Sunday–Thursday only, never a holiday');
    ok(new Set(D.map(d => d.day)).size === D.length && new Set(R.pending.map(x => x.id)).size === D.length, 'b. one a day, ids unique');
    ok(R.pending.every(x => x.body === (lang === 'he' ? 'הגיע הזמן לתרגל! 🌟' : 'Time to practise! 🌟') && x.title === 'Study for fun'), 'b. no name in it: ' + (R.pending[0] || {}).body);
    R = await run(); ok(!R.asked, 'b. asked only once');

    // c. a test in 3 days (from the next reminder's day)
    await p.evaluate(() => { const first = window.SFF_FAKE_LN.pending[0], d = new Date(Date.parse(ilAt(first.at).day + 'T00:00:00Z') + 3 * 864e5); sets[0].examDate = d.toISOString().slice(0, 10); });
    R = await run();
    ok(R.pending[0].body === (lang === 'he' ? 'המבחן בעוד 3 ימים – תחנה חדשה מחכה במפה' : 'The test is in 3 days – a new station is waiting on your map'), 'c. a test soon: ' + R.pending[0].body);
    ok(R.pending.some(x => /הגיע הזמן|Time to practise/.test(x.body)), 'c. after the test: the plain one again');
    await p.evaluate(() => { sets[0].examDate = ''; });

    // d. played today → none today (the plan built at a moment of today before the hour)
    const P = await p.evaluate(() => { const k = kidById('k1'), r = { on: true, at: '20:30', t: 1 }, a = ilAt(Date.now()), t0 = ilTime(a.y, a.m, a.d, 8 * 60);
      const before = remPlan(k, r, t0).map(x => ilAt(x.at).day);
      history.unshift({ at: t0 + 60e3, kidId: 'k1', setId: 'z1', ch: 0, right: 5, n: 10, mode: 'choice' });
      const after = remPlan(k, r, t0 + 120e3).map(x => ilAt(x.at).day); history.shift();
      history.unshift({ at: t0 + 60e3, kidId: 'k1', setId: 'z1', ch: 0, right: 2, n: 10, mode: 'choice', part: 1, of: 10 });
      const part = remPlan(k, r, t0 + 120e3).map(x => ilAt(x.at).day); history.shift();
      return { today: a.day, before, after, part, quiet: pushQuiet(ilTime(a.y, a.m, a.d, 12 * 60), 'kid') }; });
    ok(P.quiet ? !P.before.includes(P.today) : P.before.includes(P.today) && !P.after.includes(P.today) && P.part.includes(P.today),
      `d. played today → none today; a game left in the middle does not count (${P.quiet ? 'today is ' + P.quiet : 'before ' + P.before.includes(P.today) + ', after ' + P.after.includes(P.today)})`);
    // and a game's end cancels today's on the phone (recordSession → remindSoon)
    await p.evaluate(() => { window.SFF_FAKE_LN.log = []; history.unshift({ at: Date.now(), kidId: 'k1', setId: 'z1', ch: 0, right: 5, n: 10, mode: 'choice' }); remindSoon(); });
    await p.waitForTimeout(900); R = await LN();
    ok(!R.pending.some(x => core.ilAt(x.at).day === core.ilAt(Date.now()).day), 'd. after a game today: nothing left for today');
    await p.evaluate(() => history.shift());

    // e. the parent turns it off
    await p.evaluate(() => { kidById('k1').remind = { on: false, at: '16:30', t: 2 }; });
    R = await run(); ok(R.log.some(x => x[0] === 'cancel') && !R.pending.length && R.rst === 'off' && !R.asked, 'e. off → everything cancelled, "off"');

    // f. the kid says no → not asked again until the parent changes it
    await p.evaluate(() => { window.SFF_FAKE_LN.perm = 'prompt'; kidById('k1').remind = { on: true, at: '17:00', t: 3 }; });
    R = await run(false); ok(!!R.asked && !R.pending.length && R.rst === 'no' && !R.log.some(x => x[0] === 'req'), 'f. the kid says no → nothing, "no"');
    R = await run(); ok(!R.asked && R.rst === 'no', 'f. not asked again');
    await p.evaluate(() => { kidById('k1').remind = { on: true, at: '17:30', t: 4 }; });
    R = await run(true); ok(!!R.asked && R.rst === 'on' && R.pending.length > 0 && days(R.pending).every(d => d.min === 17 * 60 + 30), 'f. the parent changed it → asked again → 17:30');
    // never over a game
    await p.evaluate(() => { window.SFF_FAKE_LN.perm = 'prompt'; kidById('k1').remind = { on: true, at: '17:30', t: 5 }; document.getElementById('vGame').classList.remove('hidden'); });
    R = await run(); ok(!R.asked, 'f. never asked over a game');
    await p.evaluate(() => document.getElementById('vGame').classList.add('hidden'));

    // g. the phone blocks notifications
    await p.evaluate(() => { window.SFF_FAKE_LN.perm = 'prompt'; window.SFF_FAKE_LN.grant = 'denied'; kidById('k1').remind = { on: true, at: '16:30', t: 6 }; });
    R = await run(true); ok(R.rst === 'denied' && !R.pending.length, 'g. the phone says no → "denied", nothing scheduled');
    await p.evaluate(() => { window.SFF_FAKE_LN.grant = 'granted'; window.SFF_FAKE_LN.perm = 'granted'; });

    // h. a browser (no app)
    const web = await p.evaluate(async () => { const L = window.SFF_FAKE_LN; delete window.SFF_FAKE_LN; await remindRun(); const st = kidById('k1').rst; window.SFF_FAKE_LN = L; return st; });
    ok(web === 'web', 'h. a browser → "web" (the parent sees it)');

    // i. the old iPhone reminder
    await p.evaluate(() => { delete kidById('k1').remind; localStorage.setItem('sff_remind_asked', 'yes'); });
    R = await run(); ok(!R.asked && R.pending.length > 0 && days(R.pending).every(d => d.min === 17 * 60 && d.wd <= 4), 'i. said yes before → kept at 17:00, Sun–Thu');
    await p.evaluate(() => { localStorage.removeItem('sff_remind_asked'); kidById('k1').remind = { on: false, at: '16:30', t: 7 }; });
    R = await run(); ok(!R.pending.length, 'i. …until the parent sets it (off → cancelled)');

    // j. the holidays of 5787
    const J = await p.evaluate(() => { const k = kidById('k1'), r = { on: true, at: '16:30', t: 1 }, out = {};
      for (const d of ['2026-09-10', '2026-09-20', '2027-04-18']) out[d] = remPlan(k, r, Date.parse(d + 'T05:00:00Z')).map(x => ilAt(x.at).day); return out; });
    ok(!J['2026-09-10'].includes('2026-09-13') && !J['2026-09-10'].includes('2026-09-21') && J['2026-09-10'].includes('2026-09-14') && J['2026-09-10'].includes('2026-09-20'), 'j. Rosh Hashana (13.9, a Sunday) and Yom Kippur (21.9) skipped, the eve (20.9) kept');
    ok(!J['2026-09-20'].includes('2026-09-21') && J['2026-09-20'].includes('2026-09-22') && J['2026-09-20'].includes('2026-09-27'), 'j. 22.9 and the middle days of Sukkot (27.9) kept');
    ok(!J['2027-04-18'].includes('2027-04-22') && !J['2027-04-18'].includes('2027-04-28') && J['2027-04-18'].includes('2027-04-21') && J['2027-04-18'].includes('2027-04-25'), 'j. Pesach (22.4, 28.4) skipped, the eve and the middle days kept');
    ok(Object.values(J).every(a => a.every(d => core.ilAt(Date.parse(d + 'T10:00:00Z')).wd <= 4)), 'j. never Friday / Shabbat');

    // k. the parent's form
    const K = await p.evaluate(async () => { window.SFF_KID_DEVICE = false; LOCK = null; window.SFF_ROLE = 'owner'; IS_OWNER = true; const k = kidById('k1'); delete k.remind; k.rst = 'denied';
      openKidEdit('k1'); await new Promise(r => setTimeout(r, 100));
      const off = { box: !!$('keRem'), sel: !!$('keRemAt') }; $('keRem').click(); await new Promise(r => setTimeout(r, 100));
      const sel = $('keRemAt'); const opts = [...sel.options].map(o => o.value); sel.value = '18:00'; sel.dispatchEvent(new Event('change'));
      await new Promise(r => setTimeout(r, 300)); const txt = $('kidEditBody').innerText; saveKidEdit();
      return { off, opts: [opts[0], opts[opts.length - 1], opts.length, sel.value], fs: parseFloat(getComputedStyle(sel).fontSize), txt, remind: k.remind }; });
    ok(K.off.box && !K.off.sel, 'k. the form: a checkbox, the hour only when on');
    ok(K.opts[0] === '07:30' && K.opts[1] === '20:30' && K.opts[2] === 27, 'k. the hours 07:30–20:30 by half hours: ' + K.opts.slice(0, 3).join(' '));
    ok(K.fs >= 16, 'k. the hour field ≥ 16px (no iPhone zoom)');
    ok(K.remind && K.remind.on === true && K.remind.at === '18:00' && K.remind.t > 0, 'k. saved: ' + JSON.stringify(K.remind));
    ok(lang === 'he' ? /תזכורת יומית לתרגל/.test(K.txt) : /Daily reminder to practise/.test(K.txt) && /Sunday to Thursday/.test(K.txt), 'k. the texts');
    if (lang === 'en') { const he = (K.txt.match(/[^\n]*[א-ת][^\n]*/g) || []).filter(l => !/נועה/.test(l)); ok(!he.length, 'k. no Hebrew left: ' + he.join(' | ')); }
    const K2 = await p.evaluate(async () => { const k = kidById('k1'); k.rst = 'denied'; openKidEdit('k1'); await new Promise(r => setTimeout(r, 100)); return $('kidEditBody').querySelector('.kerst')?.innerText || ''; });
    ok(lang === 'he' ? /חוסם התראות/.test(K2) && /נועה/.test(K2) : /blocks notifications/.test(K2) && /נועה/.test(K2), 'k. the kid\'s phone status, the name kept: ' + K2);
    await p.close();
  }
  console.log(JSON.stringify({ errs })); await b.close(); process.exit(errs.length ? 1 : 0);
})();
