// Chapters with one name (11.12, the owner: an AI set of one topic – "מקצועות" – had 4 chapters named "מקצועות" + "חזרה כללית";
// nobody could tell them apart on the map, the chapter list or the tracking): an existing set is SHOWN "מקצועות · חלק 1–4" (English
// "· Part 1–4") – the set itself and its history (kept by chapter number) never change; a chapter the parent adds never makes a
// second chapter with one name (chapterChange – an update); build-core's helpers (chParts / uniqTitles / partTitle / snameBuild, SN_APP in cleanSname).
// Usage: the app served on 8765 → node tools/tests/local_chapter_parts.js   (OUT= screenshots)
const { chromium } = require('playwright');
const OUT = process.env.OUT;
(async () => {
  const b = await chromium.launch(); const errs = [], pageErrs = [];
  const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
  const T = 'מקצועות', mkQ = (ch, k) => ({ topic: T, question: `שאלה ${ch}.${k}`, options: ['נכון', 'לא1', 'לא2', 'לא3'], answer: 0, explanation: 'כי', ch });
  const set = { id: 'sJobs', kidId: 'k1', name: 'דנה', grade: 3, subject: 'אנגלית', sname: 'מקצועות', topics: [T],
    chapters: [0, 1, 2, 3].map(() => ({ title: T, topics: [T], count: 4 })).concat([{ title: 'חזרה כללית', topics: [T], count: 4 }]),
    questions: [0, 1, 2, 3, 4].flatMap(ch => [0, 1, 2, 3].map(k => mkQ(ch, k))), examDate: '', dailyGoal: 2, perRound: 4, qa: {}, created: Date.now() };
  for (const lang of ['he', 'en']) {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    p.on('pageerror', e => pageErrs.push(e.message));
    await p.addInitScript(([s, l]) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('sff_lang', l);
      localStorage.setItem('sff_kids', JSON.stringify([{ id: 'k1', name: 'דנה', grade: 3, color: '#FF5C8A' }])); localStorage.setItem('sff_sets', JSON.stringify([s]));
      localStorage.setItem('sff_history', JSON.stringify([{ at: Date.now() - 864e5, kidId: 'k1', kid: 'דנה', subject: 'אנגלית', grade: 3, setId: 'sJobs', ch: 1, right: 4, n: 4, mode: 'choice', topics: {} }])); } }, [set, lang]);
    await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(1800); await p.evaluate(() => document.getElementById('fbLogin')?.remove());
    const W = lang === 'en' ? 'Part' : 'חלק';
    const r = await p.evaluate(() => { const s = getSet('sJobs'); const C = getChapters(s); renderReview(s);
      return { titles: C.map(c => c.title), raw: s.chapters.map(c => c.title), done: [...chaptersDone(s)], review: document.getElementById('vReview').innerText }; });
    const want = [1, 2, 3, 4].map(n => `${T} · ${W} ${n}`);
    ok(want.every((w, i) => r.titles[i] === w) && r.titles.length === 5 && new Set(r.titles).size === 5, `${lang}: shown ${JSON.stringify(r.titles)}`);
    ok(r.raw.slice(0, 4).every(t => t === T), `${lang}: the set itself is unchanged (its chapters keep "${T}")`);
    ok(r.done.length === 1 && r.done[0] === 1, `${lang}: history by chapter number – chapter 2 is still the one passed`);
    ok(want.every(w => r.review.includes(w)), `${lang}: the chapter list on the practice screen shows each part`);
    if (OUT) await p.screenshot({ path: `${OUT}/parts_review_${lang}.png`, fullPage: true });
    await p.evaluate(() => { openRoad('sJobs'); }); await p.waitForTimeout(800);
    const map = await p.evaluate(() => document.getElementById('vRoad').innerText);
    ok(want.every(w => map.includes(w)) || want.every(w => map.includes(w.split(' · ')[1])), `${lang}: the map tells the stations apart`);
    if (OUT) await p.screenshot({ path: `${OUT}/parts_map_${lang}.png` });
    if (lang === 'he') {
      // a chapter an update adds with a name the set already has → no two chapters with one name (chapterChange; the old one keeps its name)
      const a = await p.evaluate(() => { const s = JSON.parse(JSON.stringify(getSet('sJobs'))); const n0 = s.chapters.length;
        chapterChange(s, { add: [{ title: 'צבעים', topics: ['צבעים'], qs: [{ question: 'q1', topic: 'צבעים' }] }, { title: 'צבעים', topics: ['צבעים'], qs: [{ question: 'q2', topic: 'צבעים' }] }], at: 1 });
        return s.chapters.map(c => c.title).slice(n0 - 1); });
      ok(a.filter(t => /^צבעים/.test(t)).length === 2 && new Set(a).size === a.length && a.some(t => /· חלק \d/.test(t)), 'an update adding a name already there → "· חלק N" ' + JSON.stringify(a));
      const h = await p.evaluate(() => ({ parts: chParts([{ title: 'א', topics: ['א'] }, { title: 'ב', topics: ['ב'] }, { title: 'א + ב', topics: ['א', 'ב'] }, { title: 'ב + א', topics: ['ב', 'א'] }, { title: 'חזרה כללית', topics: ['א', 'ב'] }]),
        pg: uniqTitles(["X · עמ' 5", 'X', 'Y']), app: ['מקצועות', 'המקצועות', 'נושאים', 'תרגול', 'מקצועות ועבודות (Jobs)'].map(x => SN_APP.test(x)),
        clean: cleanSname('מקצועות', ['מקצועות']), clean2: cleanSname('מקצועות ועבודות (Jobs)', ['מקצועות', 'What is his job? jobs', 'עבודות']),
        fb: snameBuild(['מקצועות'], ['מקצועות – מה עושים', 'מקצועות · חלק 2'], 'אנגלית'), fb2: snameBuild(['מקצועות'], ['מקצועות · חלק 1'], 'אנגלית'), fb3: snameBuild(['שברים'], [], 'מתמטיקה'),
        pt: [partTitle('מקצועות – כלים', 'מקצועות', []), partTitle('מקצועות', 'מקצועות', []), partTitle('', 'מקצועות', []), partTitle('א'.repeat(40), 'מקצועות', []), partTitle('מקצועות – כלים', 'מקצועות', ['מקצועות – כלים'])] }));
      ok(JSON.stringify(h.parts) === JSON.stringify([null, null, { k: 1, m: 2 }, { k: 2, m: 2 }, null]), 'chParts: chapters of the same topics are parts K of M ("א + ב" = "ב + א"), the review apart ' + JSON.stringify(h.parts));
      ok(h.pg[0] === "X · חלק 1 · עמ' 5" && h.pg[1] === 'X · חלק 2' && h.pg[2] === 'Y', 'uniqTitles: the part before the book pages ' + JSON.stringify(h.pg));
      ok(h.app.join() === 'true,true,true,true,false' && h.clean === '' && h.clean2 === 'מקצועות ועבודות (Jobs)', 'the set name: never a word of the app alone; "מקצועות ועבודות (Jobs)" kept (its words are in the questions)');
      ok(h.fb === 'מקצועות – מה עושים' && h.fb2 === 'מקצועות · אנגלית' && h.fb3 === 'שברים', 'the fallback name: a part\'s own name, else "<topic> · <subject>"; any other topic as before ' + JSON.stringify([h.fb, h.fb2, h.fb3]));
      ok(h.pt.join('|') === 'מקצועות – כלים||||', 'partTitle: only a short own name, never the topic alone, empty, long or another chapter\'s');
    }
    await p.context().close();
  }
  ok(!pageErrs.length, 'no page errors ' + JSON.stringify(pageErrs));
  await b.close(); if (errs.length) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
