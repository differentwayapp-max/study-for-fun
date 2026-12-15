// Vocabulary builds (build-core): a chapter with words (chapters[].items – the list the parent confirmed after the scan) asks
// the AI for exactly those words, takes nothing from the pool, keeps only answers from the list (matOnly); a word that got no
// question (the fake AI skips words marked "*") gets its own questions in a second "fill" call; wordHits ignores vowel marks
// (Arabic harakat, Hebrew niqqud) and case; the result reports the words and any still missing; a build with no words is
// unchanged (no words / dir / fill sent).   Usage: node tools/tests/local_vocab_core.js
const core = require('../../public/build-core.js');
const errs = []; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
const mkq = (topic, question, a, wrong) => ({ topic, question, options: [a, ...wrong], answer: 0, explanation: 'כך כתוב ברשימה', core: false, emoji: '📖', scene: [{ e: '📖', x: 50, y: 50, s: 30 }] });
function fake(log) {
  return async (step, d) => {
    log.push({ step, d: JSON.parse(JSON.stringify(d)) });
    if (step === 'gen') {
      const tp = d.chapter.topics[0];
      if (d.words) { const out = [];
        for (const x of d.words) { if (/\*/.test(x.w) && !d.fill) continue;
          const o = d.words.filter(y => y !== x).slice(0, 3); while (o.length < 3) o.push({ w: 'אחר' + o.length, t: 'אחר' + o.length });
          out.push(mkq(tp, `מה פירוש ${x.w}?`, x.t, o.map(y => y.t)), mkq(tp, `איך אומרים "${x.t}"?`, x.w, o.map(y => y.w))); }
        out.push(mkq(tp, 'מילה מבחוץ?', 'ירח', ['שמש', 'כוכב', 'ענן']));          // a word not in the list – matOnly drops it
        return { title: '', set_name: '', questions: out }; }
      const out = []; for (const [t, n] of Object.entries(d.quota)) for (let k = 0; k < n; k++) out.push(mkq(t, `${t} ${k + 1}?`, `נכון ${k}`, [`לא ${k}א`, `לא ${k}ב`, `לא ${k}ג`]));
      return { title: '', set_name: '', questions: out };
    }
    if (step === 'pics') return { items: (d.items || []).map(x => ({ i: x.i, scene: [{ e: '📖', x: 50, y: 50, s: 30 }], question: x.question, options: x.options, explanation: 'כך כתוב' })) };
    if (step === 'solve') return { results: (d.questions || []).map(x => ({ i: x.i, pick: 0, multiple_correct: false, problem: '' })) };
    if (step === 'review') return { flags: [] };
    if (step === 'fix') return { items: [] };
    return {};
  };
}
(async () => {
  const words = 'بَيْت=בית,مَدْرَسَة=בית ספר,كِتَاب*=ספר,قَلَم=עט,مُعَلِّم=מורה,طَالِب*=תלמיד'.split(',').map(x => { const [w, t] = x.split('='); return { w, t }; });
  const I = { name: 'נועה', gi: 4, subject: 'ערבית', topics: ['אוצר מילים'], perRound: 10, kidId: 'k1', examDate: '', dailyGoal: 2,
    chapters: [{ title: 'אוצר מילים · חלק 1', topics: ['אוצר מילים'], count: 6, items: words.slice(0, 3) }, { title: 'אוצר מילים · חלק 2', topics: ['אוצר מילים'], count: 6, items: words.slice(3) }],
    vocab: { dir: 'from', lang: 'ערבית' }, text: '', files: 0 };
  const log = []; let poolAsked = 0;
  const set = await core.buildSet(I, fake(log), { pool: async () => { poolAsked++; return [{ q: 1 }]; }, rand: () => 0.5 });
  const gens = log.filter(x => x.step === 'gen');
  ok(gens.length === 4, `gen: one call per chapter + one "fill" per chapter with a skipped word (${gens.length})`);
  ok(gens.slice(0, 2).every(g => g.d.words && g.d.words.length === 3 && g.d.dir === 'from' && g.d.wlang === 'ערבית' && !g.d.fill), 'each chapter sends its own words, the direction and the language');
  const fills = gens.slice(2);
  ok(fills.length === 2 && fills.every(g => g.d.fill === true && g.d.words.length === 1) && fills[0].d.words[0].w === 'كِتَاب*' && fills[1].d.words[0].w === 'طَالِب*', 'the fill asks only the words with no question yet, in their chapter');
  ok(gens.every(g => !g.d.chapter.part) && set.chapters.map(c => c.title).join('|') === 'אוצר מילים · חלק 1|אוצר מילים · חלק 2', `word chapters of one topic are never "part K of M" (no focus of the AI's own) and keep their titles: ${set.chapters.map(c => c.title).join(' | ')}`);
  const all = words.every(x => core.wordHits(set.questions, x) >= 2);
  ok(all, 'every word has at least 2 questions in the set');
  ok(!set.questions.some(q => /מבחוץ/.test(q.question)), 'a word not in the list is dropped (matOnly)');
  ok(set.vocab && set.vocab.words === 6 && set.vocab.missing.length === 0 && set.vocab.dir === 'from', `the result reports the words: ${JSON.stringify(set.vocab)}`);
  ok(core.wordHits([{ question: 'מה פירוש بيت?', options: ['x', 'y', 'z', 'w'], answer: 0 }], { w: 'بَيْت' }) === 1 && core.wordHits([{ question: '?', options: ['Car', 'b', 'c', 'd'], answer: 0 }], { w: 'car' }) === 1
    && core.wordHits([{ question: '?', options: ['שָׁלוֹם', 'b', 'c', 'd'], answer: 0 }], { w: 'שלום' }) === 1, 'wordHits: no vowel marks, no case');
  // a build with no words: unchanged
  const log2 = [];
  await core.buildSet({ ...I, chapters: [{ title: 'חיבור', topics: ['אוצר מילים'], count: 5 }], vocab: undefined }, fake(log2), { pool: async () => [], rand: () => 0.5 });
  const g2 = log2.filter(x => x.step === 'gen');
  ok(g2.length === 1 && !('words' in g2[0].d) && !('dir' in g2[0].d) && !('fill' in g2[0].d), 'no words → the gen call is as before');
  console.log(JSON.stringify({ errs })); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
