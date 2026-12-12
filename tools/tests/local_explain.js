// Explanation cards ("הסברים" – the parent's tick in the build form): the build (build-core.js buildSet → explainSet) puts a few
// short cards on each chapter, an independent check drops a wrong one, and a step that cannot be done leaves the set without
// them; the app shows a 📖 on the stations that have cards, the cards one at a time, and the station from the last one. A set
// without cards is the set as before (no 📖, no legend line). The tick is in the form's last step – never for a focused build.
// Usage: the app served on 8765 (APP=… for another) → node tools/tests/local_explain.js   (OUT=dir for screenshots)
const { chromium } = require('playwright'); const path = require('path');
const core = require('../../public/build-core.js');
const APP = process.env.APP || 'http://localhost:8765/', OUT = process.env.OUT || '';
const bad = []; const ok = (c, m) => { if (!c) bad.push(m); };

// ---- 1. the build, with a made-up AI -------------------------------------------------------------------------------
const I0 = { name: 'נועה', gi: 3, subject: 'מתמטיקה', topics: ['שברים', 'כפל'], perRound: 5, kidId: 'k1', dailyGoal: 2, examDate: '',
  chapters: [{ title: 'שברים', topics: ['שברים'], count: 5 }, { title: 'כפל', topics: ['כפל'], count: 5 }] };
function fake(o = {}) { const calls = [];
  const ask = async (step, d) => { calls.push(step);
    const q = (t, k) => ({ topic: t, question: `${t} ${k}`, options: [`נכון ${t}${k}`, 'לא א', 'לא ב', 'לא ג'], answer: 0, explanation: 'כי כן', core: false, emoji: '🍎', scene: [{ e: '🍎', x: 50, y: 50, s: 30 }] });
    if (step === 'gen') { const out = []; let k = calls.length * 10; for (const [t, n] of Object.entries(d.quota)) for (let j = 0; j < n; j++) out.push(q(t, k++)); return { title: '', set_name: '', questions: out }; }
    if (step === 'pics') return { items: [] };
    if (step === 'solve') return { results: d.questions.map(x => ({ i: x.i, pick: 0, multiple_correct: false, problem: '' })) };
    if (step === 'review') return { flags: [] };
    if (step === 'explain') { if (o.explain) return o.explain(d);
      return { cards: [{ title: `מהו ${d.chapter.title}?`, text: `הסבר על ${d.chapter.title}: 3/4 הם שלושה רבעים.`, example: '1/2 + 1/2 = 1', emoji: '🍕' },
        { title: d.chapter.i === 1 ? 'שגוי' : 'עוד רעיון', text: 'עוד הסבר קצר.', example: '', emoji: '' }, { title: 'ארוך '.repeat(20), text: 'x', example: '', emoji: '' }] }; }
    if (step === 'explcheck') { if (o.check) return o.check(d); return { flags: d.cards.filter(c => c.title === 'שגוי').map(c => ({ i: c.i, kind: 'wrong', note: 'טעות' })) }; }
    return {}; };
  return { ask, calls }; }
async function builds() {
  let f = fake(), s = await core.buildSet({ ...I0 }, f.ask);
  ok(!f.calls.includes('explain') && s.chapters.every(c => !('cards' in c)), 'no tick: no explain step, chapters as before');
  ok(JSON.stringify(s.chapters) === JSON.stringify(I0.chapters), 'no tick: the chapters are the form\'s own');
  const prog = []; f = fake(); s = await core.buildSet({ ...I0, explain: true }, f.ask, { progress: (id, st, d) => prog.push([id, st, d || '']) });
  ok(prog.some(x => x[0] === 'qa' && x[1] === 'run' && /📖 הסברים · פרק 2 מתוך 2/.test(x[2])) && /📖 3 הסברים$/.test(prog[prog.length - 1][2]) && prog[prog.length - 1][1] === 'done' && new Set(prog.map(x => x[0])).size === 4,
    'the build screen: the cards inside its last step (no fifth step): ' + JSON.stringify(prog.slice(-2)));
  ok(f.calls.filter(x => x === 'explain').length === 2 && f.calls.filter(x => x === 'explcheck').length === 1, 'tick: one explain a chapter + one check: ' + f.calls.join(','));
  ok(f.calls.indexOf('explain') > f.calls.lastIndexOf('review'), 'the cards are written after the questions were checked');
  ok(s.chapters[0].cards.length === 2 && s.chapters[1].cards.length === 1, 'the over-long card and the flagged card are dropped: ' + JSON.stringify(s.chapters.map(c => (c.cards || []).length)));
  ok(s.chapters[0].cards[0].e === '🍕' && !('ex' in s.chapters[0].cards[1]) && !('e' in s.chapters[0].cards[1]), 'a card keeps only what it has');
  ok(/⁦/.test(s.chapters[0].cards[0].x), 'math inside a Hebrew card is isolated');
  ok(s.questions.length === 10 && s.chapters[0].title === 'שברים' && s.chapters[0].count === 5, 'the set itself is the same');
  f = fake(); s = await core.buildSet({ ...I0, explain: true, reinf: 's1', mat: ['a → b'] }, f.ask);
  ok(!f.calls.includes('explain'), 'a focused build never gets cards');
  // a step that cannot be done (refused / too long: not a control error) → the set without cards
  f = fake({ explain: () => { throw Object.assign(new Error('refusal'), { code: 'refusal' }); } }); s = await core.buildSet({ ...I0, explain: true }, f.ask);
  ok(s.questions.length === 10 && s.chapters.every(c => !c.cards), 'a refused explain step: the set is built, no cards');
  // out of budget at the cards: the set is ready – it goes out without them
  f = fake({ check: () => { throw Object.assign(new Error('family_budget'), { code: 'family_budget', ctl: true }); } }); s = await core.buildSet({ ...I0, explain: true }, f.ask);
  ok(s.questions.length === 10 && s.chapters.every(c => !c.cards), 'the budget ends at the check: no unchecked card is kept');
  // a hand-over / a network error (control) is never swallowed – the build goes on from its log
  f = fake({ explain: () => { throw Object.assign(new Error('yield'), { code: 'yield', ctl: true }); } }); let thrown = '';
  try { await core.buildSet({ ...I0, explain: true }, f.ask); } catch (e) { thrown = e.code; }
  ok(thrown === 'yield', 'a control error goes up: ' + thrown);
  // cleanCards: sizes, no markup, at most CARD_MAX, an emoji only
  const cc = core.cleanCards([{ t: 'א', x: 'ב <b>ג</b>' }, { title: 'ד', text: 'ה', emoji: 'abc' }, null, { t: '', x: 'ו' }, { t: 'ז', x: 'ח' }, { t: 'ט', x: 'י' }, { t: 'כ', x: 'ל' }]);
  ok(cc.length === core.CARD_MAX && !/[<>]/.test(cc[0].x) && !('e' in cc[1]), 'cleanCards: ' + JSON.stringify(cc));
  ok(core.cleanCards(null).length === 0 && core.cleanCards('x').length === 0, 'cleanCards of nothing');
}

// ---- 2. the app ----------------------------------------------------------------------------------------------------
async function app(b, lang) {
  const p = await (await b.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: OUT ? 2 : 1 })).newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(l => localStorage.setItem('sff_lang', l), lang);
  await p.goto(APP, { waitUntil: 'load' }); await p.waitForTimeout(1800);
  await p.evaluate(() => { document.getElementById('fbLogin')?.remove(); document.getElementById('sffLoad')?.remove(); });
  const T = `[${lang}] `;
  const r = await p.evaluate(async () => {
    const out = {}; kids.push({ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A' });
    const S = applyImport(await loadShare('math4'), kidById('k1')).set; out.id = S.id;
    if (!S.chapters) S.chapters = getChapters(S).map(c => ({ title: c.title, topics: c.topics, count: c.qs.length }));
    openRoad(S.id); await new Promise(r => setTimeout(r, 200));
    out.before = { stx: document.querySelectorAll('#rdMap .stx').length, legend: !!document.querySelector('.rdxp'), svg: document.querySelector('#rdMap svg').outerHTML };
    S.chapters[0].cards = [{ t: 'מהו מספר גדול?', x: 'במספר גדול כל ספרה שווה לפי המקום שלה: 4,000 הם ארבעה אלפים.', ex: '4,321 = 4,000 + 300 + 20 + 1', e: '🔢' }, { t: 'רעיון שני', x: 'הסבר שני.' }, { t: 'רעיון שלישי', x: 'הסבר שלישי.', ex: '7 × 8 = 56' }];
    S.chapters[2].cards = [{ t: 'כרטיס יחיד', x: 'רק אחד.' }, { t: '', x: 'בלי כותרת' }];
    renderRoad(); await new Promise(r => setTimeout(r, 200));
    out.after = { stx: document.querySelectorAll('#rdMap .stx').length, legend: (document.querySelector('.rdxp') || {}).textContent || '', st: document.querySelectorAll('#rdMap .st').length };
    out.sameSt = document.querySelectorAll('#rdMap .st').length;
    out.n = [chCards(S, 0).length, chCards(S, 1).length, chCards(S, 2).length, chCards(S, -1).length, chCards(S, 99).length];
    return out;
  });
  ok(r.before.stx === 0 && !r.before.legend, T + 'no cards: no 📖, no legend line');
  ok(r.after.stx === 2 && r.after.legend, T + 'two stations with cards get a 📖 + one legend line: ' + JSON.stringify(r.after));
  ok(JSON.stringify(r.n) === '[3,0,1,0,0]', T + 'chCards: ' + r.n);
  if (lang === 'en') ok(/short explanation/i.test(r.after.legend), T + 'the legend in English: ' + r.after.legend);
  // without cards the map is the map as before: take the cards off and compare
  const same = await p.evaluate(async svg0 => { const S = sets[sets.length - 1]; const keep = S.chapters.map(c => c.cards); S.chapters.forEach(c => delete c.cards); renderRoad();
    await new Promise(r => setTimeout(r, 200));          // the English layer, as for the first picture
    const eq = document.querySelector('#rdMap svg').outerHTML === svg0; S.chapters.forEach((c, i) => { if (keep[i]) c.cards = keep[i]; }); renderRoad(); await new Promise(r => setTimeout(r, 200)); return eq; }, r.before.svg);
  ok(same, T + 'a set without cards: the map byte for byte as before');
  if (OUT) await p.screenshot({ path: path.join(OUT, `explain-map-${lang}.png`) });
  // the 📖 opens the cards (never the game)
  await p.locator('#rdMap .stx').first().click(); await p.waitForTimeout(350);
  let v = await p.evaluate(() => ({ sheet: !!document.getElementById('cardSheet'), game: !document.getElementById('vGame')?.classList.contains('hidden') && !!G && !!G.qs, t: document.querySelector('.cdt')?.textContent, x: document.querySelector('.cdx')?.textContent,
    ex: document.querySelector('.cdex')?.textContent, dots: document.querySelectorAll('.cddots i').length, on: [...document.querySelectorAll('.cddots i')].findIndex(i => i.classList.contains('on')),
    nav: [...document.querySelectorAll('#cdNav button')].map(b => b.textContent), road: !document.getElementById('vRoad').classList.contains('hidden'),
    fits: (() => { const s = document.querySelector('#cardSheet .rsheet').getBoundingClientRect(); return s.left >= 0 && s.right <= innerWidth + .5 && s.bottom <= innerHeight + .5 && document.documentElement.scrollWidth <= innerWidth; })(),
    font: Math.min(...[...document.querySelectorAll('.cdt,.cdx,.cdex,#cdNav button')].map(e => parseFloat(getComputedStyle(e).fontSize))) }));
  ok(v.sheet && v.road && v.t === 'מהו מספר גדול?' && /4,000/.test(v.x) && /4,321/.test(v.ex), T + 'the first card (the content stays as written): ' + JSON.stringify(v));
  ok(v.dots === 3 && v.on === 0 && v.nav.length === 1 && v.fits && v.font >= 15, T + 'dots, one button, inside the screen, readable: ' + JSON.stringify(v));
  if (lang === 'en') ok(v.nav[0] === 'Next', T + 'Next: ' + v.nav);
  if (OUT) await p.screenshot({ path: path.join(OUT, `explain-card-${lang}.png`) });
  await p.click('#cdNext'); await p.waitForTimeout(80);
  v = await p.evaluate(() => ({ t: document.querySelector('.cdt').textContent, ex: !!document.querySelector('.cdex'), emo: !!document.querySelector('.cdemo'), nav: document.querySelectorAll('#cdNav button').length }));
  ok(v.t === 'רעיון שני' && !v.ex && !v.emo && v.nav === 2, T + 'the second card, no example / emoji, back + next: ' + JSON.stringify(v));
  await p.click('#cdNav .ghost'); await p.waitForTimeout(60); ok(await p.evaluate(() => document.querySelector('.cdt').textContent) === 'מהו מספר גדול?', T + 'back to the first');
  await p.click('#cdNext'); await p.click('#cdNext'); await p.waitForTimeout(80);
  v = await p.evaluate(() => ({ play: document.getElementById('cdPlay')?.textContent, next: !!document.getElementById('cdNext') }));
  ok(v.play && !v.next, T + 'the last card offers the station: ' + JSON.stringify(v)); if (lang === 'en') ok(/Practise/.test(v.play), T + v.play);
  const h0 = await p.evaluate(() => history.length);
  await p.click('#cdPlay'); await p.waitForTimeout(500);
  v = await p.evaluate(() => ({ sheet: !!document.getElementById('cardSheet'), ch: G && G.ch, road: !document.getElementById('vRoad').classList.contains('hidden'), hist: history.length }));
  ok(!v.sheet && v.ch === 0 && !v.road && v.hist === h0, T + 'the station\'s game starts; reading counted nothing: ' + JSON.stringify(v));
  // ✕, a tap outside and the phone's back close it; a chapter with one card: no dots, straight to "practise"
  await p.evaluate(() => { try { quitGame(true); } catch (e) {} openRoad(sets[sets.length - 1].id); }); await p.waitForTimeout(300);
  await p.evaluate(() => { const S = sets[sets.length - 1]; openCards(S.id, 2); }); await p.waitForTimeout(200);
  v = await p.evaluate(() => ({ dots: document.querySelectorAll('.cddots i').length, play: !!document.getElementById('cdPlay'), t: document.querySelector('.cdt')?.textContent }));
  ok(v.dots === 0 && v.play && v.t === 'כרטיס יחיד', T + 'one card (the one without a heading is dropped): ' + JSON.stringify(v));
  await p.goBack().catch(() => {}); await p.waitForTimeout(400);
  v = await p.evaluate(() => ({ sheet: !!document.getElementById('cardSheet'), road: !document.getElementById('vRoad').classList.contains('hidden') }));
  ok(!v.sheet && v.road, T + 'the phone\'s back closes the cards and stays on the map: ' + JSON.stringify(v));
  await p.evaluate(() => { const S = sets[sets.length - 1]; openCards(S.id, 0); }); await p.waitForTimeout(150); await p.click('#cardSheet .rsx'); await p.waitForTimeout(300);
  ok(!(await p.$('#cardSheet')), T + '✕ closes');
  await p.evaluate(() => { const S = sets[sets.length - 1]; openCards(S.id, 1); }); ok(!(await p.$('#cardSheet')), T + 'a chapter without cards opens nothing');
  // the form's tick: off by default, sent only when ticked, hidden for a focused build
  const w = await p.evaluate(async () => { const o = {}; W = { step: 4, kidId: 'k1', subject: 'מתמטיקה', edited: {}, chapters: null, chKey: '', chEdited: {}, scan: null };
    document.getElementById('fTopics').value = 'שברים\nכפל'; wizSummary();
    const box = document.getElementById('fExplain'), lab = document.getElementById('wExplain');
    o.off = !box.checked && !lab.classList.contains('hidden') && !lab.classList.contains('on');
    box.checked = true; box.dispatchEvent(new Event('change')); o.on = W.explain === true && lab.classList.contains('on');
    wizSummary(); o.kept = box.checked && W.explain === true;
    o.text = lab.querySelector('.t').textContent;
    W.reinf = 's1'; wizSummary(); o.reinf = lab.classList.contains('hidden') && W.explain === false; delete W.reinf;
    W.explain = false; wizSummary(); o.reset = !box.checked;
    return o; });
  ok(w.off && w.on && w.kept && w.reinf && w.reset, T + 'the tick in the form: ' + JSON.stringify(w));
  if (lang === 'en') { await p.waitForTimeout(300); const t = await p.evaluate(() => document.getElementById('wExplain').textContent); ok(/Short explanations/.test(t) && !/[֐-׿]/.test(t), T + 'the tick in English: ' + t); }
  ok(!errs.length, T + 'page errors: ' + errs.join(' | '));
  await p.context().close();
}
(async () => {
  await builds();
  const b = await chromium.launch();
  for (const lang of ['he', 'en']) await app(b, lang);
  await b.close();
  console.log(bad.length ? 'FAIL\n' + bad.join('\n') : 'OK local_explain');
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
