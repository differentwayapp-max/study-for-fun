// The match game – final (canvas "כיוון א · רך" MatchStyleSoft / "כיוון ב" MatchStyleOne): rounds of 2–3 questions, ALWAYS 4
// answers in a 2×2 tray (the questions' answers + distractors right for none of them); layout A (cards, the place a line inside
// the sentence) only when it fits, else layout B (one big question). On 5 phones (iPhone SE / mini / 14 in Safari, Pro Max,
// Android) × 3 catalog sets (arithmetic with "?" – math4, English words – en4-nov26, long questions – sci7) × Hebrew / English:
//  exactly 4 answers, all the same height and width; 2–3 questions a round; no page or questions-area scroll; A only when it fits;
//  no distractor right for any question; a distractor is a mistake; the round ends when all are solved; 17px+ in A, 17–21px in B;
//  no 🔺 / ⚠️; no confetti before the round's end; no answer twice in the tray; layout A's cards in the middle of the free space (±4px).
// Usage: the app served on 8765 → node tools/tests/local_match_rows.js   (OUT=dir: a screenshot of each)
const { chromium } = require('playwright');
const OUT = process.env.OUT || '';
const DEV = [['SE', 375, 548], ['mini', 375, 629], ['14', 390, 664], ['ProMax', 430, 740], ['Android', 360, 740]];
const SETS = [['math4', 'gap'], ['en4-nov26', 'words'], ['sci7', 'long'], ['math7', 'data'], ['math7', 'shape'], ['math8', 'shape'], ['heb1', 'young'], ['math1', 'young'], ['en1', 'young']];   // young: grades 1–2 – always layout B (12.12), also a listening set   // data: math7's coordinates chapter – a graph / table is shown as itself (4.12); shape: the chapter with the most drawn shapes (the drawing whole, its labels inside and 11px+)
(async () => {
  const b = await chromium.launch(); const fails = []; let n = 0;
  for (const lang of ['he', 'en']) for (const [dn, w, h] of DEV) {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: OUT ? 2 : 1, hasTouch: true })).newPage();
    p.on('pageerror', e => fails.push(`${lang} ${dn}: page error ${e.message}`));
    await p.addInitScript(l => localStorage.setItem('sff_lang', l), lang);
    await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(1500);
    await p.evaluate(() => { document.getElementById('fbLogin')?.remove(); document.getElementById('intro')?.remove(); document.getElementById('sffLoad')?.remove();
      document.documentElement.classList.remove('booting'); kids.push({ id: 'k1', name: 'נועה', grade: 4, color: '#FF5C8A' }); activeKid = 'k1'; });
    for (const [id, kind] of SETS) {
      // the chapter: the most "?" / "_" exercises (gap), the most word ↔ translation pairs (words), the longest question (long)
      const pick = await p.evaluate(async ([id, kind]) => { const s = applyImport(await loadShare(id), kidById('k1')).set, C = getChapters(s);
        const score = c => { const pool = noClash(modePool({ ...s, questions: c.qs }, 'match'), 'match'); if (pool.length < 4) return -1; const V = pool.map(qv);
          if (kind === 'data') return (/צירים|coordinate/i.test(c.title + ' ' + (c.title_en || '') + ' ' + lbl(c.title, s)) ? 1000 : 0) + pool.filter(dataPic).length;
          if (kind === 'shape') return pool.filter(q => sceneShape(qv(q).scene)).length;
          if (kind === 'gap' || kind === 'young') return V.filter(q => matchParts(q.question).kind === 'in').length;
          if (kind === 'words') return V.filter(q => { const a = String(q.options[q.answer]); return q.question.length <= 24 && ((/[A-Za-z]/.test(q.question) && !/[֐-׿]/.test(q.question) && /[֐-׿]/.test(a)) || (/[A-Za-z]/.test(a) && !/[֐-׿]/.test(a) && /[֐-׿]/.test(q.question) && !/[?_]/.test(q.question))); }).length / V.length;
          return Math.max(...V.map(q => q.question.length)); };
        let best = -1, ch = 0; C.forEach((c, i) => { const v = score(c); if (v > best) { best = v; ch = i; } }); return { sid: s.id, ch }; }, [id, kind]);
      await p.evaluate(([sid, ch]) => { try { quitGame(); } catch (e) {} startGame(getSet(sid), null, 'match', ch); }, [pick.sid, pick.ch]);
      await p.waitForTimeout(400);
      const tag = `${lang} ${dn} ${id} ch${pick.ch + 1}`; const lays = [];
      for (let round = 0; ; round++) {
        const r = await p.evaluate(() => { const E = x => document.getElementById(x), M = G.m, R = E('mrows');
          const cells = [...document.querySelectorAll('#mtray .mtgrid > *')], real = cells.filter(c => !c.classList.contains('used')), rb = cells.map(c => c.getBoundingClientRect());
          const fonts = M.lay === 'A' ? [...document.querySelectorAll('#mrows .mqt')].map(t => parseFloat(getComputedStyle(t).fontSize)) : [parseFloat(getComputedStyle(E('mBtx') || document.body).fontSize)];
          const twoLines = M.lay !== 'A' || [...document.querySelectorAll('#mrows .mqt')].every(t => t.getBoundingClientRect().height <= (parseFloat(getComputedStyle(t).lineHeight) || 30) * 2 + 2);
          const wrong = M.d.filter(d => M.slice.some(q => strKey(d) === ansKey(q) || (strVal(d) && strVal(d) === ansVal(q))));
          return { mode: G.mode, lay: M.lay, n: M.slice.length, rounds: G.mplan.length, sizes: G.mplan.map(x => x.qs.length), cells: cells.length, answers: real.length,
            sameH: rb.every(x => Math.abs(x.height - rb[0].height) <= 1), sameW: rb.every(x => Math.abs(x.width - rb[0].width) <= 1),
            page: document.scrollingElement.scrollHeight - innerHeight, over: R.scrollHeight - R.clientHeight, trayOff: Math.round(E('mtray').getBoundingClientRect().bottom - innerHeight),
            dup: (t => t.length - new Set(t).size)(real.map(c => strKey(c.innerText.trim()))),
            gap: M.lay === 'A' ? (() => { const cs = getComputedStyle(R), q = [...R.querySelectorAll('.mqa')], rr = R.getBoundingClientRect();
              return [Math.round(q[0].getBoundingClientRect().top - rr.top - parseFloat(cs.paddingTop)), Math.round(rr.bottom - parseFloat(cs.paddingBottom) - q[q.length - 1].getBoundingClientRect().bottom)]; })() : null,
            fonts, twoLines, wrong, ansTag: [...document.querySelectorAll('#mrows .mtag')].map(t => t.innerText.trim()).filter(t => M.slice.some(q => strKey(t) === ansKey(q) || (strVal(t) && strVal(t) === ansVal(q)))), warn: /[🔺⚠🛑❗]/u.test(R.innerText), d: M.d.length }; });
        if (r.mode !== 'match') { fails.push(`${tag}: not a match game`); break; }
        if (round === 0 && OUT) { await p.evaluate(() => document.getElementById('burst').replaceChildren()); await p.screenshot({ path: `${OUT}/match_${kind}_${lang}_${dn}.png` }); }
        const rt = `${tag} round ${round + 1} (${r.lay})`; lays.push(r.lay + r.n);
        if (round === 0 && r.sizes.some(x => x < 2 || x > 3)) fails.push(`${tag}: rounds of ${r.sizes.join('/')} questions (2–3 each)`);
        if (r.cells !== 4) fails.push(`${rt}: ${r.cells} places in the tray`); if (r.answers !== 4) fails.push(`${rt}: ${r.answers} answers (not enough good distractors)`);
        if (!r.sameH || !r.sameW) fails.push(`${rt}: the 4 answers are not the same size`);
        if (r.page > 0 || r.over > 2 || r.trayOff > 0) fails.push(`${rt}: scroll (page ${r.page}, questions ${r.over}, tray ${r.trayOff})`);
        if (!r.twoLines) fails.push(`${rt}: layout A with a question over 2 lines`);
        if (r.lay === 'A' && r.fonts.some(f => f < 17)) fails.push(`${rt}: ${Math.min(...r.fonts)}px in A`);
        if (r.lay === 'B' && r.fonts.some(f => f < 17 || f > 21)) fails.push(`${rt}: ${r.fonts[0]}px in B`);
        if (r.dup) fails.push(`${rt}: the same answer twice in the tray`);
        if (r.gap && Math.abs(r.gap[0] - r.gap[1]) > 4) fails.push(`${rt}: layout A not in the middle – ${r.gap[0]}px above the cards, ${r.gap[1]}px under them`);
        if (r.wrong.length) fails.push(`${rt}: a distractor that is a right answer: ${r.wrong.join(', ')}`);
        if (r.warn) fails.push(`${rt}: a warning-looking emoji on screen`);
        if (r.ansTag.length) fails.push(`${rt}: a tag that is an answer: ${r.ansTag.join(', ')}`);
        // a distractor is a mistake (and stays); then every question right; no confetti before the round's end
        const d = await p.evaluate(() => { const M = G.m; if (!M.d.length) return null; const i = M.lay === 'B' ? M.cur : 0; if (M.lay === 'A') matchSel(0); matchTo('d0');
          return { mistake: !!M.first[i] && !M.done[i], stays: !document.getElementById('md0').classList.contains('used') }; });
        if (d && (!d.mistake || !d.stays)) fails.push(`${rt}: a distractor did not count as a mistake / left the tray`);
        let confetti = 0; await p.waitForTimeout(450); await p.evaluate(() => document.getElementById('burst').replaceChildren());   // leftovers of the game this test just left (endGame's own)
        for (let k = 0; k < r.n; k++) {
          const left = await p.evaluate(() => { const M = G.m; const i = M.lay === 'B' ? M.cur : M.slice.findIndex((_, x) => !M.done[x]); if (i < 0) return 0;
            if (dataPic(M.slice[i])) { const sc = document.querySelector('#mrows .scene.mBscene'), h = sc ? sc.getBoundingClientRect().height : 0, R = document.getElementById('mrows');
              const tags = [...document.querySelectorAll('#mrows .mtag')].map(t => t.innerText); const svg = sc && sc.querySelector('svg.shape'), F = sc && sc.getBoundingClientRect(), T = svg ? [...svg.querySelectorAll('text')].map(t => t.getBoundingClientRect()) : [];
              window.__dp = (window.__dp || []).concat([{ svg: !!svg, px: svg ? +(svg.getScreenCTM().a * 11).toFixed(1) : 0, out: T.filter(r => r.left < F.left - 1 || r.right > F.right + 1 || r.top < F.top - 1 || r.bottom > F.bottom + 1).length, cards: sc ? sc.querySelectorAll('span').length : 0, lay: M.lay, h: Math.round(h), tags, over: R.scrollHeight - R.clientHeight, q: qv(M.slice[i]).question.slice(0, 40) }]); }
            if (M.lay === 'A') matchSel(i); matchTo(i);
            return M.slice.length - Object.keys(M.done).length; });
          await p.waitForTimeout(left ? 420 : 50); if (left) confetti += await p.evaluate(() => document.querySelectorAll('#burst i').length);
        }
        if (confetti) fails.push(`${rt}: confetti before the round's end`);
        await p.waitForTimeout(800);
        const end = await p.evaluate(() => ({ sheet: document.getElementById('gSheet').className.includes('show'), more: G.round + 1 < G.mplan.length }));
        if (!end.sheet) { fails.push(`${rt}: the round did not end when all were solved`); break; }
        if (!end.more) break;
        await p.evaluate(() => { document.getElementById('gSheet').className = 'sheet'; G.round++; matchRound(); }); await p.waitForTimeout(250);
      }
      const dp = await p.evaluate(() => { const v = window.__dp || []; window.__dp = []; return v; });
      dp.forEach(x => { if (x.lay !== 'B' || x.h < 150 || x.tags.length || x.over > 2) fails.push(`${tag}: a data picture "${x.q}" – ${x.lay}, ${x.h}px high, tags [${x.tags.join(' ')}], over ${x.over}`); });
      dp.filter(x => x.svg).forEach(x => { if (x.px < 11 || x.out || x.cards) fails.push(`${tag}: the drawn shape of "${x.q}" – labels ${x.px}px, ${x.out} out of the picture, ${x.cards} text cards beside it`); });
      if (kind === 'young' && lays.some(x => x[0] !== 'B')) fails.push(`${tag}: grade 1–2 with layout A (${lays.join(' ')})`);
      if (kind !== 'young' && id === 'math4' && !lays.some(x => x[0] === 'A')) fails.push(`${tag}: grade 3+ never in layout A (${lays.join(' ')})`);
      if (kind === 'shape' && dp.filter(x => x.svg).length < 3) fails.push(`${tag}: ${dp.filter(x => x.svg).length} drawn shapes played`);
      if (kind === 'data' && !dp.length) fails.push(`${tag}: no data picture played`);
      n++; console.log(`  ${tag}: ${lays.join(' ')}${dp.length ? ` · ${dp.length} data pictures${dp.some(x => x.svg) ? `, ${dp.filter(x => x.svg).length} drawn shapes` : ''} (${Math.min(...dp.map(x => x.h))}–${Math.max(...dp.map(x => x.h))}px)` : ''}`);
    }
    await p.close();
  }
  console.log(fails.length ? fails.map(x => '  ✗ ' + x).join('\n') : `  ✓ ${n} games, every round: 4 answers the same size, 2–3 questions, no scroll, A only when it fits (in the middle of the free space), no answer twice, no right distractor, a distractor is a mistake, the round ends, 17px+ (B 17–21), no warning emoji, no early confetti`);
  await b.close(); process.exit(fails.length ? 1 : 0);
})();
