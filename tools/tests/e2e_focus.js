// תרגול ממוקד – focused practice, on the emulators (functions, firestore, auth):
// 1. a new parent sees the intro (focused practice on "רואים מה יושב – ומחזקים בלחיצה", screen 3 of 4), not "חדש!";
// 2. a parent who already knows the app: "חדש! תרגול ממוקד" once, with the kid's real mistakes – then never again;
// 3. the kid's card at home (an adult's): a set that ended with mistakes → "התרגול הסתיים!" with the right words; the one button
//    makes a focused set at once (no build used), the card goes and the focused set is first; "תוקנו ✓" after a right answer;
// 4. an open set with mistakes → "N מילים לחזק" (not at its start – local_focus_moment.js has every case); "אחר כך" stays after a reload, and comes back with a new mistake;
// 5. the test passed → "המבחן עבר!"; no mistakes → "🌟 הכול יושב!";
// 6. nothing of this on a kid's phone or in a teacher's group; "סט חיזוק" nowhere (Hebrew / English).
// Screenshots (OUT): the opening screen, the focus screen, "חדש!", the card's two states – Hebrew + English, 360.
const { chromium } = require('playwright');
const { kidOpen } = require('./_pair.js');
const APP = 'http://localhost:8765/', OUT = process.env.OUT || require('os').tmpdir();
const FS = 'http://127.0.0.1:8080', PROJ = 'study-for-fun-7b03c', DOCS = `${FS}/v1/projects/${PROJ}/databases/(default)/documents`;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const val = v => v == null ? null : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'stringValue' in v ? v.stringValue : 'booleanValue' in v ? v.booleanValue : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(val) : null;
const get = async path => { const r = await fetch(`${DOCS}/${path}`, { headers: { Authorization: 'Bearer owner' } }); if (!r.ok) return null; const d = await r.json(); return Object.fromEntries(Object.entries(d.fields || {}).map(([k, x]) => [k, val(x)])); };
const EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' };
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const errs = [];
  const ctx = async (o = {}) => { const c = await b.newContext({ viewport: { width: o.w || 360, height: o.h || 740 } });
    await c.addInitScript(([E, g, l, onb]) => { window.SFF_REST_EMU = E; if (g) window.SFF_TEST_GOOGLE = g; if (onb) window.SFF_TEST_ONB = 1; localStorage.setItem('sff_lang', l); }, [EMU, o.google || null, o.lang || 'he', o.onb !== false]); return c; };
  const PAR = { sub: 'focusP', email: 'focusp@t.local', email_verified: true, name: 'שירה' };
  const logs = [];
  const parent = async (c, o = {}) => { for (const old of c.pages()) await old.close(); /* a reload: one tab at a time (two tabs share one Firestore cache) */ const p = await c.newPage(); p.on('console', m => logs.push(m.type() + ': ' + m.text().slice(0, 160))); p.on('dialog', d => { logs.push('DIALOG ' + d.message().slice(0, 100)); d.dismiss().catch(() => {}); }); p.on('pageerror', e => errs.push('parent: ' + e.message)); await p.goto(APP, { waitUntil: 'load' }); await p.waitForTimeout(2000);
    if (await p.$('#fbGo')) await p.click('#fbGo'); await p.waitForFunction(() => window.SFF_ROLE, null, { timeout: 25000 }).catch(async e => { console.log('    STUCK url', p.url(), 'logs', JSON.stringify(logs.slice(-12))); const h = await p.content().catch(x => 'content: ' + x.message); console.log('    STUCK html', h.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, '').replace(/\s+/g, ' ').slice(-900)); throw e; }); await p.waitForTimeout(o.wait || 2500); return p; };
  // a game as the app records it: the questions of a chapter, some answered wrong (the option after the right one)
  const play = (p, setId, kid, ch, wrongN, ago = 0) => p.evaluate(([setId, kid, ch, wrongN, ago]) => { const s = getSet(setId), qs = getChapters(s)[ch].qs, bad = qs.slice(0, wrongN);
    history.unshift({ at: Date.now() - ago, kidId: kid, kid: '', subject: s.subject, grade: s.grade, setId: s.id, retry: false, topic: '', ch, right: qs.length - bad.length, n: qs.length, score: 10, mode: 'choice',
      qr: qs.map(q => s.questions.indexOf(q) + '.' + (bad.includes(q) ? '0.' + (q.answer + 1) % q.options.length : '1')), qk: qs.map(q => tkey(q.question) + (bad.includes(q) ? ':' + tkey(q.options[(q.answer + 1) % q.options.length]) : '')),
      topics: { [qs[0].topic]: { r: qs.length - bad.length, n: qs.length } } }); saveHistoryLocal(); pushProgress(kid); return bad.map(q => String(q.options[q.answer]).trim()); }, [setId, kid, ch, wrongN, ago]);
  const card = p => p.evaluate(() => { const c = document.querySelector('#focusCard .fcard'); return c ? { cls: c.className, text: c.innerText.replace(/\s+/g, ' '), words: [...c.querySelectorAll('.fwords span')].map(x => x.textContent) } : null; });

  console.log('1. a new parent: the intro, with "תרגול ממוקד" – not "חדש!"');
  const c1 = await ctx({ google: PAR }); let p = await parent(c1);
  const keys = await p.evaluate(() => IN.list.join());
  ok(keys === 'main,material,track,start', 'the parent\'s intro: ' + keys);
  await p.evaluate(() => introEnd()); await p.waitForTimeout(4500);
  ok(!(await p.$('#focusNew')), 'a new parent does not get "חדש!" (the intro showed it)');

  console.log('2. a kid with practice sets and games');
  const ids = await p.evaluate(async () => { kids.push({ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A' }); saveKids();
    const all = await loadShare('en4'), T = [...new Set(all.qs.map(q => q.topic))];
    const A = applyImport(pickTopics(all, T.slice(0, 2)), kidById('k1')).set; A.subject = 'אנגלית א'; A.src = 'x1';
    const B = applyImport(pickTopics(await loadShare('en4'), T.slice(2, 4)), kidById('k1')).set; B.subject = 'אנגלית ב'; B.src = 'x2'; B.id = 's' + (Date.now() + 7);
    store.save(); return { A: A.id, B: B.id, chA: getChapters(A).length, chB: getChapters(B).length }; });
  // A: every chapter passed, with mistakes → done; B: one chapter, with mistakes → open
  const wrongA = []; for (let ch = 0; ch < ids.chA; ch++) wrongA.push(...await play(p, ids.A, 'k1', ch, ch < 2 ? 2 : 0, 3600e3 - ch * 1000));
  const wrongB = await play(p, ids.B, 'k1', 0, 3, 7200e3);
  await p.waitForTimeout(2500);
  ok(await p.evaluate(id => setDone(getSet(id)) === 'done', ids.A) && await p.evaluate(id => !setDone(getSet(id)), ids.B), `A finished (${ids.chA} chapters, ${wrongA.length} mistakes), B open (3 mistakes)`);

  console.log('3. "חדש!" – a parent who already knows the app');
  // closing the intro (§1) already counts as seen – this parent went through the intro before focused practice was there:
  // no news.focus in users/{uid}, nothing kept on the phone
  ok(!!(await get(`users/${await p.evaluate(() => window.SFF_UID)}`) || {}).news?.focus, 'the parent\'s intro closed: "חדש!" counted as seen (users/{uid}.news.focus)');
  await p.evaluate(() => { localStorage.removeItem('sff_news_focus'); localStorage.removeItem('sff_news_league'); window.SFF_NEWS = {}; });
  await fetch(`${DOCS}/users/${await p.evaluate(() => window.SFF_UID)}?updateMask.fieldPaths=news`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: {} }) });
  p = await parent(c1, { wait: 6500 });
  const nw = await p.evaluate(() => { const e = document.getElementById('focusNew'); return e ? e.innerText.replace(/\s+/g, ' ') : null; });
  ok(nw && /חדש!/.test(nw) && /תרגול ממוקד/.test(nw) && /נועה/.test(nw) && [...wrongA, ...wrongB].filter(w => nw.includes(w)).length >= 2, '"חדש!" with נועה\'s real mistakes: ' + (nw || '').slice(0, 110));
  await p.screenshot({ path: `${OUT}/f_new_he.png` });
  await p.click('#focusNew .linkbtn'); await p.waitForTimeout(1500);
  const u = await get(`users/${await p.evaluate(() => window.SFF_UID)}`);
  ok(u && u.news && u.news.focus > 0 && u.intro > 0, '"הבנתי": kept in users/{uid}.news.focus (the intro field stays)');
  // then "חדש!" of the family league (never on top of the other one); "הבנתי" → users/{uid}.news.league
  const lgn = await p.waitForFunction(() => { const e = document.getElementById('leagueNew'); return e && e.innerText.replace(/\s+/g, ' '); }, null, { timeout: 15000 }).then(h => h.jsonValue()).catch(() => '');
  ok(/חדש!/.test(lgn) && /השבוע שלי|הליגה המשפחתית/.test(lgn) && /מכבים/.test(lgn) && !(await p.$('#focusNew')), '"חדש!" of the league, after the other one: ' + String(lgn).slice(0, 110) + (lgn ? '' : ' ' + JSON.stringify(await p.evaluate(() => ({ onb: window.SFF_ONB_DONE, news: window.SFF_NEWS, ls: localStorage.getItem('sff_news_league'), LN: LEAGUE_NEW, lk: leagueKids().map(k => k.id), on: LG.on, role: window.SFF_ROLE, fnew: [...document.querySelectorAll('.fnew')].map(e => e.id) })))));
  if (!lgn) await p.evaluate(() => { LEAGUE_NEW = true; });
  await p.screenshot({ path: `${OUT}/f_league_new_he.png` });
  await p.click('#leagueNew .linkbtn'); await p.waitForTimeout(1500);
  ok(((await get(`users/${await p.evaluate(() => window.SFF_UID)}`)) || {}).news?.league > 0, '"הבנתי": kept in users/{uid}.news.league');
  p = await parent(c1, { wait: 6500 }); ok(!(await p.$('#focusNew')) && !(await p.$('#leagueNew')), '…and neither again after a reload');

  console.log("4. the kid's card at home (the parent's)");
  await p.evaluate(() => { activeKid = 'k1'; go('kid'); }); await p.waitForTimeout(800);
  let C = await card(p);
  ok(C && /f1/.test(C.cls) && /התרגול הסתיים!/.test(C.text) && /סיים\/ה את אנגלית א/.test(C.text) && /% הצלחה/.test(C.text), 'a set that ended: "התרגול הסתיים!" – ' + (C && C.text.slice(0, 90)));
  ok(C && C.words.length > 0 && C.words.every(w => wrongA.includes(w)), 'its words are the kid\'s real mistakes: ' + (C && C.words.join(', ')));
  ok(C && /תרגול ממוקד ·/.test(C.text) && /מהטעויות · מיידי, בחינם/.test(C.text) && /לראות את ההתקדמות/.test(C.text) && /אחר כך/.test(C.text), 'one button "🎯 תרגול ממוקד · N", the line, "לראות את ההתקדמות", "אחר כך"');
  const small = await p.evaluate(() => [...document.querySelectorAll('#focusCard button')].filter(x => x.getBoundingClientRect().height < 44).map(x => x.textContent.trim()));
  ok(!small.length, 'every button ≥ 44 px ' + small.join(' | '));
  await p.screenshot({ path: `${OUT}/f_card1_he.png`, fullPage: true });
  const before = await p.evaluate(async () => (await getQuota()).used);
  // the button opens the sheet first (7.12) – nothing is made at the tap
  await p.click('#focusCard .focusbtn'); await p.waitForTimeout(600);
  const sh = await p.evaluate(id => { const d = document.getElementById('focusSheet'), F = focusOf(getSet(id)); return d ? { text: d.innerText.replace(/\s+/g, ' '), chips: [...d.querySelectorAll('.fslist .wchip')].map(x => x.textContent.trim()),
    nums: d.querySelector('#fsNums').textContent.trim(), n: focusN(getSet(id), F), qn: F.qs.length, links: d.querySelectorAll('a').length, made: sets.some(s => s.reinf === id) } : null; }, ids.A);
  ok(sh && !sh.made && /תרגול ממוקד לנועה/.test(sh.text) && /תרגול קצר רק ממה שנועה טעה\/תה בו/.test(sh.text) && sh.chips.length === sh.n && sh.chips.every(w => wrongA.includes(w)), 'the sheet: for נועה, one sentence, the words themselves – not made yet: ' + (sh && sh.text.slice(0, 80)));
  ok(sh && sh.nums.startsWith(`${sh.n} מילים · ${sh.qn} שאלות · כ-`) && /בחינם, לא מוריד בנייה מהמכסה/.test(sh.text) && /התרגול המלא נשאר/.test(sh.text) && /התרגול יחכה לנועה ראשון, בפתיחת האפליקציה/.test(sh.text) && !sh.links && !/וואטסאפ|WhatsApp/.test(sh.text), 'the numbers, free, the full practice stays, where it waits – no link, no WhatsApp: ' + (sh && sh.nums));
  await p.screenshot({ path: `${OUT}/f_sheet_he.png` });
  await p.goBack(); await p.waitForTimeout(500);
  ok(await p.evaluate(id => !document.getElementById('focusSheet') && !sets.some(s => s.reinf === id) && !document.getElementById('vKid').classList.contains('hidden'), ids.A), "the phone's back closes the sheet – nothing made, still on the kid's screen");
  await p.click('#focusCard .focusbtn'); await p.waitForTimeout(500); await p.click('#fsNo'); await p.waitForTimeout(400);
  ok(await p.evaluate(id => !document.getElementById('focusSheet') && !sets.some(s => s.reinf === id), ids.A), '"ביטול": closed, nothing made');
  await p.click('#focusCard .focusbtn'); await p.waitForTimeout(500); await p.click('#fsGo'); await p.waitForTimeout(400);
  const flash = await p.evaluate(() => ({ flash: [...document.querySelectorAll('#kidCar .kfoc.wait.kfnew')].length, toast: document.querySelectorAll('.toast').length })); await p.waitForTimeout(1100);
  const after = await p.evaluate(async () => (await getQuota()).used);
  const made = await p.evaluate(id => { const r = sets.find(s => s.reinf === id); return r ? { id: r.id, n: r.questions.length } : null; }, ids.A);
  ok(made && made.n === sh.qn && before === after, `"ליצור": a focused set (${made && made.n} questions) – the monthly builds unchanged (${before} → ${after})`);
  const row = await p.evaluate(() => ({ kids: !document.getElementById('vKids').classList.contains('hidden'), row: [...document.querySelectorAll('#kidCar .kfoc')].map(x => x.textContent.trim()), toast: [...document.querySelectorAll('.toast')].map(x => x.textContent.trim()) }));
  ok(row.kids && row.row.some(t => /מחכה לנועה/.test(t)), 'after it: the "ילדים" screen, the kid\'s card says "🎯 מחכה לנועה": ' + row.row.join(' | ') + ' · toast: ' + row.toast.join(' | '));
  ok(flash.flash === 1 && !flash.toast && !row.toast.length, 'the row itself is the confirmation: it flashes once, no toast covers it ' + JSON.stringify(flash));
  await p.evaluate(() => { activeKid = 'k1'; go('kid'); }); await p.waitForTimeout(800);
  made.first = await p.evaluate(() => document.querySelector('#subCar .hero h2')?.textContent || '');
  C = await card(p);
  ok(made && /🎯/.test(made.first) && !(C && /f1/.test(C.cls)), 'the "done" card is gone, and the focused set is first: ' + (made && made.first));
  // the kid answers one of them right in the focused set → "תוקנו: … ✓"
  // (one right, the rest still wrong – the focused set stays open)
  const fixedW = await p.evaluate(rid => { const s = getSet(rid), qs = s.questions, q = qs[0], w = x => (x.answer + 1) % x.options.length;
    history.unshift({ at: Date.now(), kidId: 'k1', kid: '', subject: s.subject, grade: s.grade, setId: s.id, retry: false, topic: '', ch: 0, right: 1, n: qs.length, score: 10, mode: 'choice',
      qr: qs.map((x, i) => i + (i ? '.0.' + w(x) : '.1')), qk: qs.map((x, i) => tkey(x.question) + (i ? ':' + tkey(x.options[w(x)]) : '')), topics: { [q.topic]: { r: 1, n: qs.length } } });
    saveHistoryLocal(); pushProgress('k1'); renderKidSets(); return String(q.options[q.answer]).trim(); }, made.id);
  await p.waitForTimeout(500);
  const fx = await p.evaluate(() => (document.querySelector('#subCar .hero.focusc .ffixed') || {}).textContent || '');
  ok(new RegExp('תוקנו:.*' + fixedW.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '.*✓').test(fx), 'the focused set shows "' + fx + '"');
  await p.evaluate(() => go('kids')); await p.waitForTimeout(500);
  const rowF = await p.evaluate(rid => ({ row: [...document.querySelectorAll('#kidCar .kfoc')].map(x => x.textContent.trim()), D: focusDone(getSet(rid)) }), made.id);
  ok(rowF.row.some(t => t.includes(`תוקנו ${rowF.D.fixed} מתוך ${rowF.D.total} ✓`)) && rowF.D.fixed === 1, 'played: the kid\'s card says "' + rowF.row.join(' | ') + '"');
  await p.evaluate(() => { activeKid = 'k1'; go('kid'); }); await p.waitForTimeout(500);

  console.log('5. an open set with mistakes: "N מילים לחזק" – not at its start (one station), from the second station');
  C = await card(p); ok(!C, 'one station played (3 mistakes): no card yet – the start of a set');
  wrongB.push(...await play(p, ids.B, 'k1', 1 < ids.chB ? 1 : 0, 2, 7000e3)); await p.evaluate(() => renderKidSets()); await p.waitForTimeout(300);   // the second station
  C = await card(p);
  const nB = await p.evaluate(id => focusOf(getSet(id)).items.length, ids.B);   // words, not questions: two questions may share an answer
  ok(C && /f2/.test(C.cls) && new RegExp(nB + ' (מילים|שאלות|מילה|שאלה) לחזק').test(C.text) && /אנגלית ב/.test(C.text) && C.words.every(w => wrongB.includes(w)) && /מהטעויות · מיידי, בחינם/.test(C.text), 'state 2: ' + (C && C.text.slice(0, 90)));
  await p.screenshot({ path: `${OUT}/f_card2_he.png`, fullPage: true });
  await p.evaluate(() => go('kids')); await p.waitForTimeout(500);
  const rowB = await p.evaluate(() => [...document.querySelectorAll('#kidCar .kfoc')].map(x => x.textContent.trim()));
  ok(rowB.some(t => t.includes(`${nB} מילים לחזק`)), `a new need on the kid's card: "${rowB.join(' | ')}" (the same ${nB} as the card)`);
  await p.click('#kidCar .kfoc[data-st="open"]'); await p.waitForTimeout(500);
  ok(await p.evaluate(n => !!document.getElementById('focusSheet') && document.getElementById('fsNums').textContent.startsWith(n + ' מילים'), nB), 'its tap opens the sheet with the same number');
  await p.click('#fsNo'); await p.waitForTimeout(300); await p.evaluate(() => { activeKid = 'k1'; go('kid'); }); await p.waitForTimeout(500);
  await p.click('#focusCard .fcard .linkbtn:last-of-type'); await p.waitForTimeout(1800);
  p = await parent(c1, { wait: 3000 }); await p.evaluate(() => { activeKid = 'k1'; go('kid'); }); await p.waitForTimeout(800);
  ok(!(await card(p)), '"אחר כך": not back after a reload (kept on the set – synced for every adult)');
  const more = await play(p, ids.B, 'k1', 2 < ids.chB ? 2 : 0, 2); await p.waitForTimeout(800); await p.evaluate(() => renderKidSets());
  const nB2 = await p.evaluate(id => focusOf(getSet(id)).items.length, ids.B);
  C = await card(p); ok(C && /f2/.test(C.cls) && nB2 > nB && new RegExp(nB2 + ' (מילים|שאלות) לחזק').test(C.text), 'a new mistake brings it back: ' + (C && C.text.slice(0, 40)));

  console.log('6. the test passed; nothing to strengthen');
  const ids2 = await p.evaluate(async () => { const all = await loadShare('en4'), T = [...new Set(all.qs.map(q => q.topic))];
    const E = applyImport(pickTopics(all, [T[4]]), kidById('k1')).set; E.subject = 'אנגלית מבחן'; E.src = 'x3'; E.id = 's' + (Date.now() + 11); E.examDate = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
    const D = applyImport(pickTopics(await loadShare('en4'), [T[5]]), kidById('k1')).set; D.subject = 'אנגלית מושלם'; D.src = 'x4'; D.id = 's' + (Date.now() + 13);
    store.save(); return { E: E.id, D: D.id, chD: getChapters(D).length }; });
  await play(p, ids2.E, 'k1', 0, 2, 0); await p.evaluate(() => renderKidSets());
  C = await card(p); ok(C && /f1/.test(C.cls) && /המבחן עבר!/.test(C.text), 'a set whose test passed: "המבחן עבר!" – ' + (C && C.text.slice(0, 60)));
  await p.evaluate(id => focusLater(id, 'fin'), ids2.E);
  for (let ch = 0; ch < ids2.chD; ch++) await play(p, ids2.D, 'k1', ch, 0, -ch - 1);
  await p.evaluate(() => renderKidSets()); C = await card(p);
  ok(C && /f1/.test(C.cls) && /🌟 הכול יושב!/.test(C.text) && /לתרגול חדש מהקטלוג/.test(C.text), 'a set with no mistakes: "🌟 הכול יושב!" + a new set from the catalog');

  console.log('7. the progress screen: the one button');
  // (the progress screen is two levels now: the kid's page, a tab per set, one button pinned at the bottom – e2e_stats.js)
  await p.evaluate(id => { const s = getSet(id); delete s.focusSeen; store.save(); openFocusIn(id); }, ids.B); await p.waitForTimeout(800);
  const st = await p.evaluate(id => ({ tab: ST.tab, btn: [...document.querySelectorAll('#sFocus:not(.hidden) .sfbtn')].map(x => x.textContent.trim()) }), ids.B);
  ok(st.tab === ids.B && st.btn.length === 1 && new RegExp('תרגול ממוקד ל.+ · ' + nB2).test(st.btn[0]), 'one button, pinned, on the set\'s tab: ' + st.btn.join(' | '));
  ok(await p.evaluate(() => !/סט חיזוק/.test(document.body.innerText)), 'no "סט חיזוק" anywhere (progress screen, home)');

  console.log("8. not on a kid's phone, not in a teacher's group");
  const kc = await ctx({}); const K = await kc.newPage(); K.on('pageerror', e => errs.push('kid: ' + e.message)); await kidOpen(K, APP, p, 'k1');
  await K.waitForFunction(() => typeof sets !== 'undefined' && sets.filter(s => !s.demo).length > 0, null, { timeout: 25000 }).catch(() => {}); await K.waitForTimeout(6000);
  ok(await K.evaluate(() => !document.querySelector('#focusCard .fcard') && !document.getElementById('focusNew')), "the kid's phone: no card, no \"חדש!\"");
  await kc.close();
  const tc = await ctx({ google: { sub: 'focusT', email: 'focust@t.local', email_verified: true, name: 'מורה' }, onb: false }); const T = await tc.newPage(); T.on('pageerror', e => errs.push('teacher: ' + e.message));
  await T.goto(APP + 'teach', { waitUntil: 'load' }); await T.waitForSelector('#fbGo'); await T.click('#fbGo'); await T.waitForSelector('#tsClass'); await T.click('#tsClass'); await T.fill('#tsName', 'ג'); await T.click('#tsGo');
  await T.waitForFunction(() => window.SFF_KIND === 'class', null, { timeout: 25000 }); await T.waitForTimeout(4000);
  ok(await T.evaluate(() => !document.getElementById('focusNew') && focusCardFor({ id: 'x', name: 'x' }) === ''), "a teacher's group: none of it");
  await tc.close();

  console.log('9. English, and the screenshots');
  const ce = await ctx({ google: PAR, lang: 'en' }); const pe = await parent(ce);
  await pe.evaluate(id => { const s = getSet(id); delete s.finSeen; store.save(); activeKid = 'k1'; go('kid'); }, ids2.E); await pe.waitForTimeout(800);
  await pe.evaluate(id => focusLater(id, 'fin'), ids2.D); await pe.waitForTimeout(600);
  const ce1 = await card(pe); await pe.screenshot({ path: `${OUT}/f_card1_en.png`, fullPage: true });
  const heb = s => (s.match(/[^\s]*[֐-׿][^\s]*/g) || []).filter(w => !/נועה|אנגלית|מבחן|מושלם|^[אב]$/.test(w));   // names and set names are content
  ok(ce1 && /The test is over!|Practice set done!/.test(ce1.text) && !heb(ce1.text).length, 'English card 1: ' + (ce1 && ce1.text.slice(0, 80)) + ' ' + heb(ce1 ? ce1.text : '').join(' '));
  await pe.evaluate(id => { const s = getSet(id); s.finSeen = Date.now(); store.save(); renderKidSets(); }, ids2.E); await pe.waitForTimeout(500);
  const ce2 = await card(pe); await pe.screenshot({ path: `${OUT}/f_card2_en.png`, fullPage: true });
  ok(ce2 && /to strengthen/.test(ce2.text) && !heb(ce2.text).length, 'English card 2: ' + (ce2 && ce2.text.slice(0, 70)) + ' ' + heb(ce2 ? ce2.text : '').join(' '));
  ok(await pe.evaluate(() => { go('stats'); return !/review set|סט חיזוק/i.test(document.body.innerText); }), 'no "review set" in English either');
  // "חדש!" in English (a fresh look: the flag cleared on this phone only)
  await pe.evaluate(() => { document.getElementById('intro')?.remove(); FOCUS_NEW = false; window.SFF_NEWS = {};   /* (a new sign-in: its explanation screens closed first) */ localStorage.removeItem('sff_news_focus'); go('kids'); maybeFocusNew(9); }); await pe.waitForTimeout(1500);
  await pe.screenshot({ path: `${OUT}/f_new_en.png` });
  const ne = await pe.evaluate(() => (document.getElementById('focusNew') || {}).innerText || '');
  ok(/New!/.test(ne) && /Focused practice/.test(ne) && !heb(ne).length, 'English "New!": ' + ne.replace(/\s+/g, ' ').slice(0, 80));
  await pe.evaluate(() => { document.getElementById('focusNew')?.remove(); LEAGUE_NEW = false; localStorage.removeItem('sff_news_league'); maybeLeagueNew(9); }); await pe.waitForTimeout(500); const le = await pe.evaluate(() => (document.getElementById('leagueNew') || {}).innerText || '');
  ok(/New!/.test(le) && /(league|My week)/i.test(le) && /Turn it off/.test(le) && !heb(le).length, 'English "New!" of the league: ' + le.replace(/\s+/g, ' ').slice(0, 90) + ' ' + heb(le).join(' '));
  await pe.screenshot({ path: `${OUT}/f_league_new_en.png` }); await pe.evaluate(() => leagueNewClose());
  await ce.close();
  // the intro screens (opening + focused practice: "track"), Hebrew and English
  for (const lang of ['he', 'en']) { const c = await b.newContext({ viewport: { width: 360, height: 740 } }); await c.addInitScript(l => localStorage.setItem('sff_lang', l), lang); const q = await c.newPage();
    await q.goto(APP, { waitUntil: 'load' }); await q.waitForTimeout(1200); await q.evaluate(() => { document.getElementById('fbLogin')?.remove(); openIntro(false); });
    await q.waitForTimeout(400); await q.screenshot({ path: `${OUT}/f_intro_main_${lang}.png` });
    await q.evaluate(() => introGo(IN.list.indexOf('track'))); await q.waitForTimeout(400); await q.screenshot({ path: `${OUT}/f_intro_focus_${lang}.png` }); await c.close(); }
  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
