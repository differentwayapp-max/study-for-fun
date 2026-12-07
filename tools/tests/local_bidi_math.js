// Math in a Hebrew sentence (an AI-built set: no isolates – "מהו √1.21?" showed "?1.21\ מהו" on an iPhone): mathIso wraps each math
// run in ⁦…⁩ (a new build's clean(), and qv() when a set built before is shown). Plays an "old" set (no isolates) in choice / match /
// riddle, in Hebrew and English, and measures the drawn order of the characters: √ / ∛ left of their number, "2³ + 4" left to right,
// "x = 5" left to right. Also: the stored questions never change; tkey / ansVal / mNorm keys are the same; mathIso is idempotent;
// every catalog set: codeChecks finds the same with and without the wrapping, and no history key moves.
// Usage: the app served on 8765 (APP=… for another), OUT=<dir> for screenshots → node tools/tests/local_bidi_math.js
const { chromium } = require('playwright');
const APP = process.env.APP || 'http://localhost:8765/', OUT = process.env.OUT;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const QS = [
  ['שורשים', 'מהו √1.21?', ['1.1', '0.11', '11', '1.21']],
  ['שורשים', 'כמה זה ∛27?', ['3', '9', '27', '6']],
  ['חזקות', 'חשבו: 2³ + 4', ['12', '10', '8', '14']],
  ['משוואות', 'אם x = 5, כמה זה x + 3?', ['8', '15', '2', '53']],
  ['שברים', 'כמה זה 3/4 מ-20?', ['15', '5', '12', '16']],
  ['שורשים', 'כתבו במילים: √49 = ?', ['שבע', 'שש', 'תשע', 'חמש']],
  ['שורשים', 'איזה מהם שווה ל-6?', ['√36', '√6', '√12', '√3']],
];
(async () => {
  const b = await chromium.launch(), errs = [];
  for (const lang of ['he', 'en']) {
    console.log(`— ${lang}`);
    const p = await (await b.newContext({ viewport: { width: 375, height: 812 } })).newPage();
    p.on('pageerror', e => errs.push(lang + ': ' + e.message));
    await p.addInitScript(l => localStorage.setItem('sff_lang', l), lang);
    await p.goto(APP, { waitUntil: 'load' }); await p.waitForTimeout(1800);
    await p.evaluate(() => { document.getElementById('fbLogin')?.remove(); document.getElementById('sffLoad')?.remove(); });
    const base = await p.evaluate(QS => {
      kids.push({ id: 'k1', name: 'נועה', grade: 6, color: '#FF5C8A' });
      const questions = QS.map(([topic, question, options], i) => ({ topic, question, options, answer: 0, explanation: 'כי ' + options[0], emoji: '', ch: 0 }));
      const S = { id: 'sBidi', kidId: 'k1', name: 'נועה', grade: 6, subject: 'מתמטיקה', topics: [...new Set(QS.map(q => q[0]))], questions,
        chapters: [{ title: 'שורשים וחזקות', topics: [...new Set(QS.map(q => q[0]))], count: questions.length }], examDate: '', dailyGoal: 2, perRound: 10,
        qa: { checked: 7, passed: 7, fixed: 0, dropped: 0, log: [] }, coverage: {}, suggestions: [], created: Date.now() };
      sets.push(S); window.__S = S;
      return { stored: JSON.stringify(S.questions), keys: S.questions.map(q => [tkey(q.question), ansVal(q), mNorm(q.options[q.answer])]) };
    }, QS);
    // the drawn order inside the game screen: for each text node with the sign, the sign's box vs the next character's box
    const measure = () => p.evaluate(() => {
      const out = [], root = document.getElementById('vGame');
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const box = (n, i) => { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1); const b = r.getClientRects()[0]; return b && b.width ? b : null; };
      while (w.nextNode()) {
        const n = w.currentNode, t = n.nodeValue, el = n.parentElement;
        if (!el || !el.offsetParent) continue;
        for (const [re, what] of [[/[√∛]/g, 'root'], [/³\s\+/g, 'power'], [/x\s=/g, 'equation'], [/3\/4/g, 'fraction']]) {
          let m; while ((m = re.exec(t))) {
            const a = box(n, m.index), c = box(n, m.index + (what === 'power' ? 2 : what === 'equation' ? 2 : 1));
            if (a && c) out.push({ what, txt: t.slice(Math.max(0, m.index - 2), m.index + 6), ltr: a.left < c.left });
          }
        }
      }
      return out;
    });
    const seen = {};
    for (const mode of ['choice', 'match', 'riddle']) {
      const shots = [];
      for (let k = 0; k < 7; k++) {
        await p.evaluate(m => { try { quitGame(); } catch (e) {} startGame(window.__S, null, m, 0); }, mode);
        await p.waitForTimeout(500);
        if (mode === 'choice') await p.evaluate(k => { if (G.qs) { const i = G.qs.findIndex(q => q.question === window.__S.questions[k].question); if (i > 0) { G.i = i; choiceRender(); } } }, k).catch(() => {});
        await p.waitForTimeout(300);
        if (process.env.DEBUG) console.log(mode, k, await p.evaluate(() => (G.qs && G.qs[G.i] || {}).question));
        const r = await measure(); r.forEach(x => { (seen[mode + ':' + x.what] = seen[mode + ':' + x.what] || []).push(x); });
        if (OUT && k === 0) { await p.screenshot({ path: `${OUT}/bidi_${mode}_${lang}.png` }); }
        if (mode !== 'choice') break;
      }
    }
    for (const [k, list] of Object.entries(seen)) ok(list.every(x => x.ltr), `${k}: drawn left to right (${list.length}) ${list.filter(x => !x.ltr).map(x => JSON.stringify(x.txt)).join(' ')}`);
    ok(Object.keys(seen).some(k => /^choice:root/.test(k)) && Object.keys(seen).some(k => /^match:/.test(k)), 'measured in choice and match: ' + Object.keys(seen).join(', '));
    const after = await p.evaluate(() => ({ stored: JSON.stringify(window.__S.questions), keys: window.__S.questions.map(q => [tkey(q.question), ansVal(q), mNorm(q.options[q.answer])]),
      shown: qv(window.__S.questions[0]).question, opt: qv(window.__S.questions[6]).options[0], keysIso: window.__S.questions.map(q => [tkey(mathIso(q.question)), mNorm(mathIso(q.options[q.answer]))]) }));
    ok(after.stored === base.stored, 'the stored questions never change (only what is shown)');
    ok(JSON.stringify(after.keys) === JSON.stringify(base.keys) && after.keysIso.every((k, i) => k[0] === base.keys[i][0] && k[1] === base.keys[i][2]), 'tkey / ansVal / mNorm: the same keys with and without the isolates');
    ok(after.shown === 'מהו ⁦√1.21⁩?' && after.opt === '⁦√36⁩', 'shown wrapped: ' + JSON.stringify([after.shown, after.opt]));
    if (lang === 'he') {
      const cat = await p.evaluate(async () => {
        const list = await (await fetch('/share/catalog.json')).json(), ids = (list.sets || list).map(s => s.id || s.file).filter(Boolean);
        let n = 0, changed = 0, idem = 0, keyMoved = 0; const diff = [];
        for (const id of ids) {
          let s; try { s = await loadShare(await (await fetch('/share/' + id + '.txt')).text()); } catch (e) { continue; }
          const qs = s.qs || s.questions || []; n += qs.length;
          const w = qs.map(q => mathIsoQ(q));
          w.forEach((x, i) => { const q = qs[i]; if (x.question !== q.question || x.options.some((o, j) => o !== q.options[j])) changed++;
            if (JSON.stringify(mathIsoQ(x)) !== JSON.stringify(x)) idem++; if (tkey(x.question) !== tkey(q.question)) keyMoved++; });
          const a = JSON.stringify(codeChecks(qs.map(q => ({ ...q })))), c = JSON.stringify(codeChecks(w.map(q => ({ ...q }))));
          if (a !== c) diff.push(id);
        }
        return { sets: ids.length, n, changed, idem, keyMoved, diff };
      });
      ok(cat.n > 1000 && !cat.diff.length, `catalog: codeChecks the same with the wrapping in all ${cat.sets} sets (${cat.n} questions; ${cat.changed} would be shown wrapped) ${cat.diff.join(',')}`);
      ok(!cat.idem && !cat.keyMoved, 'catalog: idempotent, no history key moves');
      // coordinate pairs (7.12): "(2,180)" read as a thousands number – the catalog and a new AI build write "(2, 180)"; the history
      // of a game played on the old text still counts on the new one (tkey / mNorm / ansVal strip the space)
      const pr = await p.evaluate(() => {
        const out = {};
        out.sp = [pairSp('איזו נקודה (2,180)?'), pairSp('(-3,2.5)'), pairSp('(1,500) ₪'), pairSp('(1,500)', 'על הגרף'), pairSp(pairSp('(4,-1) ברביע'))];
        const c = clean([{ question: 'איזו נקודה על ציר x? (3,0)', options: ['(3,0)', '(0,3)', '(-3,0)', '(0,-3)'], answer: 0, explanation: '(3,0): y=0', topic: 't' }], ['t'])[0];
        out.clean = [c.question, ...c.options, c.explanation].map(t => t.replace(/[⁦-⁩]/g, ''));
        out.cleanIdem = JSON.stringify(clean([c], ['t'])[0]) === JSON.stringify(c);
        const oldQ = { question: 'רכב נוסע. איזו נקודה על הגרף? (2,120) או (120,2)', options: ['(2,120)', '(120,2)', '(3,120)', '(2,180)'], answer: 0 };
        const newQ = { question: 'רכב נוסע. איזו נקודה על הגרף? (2, 120) או (120, 2)', options: ['(2, 120)', '(120, 2)', '(3, 120)', '(2, 180)'], answer: 0 };
        out.keys = [tkey(oldQ.question) === tkey(newQ.question), oldQ.options.every((o, i) => tkey(o) === tkey(newQ.options[i]) && mNorm(o) === mNorm(newQ.options[i])), ansVal(oldQ) === ansVal(newQ)];
        const S = { id: 'sPair', kidId: 'k1', name: 'נועה', grade: 6, subject: 'מתמטיקה', topics: ['t'], questions: [{ ...newQ, topic: 't', explanation: '', ch: 0 }],
          chapters: [{ title: 'גרף', topics: ['t'], count: 1 }], examDate: '', dailyGoal: 2, perRound: 10, created: Date.now() };
        sets.push(S); MEM = {}; const T = Date.now() - 3 * 864e5;
        history.unshift({ at: T, kidId: 'k1', setId: 'sPair', ch: 0, right: 0, n: 1, mode: 'choice', retry: false, topics: {}, qr: ['0.0.3'], qk: [tkey(oldQ.question) + ':' + tkey(oldQ.options[3])] });
        const m = memOf('k1'); out.mem = (m && m.s.sPair && m.s.sPair[tkey(newQ.question)]) || null;
        return out;
      });
      ok(JSON.stringify(pr.sp) === JSON.stringify(['איזו נקודה (2, 180)?', '(-3, 2.5)', '(1,500) ₪', '(1, 500)', '(4, -1) ברביע']), 'pairSp: a space after the comma; "(1,500) ₪" stays a number unless the text speaks of a graph / point; idempotent ' + JSON.stringify(pr.sp));
      ok(JSON.stringify(pr.clean) === JSON.stringify(['איזו נקודה על ציר x? (3, 0)', '(3, 0)', '(0, 3)', '(-3, 0)', '(0, -3)', '(3, 0): y=0']) && pr.cleanIdem, 'clean(): an AI build writes "(3, 0)" (question, options, explanation), idempotent ' + JSON.stringify(pr.clean));
      ok(pr.keys.every(Boolean), 'an old pair "(2,120)" and the new "(2, 120)": the same tkey / mNorm / ansVal');
      ok(Array.isArray(pr.mem) && pr.mem[0] === 1, 'a game played on the old text "(2,120)" still counts for the question written "(2, 120)" (per-question memory from the history) ' + JSON.stringify(pr.mem));
    }
    await p.context().close();
  }
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
