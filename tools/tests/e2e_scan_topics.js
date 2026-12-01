// The topics from the pages (the build form): on the emulators (functions, firestore, auth) with the fake AI.
// 1. no topics + sample pages → "המשך" reads the pages once (the scan step, on the phone), the topics it found fill the list,
//    the summary shows them (✕ removes one, it comes back as "＋"), the chapters are built from them; the build sends the
//    scan's answer, not the pages – the server does not read them again; the set's topics are the ones found;
// 2. the parent's own topics + pages with more → the summary offers "＋ <topic>" (added on a tap);
// 3. no topics and no pages → an error, still on the material step.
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
  const toMaterial = async (topics, text) => p.evaluate(([t, x]) => { openWizard('k1'); W.subject = 'מתמטיקה'; W.step = 2; wizRender(); $('fTopics').value = t; wizGo(1);
    if (x) { $('srcText').classList.remove('hidden'); $('fText').value = x; } }, [topics, text]);

  console.log('1. no topics + pages → the topics come from the pages');
  await toMaterial('', 'דף עבודה: 34 + 25 = ?, 80 - 36 = ?');
  await p.evaluate(() => wizGo(1));
  await p.waitForFunction(() => W.step === 4, null, { timeout: 30000 });
  const s1 = await p.evaluate(() => ({ topics: $('fTopics').value, card: $('wScan').innerText, vis: !$('wScan').classList.contains('hidden'), ch: W.chapters.map(c => c.topics).flat(), asks: window.__asks.slice() }));
  ok(s1.topics === 'חיבור עד 100\nחיסור עד 100', 'the topics found in the pages fill the list: ' + JSON.stringify(s1.topics));
  ok(s1.vis && /הנושאים שזיהינו בדפים/.test(s1.card) && /חיבור עד 100/.test(s1.card), 'the summary shows them');
  ok(s1.ch.includes('חיבור עד 100') && s1.ch.includes('חיסור עד 100'), 'the chapters are built from them');
  ok(s1.asks.filter(x => x === 'scan').length === 1, 'the pages were read once (one scan call)');
  if (OUT) await p.screenshot({ path: `${OUT}/scan_found.png` });
  await p.evaluate(() => wizTopicDel(1));
  const s2 = await p.evaluate(() => ({ topics: $('fTopics').value, add: [...document.querySelectorAll('#wScan .scanchip.add')].map(x => x.textContent.trim()) }));
  ok(s2.topics === 'חיבור עד 100' && s2.add.some(t => /חיסור עד 100/.test(t)), '✕ removes a topic, it comes back as "＋" ' + JSON.stringify(s2));
  await p.evaluate(() => wizTopicAdd('חיסור עד 100'));
  ok(await p.evaluate(() => $('fTopics').value) === 'חיבור עד 100\nחיסור עד 100', '"＋" puts it back');
  // back to the material and on again: not read a second time
  await p.evaluate(() => { wizGo(-1); }); await p.evaluate(() => wizGo(1)); await p.waitForFunction(() => W.step === 4);
  ok(await p.evaluate(() => window.__asks.filter(x => x === 'scan').length) === 1, 'back and on again: the pages are not read again');
  await p.evaluate(() => build());
  await p.waitForFunction(() => CUR_BUILD && CUR_BUILD !== 'send', null, { timeout: 60000 }).catch(async e => {
    console.log('  build did not start:', await p.evaluate(() => ({ err: $('formErr').textContent, b: $('buildErr').textContent, v: document.querySelector('.view:not(.hidden)')?.id, cur: CUR_BUILD }))); throw e; });
  const sent = await p.evaluate(() => window.__sent), id = await p.evaluate(() => CUR_BUILD);
  ok(sent.I.scan && sent.I.scan.detected_topics.length === 2 && sent.blobs === 0, 'the build sends what was found, not the pages again ' + JSON.stringify(sent.I.scan));
  const bd = await until(async () => { const d = await get(`families/${fam}/builds/${id}`); return d && d.status !== 'running' ? d : null; }, 180000) || {};
  ok(bd.status === 'done', 'the server build ends well: ' + bd.status + ' ' + (bd.err || ''));
  const set = bd.setId && await get(`families/${fam}/sets/${bd.setId}`);
  const st = (set && set.set) || {};
  ok(JSON.stringify(st.topics) === JSON.stringify(['חיבור עד 100', 'חיסור עד 100']) && st.questions.some(q => q.topic === 'חיסור עד 100'), 'the set is built on the topics found ' + JSON.stringify(st.topics));
  ok((bd.steps && bd.steps.scan) == null, 'the server did not read the pages again (no scan cost on the build) ' + JSON.stringify(Object.keys(bd.steps || {})));

  console.log('2. own topics + pages with more → "＋" offers');
  await p.evaluate(() => { window.__asks = []; });
  await toMaterial('חיבור עד 100', 'דף: !more');
  await p.evaluate(() => wizGo(1)); await p.waitForFunction(() => W.step === 4, null, { timeout: 30000 });
  const s3 = await p.evaluate(() => ({ topics: $('fTopics').value, card: $('wScan').innerText }));
  ok(s3.topics === 'חיבור עד 100' && /בדפים מצאנו גם/.test(s3.card) && /נושא נוסף מהדפים/.test(s3.card), 'the parent\'s list stays, the extra topic is offered');
  if (OUT) await p.screenshot({ path: `${OUT}/scan_more.png` });
  await p.evaluate(() => wizTopicAdd('נושא נוסף מהדפים'));
  ok(await p.evaluate(() => $('fTopics').value) === 'חיבור עד 100\nנושא נוסף מהדפים', 'a tap adds it');

  console.log('3. no topics, no pages');
  await toMaterial('', '');
  await p.evaluate(() => wizGo(1)); await p.waitForTimeout(400);
  const s4 = await p.evaluate(() => ({ step: W.step, err: $('formErr').textContent, hid: $('formErr').classList.contains('hidden') }));
  ok(s4.step === 3 && !s4.hid && /העלו דפי דוגמה/.test(s4.err), 'an error, still on the material step: ' + s4.err);
  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
