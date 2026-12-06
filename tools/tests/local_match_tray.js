// The match game over the whole catalog (like local_match_dup): every chapter of every set, every round – its 4 answers (the
// questions' own + distractors) on a 390×664 phone, Hebrew and English. Reports how many rounds came out layout A and how many
// B, which sets have rounds of 2 questions + 2 distractors, rounds with fewer than 4 answers (not enough good distractors), and
// fails on any distractor that is a right answer for a question of its round, and on the same answer twice in a tray.
// The shape measure: a round is good when every question has at least 2 answers in the tray in the shape of its own answer
// ("9 ילדים" → "# ילדים", "150" → "#", a word → "w") – the shape alone never halves the choice. Reports the % per language
// (target ≥ 95%) and the sets below it, with an example.
// Usage: the app served on 8765 → node tools/tests/local_match_tray.js   (IDS=a,b – only those sets)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const fails = [];
  for (const lang of ['he', 'en']) {
    const p = await (await b.newContext({ viewport: { width: 390, height: 664 } })).newPage(); p.on('pageerror', e => fails.push(lang + ': ' + e.message));
    await p.addInitScript(l => localStorage.setItem('sff_lang', l), lang); await p.goto('http://localhost:8765/'); await p.waitForTimeout(1500);
    const r = await p.evaluate(async ids => { const E = x => document.getElementById(x); E('fbLogin')?.remove(); E('intro')?.remove(); document.documentElement.classList.remove('booting');
      kids.push({ id: 'k1', name: 'נועה', grade: 4 }); activeKid = 'k1';
      const cat = (await (await fetch('/share/catalog.json')).json()).sets.filter(x => !ids || ids.includes(x.id));
      // the shape of an answer – the same rule as the app's ansShape (kept here too, so the measure runs on any version)
      const SH0 = a => { a = String(a).replace(/[\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim(); if (!/\d/.test(a)) return 'w';
        return a.replace(/\d+(?:[.,]\d+)*/g, '#').toLowerCase().split(' ').map(w => /^[\u05D0-\u05EA"״׳']{3,}$/.test(w) ? w.replace(/(ים|ות|ה)$/, '') : /^[a-z]{4,}$/.test(w) ? w.replace(/s$/, '') : w).join(' '); };
      const SH = typeof ansShape === 'function' ? ansShape : SH0;
      const isL = a => typeof ansShape === 'function' ? ansShape(a) === 'L' : /^\p{L}$/u.test(String(a).replace(/[\u0591-\u05C7\u2066-\u2069]/g, '').trim());   // a single letter (with niqqud / capital) – the app's own shape
      const out = { refill: [], solves: 0, data: 0, dataTag: [], ansTag: [], lone: [], shapeOk: 0, shapeBad: {}, A: 0, B: 0, rounds: 0, chapters: 0, two: {}, short: [], wrong: [], dup: [], shared: 0 };
      for (const e of cat) { let s; try { s = applyImport(await loadShare(e.id), kidById('k1')).set; } catch (x) { continue; }
        const C = getChapters(s);
        for (let ch = 0; ch < C.length; ch++) {
          try { quitGame(); } catch (x) {} startGame(s, C[ch].qs, 'match'); G.ch = ch; if (G.mode !== 'match' || !G.mplan) continue; out.chapters++;
          // every question of the chapter that the match game can take, in rounds as a game would play them
          for (let r = 0; r < G.mplan.length; r++) { if (r) { G.round = r; matchRound(); }
            const M = G.m; out.rounds++; out[M.lay]++;
            const n = M.slice.length, real = M.tray.filter(t => !t.empty).length;
            if (n === 2) out.two[e.id] = (out.two[e.id] || 0) + 1;
            if (real < 4) out.short.push(`${e.id} ch${ch + 1} r${r + 1}: ${real} answers («${qv(M.slice[0]).question.slice(0, 30)}»)`);
            { const tr = M.tray.filter(t => !t.empty).map(t => SH(t.a)), bad = M.slice.find(q => tr.filter(x => x === SH(qv(q).options[q.answer])).length < 2);
              if (!bad) out.shapeOk++; else { const k = e.id; (out.shapeBad[k] = out.shapeBad[k] || { n: 0, ex: '' }).n++; if (!out.shapeBad[k].ex) out.shapeBad[k].ex = `ch${ch + 1}: «${qv(bad).question.slice(0, 40)}» → ${M.tray.map(t => t.a || '–').join(' | ')}`; } }
            { // a distractor that stands out: a word among letters / a letter among words, when the round's sources had one in the right form
              const qL = M.slice.map(q => isL(qv(q).options[q.answer])), keys = new Set(M.slice.map(ansKey)), inTray = new Set(M.tray.map(t => t.a && strKey(t.a)));
              const src = [...M.slice.flatMap(q => qv(q).options.filter((o, k) => k !== q.answer)), ...G.mchq.filter(q => q && q.lvl !== 2 && !M.slice.includes(q)).map(q => qv(q).options[q.answer])]
                .filter(d => !keys.has(strKey(d)) && !inTray.has(strKey(d)));
              for (const d of M.d) { const dl = isL(d); if (qL.every(x => x !== dl) && src.some(x => isL(x) === !dl)) out.lone.push(`${e.id} ch${ch + 1} r${r + 1}: ${M.tray.map(t => t.a || '–').join(' | ')} («${d}» stands out)`); } }
            const txt = M.tray.filter(t => !t.empty).map(t => strKey(t.a)); if (new Set(txt).size < txt.length) out.dup.push(`${e.id} ch${ch + 1} r${r + 1}: ${M.tray.map(t => t.a || '–').join(' | ')}`);
            { // a picture that is the data (a graph / table / axis) is never cut into tags; a tag is never an answer of the round (4.12)
              const tagsOf = q => { const d = document.createElement('div'); d.innerHTML = mTags(q); return [...d.querySelectorAll('.mtag')].map(t => t.textContent.trim()); };
              M.slice.forEach(q => { const t = tagsOf(q);
                if (typeof dataPic === 'function' && dataPic(q)) { out.data++; if (t.length) out.dataTag.push(`${e.id} ch${ch + 1}: «${qv(q).question.slice(0, 40)}» → tags ${t.join(' ')}`); }
                t.forEach(x => { if (M.slice.some(o => strKey(x) === ansKey(o) || (strVal(x) && strVal(x) === ansVal(o)))) out.ansTag.push(`${e.id} ch${ch + 1}: «${qv(q).question.slice(0, 40)}» → the tag "${x}" is an answer`); }); }); }
            if (M.ans.length < n) out.shared++;   // a small chapter: two questions of the round share one pill
            M.d.forEach(d => M.slice.forEach(q => { if (strKey(d) === ansKey(q) || (strVal(d) && strVal(d) === ansVal(q))) out.wrong.push(`${e.id} ch${ch + 1}: "${d}" is right for «${qv(q).question.slice(0, 40)}»`); }));
            // solve the round question by question: after each solve, while questions are open, the tray keeps min(4, what exists)
            // answers, every open question's right answer is there, and every open question has a distractor in its own shape
            // when the chapter has one (and the distractor places are enough for the open shapes)
            if (typeof matchRefill === 'function') for (let k = 0; k < n; k++) {
              const i = M.slice.findIndex((_, x) => !M.done[x]); if (i < 0) break; if (M.lay === 'A') matchSel(i); else M.cur = i; matchTo(i);
              const open = M.slice.filter((_, x) => !M.done[x]); if (!open.length) break; out.solves++;
              const act = M.tray.filter(t => !t.empty && !(t.qi != null && M.used[t.qi])), at = act.map(t => t.a), tag = `${e.id} ch${ch + 1} r${r + 1} after ${k + 1}: ${at.join(' | ')}`;
              const more = matchDistractors(M.slice, G.mchq, 8, { open, inTray: at });
              if (act.length < 4 && more.length) out.refill.push(`${tag} – ${act.length} answers while «${more[0]}» exists`);
              if (new Set(at.map(strKey)).size < at.length) out.dup.push(tag);
              open.forEach(q => { if (!act.some(t => strKey(t.a) === ansKey(q))) out.refill.push(`${tag} – the answer of «${qv(q).question.slice(0, 30)}» is missing`); });
              const ds = act.filter(t => t.d != null), shapes = [...new Set(open.map(qShape))];
              if (shapes.length <= ds.length) shapes.forEach(h => { if (!ds.some(t => ansShape(t.a) === h)) { const all = matchDistractors(M.slice, G.mchq, 40, { open, inTray: at.filter(a => !ds.some(t => t.a === a)) });
                if (all.some(d => ansShape(d) === h)) out.refill.push(`${tag} – no distractor in the shape "${h}"`); } });
              M.d.forEach(d => M.slice.forEach(q => { if (strKey(d) === ansKey(q) || (strVal(d) && strVal(d) === ansVal(q))) out.wrong.push(`${tag}: "${d}" is right for «${qv(q).question.slice(0, 40)}»`); }));
            }
          } } }
      try { quitGame(); } catch (x) {} return out; }, process.env.IDS ? process.env.IDS.split(',') : null);
    console.log(`${lang}: ${r.chapters} chapters · ${r.rounds} rounds · layout A ${r.A} · layout B ${r.B}`);
    console.log(`  rounds of 2 questions + 2 distractors: ${Object.entries(r.two).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}`);
    if (r.short.length) console.log(`  rounds with fewer than 4 answers (not enough good distractors): ${r.short.length}\n    ` + r.short.slice(0, 15).join('\n    '));
    const bad = Object.entries(r.shapeBad).sort((a, b) => b[1].n - a[1].n);
    console.log(`  the answer's shape never halves the choice (2+ answers in the tray in its shape, every question): ${(100 * r.shapeOk / r.rounds).toFixed(1)}% of rounds`);
    if (bad.length) console.log('    below: ' + bad.slice(0, 40).map(([k, v]) => `${k} ${v.n}`).join(', ') + '\n    ' + bad.slice(0, 12).map(([k, v]) => `${k} ${v.ex}`).join('\n    '));
    if (r.shapeOk / r.rounds < 0.95) fails.push(`${lang}: the shape measure ${(100 * r.shapeOk / r.rounds).toFixed(1)}% (target 95%)`);
    console.log(`  rounds where two questions share one pill (a small chapter – no swap possible): ${r.shared}`);
    console.log(`  a letter beside a word (or a word among letters) while the chapter had one in the right form: ${r.lone.length}` + (r.lone.length ? '\n    ' + r.lone.slice(0, 10).join('\n    ') : ''));
    r.lone.forEach(w => fails.push(`${lang}: a distractor that stands out – ${w}`));
    console.log(`  data pictures (graph / table / axis – shown as the picture, no tags): ${r.data}; with tags: ${r.dataTag.length}; a tag that is an answer: ${r.ansTag.length}`);
    r.dataTag.forEach(w => fails.push(`${lang}: a data picture cut into tags – ${w}`)); r.ansTag.forEach(w => fails.push(`${lang}: ${w}`));
    console.log(`  after each solve (${r.solves} solves): 4 answers while the chapter has more, the open questions' answers there, a distractor in each open shape – problems: ${r.refill.length}` + (r.refill.length ? '\n    ' + r.refill.slice(0, 12).join('\n    ') : ''));
    r.refill.forEach(w => fails.push(`${lang}: the tray after a solve – ${w}`));
    r.wrong.forEach(w => fails.push(`${lang}: ${w}`)); r.dup.forEach(w => fails.push(`${lang}: the same answer twice in the tray – ${w}`));
    await p.close();
  }
  console.log(fails.length ? fails.slice(0, 30).map(x => '  ✗ ' + x).join('\n') : '  ✓ no distractor is a right answer for any question of its round · no answer twice in a tray');
  await b.close(); process.exit(fails.length ? 1 : 0);
})();
