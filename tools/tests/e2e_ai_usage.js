// Admin "AI usage" screen (emulators incl. functions): ☰ → שימוש ב-AI (adminAiUsage). A regular parent is refused; the admin sees
// the month's numbers exactly as seeded (today vs the daily cap, the month, per step, the app's own cost, what no family holds, by
// day), he/en, a month picker – and no uid / family id on the phone.
// The families (18.12, the owner): the main screen has a short card (the sum, "past 80%" only when there is one, the 5 dearest, a
// search, "כל המשפחות") – never the whole list; "כל המשפחות" is a screen of its own: 30 rows at a time + "עוד", sorted / filtered /
// searched ON THE SERVER over every family of the month (70 made-up families), a row opens the details sheet, "back" (the phone's
// and the top bar's) goes back to the main screen in the same month. The search text is never in the server log.
const { chromium } = require('playwright');
const OUT = process.env.OUT || require('os').tmpdir();   /* screenshots never land in the repo */
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const PROJ = 'study-for-fun-7b03c', FS = `http://127.0.0.1:8080/v1/projects/${PROJ}/databases/(default)/documents`, AUTH = 'http://127.0.0.1:9099';
const enc = x => typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x }
  : typeof x === 'number' ? (Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x })
  : { mapValue: { fields: Object.fromEntries(Object.entries(x).map(([k, v]) => [k, enc(v)])) } };
const put = (path, o) => fetch(`${FS}/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
  body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)])) }) }).then(r => { if (!r.ok) throw new Error('seed ' + path + ' ' + r.status); });
const il = (o) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', ...o }).format(new Date());
const MONTH = il({}).slice(0, 7), TODAY = il({ day: '2-digit' });
const PREV = (([y, m]) => m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`)(MONTH.split('-').map(Number));
const r2 = v => Math.round(v * 100) / 100;
const heOf = s => s.match(/[֐-׿][^\n]*/g) || [];
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const open = async (sub, email, name, lang = 'he', width = 360) => { const p = await (await b.newContext({ viewport: { width, height: 760 }, deviceScaleFactor: 2 })).newPage();
    await p.addInitScript(([g, l]) => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; window.SFF_TEST_GOOGLE = g; localStorage.setItem('sff_lang', l); }, [{ sub, email, email_verified: true, name }, lang]);
    await p.goto(process.env.BASE || 'http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(2500); if (await p.$('#fbGo')) await p.click('#fbGo');
    await p.waitForFunction(() => window.SFF_ROLE, null, { timeout: 20000 }); await p.waitForTimeout(1500); return p; };
  // every answer of adminAiUsage this page got (for the privacy scan)
  const RAW = [];
  const watch = p => p.on('response', async r => { if (/adminAiUsage/.test(r.url())) try { RAW.push(await r.text()); } catch (_) {} });
  const shots = async (p, name) => { for (const w of [320, 390]) { await p.setViewportSize({ width: w, height: 760 }); await p.waitForTimeout(300);
    await p.screenshot({ path: `${OUT}/${name}_${w}.png`, fullPage: true }); } await p.setViewportSize({ width: 360, height: 760 }); await p.waitForTimeout(200); };

  // 1. a regular parent is refused – the main screen, a page of the list and a family's details
  const fam = await open('dana', 'dana@t.local', 'Dana Cohen');
  const uid = await fam.evaluate(() => window.SFF_UID);
  const deny = o => fam.evaluate(async o => { try { await window.__sffAiUsage(undefined, o); return 'allowed'; } catch (e) { return String(e.code || e.message); } }, o);
  ok(/permission/.test(await deny()), 'a regular parent is refused');
  ok(/permission/.test(await deny({ list: { q: 'dana', offset: 0 } })), 'a regular parent is refused a page of the list too');
  ok(/permission/.test(await deny({ open: 'x'.repeat(24) })), 'and a family\'s details');
  ok(await fam.evaluate(() => { const e = document.getElementById('dAiUse'); return !e || !e.offsetParent; }), 'a regular parent has no "שימוש ב-AI" in ☰');

  // 2. the month as the server records it (settle / openBuild / closeBuild / the bank)
  const now = Date.now();
  await put(`meta/ai_spend_${MONTH}`, { usd: 5.5, calls: 40, fallbacks: 1,
    steps: { gen: { usd: 3, calls: 10 }, review: { usd: 1.5, calls: 20 }, scan: { usd: 0.75, calls: 8 }, bank: { usd: 0.25, calls: 2 } },
    app: { usd: 0.25, calls: 2, steps: { bank: { usd: 0.25, calls: 2 } } } });
  await put(`meta/ai_day_${TODAY}`, { usd: 25.5, calls: 30, alert80: now });
  await put(`meta/ai_spend_${PREV}`, { usd: 1, calls: 5, steps: { gen: { usd: 1, calls: 5 } } });
  await put(`families/${uid}/usage/${MONTH}`, { usd: 4.2, builds: 2, refunds: 1, light: 3, month: MONTH });
  await put(`families/${uid}/usage/${PREV}`, { usd: 0.9, builds: 1, refunds: 1, month: PREV });
  await put(`families/${uid}/builds/b1`, { at: now - 36e5, month: MONTH, status: 'done', kind: 'free', usd: 3.1, calls: 20, subject: 'math', steps: { gen: { usd: 2, calls: 6 }, review: { usd: 1.1, calls: 14 } } });
  await put(`families/${uid}/builds/b2`, { at: now - 72e5, month: MONTH, status: 'failed', kind: 'free', usd: 0.4, calls: 2, refunded: true, subject: 'math', steps: { scan: { usd: 0.4, calls: 2 } } });
  await put(`teachers/tch0000001/usage/${MONTH}-private`, { usd: 0.5, builds: 1, month: MONTH });

  const adm = await open('talia', 'differentway.app@gmail.com', 'Talia'); watch(adm);
  await adm.click('#menuBtn'); await adm.waitForTimeout(400); await adm.click('#dAiUse');
  await adm.waitForFunction(() => document.querySelectorAll('#auTop .aufrow').length >= 2, null, { timeout: 20000 });
  const txt = id => adm.evaluate(id => (document.getElementById(id) || {}).innerText?.replace(/\s+/g, ' ').trim() || '', id);
  const today = await txt('auToday'), mon = await txt('auMonthTot');
  ok(today.includes('$25.50') && today.includes('$30.00') && today.includes('$24.00') && /ההתראה נשלחה היום/.test(today), 'today vs the daily cap, the 80% line, the alert: ' + today);
  ok(await adm.evaluate(() => document.querySelector('#auToday .aubar').classList.contains('hot')), 'today\'s bar is marked past the 80% line');
  ok(mon.includes('$5.50'), 'the month total: ' + mon);
  ok((await txt('uStats')).includes('40'), 'the month\'s calls');
  const order = await adm.evaluate(() => [...document.querySelectorAll('#uList > h3.auh')].map(h => h.innerText.trim()));
  ok(order.join('|') === '📅 לפי יום|⚙️ לפי שלב|🗃️ העלות של האפליקציה עצמה|👪 משפחות', 'the new order: by day, by step, the app, the families: ' + order.join(' | '));
  const card = await txt('auFamCard');
  ok(/2 השתמשו החודש/.test(card) && card.includes('$2.35') && card.includes('$4.70') && /מהם מורה אחד/.test(card), 'the families card: how many, the average, the sum, the teachers: ' + card.slice(0, 120));
  ok(!(await adm.$('#auHot')), 'no "past 80%" line while no family is past it');
  const top = await adm.evaluate(() => [...document.querySelectorAll('#auTop .aufrow')].map(c => c.innerText.replace(/\s+/g, ' ')));
  ok(top.length === 2 && top[0].includes('Dana Cohen') && top[0].includes('$4.20') && top[1].includes('$0.50') && /מורה פרטי/.test(top[1]), 'the dearest first, one line each (name, a teacher\'s label, $): ' + top.join(' | '));
  ok(await adm.evaluate(() => [...document.querySelectorAll('#auTop .aufrow')].every(r => r.offsetHeight < 60) && !document.querySelector('.aufam,#aufList')), 'no whole list on the main screen, each row one line');
  ok(await adm.evaluate(() => !!document.getElementById('auAll') && parseFloat(getComputedStyle(document.getElementById('auQ')).fontSize) >= 16), '"כל המשפחות" and a 16px search field');
  const steps = await adm.evaluate(() => Object.fromEntries([...document.querySelectorAll('#auSteps tr')].map(r => [r.dataset.step, r.innerText.replace(/\s+/g, ' ')])));
  ok(steps.gen && steps.gen.includes('$3.00') && /10 קריאות/.test(steps.gen) && steps.gen.includes('$0.30'), 'per step: gen $3.00, 10 calls, $0.30 a call: ' + steps.gen);
  ok(steps.bank && /מזה של האפליקציה/.test(steps.bank) && steps.bank.includes('$0.25'), 'the bank step shows the app\'s share: ' + steps.bank);
  ok(Object.keys(steps)[0] === 'gen', 'the dearest step first');
  const app = await txt('auApp');
  ok(app.includes('$0.25') && /2 קריאות/.test(app), 'the app\'s own cost apart: ' + app);
  ok(app.includes('$0.55'), 'what no family / teacher / the app holds (5.50 − 4.20 − 0.50 − 0.25): ' + app);
  ok((await txt('auDays')).includes('$25.50'), 'the days list');
  const priv = await adm.evaluate(() => JSON.stringify(AU));
  ok(!priv.includes(uid) && !priv.includes('tch0000001') && !/"uid"|"owner"|"famId"/.test(priv), 'no uid / family id reaches the phone');
  ok(await adm.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no sideways scroll at 360 px');
  ok(await adm.evaluate(() => parseFloat(getComputedStyle(document.getElementById('auMonth')).fontSize) >= 16), 'the month picker is 16px+ (no iOS zoom)');
  await shots(adm, 'ai_usage_main');

  // 3. a top family's details sheet (the existing sheet); the phone's back closes it
  await adm.click('#auTop .aufrow >> nth=0'); await adm.waitForTimeout(400);
  const det = await txt('auDlg');
  ok(det.includes('$3.10') && det.includes('$0.40') && /הוחזרה/.test(det) && /נכשלה/.test(det) && /הסתיימה/.test(det) && det.includes('$3.50') && det.includes('dana@t.local'), 'the sheet: each build, its status / refund / cost, the builds\' total, the email: ' + det.slice(0, 220));
  ok(/כתיבת שאלות/.test(det) && det.includes('$2.00'), 'the sheet: the family\'s builds per step');
  await adm.goBack(); await adm.waitForTimeout(500);
  ok(await adm.evaluate(() => document.getElementById('auDlg').classList.contains('hidden') && !document.getElementById('vUsers').classList.contains('hidden')), "the phone's back closes the sheet, the screen stays");

  // 4. 70 made-up families (6 of them teachers), with sign-in accounts for their names / emails
  const SEED = [{ id: uid, kind: 'family', usd: 4.2, builds: 2, refunds: 1, name: 'Dana Cohen', email: 'dana@t.local' }, { id: 'tch0000001', kind: 'private', usd: 0.5, builds: 1, refunds: 0, name: '', email: '' }];
  const users = [];
  for (let i = 0; i < 70; i++) {
    const t = i % 12 === 5, id = (t ? 'faketch' : 'fakefam') + String(i).padStart(3, '0');
    const e = { id, kind: t ? 'teacher' : 'family', usd: r2(((i * 37) % 71) / 10), builds: (i * 7) % 6, refunds: i % 9 === 0 ? 1 : 0,
      name: i === 3 ? 'Zelda Lowman' : `Parent ${i}`, email: i === 3 ? 'zelda.low@q.local' : `p${i}@q.local` };
    SEED.push(e); users.push({ localId: id, email: e.email, displayName: e.name, emailVerified: true });
    await put(t ? `teachers/${id}/usage/${MONTH}` : `families/${id}/usage/${MONTH}`, { usd: e.usd, builds: e.builds, refunds: e.refunds, month: MONTH });
  }
  const bc = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJ}/accounts:batchCreate`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ users }) });
  ok(bc.ok, 'the made-up accounts are in the sign-in emulator (' + bc.status + ')');
  const cap = e => e.kind === 'family' ? 8 : 12, hot = e => e.usd > 0 && e.usd >= cap(e) * 0.8;
  const EXP = { all: SEED.length, hot: SEED.filter(hot).length, teachers: SEED.filter(e => e.kind !== 'family').length, refunds: SEED.filter(e => e.refunds > 0).length };
  const zelda = SEED.find(e => e.name === 'Zelda Lowman');
  const SORTS = { usd: (a, b) => b.usd - a.usd || b.builds - a.builds, builds: (a, b) => b.builds - a.builds || b.usd - a.usd, cap: (a, b) => b.usd / cap(b) - a.usd / cap(a) || b.usd - a.usd };

  await adm.evaluate(() => openAiUsage()); await adm.waitForFunction(() => document.querySelectorAll('#auTop .aufrow').length === 5, null, { timeout: 20000 });
  const card2 = await txt('auFamCard');
  ok(new RegExp(`${SEED.length} השתמשו החודש`).test(card2) && new RegExp(`מהם ${EXP.teachers} מורים`).test(card2), 'the card counts every family and teacher: ' + card2.slice(0, 90));
  ok(EXP.hot > 0 && (await txt('auHot')).includes(`${EXP.hot} מעל 80% מהתקרה`), `"past 80%" now shows: ${EXP.hot}`);
  const exTop = SEED.slice().sort(SORTS.usd).slice(0, 5).map(e => '$' + e.usd.toFixed(2));
  const top5 = await adm.evaluate(() => [...document.querySelectorAll('#auTop .aufu')].map(x => x.innerText.trim()));
  ok(top5.join() === exTop.join(), 'the 5 dearest of all, in order: ' + top5.join(' '));
  await shots(adm, 'ai_usage_main_hot');

  // 5. the whole list: 30 + "עוד", the count, every chip's number
  await adm.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await adm.waitForTimeout(200);
  const yMain = await adm.evaluate(() => window.scrollY);
  await adm.click('#auAll'); await adm.waitForFunction(() => document.querySelectorAll('#aufList .aufrow').length === 30, null, { timeout: 20000 });

  ok((await txt('aufCount')) === `מוצגות 30 מתוך ${SEED.length}` && !!(await adm.$('#aufMoreBtn')), 'the first 30, "עוד" and the count: ' + await txt('aufCount'));
  // the top bar: only "שימוש ב-AI" (the card has "כל המשפחות" + the month), never cut; the search field as the users screen's
  const titleFits = () => adm.evaluate(() => { const t = document.getElementById('topTitle'); return { txt: t.innerText, fits: t.scrollWidth <= t.clientWidth + 1 }; });
  for (const w of [320, 360, 390]) { await adm.setViewportSize({ width: w, height: 760 }); await adm.waitForTimeout(250); const T = await titleFits();
    ok(T.txt === 'שימוש ב-AI' && T.fits, `${w}px: the top bar "${T.txt}", not cut`); }
  ok((await txt('vUsers')).includes('כל המשפחות') && (await txt('vUsers')).includes(MONTH), 'the card keeps "כל המשפחות" and the month');
  const fieldOf = (sel, btn) => adm.evaluate(([sel, btn]) => { const e = document.querySelector(sel), cs = getComputedStyle(e), b = btn && document.querySelector(btn);
    return { r: cs.borderTopLeftRadius, h: Math.round(e.getBoundingClientRect().height), fs: parseFloat(cs.fontSize), pad: cs.paddingTop + ' ' + cs.paddingInlineStart, bw: cs.borderTopWidth,
      bh: b ? Math.round(b.getBoundingClientRect().height) : 0, line: b ? Math.abs(b.getBoundingClientRect().top - e.getBoundingClientRect().top) : 0 }; }, [sel, btn]);
  const FL = await fieldOf('#aufQ', '#aufQ + button');
  const chips = await adm.evaluate(() => Object.fromEntries([...document.querySelectorAll('.auchip')].map(c => [c.dataset.f, +c.querySelector('b').innerText])));
  ok(JSON.stringify(chips) === JSON.stringify(EXP), 'every chip\'s number: ' + JSON.stringify(chips) + ' / ' + JSON.stringify(EXP));
  ok(await adm.evaluate(() => [...document.querySelectorAll('#aufList .aufrow')].every(r => r.offsetHeight < 60) && document.documentElement.scrollWidth <= innerWidth + 1), 'one line a row, no sideways scroll');
  await adm.click('#aufMoreBtn'); await adm.waitForFunction(() => document.querySelectorAll('#aufList .aufrow').length === 60, null, { timeout: 15000 });
  await adm.click('#aufMoreBtn'); await adm.waitForFunction(n => document.querySelectorAll('#aufList .aufrow').length === n, SEED.length, { timeout: 15000 });
  ok(!(await adm.$('#aufMoreBtn')) && (await txt('aufCount')) === `מוצגות ${SEED.length} מתוך ${SEED.length}`, '"עוד" twice → all of them, no more button');
  for (const w of [320, 390]) { await adm.setViewportSize({ width: w, height: 760 }); await adm.waitForTimeout(300);
    ok(await adm.evaluate(() => [...document.querySelectorAll('#aufList .aufrow')].every(r => r.offsetHeight < 60) && document.documentElement.scrollWidth <= innerWidth + 1), `${w}px: one line a row, no sideways scroll`);
    await adm.evaluate(() => window.scrollTo(0, 0)); await adm.screenshot({ path: `${OUT}/ai_usage_all_${w}.png` }); }
  await adm.setViewportSize({ width: 360, height: 760 });

  // the sorts are right over all the families (paged through the server, 50 at a time), not only over a page
  const pageAll = (sort, filter = 'all', q = '') => adm.evaluate(async ([m, sort, filter, q]) => { const out = []; let total = 1;
    while (out.length < total) { const d = await window.__sffAiUsage(m, { list: { sort, filter, q, offset: out.length, limit: 50 } }); total = d.list.total; if (!d.list.rows.length) break; out.push(...d.list.rows); }
    return out; }, [MONTH, sort, filter, q]);
  for (const s of ['usd', 'builds', 'cap']) {
    const got = await pageAll(s), want = SEED.slice().sort(SORTS[s]);
    const key = e => s === 'builds' ? `${e.builds}:${(+e.usd).toFixed(2)}` : s === 'cap' ? (e.usd / cap(e)).toFixed(4) : (+e.usd).toFixed(2);
    ok(got.length === SEED.length && got.map(key).join() === want.map(key).join(), `sorted by ${s} over all ${got.length}, the same as the seed`);
  }
  // each chip filters (the UI) and shows its number of rows
  for (const f of ['hot', 'teachers', 'refunds']) {
    await adm.click(`.auchip[data-f="${f}"]`); await adm.waitForFunction(([f, n]) => document.querySelector(`.auchip[data-f="${f}"].on`) && document.querySelectorAll('#aufList .aufrow').length === Math.min(30, n), [f, EXP[f]], { timeout: 15000 });
    ok((await txt('aufCount')) === `מוצגות ${Math.min(30, EXP[f])} מתוך ${EXP[f]}`, `the chip "${f}" filters: ${await txt('aufCount')}`);
    if (f === 'hot') await shots(adm, 'ai_usage_all_hot');
  }
  const tch = await pageAll('usd', 'teachers'); ok(tch.length === EXP.teachers && tch.every(r => r.kind !== 'family'), 'the teachers chip: only teachers');
  // the sort in the UI: by builds, the first row is the one with the most builds
  await adm.click('.auchip[data-f="all"]'); await adm.waitForTimeout(1200);
  await adm.selectOption('#aufSort', 'builds'); await adm.waitForTimeout(1500);
  const firstB = SEED.slice().sort(SORTS.builds)[0];
  ok((await adm.evaluate(() => document.querySelector('#aufList .aufrow .aufu').innerText.trim())) === '$' + firstB.usd.toFixed(2), 'the sort select (builds) reorders the list');

  // 6. the search, on the server: by name and by email, a family that is not on the first page
  const rank = SEED.slice().sort(SORTS.usd).indexOf(zelda);
  ok(rank >= 30, 'Zelda is past the first page (' + rank + ')');
  await adm.fill('#aufQ', 'lowman'); await adm.press('#aufQ', 'Enter');
  await adm.waitForFunction(() => document.querySelectorAll('#aufList .aufrow').length === 1, null, { timeout: 15000 });
  ok((await txt('aufList')).includes('Zelda Lowman'), 'found by name: ' + await txt('aufList'));
  await adm.fill('#aufQ', 'ZELDA.LOW@'); await adm.press('#aufQ', 'Enter'); await adm.waitForTimeout(1500);
  ok((await txt('aufList')).includes('Zelda Lowman') && (await adm.$$('#aufList .aufrow')).length === 1, 'found by email (any case)');
  await adm.fill('#aufQ', 'no-such-person-xyz'); await adm.press('#aufQ', 'Enter');
  await adm.waitForFunction(() => /אין תוצאות לחיפוש/.test(document.getElementById('aufList').innerText), null, { timeout: 15000 });
  ok(true, '"אין תוצאות לחיפוש"');
  await shots(adm, 'ai_usage_all_none');

  // 7. back (the top bar's): the main screen, the same month, where it was
  await adm.click('#topBack'); await adm.waitForFunction(() => !!document.getElementById('auFamCard'), null, { timeout: 10000 }); await adm.waitForTimeout(300);
  ok(await adm.evaluate(m => AU.month === m && !AUF.on && !document.getElementById('aufList'), MONTH), 'the top bar\'s back → the main screen, the same month');
  ok(Math.abs((await adm.evaluate(() => window.scrollY)) - yMain) < 40, 'back where it was on the main screen');
  // the main card's search opens the list with it
  await adm.fill('#auQ', 'Lowman'); await adm.press('#auQ', 'Enter');
  await adm.waitForFunction(() => document.querySelectorAll('#aufList .aufrow').length === 1, null, { timeout: 15000 });
  ok((await txt('aufList')).includes('Zelda Lowman') && (await adm.inputValue('#aufQ')) === 'Lowman', 'the main card\'s search opens the list, searched');
  // a row opens the details sheet; the phone's back closes it, then goes back to the main screen
  await adm.click('#aufList .aufrow >> nth=0'); await adm.waitForFunction(() => { const d = document.getElementById('auDlg'); return !!d && !d.classList.contains('hidden'); }, null, { timeout: 10000 });
  const zd = await txt('auDlg');
  ok(zd.includes('Zelda Lowman') && zd.includes('zelda.low@q.local') && zd.includes('$' + zelda.usd.toFixed(2)), 'a row opens the existing details sheet: ' + zd.slice(0, 120));
  for (const w of [320, 390]) { await adm.setViewportSize({ width: w, height: 760 }); await adm.waitForTimeout(300); await adm.screenshot({ path: `${OUT}/ai_usage_sheet_${w}.png` }); }
  await adm.setViewportSize({ width: 360, height: 760 });
  await adm.goBack(); await adm.waitForTimeout(500);
  ok(await adm.evaluate(() => document.getElementById('auDlg').classList.contains('hidden') && AUF.on), "the phone's back closes the sheet, the list stays");
  await adm.goBack(); await adm.waitForTimeout(600);
  ok(await adm.evaluate(m => !AUF.on && !!document.getElementById('auFamCard') && AU.month === m && !document.getElementById('vUsers').classList.contains('hidden'), MONTH), "the phone's back again → the main screen, the same month");
  // the hot line opens the list filtered
  await adm.click('#auHot'); await adm.waitForFunction(() => !!document.querySelector('.auchip[data-f="hot"].on') && document.querySelectorAll('#aufList .aufrow').length > 0, null, { timeout: 15000 });
  ok((await adm.$$('#aufList .aufrow')).length === EXP.hot, '"past 80%" opens the list filtered to them');
  await adm.goBack(); await adm.waitForTimeout(600);

  // 8. privacy: no uid / family id in any answer; the search text is never in the server log
  const raw = RAW.join('\n');
  ok(RAW.length >= 8 && !raw.includes(uid) && !raw.includes('tch0000001') && !/fakefam|faketch/.test(raw) && !/"uid"|"owner"|"famId"|"key"/.test(raw), `no uid / family id in any of the ${RAW.length} answers`);
  const sl = await fetch(`${FS}:runQuery`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'serverLog' }], where: { fieldFilter: { field: { fieldPath: 'fn' }, op: 'EQUAL', value: { stringValue: 'adminAiUsage' } } } } }) }).then(r => r.json());
  const logs = sl.filter(x => x.document), lt = JSON.stringify(logs).toLowerCase();
  ok(logs.length >= 10 && /a search/.test(lt), 'every look is in the server log, a page and a search too (' + logs.length + ')');
  ok(!/lowman|zelda|no-such-person/.test(lt), 'the search text itself is not in the server log');

  // 9. an older month: only the sums, no error
  await adm.selectOption('#auMonth', PREV); await adm.waitForFunction(m => typeof AU !== 'undefined' && AU && AU.month === m, PREV, { timeout: 15000 });
  ok((await txt('auMonthTot')).includes('$1.00') && !(await adm.$('#auToday')), 'the previous month: its total, no "today"');
  ok(/1 השתמשו בחודש/.test(await txt('auFamCard')) && (await txt('auTop')).includes('$0.90'), 'the previous month\'s card: its one family: ' + (await txt('auFamCard')).slice(0, 80));
  await adm.click('#auAll'); await adm.waitForFunction(() => document.querySelectorAll('#aufList .aufrow').length === 1, null, { timeout: 15000 });
  await adm.click('.auchip[data-f="refunds"]'); await adm.waitForTimeout(1200);
  ok((await adm.$$('#aufList .aufrow')).length === 1, 'the refunds chip works by what usage kept');
  await adm.click('#aufList .aufrow >> nth=0'); await adm.waitForFunction(() => { const d = document.getElementById('auDlg'); return !!d && !d.classList.contains('hidden'); }, null, { timeout: 10000 });
  const od = await txt('auDlg');
  ok(od.includes('$0.90') && !/הבניות/.test(od), 'its sheet: the sums only, no builds');
  await adm.goBack(); await adm.waitForTimeout(400); await adm.goBack(); await adm.waitForTimeout(400);

  // the search fields look like the users screen's (the same class and rule): radius, height, padding, 16px; as high as 🔍, on one line
  await adm.evaluate(() => openAiUsage()); await adm.waitForFunction(() => !!document.getElementById('auQ'), null, { timeout: 15000 }); await adm.waitForTimeout(400);
  const FM = await fieldOf('#auQ', '#auQ + button');
  await adm.evaluate(() => openUsers()); await adm.waitForFunction(() => !!document.getElementById('uQ'), null, { timeout: 20000 });
  const FU = await fieldOf('#uQ');
  const same = (a, b) => a.r === b.r && a.h === b.h && a.pad === b.pad && a.bw === b.bw;
  ok(same(FL, FU) && same(FM, FU) && parseFloat(FU.r) >= 8, `the search fields as the users screen's (${JSON.stringify(FU)} / list ${JSON.stringify(FL)} / main ${JSON.stringify(FM)})`);
  ok([FL, FM, FU].every(f => f.fs >= 16), 'the search fields are 16px+');
  ok([FL, FM].every(f => Math.abs(f.bh - f.h) <= 1 && f.line <= 1), `as high as 🔍 beside them, on one line (${FL.h}/${FL.bh}, ${FM.h}/${FM.bh})`);
  // 10. English: the main screen, the list and the sheet
  const en = await open('talia', 'differentway.app@gmail.com', 'Talia', 'en');
  await en.evaluate(() => { window.__i18nMissing && window.__i18nMissing.clear(); openAiUsage(); });
  await en.waitForFunction(() => document.querySelectorAll('#auTop .aufrow').length === 5, null, { timeout: 20000 }); await en.waitForTimeout(600);
  const enMain = await en.evaluate(() => document.getElementById('vUsers').innerText);
  ok(!heOf(enMain).length && /Families/.test(enMain) && /used AI this month/.test(enMain) && /All families/.test(enMain), 'English main screen: no Hebrew' + (heOf(enMain).length ? ': ' + heOf(enMain).slice(0, 4).join(' | ') : ''));
  await en.evaluate(() => auFamsOpen({ filter: 'hot' })); await en.waitForFunction(() => document.querySelectorAll('#aufList .aufrow').length > 0, null, { timeout: 15000 }); await en.waitForTimeout(600);
  await en.click('#aufList .aufrow >> nth=0'); await en.waitForFunction(() => { const d = document.getElementById('auDlg'); return !!d && !d.classList.contains('hidden'); }, null, { timeout: 10000 }); await en.waitForTimeout(500);
  const enList = await en.evaluate(() => document.getElementById('vUsers').innerText + '\n' + document.getElementById('auDlg').innerText + '\n' + document.getElementById('topTitle').innerText);
  for (const w of [320, 360, 390]) { await en.setViewportSize({ width: w, height: 760 }); await en.waitForTimeout(250);
    const T = await en.evaluate(() => { const t = document.getElementById('topTitle'); return { txt: t.innerText, fits: t.scrollWidth <= t.clientWidth + 1 }; });
    ok(T.txt === 'AI usage' && T.fits, `English ${w}px: the top bar "${T.txt}", not cut`); }
  await en.setViewportSize({ width: 360, height: 760 });
  ok(!heOf(enList).length && /Showing \d+ of \d+/.test(enList) && /Over 80%/.test(enList) && /All families/.test(enList), 'English list + sheet: no Hebrew' + (heOf(enList).length ? ': ' + heOf(enList).slice(0, 4).join(' | ') : ''));
  await en.screenshot({ path: OUT + '/ai_usage_en.png' });
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
