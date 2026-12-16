// "מה מצאנו בדפים" – vocabulary (the owner's decision, 14.12): on the emulators (functions, firestore, auth) with the fake AI.
// 1. a word sheet (the fake scan: "!vocab w=t, …") → the summary shows what the pages are for (vocabulary selected), the words
//    and their meanings, "practise all the words" on, the direction; ✕ removes a word, a tap fixes its meaning, a direction chip;
//    the chapters are the words (≤ 10 each, 2 questions a word); the build sends each chapter's words + the direction; the server
//    build gives every word questions – the words the fake AI skips ("*") come in the "fill" – and the set reports them;
// 2. another goal chip ("תרגילים") → the chapters go back to the topics, no words are sent;
// 3. "practise all the words" off → the topics' chapters too.
const { chromium } = require('playwright');
const PROJ = 'study-for-fun-7b03c', DOCS = `http://127.0.0.1:8080/v1/projects/${PROJ}/databases/(default)/documents`, H = { Authorization: 'Bearer owner' };
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const val = v => v == null ? null : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'stringValue' in v ? v.stringValue : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(val) : 'booleanValue' in v ? v.booleanValue : null;
const get = async path => { const d = await (await fetch(`${DOCS}/${path}`, { headers: H })).json(); return d.fields ? Object.fromEntries(Object.entries(d.fields).map(([k, x]) => [k, val(x)])) : null; };
const until = async (f, ms = 30000) => { const t = Date.now(); let v; while (!(v = await f()) && Date.now() - t < ms) await new Promise(r => setTimeout(r, 500)); return v; };
const OUT = process.env.OUT || '';
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1 })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.context().addInitScript(() => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; window.SFF_FAKE_AI = true;
    window.SFF_AI_ENABLED = true; window.SFF_TEST_GOOGLE = { sub: 'scan1', email: 'scan1@t.local', email_verified: true, name: 'הורה' }; localStorage.setItem('sff_lang', 'he'); });
  await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(2500); if (await p.$('#fbGo')) await p.click('#fbGo');
  await p.waitForFunction(() => window.SFF_ROLE && window.__sffAI && typeof sample !== 'undefined' && sample, null, { timeout: 25000 }); await p.waitForTimeout(1000);
  await p.evaluate(() => document.getElementById('onb')?.remove());
  const fam = await p.evaluate(() => window.__sffFamily.famId);
  await p.evaluate(() => { kids.push({ id: 'k1', name: 'נועה', grade: 2, color: '#2F6BFF' }); saveKids(); });
  await p.waitForTimeout(1500);
  // count the AI calls the phone makes, and what the build sends
  await p.evaluate(() => { window.__asks = []; const j = sample.json.bind(sample); sample.json = (s, d, o) => { window.__asks.push(s); return j(s, d, o); };
    const sub = window.__sffAI.submit; window.__sffAI.submit = (I, bl) => { window.__sent = { I: JSON.parse(JSON.stringify(I)), blobs: (bl || []).length }; return sub(I, bl); }; });
  const toMaterial = async (topics, text) => p.evaluate(([t, x]) => { openWizard('k1'); W.subject = 'אחר'; W.step = 2; wizRender(); $('fTopics').value = t; wizGo(1);
    if (x) { $('srcText').classList.remove('hidden'); $('fText').value = x; } }, [topics, text]);

  const WORDS = 'بَيْت=בית, مَدْرَسَة=בית ספר, كِتَاب*=ספר, قَلَم=עט, مُعَلِّم=מורה, طَالِب=תלמיד, صَفّ*=כיתה, بَاب=דלת, شُبَّاك=חלון, طَاوِلَة=שולחן, كُرْسِيّ=כיסא, دَفْتَر=מחברת, مِمْحَاة=מחק';
  console.log('1. a word sheet → the words, then a build that practises every one');
  await toMaterial('', 'דף מילים !vocab ' + WORDS);
  await p.evaluate(() => wizGo(1)); await p.waitForFunction(() => W.step === 4, null, { timeout: 30000 });
  const s1 = await p.evaluate(() => ({ card: $('wScan').innerText.replace(/\s+/g, ' '), goal: W.voc && W.voc.goal, n: W.scan.items.length, lang: W.scan.lang,
    ch: W.chapters.map(c => [c.title, c.count, (c.items || []).length]), asks: window.__asks.filter(x => x === 'scan').length }));
  ok(s1.goal === 'vocab' && /מה המטרה של הדפים/.test(s1.card) && /מצאנו 13 מילים/.test(s1.card) && /بَيْت/.test(s1.card) && /לתרגל את כל המילים/.test(s1.card) && /מערבית לעברית/.test(s1.card), 'the card: the goal, 13 words, the direction ' + s1.card.slice(0, 140));
  ok(JSON.stringify(s1.ch) === JSON.stringify([['אוצר מילים · חלק 1', 14, 7], ['אוצר מילים · חלק 2', 12, 6]]), 'the chapters are the words (≤ 10, evenly), 2 questions a word ' + JSON.stringify(s1.ch));
  if (OUT) await p.screenshot({ path: `${OUT}/vocab_found.png`, fullPage: true });
  // ✕ a word, fix a meaning, the direction
  await p.evaluate(() => vocDel(12)); await p.waitForTimeout(150);
  await p.evaluate(() => { vocEdit(0); });   // not awaited: the window waits for the answer await p.waitForTimeout(200); console.log('  dlg', JSON.stringify(await p.evaluate(() => ({ hid: $('sureDlg').classList.contains('hidden'), t: $('sureT').textContent, v: $('sureIn').value, top: (() => { const r = $('sureYes').getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return e && (e.id || e.className); })() }))));
  await p.fill('#sureIn', 'בַּיִת'); await p.click('#sureYes'); await p.waitForTimeout(200);
  await p.evaluate(() => [...document.querySelectorAll('#wScan .scanchip.pick')].find(b => /מערבית לעברית/.test(b.textContent)).click()); await p.waitForTimeout(150);
  const s2 = await p.evaluate(() => ({ n: W.scan.items.length, t0: W.scan.items[0].t, dir: W.voc.dir, ch: W.chapters.map(c => (c.items || []).length) }));
  ok(s2.n === 12 && s2.t0 === 'בַּיִת' && s2.dir === 'from' && JSON.stringify(s2.ch) === '[6,6]', '✕ removed a word, a meaning fixed, the direction chosen, the chapters follow ' + JSON.stringify(s2));
  await p.evaluate(() => build());
  await p.waitForFunction(() => CUR_BUILD && CUR_BUILD !== 'send', null, { timeout: 60000 }).catch(async e => {
    console.log('  build did not start:', JSON.stringify(await p.evaluate(() => ({ err: $('formErr').textContent, b: $('buildErr').textContent, v: document.querySelector('.view:not(.hidden)')?.id, cur: CUR_BUILD, sure: !$('sureDlg').classList.contains('hidden') && $('sureT').textContent })))); throw e; });
  const sent = await p.evaluate(() => window.__sent), id = await p.evaluate(() => CUR_BUILD);
  ok(sent.I.chapters.every(c => c.items && c.items.length === 6) && sent.I.chapters[0].items[0].t === 'בַּיִת' && sent.I.vocab.dir === 'from' && sent.I.vocab.lang === 'ערבית', 'the build sends each chapter\'s words, the direction and the language');
  const bd = await until(async () => { const d = await get(`families/${fam}/builds/${id}`); return d && d.status !== 'running' ? d : null; }, 180000) || {};
  ok(bd.status === 'done', 'the server build ends well: ' + bd.status + ' ' + (bd.err || ''));
  const st = ((bd.setId && await get(`families/${fam}/sets/${bd.setId}`)) || {}).set || {};
  const norm = t => String(t || '').replace(/[֑-ׇً-ٰٟـ]/g, '');
  const words = sent.I.chapters.flatMap(c => c.items), hits = words.map(x => (st.questions || []).filter(q => norm(q.question + ' ' + q.options[q.answer]).includes(norm(x.w))).length);
  ok(hits.every(h => h >= 2), 'every word has questions – also the ones the first call skipped ' + JSON.stringify(hits));
  ok(st.vocab && st.vocab.words === 12 && st.vocab.missing.length === 0, 'the set reports the words ' + JSON.stringify(st.vocab));
  // (the build screen's "📖 12/12 מילים" is gone once the build is over – the server keeps only the steps' states)

  console.log('2. another goal → the topics\' chapters, no words');
  await p.evaluate(() => { window.__asks = []; }); await toMaterial('', 'דף מילים 2 !vocab ' + WORDS);
  await p.evaluate(() => wizGo(1)); await p.waitForFunction(() => W.step === 4, null, { timeout: 30000 });
  await p.evaluate(() => vocGoal('exercises')); await p.waitForTimeout(150);
  const s3 = await p.evaluate(() => ({ items: W.chapters.some(c => c.items), card: $('wScan').innerText.replace(/\s+/g, ' ') }));
  ok(!s3.items && !/מצאנו 13 מילים/.test(s3.card) && /מה המטרה של הדפים/.test(s3.card), '"תרגילים": no words on the card or in the chapters');
  await p.evaluate(() => vocGoal('vocab')); await p.waitForTimeout(150);
  ok(await p.evaluate(() => W.chapters.every(c => c.items)), 'back to "אוצר מילים": the words again');

  console.log('3. "practise all the words" off');
  await p.evaluate(() => { const c = document.querySelector('#wScan .vocall input'); c.click(); }); await p.waitForTimeout(150);
  ok(await p.evaluate(() => !W.chapters.some(c => c.items) && !W.voc.all), 'off → the topics\' chapters, no words');
  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
