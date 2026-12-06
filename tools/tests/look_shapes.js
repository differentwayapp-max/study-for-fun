// Screenshots of drawn shapes in the games, for a look (not a test): a few questions in the choice game and in the match game,
// Hebrew and English, on a 360×740 phone. OUT=dir (default: the temp dir). Needs the app served on :8765.
const { chromium } = require('playwright');
const OUT = process.env.OUT || require('os').tmpdir();
const PICK = process.env.PICK ? JSON.parse(process.env.PICK) : [['math7', 'בסיסים 5 ו-9'], ['math7', 'שטח 45'], ['math8', 'היתר 10'], ['math8', '6 ס״מ ו-8'], ['math5', 'שטח ריבוע']];
(async () => {
  const b = await chromium.launch();
  for (const lang of ['he', 'en']) {
    const p = await (await b.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, hasTouch: true })).newPage();
    p.on('pageerror', e => console.log('page error', e.message));
    await p.addInitScript(l => localStorage.setItem('sff_lang', l), lang);
    await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(1500);
    await p.evaluate(() => { document.getElementById('fbLogin')?.remove(); document.getElementById('intro')?.remove(); document.getElementById('sffLoad')?.remove();
      document.documentElement.classList.remove('booting'); kids.push({ id: 'k1', name: 'נועה', grade: 6, color: '#FF5C8A' }); activeKid = 'k1'; });
    const sids = {};
    for (const id of [...new Set(PICK.map(x => x[0]))]) sids[id] = await p.evaluate(async id => applyImport(await loadShare(id), kidById('k1')).set.id, id);
    for (const [k, [id, part]] of PICK.entries()) {
      const ok = await p.evaluate(([sid, part]) => { try { quitGame(); } catch (e) {} const s = getSet(sid), q = s.questions.find(x => x.question.replace(/[⁦-⁩]/g, '').includes(part)); if (!q) return false;
        startGame(s, [q], 'choice'); return true; }, [sids[id], part]);
      if (!ok) { console.log('not found:', id, part); continue; }
      await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}/shape_choice_${lang}_${k + 1}_${id}.png` });
    }
    for (const id of ['math7', 'math8']) {
      const n = await p.evaluate(sid => { try { quitGame(); } catch (e) {} const s = getSet(sid), C = getChapters(s); let best = 0, ch = 0;
        C.forEach((c, i) => { const v = c.qs.filter(q => sceneShape(q.scene)).length; if (v > best) { best = v; ch = i; } }); startGame(s, null, 'match', ch); return G.mplan.length; }, sids[id]);
      await p.waitForTimeout(500); let shots = 0;
      for (let r = 0; r < n && shots < 2; r++) {
        const st = await p.evaluate(() => { const M = G.m; return { lay: M.lay, shp: !!document.querySelector('#mrows svg.shape') }; });
        if (st.shp) { shots++; await p.screenshot({ path: `${OUT}/shape_match_${lang}_${id}_${shots}.png` }); }
        await p.evaluate(() => { document.getElementById('gSheet').className = 'sheet'; G.round++; if (G.round < G.mplan.length) matchRound(); }); await p.waitForTimeout(350);
      }
    }
    await p.close();
  }
  await b.close(); console.log('screenshots in', OUT);
})().catch(e => { console.error('FAIL', e); process.exit(2); });
