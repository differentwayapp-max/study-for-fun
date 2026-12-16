// Text cards of a picture that cover each other (14.12: an AI-built Arabic set, "איזו אות היא מים?" – و ن م ل as cards at s 40,
// x 20/40/60/80, each pushed onto its neighbour; a focused set copies the picture): sceneFix (build-core.js) lays them again –
// in cleanScene (a new build) and when the app draws a picture (sceneHtml: sets and focused sets built before).
// Checks at 360 and 430 wide, he / en: the bug's picture → no two cards touch (getBoundingClientRect), all inside the frame, in the
// same order; in a game too; a good picture comes back the same (the same array, byte for byte); one that never fits → null (no picture);
// a number line (━━ with | on it) and an emoji over a card are left alone; cleanScene runs it; idempotent.
// Usage: the app served on 8765 → node tools/tests/local_scene_fix.js
const { chromium } = require('playwright');
const APP = process.env.APP || 'http://localhost:8765/';
(async () => {
  const b = await chromium.launch(); const bad = [], errs = [];
  for (const lang of ['he', 'en']) for (const w of [360, 430]) {
    const tag = `${lang} ${w}`, p = await (await b.newContext({ viewport: { width: w, height: 800 } })).newPage();
    p.on('pageerror', e => errs.push(tag + ': ' + e.message));
    await p.addInitScript(l => localStorage.setItem('sff_lang', l), lang);
    await p.goto(APP, { waitUntil: 'load' }); await p.waitForTimeout(1500);
    await p.evaluate(() => { document.getElementById('fbLogin')?.remove(); document.getElementById('sffLoad')?.remove(); });
    const r = await p.evaluate(async () => {
      const out = {}, wait = ms => new Promise(r => setTimeout(r, ms)), raf = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const BUG = [{ e: 'و', x: 20, y: 50, s: 40 }, { e: 'ن', x: 40, y: 50, s: 40 }, { e: 'م', x: 60, y: 50, s: 40 }, { e: 'ل', x: 80, y: 50, s: 40 }];
      const measure = el => { const S = el.querySelector('.scene').getBoundingClientRect(), sp = [...el.querySelectorAll('.scene span.tx')], R = sp.map(s => s.getBoundingClientRect());
        let touch = 0; for (let a = 0; a < R.length; a++) for (let c = a + 1; c < R.length; c++) if (Math.min(R[a].right, R[c].right) - Math.max(R[a].left, R[c].left) > 0 && Math.min(R[a].bottom, R[c].bottom) - Math.max(R[a].top, R[c].top) > 0) touch++;
        return { n: sp.length, touch, inside: R.every(r => r.left >= S.left - .5 && r.right <= S.right + .5 && r.top >= S.top - .5 && r.bottom <= S.bottom + .5),
          order: sp.map((s, i) => [s.textContent, R[i].left]).sort((a, b) => a[1] - b[1]).map(x => x[0]).join('') }; };
      const box = document.createElement('div'); box.style.cssText = 'position:fixed;top:0;left:0;right:0;padding:12px;z-index:9999;background:#fff'; document.body.appendChild(box);
      // the bug's picture: before (no fix) the cards cover each other; after – none touches, all inside, the same order
      const keep = window.sceneFix; window.sceneFix = x => x; box.innerHTML = sceneHtml(BUG.map(x => ({ ...x }))); await raf(); out.before = measure(box); window.sceneFix = keep;
      box.innerHTML = sceneHtml(BUG); await raf(); out.after = measure(box);
      // a good picture: the same array, byte for byte; an emoji over a card (a cat on a card) and a number line are left alone
      const GOOD = [{ e: '🐱', x: 30, y: 60, s: 40 }, { e: '5 + 3', x: 70, y: 30, s: 20 }], CAT = [{ e: '🐱', x: 50, y: 50, s: 50 }, { e: 'A', x: 50, y: 50, s: 20 }];
      const LINE = [{ e: '━━━━━━━━━━━━', x: 50, y: 50, s: 18 }, { e: '|', x: 20, y: 50, s: 20 }, { e: '|', x: 50, y: 50, s: 20 }, { e: '|', x: 80, y: 50, s: 20 }];
      const js = JSON.stringify(GOOD); out.good = sceneFix(GOOD) === GOOD && JSON.stringify(GOOD) === js && sceneFix(CAT) === CAT && sceneFix(LINE) === LINE;
      // never fits even at s 14 → null, and nothing is drawn
      const HUGE = Array.from({ length: 12 }, (_, i) => ({ e: 'abcdefghijklmnop', x: 50, y: 50, s: 40 })); out.huge = sceneFix(HUGE) === null && sceneHtml(HUGE) === '';
      // idempotent; cleanScene (a new build) runs it
      const F = sceneFix(BUG); out.idem = sceneFix(F) === F; out.clean = JSON.stringify(cleanScene(BUG)) === JSON.stringify(F);
      // in a game (a set built before the fix, and its focused copy, carry the old picture – drawn fixed)
      kids.push({ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A' }); activeKid = 'k1';
      const qs = ['م', 'ب', 'ت', 'ث', 'ج'].map((a, i) => ({ topic: 'אותיות', question: 'איזו אות היא ' + ['מים', 'בית', 'תו', 'ת׳ה', 'ג׳ים'][i] + '?', options: [a, 'و', 'ن', 'ل'], answer: 0, explanation: 'x', scene: BUG.map(x => ({ ...x })), ch: 0 }));
      const S = { id: 'sAr', kidId: 'k1', name: 'ערבית', subject: 'אחר', other: 'ערבית', grade: 3, questions: qs, chapters: [{ title: 'אותיות', topics: ['אותיות'] }], topics: ['אותיות'], created: Date.now() };
      sets.push(S); startGame(S, null, 'choice', 0); await raf(); out.game = measure(document.getElementById('vGame')); G.tok++; quitGame();
      box.remove(); return out; });
    const ok = (c, m) => { if (!c) bad.push(`${tag}: ${m} ${JSON.stringify(r)}`); };
    ok(r.before.touch > 0, 'the bug picture did not overlap without the fix (the test shows nothing)');
    ok(r.after.n === 4 && r.after.touch === 0 && r.after.inside && r.after.order === 'ونمل', 'the bug picture: cards touch / out of the frame / another order');
    ok(r.good, 'a good picture / an emoji over a card / a number line changed');
    ok(r.huge, 'a picture that never fits is drawn'); ok(r.idem && r.clean, 'not idempotent / cleanScene does not run it');
    ok(r.game.n === 4 && r.game.touch === 0 && r.game.inside, 'in a game the cards touch');
    console.log(`${tag}: before ${r.before.touch} touching, after ${r.after.touch}, in a game ${r.game.touch}`);
    await p.context().close();
  }
  await b.close(); errs.forEach(e => bad.push('page error: ' + e));
  if (bad.length) { console.log('FAILED\n' + bad.join('\n')); process.exit(1); }
  console.log('OK');
})();
