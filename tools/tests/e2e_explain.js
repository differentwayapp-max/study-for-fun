// "גם הסברים" – explanation cards, end to end on the emulators (functions, firestore, auth) with the emulator-only fake AI:
// 1. the phone cannot ask for the cards' steps itself (the server's own steps); 2. a build with the tick: every chapter gets its
//    cards, a card the checker flags is dropped, their cost is on the build per step, the set in the
//    cloud carries them and the map shows 📖; 3. a build without the tick: no such step, no cards – the set as before.
// (SFF_SDK_DIR=<a local node_modules/firebase> when www.gstatic.com cannot be reached.)
// Usage: firebase emulators:exec --only functions,firestore,auth --project study-for-fun-7b03c "node tools/tests/e2e_explain.js"
const { chromium } = require('playwright');
const PROJ = 'study-for-fun-7b03c', DOCS = `http://127.0.0.1:8080/v1/projects/${PROJ}/databases/(default)/documents`, H = { Authorization: 'Bearer owner' };
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const val = v => v == null ? null : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'stringValue' in v ? v.stringValue : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(val) : 'booleanValue' in v ? v.booleanValue : null;
const get = async path => { const d = await (await fetch(`${DOCS}/${path}`, { headers: H })).json(); return d.fields ? Object.fromEntries(Object.entries(d.fields).map(([k, x]) => [k, val(x)])) : null; };
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  // SFF_SDK_DIR=<node_modules/firebase>: the Firebase SDK from a local copy, where www.gstatic.com cannot be reached
  if (process.env.SFF_SDK_DIR) await p.context().route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ path: require('path').join(process.env.SFF_SDK_DIR, r.request().url().split('/').pop()), contentType: 'text/javascript' }));
  await p.context().addInitScript(() => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; window.SFF_FAKE_AI = true;
    window.SFF_AI_ENABLED = true; window.SFF_TEST_GOOGLE = { sub: 'expl1', email: 'expl1@t.local', email_verified: true, name: 'הורה' }; localStorage.setItem('sff_lang', 'he'); });
  await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(2500); if (await p.$('#fbGo')) await p.click('#fbGo');
  await p.waitForFunction(() => window.SFF_ROLE && window.__sffAI && typeof sample !== 'undefined' && sample, null, { timeout: 25000 }); await p.waitForTimeout(1000);
  await p.evaluate(() => document.getElementById('onb')?.remove());
  const fam = await p.evaluate(() => window.__sffFamily.famId);
  await p.evaluate(() => { kids.push({ id: 'k1', name: 'בן', grade: 3, color: '#2F6BFF' }); saveKids(); });

  console.log('1. the cards\' steps are the server\'s own');
  const C = { gi: 3, grade: "ד'", subject: 'מתמטיקה', topics: ['שברים'] };
  const tryAsk = (step, data) => p.evaluate(async ([s, d]) => { try { await window.__sffAskRaw({ step: s, data: d, famId: window.__sffFamily.famId, fake: true }); return 'ok'; } catch (e) { return String(e.code || e.message); } }, [step, data]);
  ok(/invalid/.test(await tryAsk('explain', { ctx: C, chapter: { i: 0, n: 1, title: 'שברים', topics: ['שברים'] }, questions: [{ question: 'q', answer: 'a', explanation: '' }] })), 'a phone cannot ask for "explain"');
  ok(/invalid/.test(await tryAsk('explcheck', { ctx: C, cards: [{ i: 0, chapter: 'x', title: 't', text: 'x', example: '' }] })), 'a phone cannot ask for "explcheck"');

  const build = async (topics, tick) => {
    await p.evaluate(([t, on]) => { openWizard('k1'); W.subject = 'מתמטיקה'; $('fTopics').value = t; W.step = 4; wizRender();
      const box = $('fExplain'); if (box.checked !== on) { box.checked = on; box.dispatchEvent(new Event('change')); } build(); }, [topics, tick]);
    await p.waitForFunction(() => CUR_BUILD && CUR_BUILD !== 'send', null, { timeout: 60000 });
    return p.evaluate(() => CUR_BUILD);
  };
  const newSet = n => p.waitForFunction(n => sets.filter(s => s.kidId === 'k1' && !s.src).length >= n, n, { timeout: 180000 });

  console.log('2. a build with the tick');
  const id1 = await build('שברים\nכפל !badcard\nחילוק', true);
  await newSet(1); await p.waitForTimeout(2500);
  const b1 = await get(`families/${fam}/builds/${id1}`);
  ok(b1.status === 'done', 'the build finished: ' + b1.status + ' ' + (b1.err || ''));
  const s1 = await p.evaluate(() => { const s = sets.find(s => s.kidId === 'k1' && !s.src); return { id: s.id, ch: s.chapters.map(c => ({ t: c.title, n: (c.cards || []).length, c: c.cards || [] })), q: s.questions.length }; });
  const withCards = s1.ch.filter(c => c.n).length;
  ok(withCards === s1.ch.length && s1.q > 0, `every chapter has cards (${s1.ch.map(c => c.n).join(', ')}) · ${s1.q} questions`);
  const badCh = s1.ch.filter(c => /!badcard/.test(c.t));
  ok(badCh.length && badCh.every(c => c.n === 1 && !c.c.some(x => /^שגוי/.test(x.t))) && s1.ch.filter(c => !badCh.includes(c)).every(c => c.n === 2), 'the cards the checker flagged were dropped, the rest stay');
  ok(s1.ch.every(c => c.c.every(x => x.t && x.x && !/[<>]/.test(x.t + x.x))), 'each card: a heading and a text');
  ok(b1.steps && b1.steps.explain && b1.steps.explain.calls === s1.ch.length && b1.steps.explcheck && b1.steps.explcheck.calls === 1 && b1.steps.explain.usd > 0,
    'the cards\' cost is on the build, per step: ' + JSON.stringify({ explain: b1.steps && b1.steps.explain, explcheck: b1.steps && b1.steps.explcheck }));
  const cloud = await get(`families/${fam}/sets/${s1.id}`);
  ok(cloud && cloud.set.chapters.every(c => Array.isArray(c.cards) && c.cards.length), 'the set in the cloud carries the cards (so the kid\'s phone gets them)');
  const u = await get(`families/${fam}/usage/${await p.evaluate(() => monthKeyIL())}`);
  ok(u && u.builds === 1, 'one build of the quota, as any build: ' + (u && u.builds));
  await p.evaluate(id => openRoad(id), s1.id); await p.waitForTimeout(400);
  ok(await p.evaluate(() => document.querySelectorAll('#rdMap .stx').length) === s1.ch.length && !!(await p.$('.rdxp')), 'the map: a 📖 on every station + the legend line');
  await p.locator('#rdMap .stx').first().click(); await p.waitForTimeout(300);
  const c1 = [await p.textContent('.cdt'), (await p.textContent('.cdex')).replace(/\u00a0/g, ' ')];   // inside an exercise the app keeps the spaces unbreakable
  ok(/רעיון 1א/.test(c1[0]) && /2 \+ 3 = 5/.test(c1[1]), 'the 📖 opens the chapter\'s first card: ' + JSON.stringify(c1));
  await p.click('#cardSheet .rsx'); await p.waitForTimeout(300);

  console.log('3. a build without the tick');
  const id2 = await build('אחוזים\nממוצע', false);
  await newSet(2); await p.waitForTimeout(2500);
  const b2 = await get(`families/${fam}/builds/${id2}`);
  const s2 = await p.evaluate(() => { const s = sets.filter(s => s.kidId === 'k1' && !s.src).find(s => (s.topics || []).includes('אחוזים')); return s && { ch: s.chapters.map(c => Object.keys(c).sort().join()), q: s.questions.length }; });
  ok(b2.status === 'done' && s2 && s2.q > 0 && s2.ch.every(k => k === 'count,title,topics'), 'no cards – the chapters as before: ' + JSON.stringify(s2 && s2.ch));
  ok(!b2.steps.explain && !b2.steps.explcheck, 'no cards step was asked or paid for');
  ok(!errs.length, 'no page errors ' + JSON.stringify(errs));
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
