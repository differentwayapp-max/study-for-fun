// The match game over the whole catalog (like local_match_dup): every chapter of every set, every round – its 4 answers (the
// questions' own + distractors) on a 390×664 phone, Hebrew and English. Reports how many rounds came out layout A and how many
// B, which sets have rounds of 2 questions + 2 distractors, rounds with fewer than 4 answers (not enough good distractors), and
// fails on any distractor that is a right answer for a question of its round, and on the same answer twice in a tray.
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
      const out = { A: 0, B: 0, rounds: 0, chapters: 0, two: {}, short: [], wrong: [], dup: [], shared: 0 };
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
            const txt = M.tray.filter(t => !t.empty).map(t => strKey(t.a)); if (new Set(txt).size < txt.length) out.dup.push(`${e.id} ch${ch + 1} r${r + 1}: ${M.tray.map(t => t.a || '–').join(' | ')}`);
            if (M.ans.length < n) out.shared++;   // a small chapter: two questions of the round share one pill
            M.d.forEach(d => M.slice.forEach(q => { if (strKey(d) === ansKey(q) || (strVal(d) && strVal(d) === ansVal(q))) out.wrong.push(`${e.id} ch${ch + 1}: "${d}" is right for «${qv(q).question.slice(0, 40)}»`); }));
          } } }
      try { quitGame(); } catch (x) {} return out; }, process.env.IDS ? process.env.IDS.split(',') : null);
    console.log(`${lang}: ${r.chapters} chapters · ${r.rounds} rounds · layout A ${r.A} · layout B ${r.B}`);
    console.log(`  rounds of 2 questions + 2 distractors: ${Object.entries(r.two).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}`);
    if (r.short.length) console.log(`  rounds with fewer than 4 answers (not enough good distractors): ${r.short.length}\n    ` + r.short.slice(0, 15).join('\n    '));
    console.log(`  rounds where two questions share one pill (a small chapter – no swap possible): ${r.shared}`);
    r.wrong.forEach(w => fails.push(`${lang}: ${w}`)); r.dup.forEach(w => fails.push(`${lang}: the same answer twice in the tray – ${w}`));
    await p.close();
  }
  console.log(fails.length ? fails.slice(0, 30).map(x => '  ✗ ' + x).join('\n') : '  ✓ no distractor is a right answer for any question of its round · no answer twice in a tray');
  await b.close(); process.exit(fails.length ? 1 : 0);
})();
