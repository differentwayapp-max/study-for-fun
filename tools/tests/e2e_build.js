// Building a practice set with the AI, end to end on the emulators (functions, firestore, auth) with the emulator-only fake
// AI (window.SFF_FAKE_AI – functions/index.js answers every step in its schema; never in production):
// 1. ask takes only a known step and checked data (sizes), never a prompt; 2. the wizard offers a ready practice set;
// 3. a build: ready questions fill up to half a chapter – never one the kid already answered correctly, never from a set the
//    kid has, never again in a second build; nothing on screen or in the shared copy tells where they came from;
// 4. the cost of every step is recorded on the build and in the month; no reservation is left behind;
// 5. a build that stopped goes on from where it stopped (the steps already done are not asked again);
// 6. a teacher builds in a group: one shared set (no kid's id or name), counted on the teacher, given out as an assignment. OUT=dir for screenshots.
// 13. the pages (18.12): a build from pages keeps them (Storage), the set has set.pages, the parent sees "📄 החומר שהעלינו" and its
//     sheet; an update's pages are added; a kid's phone, a stranger and the open bucket cannot read them. (STORAGE_EMU: the Storage emulator)
const { chromium } = require('playwright');
const STO = require('./_storage.js');
const OUT = process.env.OUT || require('os').tmpdir();
const PROJ = 'study-for-fun-7b03c', DOCS = `http://127.0.0.1:8080/v1/projects/${PROJ}/databases/(default)/documents`, H = { Authorization: 'Bearer owner' };
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const val = v => v == null ? null : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'stringValue' in v ? v.stringValue : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(val) : 'booleanValue' in v ? v.booleanValue : null;
const get = async path => { const d = await (await fetch(`${DOCS}/${path}`, { headers: H })).json(); return d.fields ? Object.fromEntries(Object.entries(d.fields).map(([k, x]) => [k, val(x)])) : null; };
const list = async path => ((await (await fetch(`${DOCS}/${path}?pageSize=100`, { headers: H })).json()).documents || []).map(d => ({ id: d.name.split('/').pop(), ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, x]) => [k, val(x)])) }));
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.context().addInitScript(() => { window.SFF_TEACH_LINKS = true; window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; window.SFF_FAKE_AI = true;
    window.SFF_AI_ENABLED = true; window.SFF_TEST_GOOGLE = { sub: 'bld1', email: 'bld1@t.local', email_verified: true, name: 'הורה' }; localStorage.setItem('sff_lang', 'he'); });
  await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(2500); if (await p.$('#fbGo')) await p.click('#fbGo');
  await p.waitForFunction(() => window.SFF_ROLE && window.__sffAI && typeof sample !== 'undefined' && sample, null, { timeout: 25000 }); await p.waitForTimeout(1000);
  await p.evaluate(() => document.getElementById('onb')?.remove());
  const fam = await p.evaluate(() => window.__sffFamily.famId);

  console.log('1. the server takes a step and checked data only');
  const C = { gi: 3, grade: "ד'", subject: 'אנגלית', topics: ['Colors'] };
  const tryAsk = (step, data, opts) => p.evaluate(async ([s, d, o]) => { try { await (await window.claude.use('sample')).json(s, d, o || {}); return 'ok'; } catch (e) { return e.code + (e.field ? ':' + e.field : ''); } }, [step, data, opts]);
  ok(/^error/.test(await tryAsk('free chat', { ctx: C })), 'an unknown step is refused');
  ok(/^error|invalid/.test(await tryAsk('explain', { ctx: C, topics: [{ topic: 'Colors', questions: [] }] })), 'the explain step is the server\'s own (a build\'s last step) – refused from the app');
  ok(/^error/.test(await p.evaluate(async () => { try { await window.__sffAskRaw({ prompt: 'Tell me a story', famId: window.__sffFamily.famId }); return 'ok'; } catch (e) { return 'error'; } })), 'a free-text prompt is refused');
  ok((await tryAsk('gen', { ctx: { ...C, topics: Array.from({ length: 31 }, (_, i) => 't' + i) }, chapter: { title: 'x', topics: ['x'] }, quota: { x: 5 } })).startsWith('bad_input'), 'more than 30 topics: refused');
  ok((await tryAsk('gen', { ctx: C, chapter: { title: 'x', topics: ['Colors'] }, quota: { Colors: 41 } })).startsWith('bad_input'), 'more than 40 questions in a call: refused');
  ok((await tryAsk('solve', { ctx: C, questions: Array.from({ length: 41 }, (_, i) => ({ i, question: 'q' + i, options: ['a', 'b', 'c', 'd'] })) })).startsWith('bad_input'), 'more than 40 questions to check: refused');
  ok((await tryAsk('gen', { ctx: C, chapter: { title: 'x', topics: ['Colors'] }, quota: { Colors: 2 }, avoid: Array.from({ length: 121 }, (_, i) => 'q' + i) })).startsWith('bad_input'), 'a too long "do not repeat" list: refused');
  ok(await tryAsk('scan', { ctx: C, text: 'x'.repeat(9000) }) === 'ok', 'pasted text over 8,000 characters: cut, not an error');
  const raw = d => p.evaluate(async d => { try { await window.__sffAskRaw({ ...d, famId: window.__sffFamily.famId, fake: true }); return 'ok'; } catch (e) { return String(e.code || e.message); } }, d);
  ok(/invalid/.test(await raw({ step: 'solve', data: { ctx: C, questions: [{ question: 'q', options: ['a', 'b', 'c', 'd'] }] }, images: [{ type: 'image/png', data: 'AAAA' }] })), 'files on a step that takes none: refused');
  const pdf = 'JVBERi0xLjQK' + Buffer.from(Array.from({ length: 21 }, () => '<< /Type /Page >>').join('\n')).toString('base64');
  ok(/invalid/.test(await raw({ step: 'scan', data: { ctx: C }, images: [{ type: 'application/pdf', data: pdf }] })), 'a PDF over 20 pages: refused');

  console.log('2. the wizard offers a ready practice set');
  // the kid already answered one ready question correctly (on another phone, synced): it must never come back
  const solvedQ = await p.evaluate(async () => {
    kids.push({ id: 'k1', name: 'בן', grade: 3, color: '#2F6BFF' }); saveKids();
    const p = await loadShare('en4'); const q = p.qs.find(q => q.ch === 1);
    history.unshift({ at: Date.now() - 864e5, kidId: 'k1', kid: 'בן', subject: 'אנגלית', grade: 3, setId: 'gone', ch: 0, right: 1, n: 1, mode: 'choice', qr: ['0.1'], qk: [tkey(q.question)], topics: {} });
    saveHistoryLocal(); return q.question; });
  await p.evaluate(() => { openWizard('k1'); W.subject = 'אנגלית'; wizRender(); });
  await p.waitForFunction(() => !document.getElementById('wReady').classList.contains('hidden'), null, { timeout: 10000 });
  const card = await p.textContent('#wReady');
  ok(/יש לנו תרגול מוכן לאנגלית לכיתה ד'/.test(card) && /נבנה ונבדק בקפידה על ידי הצוות שלנו/.test(card) && !/בני(י)?ות|בנייה|בניה/.test(card), 'the card: ready practice, built and checked by the team, never a word about builds');
  await p.screenshot({ path: `${OUT}/build_ready.png` });
  await p.click('#wReady .linkbtn'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => document.getElementById('wReady').classList.contains('hidden')), '"build a new one" hides it');

  // the free builds under "✨ בנייה מהחומר שלכם" in the catalog – before the builder opens (the owner, 18.12)
  await p.evaluate(() => openCatalog('k1'));
  await p.waitForFunction(() => /נשארו לכם 2/.test((document.querySelector('#catList .qcat') || {}).textContent || ''), null, { timeout: 10000 });
  ok(/^2 תרגולים חדשים בחודש בחינם · נשארו לכם 2$/.test(await p.textContent('#catList .qcat')), 'the catalog: "2 new sets a month, free · 2 left" under the build button');
  await p.evaluate(() => document.querySelector('#catList .aibox').scrollIntoView({ block: 'center' })); await p.screenshot({ path: `${OUT}/build_cat_quota.png` });

  console.log('3. a build – on the server');
  const runBuild = async (topics, test) => {
    await p.evaluate(([t, x]) => { window.SFF_BUILD_TEST = x; openWizard('k1'); W.subject = 'אנגלית'; $('fTopics').value = t; W.step = 4; wizRender(); build(); }, [topics, test || null]);
    await p.waitForFunction(() => CUR_BUILD && CUR_BUILD !== 'send', null, { timeout: 60000 });
    return p.evaluate(() => CUR_BUILD);
  };
  const newSet = n => p.waitForFunction(n => sets.filter(s => s.kidId === 'k1' && !s.src).length >= n, n, { timeout: 180000 });
  const bdoc = id => get(`families/${fam}/builds/${id}`);
  // more than this month's 2 free builds: paid credits
  await fetch(`${DOCS}/families/${fam}/billing/main`, { method: 'PATCH', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { credits: { integerValue: '5' } } }) });
  const T5 = 'Rhymes & sounds\nShort vowels\nMagic e\nColors\nAnimals';
  const id1 = await runBuild(T5);
  await p.waitForFunction(() => /אפשר לסגור את האפליקציה ולכבות את המסך/.test(document.getElementById('bSub').textContent), null, { timeout: 20000 });
  ok(true, 'the build screen says the phone may be closed');
  await p.screenshot({ path: `${OUT}/build_running.png` });
  await newSet(1); await p.waitForTimeout(2500);
  const r1 = await p.evaluate(solved => { const s = sets.find(s => s.kidId === 'k1' && !s.src), C = s.chapters;
    return { n: s.questions.length, pool: s.questions.filter(q => q.srcq).map(q => q.srcq), perCh: C.map((c, i) => [s.questions.filter(q => q.ch === i && q.srcq).length, c.count]),
      solvedBack: s.questions.some(q => q.question === solved), shared: setPayload(s).questions.some(q => 'srcq' in q), cq: (kidById('k1').cq || []).length,
      screen: document.getElementById('vReview').innerText + ' ' + JSON.stringify(s.qa), qa: s.qa, onReview: !document.getElementById('vReview').classList.contains('hidden') }; }, solvedQ);
  console.log(JSON.stringify({ n: r1.n, pool: r1.pool.length, perCh: r1.perCh, qa: { ...r1.qa, log: r1.qa.log.length } }));
  ok(r1.n > 0 && r1.pool.length > 0, `the set was built (${r1.n} questions, ${r1.pool.length} of them ready ones)`);
  ok(r1.onReview, 'the phone that waited on the build screen opens the new set');
  const nm1 = await p.evaluate(() => { const s = sets.find(s => s.kidId === 'k1' && !s.src); return { sname: s.sname, shown: setName(s), title: document.getElementById('rTitle').textContent }; });
  ok(nm1.sname === 'Rhymes & sounds' && nm1.shown === nm1.sname && nm1.title === nm1.sname, 'the AI\'s name (checked: made of the topics) is the set\'s name and its title ' + JSON.stringify(nm1));
  ok(r1.perCh.every(([k, c]) => k <= Math.floor(c / 2)), 'ready questions: at most half of each chapter');
  ok(!r1.solvedBack, 'a question the kid already answered correctly (in a deleted set) is not taken');
  ok(!r1.shared, 'the shared copy carries no source marks');
  ok(r1.cq === r1.pool.length, `the kid remembers which ready questions it got (${r1.cq})`);
  ok(!/קטלוג|catalog/i.test(r1.screen), 'nothing on the practice screen or in the check log mentions where questions came from');
  ok(r1.qa.checked >= r1.n && r1.qa.passed >= r1.pool.length, 'ready questions are counted as checked and passed like the others');
  const b1 = await bdoc(id1);
  ok(b1.status === 'done' && !!b1.setId, 'the build is done and names its set');
  // הסברים (16.12): the box was on (the default) → a lesson per topic, in the catalog's form, in the cloud too
  const x1 = await p.evaluate(() => { const s = sets.find(s => s.kidId === 'k1' && !s.src), E = s.explain || {}, qk = new Set(s.questions.map(q => q.question));
    return { topics: s.topics, has: Object.keys(E), first: Object.values(E).every(L => L[0].k === 'rule' && L.length >= 2 && L.length <= 4 && L.some(c => c.k === 'ex')),
      pairs: Object.values(E).flat().every(c => !c.s || c.s.every(x => x && !Array.isArray(x) && typeof x.a === 'string')), noQ: Object.values(E).flat().every(c => c.k === 'rule' || !qk.has(c.m)),
      box: !!document.getElementById('fExpl'), map: expTopics(s, 0).length, id: s.id }; });
  ok(x1.box && x1.has.length === x1.topics.length && x1.first, `the set has explanations for every topic (${x1.has.length}/${x1.topics.length}): a rule first, an example, 2–4 cards`);
  ok(x1.pairs && x1.noQ, 'every step is {a, b} (the cloud takes no list in a list); an example that was a question of the set was dropped');
  ok(x1.map > 0, `the map's first station offers 📘 (${x1.map} topics)`);
  const c1 = await get(`families/${fam}/sets/${x1.id}`);
  ok(c1 && c1.set && c1.set.explain && Object.keys(c1.set.explain).length === x1.has.length, 'the explanations are in the cloud copy of the set');
  ok(!(await list(`families/${fam}/builds/${id1}/log`)).length && !(await list(`families/${fam}/builds/${id1}/state`)).length, 'the form and the log are deleted when the build is done');
  await p.screenshot({ path: `${OUT}/build_done.png` });

  console.log('4. costs');
  // the build is marked done by a call the app does not wait for – wait for it here (up to 15 s)
  let builds = []; for (let i = 0; i < 30; i++) { builds = await list(`families/${fam}/builds`); if (builds.some(x => x.status === 'done')) break; await new Promise(r => setTimeout(r, 500)); }
  const done = builds.filter(x => x.status === 'done');
  const bd = done[done.length - 1] || {};
  ok(done.length === 1 && bd.usd > 0 && bd.steps && bd.steps.gen.calls >= 5 && bd.steps.match && bd.steps.select && bd.steps.solve && bd.steps.review, 'the build has its cost: total and per step ' + JSON.stringify(Object.keys(bd.steps || {})));
  ok(bd.steps && bd.steps.explain && bd.steps.explain.calls === 1 && bd.steps.explain.usd > 0, 'the explanations: one call for the set (5 topics), counted in the build\'s cost ' + JSON.stringify(bd.steps && bd.steps.explain));
  const month = await p.evaluate(() => monthKeyIL()), m = await get(`meta/ai_spend_${month}`), u = await get(`families/${fam}/usage/${month}`);
  ok(m.steps && m.steps.gen.usd > 0 && m.calls > 0, 'the month adds up cost per step');
  ok(!Object.keys(m.res || {}).length && !Object.keys(u.res || {}).length, 'no reservation is left after the calls');
  const day = (await list('meta')).find(x => /^ai_day_/.test(x.id));
  ok(day && day.usd > 0, 'the day has its own total (daily cap)');

  console.log('5. a step that fails is tried again by the server; a build that stopped goes on with "▶ continue"');
  await p.evaluate(() => go('kids'));
  const id2 = await runBuild(T5, { failAt: 'review' });
  await newSet(2); await p.waitForTimeout(1500);
  const b2 = await bdoc(id2);
  ok(b2.status === 'done' && b2.testFailed, 'a failed step (network) is tried again by itself and the build finishes');
  ok(b2.steps.gen.calls === 5, `what was done before is not asked again (${b2.steps.gen.calls} chapters written for 5)`);
  const r2 = await p.evaluate(() => { const S = sets.filter(s => s.kidId === 'k1' && !s.src); const a = new Set(S[1].questions.map(q => q.srcq).filter(Boolean)); return S[0].questions.filter(q => q.srcq && a.has(q.srcq)).length; });
  ok(r2 === 0, 'the second build gives the kid no ready question the first one gave');
  // a step that stops the build (the AI declined): the build waits; "▶ continue" goes on from its log
  const id3 = await runBuild(T5.replace('Rhymes & sounds', 'Rhymes !badname'), { stopAt: 'solve' });   // the fake AI names it after a real place – refused
  await p.waitForFunction(() => /להמשיך מאיפה שנעצר/.test(document.getElementById('bActs').textContent), null, { timeout: 120000 });
  await p.screenshot({ path: `${OUT}/build_stopped.png` });
  const b3a = await bdoc(id3);
  ok(b3a.status === 'failed' && b3a.resumable && b3a.err === 'refusal', 'the build stopped and can go on: ' + JSON.stringify({ s: b3a.status, err: b3a.err, r: b3a.resumable }));
  ok(await p.evaluate(() => kids.length && /▶ להמשיך/.test((go('kids'), document.getElementById('vKids').innerText))), 'the kid\'s card shows the stopped build with "▶ continue"');
  await p.evaluate(id => resumeBuild(id), id3);
  await newSet(3); await p.waitForTimeout(1500);
  const b3 = await bdoc(id3);
  ok(b3.status === 'done' && b3.steps.gen.calls === 5 , `it went on from where it stopped, on the same build (${b3.steps.gen.calls} chapters)`);
  const nm3 = await p.evaluate(id => { const s = sets.find(s => s.id === id); return s && s.sname; }, b3.setId);
  ok(nm3 && !/ירושלים|הגליל/.test(nm3) && /^Rhymes !badname · Short vowels$|^Rhymes !badname$/.test(nm3), `a name the code refuses (a real place) → the first two topics: "${nm3}"`);

  console.log('6. the phone is closed in the middle of a build');
  const ctx2 = p.context();
  const id4 = await runBuild(T5, { yieldMs: 1 });      // every AI step in a task of its own: the log is replayed again and again
  await p.waitForTimeout(1500); await p.close();
  let b4 = {}; for (let k = 0; k < 120 && b4.status !== 'done'; k++) { await new Promise(r => setTimeout(r, 1500)); b4 = await bdoc(id4) || {}; }
  ok(b4.status === 'done' && b4.setId, 'the build finished with no phone open');
  ok(b4.run > 10 && b4.steps.gen.calls === 5, `${b4.run} tasks one after another, nothing asked twice (${b4.steps.gen.calls} chapters)`);
  ok(!!(await get(`families/${fam}/sets/${b4.setId}`)), 'the set is in the family');
  const p2 = await ctx2.newPage(); p2.on('pageerror', e => errs.push(e.message));
  await p2.goto('http://localhost:8765/', { waitUntil: 'load' });
  await p2.waitForFunction(id => typeof sets !== 'undefined' && sets.some(s => s.id === id), b4.setId, { timeout: 30000 });
  ok(true, 'the phone opened again: the new set is on the kid\'s card');
  ok(await p2.evaluate(id => { const s = getSet(id); return !!(s && s.explain && Object.keys(s.explain).length === s.topics.length && explainFor(s, s.topics[0])); }, b4.setId), 'its explanations came with it from the cloud (a build of many tasks)');
  const tot = (await list(`families/${fam}/builds`)).filter(x => x.status === 'done').length;
  ok(tot === 4, 'four builds, each on its own build (no extra build used): ' + tot);

  console.log('7. "✨ תרגול ממוקד לנושאים": a focused build gets the source set\'s own words – no ready questions from the catalog');
  { await p2.waitForFunction(() => window.SFF_ROLE && window.__sffAI && typeof sample !== 'undefined' && sample, null, { timeout: 25000 }); await p2.waitForTimeout(1500); await p2.evaluate(() => document.getElementById('onb')?.remove());
    const src = await p2.evaluate(() => { const s = sets.find(s => s.kidId === 'k1' && !s.src && !s.reinf); return { id: s.id, topics: s.topics.slice(0, 2), n: s.questions.filter(q => s.topics.slice(0, 2).includes(q.topic)).length }; });
    const before = await p2.evaluate(() => sets.length);
    await p2.evaluate(src => { buildReinforce('אנגלית', src.topics, 3, kidById('k1').name, src.id); W.step = 4; wizRender(); build(); }, src);
    await p2.waitForFunction(() => CUR_BUILD && CUR_BUILD !== 'send', null, { timeout: 60000 }); const idR = await p2.evaluate(() => CUR_BUILD);
    await p2.waitForFunction(id => sets.some(s => s.reinf === id), src.id, { timeout: 180000 }).catch(() => {});
    const f = await p2.evaluate(id => { const s = sets.find(s => s.reinf === id); return s && { n: s.questions.length, srcq: s.questions.filter(q => q.srcq).length, subject: s.subject }; }, src.id);
    const bR = await bdoc(idR);
    ok(f && f.n > 0 && f.srcq === 0 && /^🎯/.test(f.subject), `the focused set: ${f && f.n} questions, ${f && f.srcq} ready ones from the catalog (the source had ${src.n} on these topics)`);
    ok(bR && bR.steps && bR.steps.gen && !bR.steps.match && !bR.steps.select, 'no catalog steps on the build (' + Object.keys((bR && bR.steps) || {}).join(',') + ')');
    ok(bR && bR.steps && !bR.steps.explain, 'a focused build writes no explanations – it shows its source\'s (expSrc)');
    ok(await p2.evaluate(id => { const s = sets.find(s => s.reinf === id); return !!(s && !s.explain && expSrc(s) && expSrc(s).id === id); }, src.id), 'the focused set shows the source\'s explanations');
    const nmR = await p2.evaluate(id => { const s = sets.find(s => s.reinf === id), src = getSet(id); return s && { sname: s.sname, want: 'חיזוק: ' + setNameRaw(src) }; }, src.id);
    ok(nmR && nmR.sname === nmR.want.slice(0, 40), 'a focused build: "חיזוק: <the source\'s name>" ' + JSON.stringify(nmR));
  }

  console.log('8. a build that is over keeps only its steps\' states; the leftovers are cleaned page by page; after 90 days it goes');
  {
    const all = await list(`families/${fam}/builds`), done = all.filter(x => x.status === 'done');
    ok(done.length >= 3 && done.every(x => !x.prog || Object.values(x.prog).every(v => v && !v.d)), `finished builds keep no step details (the scan describes the material): ${done.length} builds`);
    const H2 = { ...H, 'Content-Type': 'application/json' }, putB = (id, f) => fetch(`${DOCS}/families/${fam}/builds/${id}`, { method: 'PATCH', headers: H2, body: JSON.stringify({ fields: f }) });
    const now = Date.now();
    // two stopped builds that can still go on (their forms stay) sort before a finished one with a leftover form – one per page
    await putB('aaStop1', { status: { stringValue: 'failed' }, resumable: { booleanValue: true }, at: { integerValue: String(now) }, prog: { mapValue: { fields: { scan: { mapValue: { fields: { s: { stringValue: 'done' }, d: { stringValue: 'Unit 5' } } } } } } } });
    await putB('aaStop2', { status: { stringValue: 'failed' }, resumable: { booleanValue: true }, at: { integerValue: String(now) } });
    await putB('zzDone', { status: { stringValue: 'done' }, at: { integerValue: String(now) }, prog: { mapValue: { fields: { scan: { mapValue: { fields: { s: { stringValue: 'done' }, d: { stringValue: 'Unit 5 – the material' } } } } } } } });
    for (const id of ['aaStop1', 'aaStop2', 'zzDone']) await fetch(`${DOCS}/families/${fam}/builds/${id}/state/input`, { method: 'PATCH', headers: H2, body: JSON.stringify({ fields: { I: { stringValue: '{}' } } }) });
    const tc = async (only, extra = {}) => (await (await fetch('http://127.0.0.1:5001/study-for-fun-7b03c/europe-west1/testClean', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { only, ...extra } }) })).json()).result;
    const r1 = await tc(['buildLeftovers'], { page: 1 });
    const st = async id => (await list(`families/${fam}/builds/${id}/state`)).length;
    const z = await get(`families/${fam}/builds/zzDone`);
    ok(await st('zzDone') === 0 && await st('aaStop1') === 1 && await st('aaStop2') === 1 && z && Object.values(z.prog).every(v => !v.d), 'one build per page: the finished one after two stopped ones is still cleaned (its form, its details); the stopped ones keep theirs ' + JSON.stringify(r1));
    // 90 days after it started a build goes (the quota is kept in usage/)
    const month = new Date().toISOString().slice(0, 7), u0 = await get(`families/${fam}/usage/${month}`);
    await putB('zzDone?updateMask.fieldPaths=at', { at: { integerValue: String(now - 91 * 864e5) } });
    const r2 = await tc(['builds']);
    ok(!(await get(`families/${fam}/builds/zzDone`)) && !!(await get(`families/${fam}/builds/aaStop1`)) && r2.builds >= 1, 'a build of 91 days is deleted, a recent one stays ' + JSON.stringify(r2));
    const u1 = await get(`families/${fam}/usage/${month}`);
    ok(u0 && u1 && u0.builds === u1.builds, `the month's count of builds is unchanged (${u1 && u1.builds})`);
  }

  console.log('9. a build with material: the scan\'s scope goes to every step, a question beyond it is replaced, the set keeps the scope');
  {
    await p2.evaluate(() => go('kids'));
    await p2.evaluate(() => { window.SFF_BUILD_TEST = { stopAt: 'review' }; openWizard('k1'); W.subject = 'אנגלית'; $('fTopics').value = 'Colors\nNumbers !beyond';
      $('fText').value = 'a worksheet: colours and numbers'; W.step = 4; wizRender(); build(); });
    await p2.waitForFunction(() => CUR_BUILD && CUR_BUILD !== 'send', null, { timeout: 60000 }); const idS = await p2.evaluate(() => CUR_BUILD);
    await p2.waitForFunction(() => /להמשיך מאיפה שנעצר/.test(document.getElementById('bActs').textContent), null, { timeout: 120000 });
    const lg = (await list(`families/${fam}/builds/${idS}/log`)).sort((a, b2) => a.n - b2.n), parse = e => { try { return JSON.parse(e.v); } catch (x) { return null; } };
    const scanV = parse(lg.find(e => e.step === 'scan') || {}), gens = lg.filter(e => e.step === 'gen').map(parse).filter(Boolean);
    ok(scanV && Array.isArray(scanV.scope) && scanV.scope.length > 0, 'the scan step\'s answer (in the build\'s log) has the scope: ' + JSON.stringify(scanV && scanV.scope && scanV.scope[0]));
    ok(gens.length && gens.every(g => g.questions.every(q => /בחומר/.test(q.explanation))), `every gen call got the scope (${gens.length} calls)`);
    const before = await p2.evaluate(() => sets.filter(s => s.kidId === 'k1' && !s.src).length);
    await p2.evaluate(id => resumeBuild(id), idS);
    await p2.waitForFunction(n => sets.filter(s => s.kidId === 'k1' && !s.src).length >= n, before + 1, { timeout: 180000 }); await p2.waitForTimeout(1500);
    const bS = await bdoc(idS);
    ok(bS.status === 'done', 'the replayed build finished: ' + bS.status);
    const sS = await p2.evaluate(() => { const s = sets.filter(s => s.kidId === 'k1' && !s.src && !s.reinf).find(s => (s.topics || []).includes('Numbers !beyond'));
      return s && { scope: s.scope, ctx: setAiCtx(s).scope, beyond: s.questions.filter(q => /!beyond/.test(q.question)).length, swapped: s.questions.filter(q => /^הוחלפה/.test(q.question)).length,
        log: (s.qa.log || []).filter(l => /^מחוץ לחומר/.test(l.why)).length }; });
    ok(sS && Array.isArray(sS.scope) && sS.scope.length && sS.ctx && sS.ctx.length === sS.scope.length, 'the set keeps the scope (never the files), and "more questions" / a new chapter send it (setAiCtx)');
    ok(sS && sS.beyond === 0 && sS.swapped > 0 && sS.log === sS.swapped, `the reviewer's "beyond" questions were replaced (${sS && sS.swapped}), none left`);
    const fI = await p2.evaluate(() => { const s = sets.find(s => (s.topics || []).includes('Numbers !beyond')); const id = makeFocus(s.id, true) || null; const f = id && sets.find(x => x.id === id); return { focus: !!(f && f.scope && f.scope.length), any: !!id }; });
    ok(!fI.any || fI.focus, 'a focused practice of it keeps the scope too');
  }
  console.log('10. "אחר" (11.12): any subject the parent names – a catalog tile, the name asked, the AI told it, the set stays under "אחר"');
  {
    await fetch(`${DOCS}/families/${fam}/billing/main`, { method: 'PATCH', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { credits: { integerValue: '5' } } }) });
    await p2.evaluate(() => { window.SFF_BUILD_TEST = null; openCatalog('k1'); });
    await p2.waitForSelector('#catOther', { timeout: 20000 });
    const tile = await p2.evaluate(() => { const r = document.getElementById('catOther').getBoundingClientRect(), g = document.querySelector('.subjgrid').getBoundingClientRect(); return { txt: document.getElementById('catOther').innerText, full: r.width > g.width * 0.9 }; });
    ok(/אחר/.test(tile.txt) && /בנייה עצמית/.test(tile.txt) && tile.full, 'the catalog: a fifth tile "אחר · בנייה עצמית", across the row ' + JSON.stringify(tile));
    await p2.screenshot({ path: `${OUT}/build_other_tile.png` });
    await p2.click('#catOther'); await p2.waitForSelector('#vWizard:not(.hidden)');
    const w1 = await p2.evaluate(() => ({ subj: W.subject, field: !document.getElementById('wOther').classList.contains('hidden'), chips: document.getElementById('wSubj').innerText.replace(/\s+/g, ' ') }));
    ok(!/היסטוריה/.test(w1.chips) && /אחר/.test(w1.chips), 'no "היסטוריה" chip – history is built through "אחר": ' + w1.chips);
    ok(w1.subj === 'אחר' && w1.field, 'the tile opens the builder on "אחר", with "איזה מקצוע?" ' + JSON.stringify(w1));
    await p2.evaluate(() => { W.kidId = 'k1'; wizRender(); wizGo(1); });
    ok(await p2.evaluate(() => W.step === 1 && /כתבו איזה מקצוע/.test(document.getElementById('formErr').textContent)), 'no name → it asks for one, stays on step 1');
    await p2.fill('#fOther', '  ספרדית <b> ');
    await p2.screenshot({ path: `${OUT}/build_other_field.png` });
    ok(await p2.evaluate(() => { W.subject = 'אנגלית'; wizRender(); const h = document.getElementById('wOther').classList.contains('hidden'); W.subject = 'אחר'; wizRender(); return h && !document.getElementById('wOther').classList.contains('hidden') && document.getElementById('fOther').value.includes('ספרדית'); }),
      'the field shows only with "אחר" and keeps what was typed');
    const before = await p2.evaluate(() => sets.filter(s => s.kidId === 'k1' && !s.src).length);
    await p2.evaluate(() => { $('fTopics').value = 'Saludos\nLos colores'; W.step = 4; wizRender(); });
    ok(await p2.evaluate(() => /אחר · ספרדית/.test(document.getElementById('wSummary').innerText)), 'the summary: "אחר · ספרדית"');
    await p2.evaluate(() => build());
    await p2.waitForFunction(n => sets.filter(s => s.kidId === 'k1' && !s.src).length >= n, before + 1, { timeout: 180000 }); await p2.waitForTimeout(1500);
    const so = await p2.evaluate(() => { const s = sets.find(s => s.kidId === 'k1' && !s.src && (s.topics || []).includes('Saludos'));
      return s && { subject: s.subject, other: s.other, ai: s.questions.some(q => /מקצוע: ספרדית/.test(q.explanation)), ctx: setAiCtx(s).subject, pay: setPayload(s).other, name: setName(s) }; });
    ok(so && so.subject === 'אחר' && so.other === 'ספרדית b', 'the set is under "אחר", its subject\'s name kept clean (no < >, ≤ 30): ' + JSON.stringify(so && { s: so.subject, o: so.other }));
    ok(so && so.ai && so.ctx === 'ספרדית b' && so.pay === so.other, 'every AI call was told the named subject; "more questions" / sharing keep it ' + JSON.stringify(so && { ctx: so.ctx, name: so.name, ai: so.ai, pay: so.pay }));
  }
  console.log('11. one topic → 5 chapters (11.12): every part gets its own name and focus – never two chapters with one name; the set name is not a bare word of the app');
  {
    await fetch(`${DOCS}/families/${fam}/billing/main`, { method: 'PATCH', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { credits: { integerValue: '5' } } }) });
    await p2.evaluate(() => go('kids'));
    const before = await p2.evaluate(() => sets.filter(s => s.kidId === 'k1' && !s.src).length);
    await p2.evaluate(() => { window.SFF_BUILD_TEST = null; openWizard('k1'); W.subject = 'אנגלית'; $('fTopics').value = 'מקצועות'; W.step = 4; wizRender(); build(); });
    await p2.waitForFunction(n => sets.filter(s => s.kidId === 'k1' && !s.src).length >= n, before + 1, { timeout: 180000 }); await p2.waitForTimeout(1500);
    const sp = await p2.evaluate(() => { const s = sets.find(s => s.kidId === 'k1' && !s.src && (s.topics || []).join() === 'מקצועות');
      return s && { titles: s.chapters.map(c => c.title), sname: s.sname, shown: getChapters(s).map(c => c.title),
        part: [0, 1, 2, 3].map(i => s.questions.filter(q => q.ch === i).some(q => q.question.includes(`חלק ${i + 1} מתוך 4`))), review: s.questions.some(q => q.ch === 4 && /חלק \d מתוך 4/.test(q.question)) }; });
    ok(sp && JSON.stringify(sp.titles) === JSON.stringify(['מקצועות – מה עושים', 'מקצועות · חלק 2', 'מקצועות · חלק 3', 'מקצועות – כלי עבודה', 'חזרה כללית']),
      'the parts: the AI\'s own name where it gave one, "· חלק K" where it gave none or a name another part has: ' + JSON.stringify(sp && sp.titles));
    ok(sp && new Set(sp.titles).size === sp.titles.length && JSON.stringify(sp.shown) === JSON.stringify(sp.titles), 'no two chapters with one name (and shown as saved)');
    ok(sp && sp.part.every(Boolean) && !sp.review, 'every part\'s gen call was told "part K of 4"; the review chapter was not ' + JSON.stringify(sp && sp.part));
    ok(sp && sp.sname !== 'מקצועות' && sp.sname === 'מקצועות – מה עושים', 'the set name is not "מקצועות" alone (the AI gave only that – the fallback took a part\'s name): ' + (sp && sp.sname));
  }
  console.log('12. הסברים (16.12): the box off → none; the step refused → the set without them + a server log line; a failed call → tried again, asked once; a topic whose cards fail the checks has none');
  {
    const credits = () => fetch(`${DOCS}/families/${fam}/billing/main`, { method: 'PATCH', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { credits: { integerValue: '5' } } }) });
    const run12 = async (topics, test, box = true) => { await credits(); await p2.evaluate(() => go('kids'));
      const before = await p2.evaluate(() => sets.filter(s => s.kidId === 'k1' && !s.src).length);
      await p2.evaluate(([t, x, box]) => { window.SFF_BUILD_TEST = x; openWizard('k1'); W.subject = 'מתמטיקה'; $('fTopics').value = t; W.step = 4; wizRender();
        if (!box) document.getElementById('fExpl').click(); build(); }, [topics, test || null, box]);
      await p2.waitForFunction(() => CUR_BUILD && CUR_BUILD !== 'send', null, { timeout: 60000 }); const id = await p2.evaluate(() => CUR_BUILD);
      await p2.waitForFunction(n => sets.filter(s => s.kidId === 'k1' && !s.src).length >= n, before + 1, { timeout: 180000 }); await p2.waitForTimeout(1500);
      let bd = {}; for (let i = 0; i < 30 && bd.status !== 'done'; i++) { bd = await bdoc(id) || {}; if (bd.status !== 'done') await new Promise(r => setTimeout(r, 500)); }
      const s = await p2.evaluate(t => { const s = sets.find(s => s.kidId === 'k1' && !s.src && (s.topics || []).join('\n') === t); return s && { id: s.id, explain: s.explain || null }; }, topics);
      return { bd, s }; };
    await p2.evaluate(() => { openWizard('k1'); W.subject = 'מתמטיקה'; $('fTopics').value = 'שברים'; W.step = 4; wizRender(); });
    const ui = await p2.evaluate(() => { const r = document.getElementById('wExplRow'); return { shown: !r.classList.contains('hidden') && r.getBoundingClientRect().height > 0, on: document.getElementById('fExpl').checked, txt: r.innerText }; });
    ok(ui.shown && ui.on && /להוסיף הסבר קצר לכל נושא/.test(ui.txt) && /כמו בתרגולים מהקטלוג/.test(ui.txt), 'the summary: "📘 להוסיף הסבר קצר לכל נושא", on by default ' + JSON.stringify(ui));
    await p2.screenshot({ path: `${OUT}/build_explain_box.png` });
    const en = (require('fs').readFileSync(require('path').join(__dirname, '../../public/i18n.js'), 'utf8').match(/'📘 להוסיף הסבר קצר לכל נושא': '([^']+)'/) || [])[1] || '';
    ok(/Add a short explanation/.test(en), 'English: ' + en);

    const off = await run12('שברים\nעשרוניים', null, false);
    ok(off.bd.status === 'done' && off.s && !off.s.explain && !(off.bd.steps || {}).explain, 'the box off: no explanations, no explain call');

    const stop = await run12('חזקות\nשורשים', { stopAt: 'explain' });
    const logs = (await list('serverLog')).filter(x => x.fn === 'runBuild' && x.code === 'explain');
    ok(stop.bd.status === 'done' && stop.s && !stop.s.explain, 'the explain step refused: the build is done, the set saved without explanations ' + JSON.stringify({ st: stop.bd.status, e: !!(stop.s && stop.s.explain) }));
    ok(logs.some(x => /refusal/.test(x.msg)), 'a server log line says so: ' + JSON.stringify(logs.map(x => x.msg)));

    const fail = await run12('אחוזים\nיחס', { failAt: 'explain' });
    ok(fail.bd.status === 'done' && fail.bd.testFailed && fail.s && fail.s.explain && Object.keys(fail.s.explain).length === 2, 'a failed explain call (network) is tried again with the task: the set has its explanations');
    ok(fail.bd.steps && fail.bd.steps.explain && fail.bd.steps.explain.calls === 1, `asked once (${fail.bd.steps && fail.bd.steps.explain && fail.bd.steps.explain.calls} explain call); the questions too (${fail.bd.steps && fail.bd.steps.gen && fail.bd.steps.gen.calls} gen calls)`);

    const part = await run12('מספרים שלמים\nמשוואות !noexp', null);
    ok(part.s && part.s.explain && part.s.explain['מספרים שלמים'] && !part.s.explain['משוואות !noexp'], 'a topic whose cards fail the checks (no rule) has none; the others keep theirs');
    // the app shows them like a catalog set's: 📘 on the map → the sheet
    const sh = await p2.evaluate(async id => { const s = getSet(id); openExplain(s, 'מספרים שלמים'); await new Promise(r => setTimeout(r, 400));
      const el = document.getElementById('xpSheet'), t = el && el.innerText; closeExplain(true); return { open: !!el, t }; }, part.s.id);
    ok(sh.open && /הכלל של מספרים שלמים/.test(sh.t), 'the explanation sheet opens on the AI set\'s cards');
  }
  console.log('13. the pages: kept with the set, shown to the parent only');
  {
    await p2.evaluate(() => go('kids'));
    // two pages on the phone: a picture (JPEG, like the phone's own toB64) and a one-page PDF
    await p2.evaluate(async pdf => { const c = document.createElement('canvas'); c.width = 600; c.height = 820; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 820);
      g.fillStyle = '#123'; g.font = '40px sans-serif'; g.fillText('Colors worksheet', 60, 120); for (let i = 0; i < 12; i++) g.fillRect(60, 180 + i * 50, 480, 8);
      const jpg = await new Promise(r => c.toBlob(r, 'image/jpeg', .85)), u8 = Uint8Array.from(atob(pdf), x => x.charCodeAt(0)), pb = new Blob([u8], { type: 'application/pdf' });
      openWizard('k1'); W.subject = 'אנגלית'; $('fTopics').value = 'Colors'; canImages = true;
      images.length = 0; images.push({ blob: jpg, url: URL.createObjectURL(jpg) }, { blob: pb, url: URL.createObjectURL(pb) }); W.step = 3; wizRender(); }, STO.PDF.toString('base64'));
    await p2.evaluate(() => wizToSummary()); await p2.waitForFunction(() => W.step === 4 && wizScanOk(), null, { timeout: 60000 });
    const n0 = await p2.evaluate(() => sets.length);
    await p2.evaluate(() => build());
    await p2.waitForFunction(() => CUR_BUILD && CUR_BUILD !== 'send', null, { timeout: 60000 }); const idP = await p2.evaluate(() => CUR_BUILD);
    await p2.waitForFunction(n => sets.length > n && sets.some(s => Array.isArray(s.pages)), n0, { timeout: 180000 }).catch(() => {}); await p2.waitForTimeout(1200);
    const bP = await bdoc(idP), sid = bP && bP.setId;
    const cs = sid && (await get(`families/${fam}/sets/${sid}`)).set;
    ok(bP && bP.status === 'done' && cs && Array.isArray(cs.pages) && cs.pages.length === 2, 'a build from pages: the set has set.pages ' + JSON.stringify(cs && cs.pages));
    ok(cs && cs.pages[0].type === 'image/jpeg' && cs.pages[0].w === 600 && cs.pages[0].h === 820 && cs.pages[1].type === 'application/pdf' && cs.pages[1].p === 1 && !JSON.stringify(cs.pages).includes('http'),
      'set.pages: the type, a picture\'s size, a PDF\'s pages – no address');
    const objs = await STO.listObjects(`families/${fam}/sets/${sid}/pages/`), waits = await STO.listObjects(`families/${fam}/builds/`);
    ok(objs.length === 2 && !waits.length, `Storage: 2 pages under the set, none left beside the build (${objs.join(', ')})`);
    // the parent: the row and the sheet
    await p2.evaluate(id => { curSet = getSet(id); renderReview(curSet); show('vReview'); }, sid); await p2.waitForTimeout(400);
    const row = await p2.evaluate(() => { const b = document.getElementById('rPages'); return b && !b.classList.contains('hidden') ? b.innerText.replace(/\s+/g, ' ').trim() : ''; });
    ok(/החומר שהעלינו · 2 דפים/.test(row), `the set screen: "${row}"`);
    await p2.click('#rPages'); await p2.waitForFunction(() => { const i = document.querySelector('#pgSheet .pgth img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 30000 }).catch(() => {});
    const sh = await p2.evaluate(() => ({ th: document.querySelectorAll('#pgSheet .pgth').length, img: !!(document.querySelector('#pgSheet .pgth img') || {}).naturalWidth, pdf: !!document.querySelector('#pgSheet .pgth.pdf'),
      wide: document.querySelector('#pgSheet .rsheet').scrollWidth <= document.querySelector('#pgSheet .rsheet').clientWidth + 1 }));
    ok(sh.th === 2 && sh.img && sh.pdf && sh.wide, 'the sheet: the picture as a thumbnail, the PDF as a tile, nothing out of the sheet ' + JSON.stringify(sh));
    await p2.waitForFunction(() => { const i = document.querySelector('#pgSheet .pgth img'); return i && i.naturalWidth > 0; }, null, { timeout: 20000 }).catch(() => {}); await p2.waitForTimeout(500); await p2.screenshot({ path: `${OUT}/pages_sheet_he_390.png` });
    await p2.click('#pgSheet .pgth:not(.pdf)'); await p2.waitForSelector('#pgBig img', { timeout: 10000 });
    await p2.screenshot({ path: `${OUT}/pages_big_he_390.png` });
    await p2.goBack(); await p2.waitForTimeout(500);
    ok(await p2.evaluate(() => !document.getElementById('pgBig') && !!document.getElementById('pgSheet')), "the phone's back closes the big page – the sheet stays");
    await p2.goBack(); await p2.waitForTimeout(500);
    ok(await p2.evaluate(() => !document.getElementById('pgSheet') && !document.getElementById('vReview').classList.contains('hidden')), "the phone's back again closes the sheet – the set screen stays");
    await p2.setViewportSize({ width: 320, height: 640 }); await p2.click('#rPages'); await p2.waitForSelector('#pgSheet .pgth img', { timeout: 20000 }).catch(() => {});
    ok(await p2.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelector('#pgSheet .rsheet').scrollWidth <= document.querySelector('#pgSheet .rsheet').clientWidth + 1), '320 px: no side scroll');
    await p2.waitForFunction(() => { const i = document.querySelector('#pgSheet .pgth img'); return i && i.naturalWidth > 0; }, null, { timeout: 20000 }).catch(() => {}); await p2.waitForTimeout(500); await p2.screenshot({ path: `${OUT}/pages_sheet_he_320.png` }); await p2.evaluate(() => closePages()); await p2.setViewportSize({ width: 390, height: 844 });
    // an older set (no set.pages) shows no row
    ok(await p2.evaluate(() => { const s = sets.find(x => !x.pages && !x.demo && !x.reinf); if (!s) return true; curSet = s; renderReview(s); return document.getElementById('rPages').classList.contains('hidden'); }), 'a set with no pages: no row');
    // English
    for (const w of [390, 320]) {
      const ec = await b.newContext({ viewport: { width: w, height: 760 } }), e = await ec.newPage(); e.on('pageerror', x => errs.push('en: ' + x.message));
      await ec.addInitScript(() => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; window.SFF_AI_ENABLED = true;
        window.SFF_TEST_GOOGLE = { sub: 'bld1', email: 'bld1@t.local', email_verified: true, name: 'הורה' }; localStorage.setItem('sff_lang', 'en'); });
      await e.goto('http://localhost:8765/', { waitUntil: 'load' }); await e.waitForTimeout(2500); if (await e.$('#fbGo')) await e.click('#fbGo');
      await e.waitForFunction(id => window.SFF_ROLE && typeof sets !== 'undefined' && sets.some(s => s.id === id), sid, { timeout: 30000 });
      await e.evaluate(id => { curSet = getSet(id); renderReview(curSet); show('vReview'); }, sid); await e.waitForTimeout(500);
      const t = await e.evaluate(() => document.getElementById('rPages').innerText.replace(/\s+/g, ' ').trim());
      await e.click('#rPages'); await e.waitForSelector('#pgSheet .pgth img', { timeout: 20000 }).catch(() => {});
      const st = await e.evaluate(() => document.getElementById('pgSheet').innerText);
      ok(/The material we uploaded · 2 pages/.test(t) && /Only those who manage the family see the pages/.test(st) && !/[\u0590-\u05FF]{3}/.test(st.replace(/[^\n]*\n/, '')), `en ${w}: "${t}"`);
      await e.waitForFunction(() => { const i = document.querySelector('#pgSheet .pgth img'); return i && i.naturalWidth > 0; }, null, { timeout: 20000 }).catch(() => {}); await e.waitForTimeout(500); await e.screenshot({ path: `${OUT}/pages_sheet_en_${w}.png` }); await ec.close();
    }
    // an update with pages: added after the set's own
    const upd = await p2.evaluate(async id => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; c.getContext('2d').fillRect(0, 0, 50, 50);
      const jpg = await new Promise(r => c.toBlob(r, 'image/jpeg', .8));
      try { return await window.__sffAI.update({ setId: id, input: { topics: ['Animals'], more: [], del: [], scan: { detected_topics: ['Animals'], styles: '', difficulty: '', scope: [], files: 1 } }, keepBlobs: [jpg] }); } catch (e) { return { err: e.code }; } }, sid);
    let us = null; for (let k = 0; k < 120; k++) { await new Promise(r => setTimeout(r, 1500)); us = (await get(`families/${fam}/sets/${sid}`)).set; if (us && us.pages && us.pages.length === 3) break; }
    ok(upd && upd.buildId && us && us.pages.length === 3 && us.pages[2].n === 2 && us.pages[2].w === 400 && (await STO.listObjects(`families/${fam}/sets/${sid}/pages/`)).length === 3,
      'an update with pages: its page is added to the set\'s list (n 2) ' + JSON.stringify(upd && upd.err));
    // who may read them
    const mine = await p2.evaluate(async id => { try { const r = await window.__sffAI.page(id, 0); return r.type + ':' + (r.data.length > 100); } catch (e) { return 'err ' + e.code; } }, sid);
    ok(mine === 'image/jpeg:true', 'the parent reads a page: ' + mine);
    const anon = await (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) })).json();
    const kidTry = await (await fetch(`http://127.0.0.1:5001/${PROJ}/europe-west1/setPage`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + anon.idToken }, body: JSON.stringify({ data: { famId: fam, setId: sid, n: 0 } }) })).json();
    ok(kidTry.error && /PERMISSION/.test(kidTry.error.status), "a kid's phone (an anonymous sign-in) is refused: " + (kidTry.error && kidTry.error.status));
    const sc = await b.newContext(), sp = await sc.newPage();
    await sc.addInitScript(() => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; window.SFF_TEST_GOOGLE = { sub: 'strg', email: 'strg@t.local', email_verified: true, name: 'זר' }; localStorage.setItem('sff_lang', 'he'); });
    await sp.goto('http://localhost:8765/', { waitUntil: 'load' }); await sp.waitForTimeout(2500); if (await sp.$('#fbGo')) await sp.click('#fbGo'); await sp.waitForFunction(() => window.SFF_ROLE && window.__sffAI, null, { timeout: 30000 });
    const strg = await sp.evaluate(async ([f, id]) => { const F = window.__sffFamily, was = F.famId; F.famId = f; try { await window.__sffAI.page(id, 0); return 'read'; } catch (e) { return e.code; } finally { F.famId = was; } }, [fam, sid]);
    ok(strg !== 'read', 'a parent of another family is refused: ' + strg); await sc.close();
    const open = await STO.openRead(`families/${fam}/sets/${sid}/pages/0`);
    ok(open.every(c => c !== 200), 'the bucket itself is closed to a phone (storage.rules): ' + open.join(','));
  }
  console.log("6. a build in a teacher's group");
  {
    const tc = await b.newContext({ viewport: { width: 390, height: 844 } }); const t = await tc.newPage(); t.on('pageerror', e => errs.push('teacher: ' + e.message));
    await tc.addInitScript(() => { window.SFF_TEACH_LINKS = true; window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; window.SFF_FAKE_AI = true;
      window.SFF_AI_ENABLED = true; window.SFF_TEST_GOOGLE = { sub: 'bldT', email: 'bldt@t.local', email_verified: true, name: 'מורה' }; localStorage.setItem('sff_lang', 'he'); });
    await t.goto('http://localhost:8765/teach', { waitUntil: 'load' }); await t.waitForSelector('#fbGo'); await t.click('#fbGo'); await t.waitForSelector('#tsClass'); await t.click('#tsClass');
    await t.fill('#tsName', "ד'2 – אנגלית"); await t.click('#tsGo'); await t.waitForFunction(() => window.SFF_KIND === 'class' && typeof sample !== 'undefined' && sample, null, { timeout: 30000 }); await t.waitForTimeout(1200);
    const cid = await t.evaluate(() => window.__sffFamily.famId), uid = await t.evaluate(() => window.SFF_UID), mk = await t.evaluate(() => monthKeyIL());
    await t.evaluate(() => { openWizard(null); W.subject = 'אנגלית'; wizRender(); }); await t.waitForTimeout(1200);
    ok(await t.evaluate(() => /🏫/.test(document.getElementById('wKids').innerText) && !document.getElementById('quotaLine').classList.contains('hidden') && /נשארו 5 בניות החודש/.test(document.getElementById('quotaLine').innerText)),
      'the wizard in a group: built for the group, "נשארו 5 בניות החודש"');
    await t.screenshot({ path: `${OUT}/build_group_quota.png` });
    await t.evaluate(() => { document.getElementById('fTopics').value = 'Colors\nAnimals'; W.step = 4; wizRender(); build(); });
    await t.waitForFunction(() => sets.some(s => s.grp && !s.to), null, { timeout: 180000 }).catch(() => {});
    const g = (await list(`families/${cid}/sets`)).map(d => d.set).find(x => x && x.grp);
    ok(g && !('kidId' in g) && !('name' in g) && g.questions.length > 0, "the set is the group's: no kid's id or name, " + (g && g.questions.length) + ' questions');
    ok(g && !g.pages && !(await STO.listObjects(`families/${cid}/`)).length, "a group's set keeps no pages");
    const tu = await get(`teachers/${uid}/usage/${mk}`);
    ok(tu && tu.builds === 1 && tu.usd > 0 && !(await get(`families/${cid}/usage/${mk}`)), `counted on the teacher: 1 build, $${tu && tu.usd && tu.usd.toFixed(3)} – nothing on the group`);
    await t.evaluate(id => asgOpen(id), g && g.id); await t.waitForSelector('#tDlg .aradio', { timeout: 5000 });
    await t.evaluate(() => { asgNext2(); ASG.due = isoDay(5); asgSave(); }); await t.waitForTimeout(2500);
    const after = (await list(`families/${cid}/sets`)).map(d => d.set).find(x => x && g && x.id === g.id);
    ok(after && after.to === 'all' && after.due && after.grp, 'given out as an assignment to the whole group – the same set, not a copy');
    ok(g && g.explain && Object.keys(g.explain).length === 2 && after && after.explain && Object.keys(after.explain).length === 2, 'a group\'s set has explanations too, and the assignment keeps them');
    await tc.close();
  }
  ok(!errs.length, 'no page errors ' + JSON.stringify(errs));
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
