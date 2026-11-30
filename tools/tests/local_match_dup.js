// Match (rows of 2–3 + a tray of 4) + memory: when two questions have the same answer, either is right with it. In match a round
// that must hold both (a small chapter) shows ONE pill for that answer: it stays until both are solved, the free place a distractor.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => localStorage.setItem('sff_lang', 'he'));
  await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(1800); await p.evaluate(() => document.getElementById('fbLogin')?.remove());
  const r = await p.evaluate(async () => {
    const Q = (q, a) => ({ topic: 't', question: q, options: [a, 'x1', 'x2', 'x3'], answer: 0, explanation: '', ch: 0 });
    const s = { id: 'dup', kidId: 'k1', name: 'עדי', grade: 4, subject: 'אנגלית', topics: ['t'], chapters: [{ title: 'a', topics: ['t'], count: 4 }],
      questions: [Q('happy', 'שמח'), Q('glad', 'שמח'), Q('dog', 'כלב'), Q('cat', 'חתול')], examDate: '', dailyGoal: 1, perRound: 10, qa: {}, created: Date.now() };
    kids.push({ id: 'k1', name: 'עדי', grade: 4, color: '#FF5C8A' }); sets.push(s);
    const QS = Object.fromEntries(s.questions.map(q => [q.question, q]));
    startGame(s, [QS.happy, QS.glad, QS.dog], 'match');   // one round of 3 (a game needs 3): the pair with the same answer together
    const qi = G.m.slice.findIndex(q => q.question === 'happy'), other = G.m.slice.findIndex(q => q.question === 'glad');
    const pills = [...document.querySelectorAll('#mtray .mtans')].map(b => b.innerText.trim()), one = pills.filter(t => t === 'שמח').length === 1 && pills.length === 4 && new Set(pills).size === 4;
    matchSel(qi); matchTo(other);                       // "happy" → the "שמח" pill
    const pill = document.getElementById('ma' + G.m.rep[qi]), first = { done: !!G.m.done[qi], stays: !pill.classList.contains('used'), ok: G.res.at(-1)?.ok };
    matchSel(other); matchTo(qi);                       // "glad" → the same pill
    const second = { done: !!G.m.done[other], ok: G.res.at(-1)?.ok, gone: pill.classList.contains('used') };
    try { quitGame(); } catch (e) {} startGame(s, [QS.dog, QS.cat, QS.happy], 'match');
    const dog = G.m.slice.findIndex(q => q.question === 'dog'), cat = G.m.slice.findIndex(q => q.question === 'cat');
    matchSel(dog); matchTo(cat); const wrong = !G.m.done[dog];   // a different answer is still a mistake
    // memory
    startGame(s, null, 'memory', 0);
    const C = G.mem.cards, qh = C.findIndex(c => c.side === 'q' && G.qs[c.p].question === 'happy'), ag = C.findIndex(c => c.side === 'a' && G.qs[c.p].question === 'glad');
    memFlip(qh); memFlip(ag); await new Promise(r => setTimeout(r, 500));
    const mem = document.getElementById('mc' + qh).classList.contains('got') && document.getElementById('mc' + ag).classList.contains('got');
    return { pills, one, first, second, wrong, mem };
  });
  console.log(JSON.stringify(r));
  const ok = r.one && r.first.done && r.first.stays && r.first.ok && r.second.done && r.second.ok && r.second.gone && r.wrong && r.mem;
  if (!ok) errs.push('same answer in match / memory');
  console.log(JSON.stringify({ errs })); await b.close(); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
