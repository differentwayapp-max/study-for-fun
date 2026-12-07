// Admin "AI usage" screen (emulators incl. functions): ☰ → שימוש ב-AI (adminAiUsage). A regular parent is refused; the admin sees
// the month's numbers exactly as seeded (today vs the daily cap, the month, per family / teacher, per step, the app's own cost,
// what no family holds), he/en, a month picker, a family's sheet that the phone's back closes – and no uid / family id on the phone.
const { chromium } = require('playwright');
const OUT = process.env.OUT || require('os').tmpdir();   /* screenshots never land in the repo */
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const FS = 'http://127.0.0.1:8080/v1/projects/study-for-fun-7b03c/databases/(default)/documents';
const enc = x => typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x }
  : typeof x === 'number' ? (Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x })
  : { mapValue: { fields: Object.fromEntries(Object.entries(x).map(([k, v]) => [k, enc(v)])) } };
const put = (path, o) => fetch(`${FS}/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
  body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)])) }) }).then(r => { if (!r.ok) throw new Error('seed ' + path + ' ' + r.status); });
const il = (o) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', ...o }).format(new Date());
const MONTH = il({}).slice(0, 7), TODAY = il({ day: '2-digit' });
const PREV = (([y, m]) => m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`)(MONTH.split('-').map(Number));
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const open = async (sub, email, name, lang = 'he') => { const p = await (await b.newContext({ viewport: { width: 360, height: 760 }, deviceScaleFactor: 2 })).newPage();
    await p.addInitScript(([g, l]) => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; window.SFF_TEST_GOOGLE = g; localStorage.setItem('sff_lang', l); }, [{ sub, email, email_verified: true, name }, lang]);
    await p.goto(process.env.BASE || 'http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(2500); if (await p.$('#fbGo')) await p.click('#fbGo');
    await p.waitForFunction(() => window.SFF_ROLE, null, { timeout: 20000 }); await p.waitForTimeout(1500); return p; };

  // 1. a regular parent is refused
  const fam = await open('dana', 'dana@t.local', 'Dana Cohen');
  const uid = await fam.evaluate(() => window.SFF_UID);
  const denied = await fam.evaluate(async () => { try { await window.__sffAiUsage(); return 'allowed'; } catch (e) { return String(e.code || e.message); } });
  ok(/permission/.test(denied), 'a regular parent is refused (' + denied + ')');
  ok(await fam.evaluate(() => { const e = document.getElementById('dAiUse'); return !e || !e.offsetParent; }), 'a regular parent has no "שימוש ב-AI" in ☰');

  // 2. the month as the server records it (settle / openBuild / closeBuild / the bank)
  const now = Date.now();
  await put(`meta/ai_spend_${MONTH}`, { usd: 5.5, calls: 40, fallbacks: 1,
    steps: { gen: { usd: 3, calls: 10 }, review: { usd: 1.5, calls: 20 }, scan: { usd: 0.75, calls: 8 }, bank: { usd: 0.25, calls: 2 } },
    app: { usd: 0.25, calls: 2, steps: { bank: { usd: 0.25, calls: 2 } } } });
  await put(`meta/ai_day_${TODAY}`, { usd: 85.5, calls: 30, alert80: now });
  await put(`meta/ai_spend_${PREV}`, { usd: 1, calls: 5, steps: { gen: { usd: 1, calls: 5 } } });
  await put(`families/${uid}/usage/${MONTH}`, { usd: 4.2, builds: 2, refunds: 1, light: 3, month: MONTH });
  await put(`families/${uid}/builds/b1`, { at: now - 36e5, month: MONTH, status: 'done', kind: 'free', usd: 3.1, calls: 20, subject: 'math', steps: { gen: { usd: 2, calls: 6 }, review: { usd: 1.1, calls: 14 } } });
  await put(`families/${uid}/builds/b2`, { at: now - 72e5, month: MONTH, status: 'failed', kind: 'free', usd: 0.4, calls: 2, refunded: true, subject: 'math', steps: { scan: { usd: 0.4, calls: 2 } } });
  await put(`teachers/tch0000001/usage/${MONTH}-private`, { usd: 0.5, builds: 1, month: MONTH });

  const adm = await open('talia', 'differentway.app@gmail.com', 'Talia');
  await adm.click('#menuBtn'); await adm.waitForTimeout(400); await adm.click('#dAiUse');
  await adm.waitForFunction(() => document.querySelectorAll('.aufam').length >= 2, null, { timeout: 20000 });
  const txt = id => adm.evaluate(id => (document.getElementById(id) || {}).innerText?.replace(/\s+/g, ' ') || '', id);
  const today = await txt('auToday'), mon = await txt('auMonthTot');
  ok(today.includes('$85.50') && today.includes('$100.00') && today.includes('$80.00') && /ההתראה נשלחה היום/.test(today), 'today vs the daily cap, the 80% line, the alert: ' + today);
  ok(await adm.evaluate(() => document.querySelector('#auToday .aubar').classList.contains('hot')), 'today\'s bar is marked past the 80% line');
  ok(mon.includes('$5.50'), 'the month total: ' + mon);
  ok((await txt('uStats')).includes('40'), 'the month\'s calls');
  const fams = await adm.evaluate(() => [...document.querySelectorAll('.aufam')].map(c => c.innerText.replace(/\s+/g, ' ')));
  ok(fams[0].includes('dana@t.local') && fams[0].includes('Dana Cohen') && fams[0].includes('$4.20') && fams[0].includes('$8.00'), 'the family first, by its owner (name + email), $ of the $8 cap: ' + fams[0]);
  ok(/בניות החודש 2/.test(fams[0]) && /החזרים 1\/2/.test(fams[0]) && /עריכות קטנות 3/.test(fams[0]) && /הסתיימו 1\/2/.test(fams[0]), 'builds, refunds, small edits, finished builds: ' + fams[0]);
  ok(fams[1].includes('$0.50') && /מורה פרטי/.test(fams[1]) && fams[1].includes('$12.00'), 'a teacher\'s private world apart, against the teacher\'s cap: ' + fams[1]);
  const steps = await adm.evaluate(() => Object.fromEntries([...document.querySelectorAll('#auSteps tr')].map(r => [r.dataset.step, r.innerText.replace(/\s+/g, ' ')])));
  ok(steps.gen && steps.gen.includes('$3.00') && /10 קריאות/.test(steps.gen) && steps.gen.includes('$0.30'), 'per step: gen $3.00, 10 calls, $0.30 a call: ' + steps.gen);
  ok(steps.review && steps.review.includes('$1.50') && /20 קריאות/.test(steps.review), 'per step: review');
  ok(steps.bank && /מזה של האפליקציה/.test(steps.bank) && steps.bank.includes('$0.25'), 'the bank step shows the app\'s share: ' + steps.bank);
  ok(Object.keys(steps)[0] === 'gen', 'the dearest step first');
  const app = await txt('auApp');
  ok(app.includes('$0.25') && /2 קריאות/.test(app), 'the app\'s own cost apart: ' + app);
  ok(app.includes('$0.55'), 'what no family / teacher / the app holds (5.50 − 4.20 − 0.50 − 0.25): ' + app);
  ok((await txt('auDays')).includes('$85.50'), 'the days list');
  const priv = await adm.evaluate(() => JSON.stringify(AU));
  ok(!priv.includes(uid) && !priv.includes('tch0000001') && !/"uid"|"owner"|"famId"/.test(priv), 'no uid / family id reaches the phone');
  ok(await adm.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no sideways scroll at 360 px');
  ok(await adm.evaluate(() => parseFloat(getComputedStyle(document.getElementById('auMonth')).fontSize) >= 16), 'the month picker is 16px+ (no iOS zoom)');
  await adm.screenshot({ path: OUT + '/ai_usage.png', fullPage: true });

  // 3. a family's sheet; the phone's back closes it
  await adm.click('.aufam >> nth=0'); await adm.waitForTimeout(400);
  const det = await txt('auDlg');
  ok(det.includes('$3.10') && det.includes('$0.40') && /הוחזרה/.test(det) && /נכשלה/.test(det) && /הסתיימה/.test(det) && det.includes('$3.50'), 'the sheet: each build, its status / refund / cost, the builds\' total: ' + det.slice(0, 220));
  ok(/כתיבת שאלות/.test(det) && det.includes('$2.00'), 'the sheet: the family\'s builds per step');
  await adm.screenshot({ path: OUT + '/ai_usage_sheet.png' });
  await adm.goBack(); await adm.waitForTimeout(500);
  ok(await adm.evaluate(() => document.getElementById('auDlg').classList.contains('hidden') && !document.getElementById('vUsers').classList.contains('hidden')), "the phone's back closes the sheet, the screen stays");

  // 4. the month picker: the previous month (only its totals – no today)
  const months = await adm.evaluate(() => [...document.querySelectorAll('#auMonth option')].map(o => o.value));
  ok(months[0] === MONTH && months.includes(PREV), 'the months that exist, newest first: ' + months.join(','));
  await adm.selectOption('#auMonth', PREV); await adm.waitForFunction(m => typeof AU !== 'undefined' && AU && AU.month === m, PREV, { timeout: 15000 });
  ok((await txt('auMonthTot')).includes('$1.00') && !(await adm.$('#auToday')), 'the previous month: its total, no "today"');

  // 5. the admin's look is logged in the server log (no paths)
  const sl = await fetch(`${FS}:runQuery`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'serverLog' }], where: { fieldFilter: { field: { fieldPath: 'fn' }, op: 'EQUAL', value: { stringValue: 'adminAiUsage' } } } } }) }).then(r => r.json());
  ok(sl.filter(x => x.document).length >= 2, 'every look is in the server log (' + sl.filter(x => x.document).length + ')');

  // 6. English
  const en = await open('talia', 'differentway.app@gmail.com', 'Talia', 'en');
  await en.evaluate(() => { window.__i18nMissing && window.__i18nMissing.clear(); openAiUsage(); });
  await en.waitForFunction(() => document.querySelectorAll('.aufam').length >= 2, null, { timeout: 20000 }); await en.waitForTimeout(600);
  await en.evaluate(() => auOpen(0)); await en.waitForTimeout(600);
  const enTxt = await en.evaluate(() => document.getElementById('vUsers').innerText + ' ' + document.getElementById('auDlg').innerText);
  const he = enTxt.match(/[֐-׿][^\n]*/g) || [];
  ok(!he.length, 'English: no Hebrew left on the screen or the sheet' + (he.length ? ': ' + he.slice(0, 5).join(' | ') : ''));
  ok(/AI usage/.test(await en.evaluate(() => document.querySelector('#vUsers h2').innerText)) && /By family/.test(enTxt) && /By step/.test(enTxt) && /Writing questions/.test(enTxt), 'English: the titles and the steps');
  await en.screenshot({ path: OUT + '/ai_usage_en.png' });
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
