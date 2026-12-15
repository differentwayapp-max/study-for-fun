// The match game, layout A: the first open question is chosen when a round starts, a right answer solves it and the next open
// one is chosen by itself; a tap on an answer with nothing chosen (or after all are solved) is never a mistake – the open
// question cards and the instruction flash. The instruction: bold, the text's dark colour, one line (17px, down to 14px) on
// 320 / 360 / 375 px phones, Hebrew and English, for every kind (questions, words, listening).
// Usage: the app served on 8765 → node tools/tests/local_match_select.js   (OUT=dir: screenshots at 375×812)
const { chromium } = require('playwright');
const OUT = process.env.OUT || '';
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const lang of ['he', 'en']) for (const [w, h] of [[375, 812], [360, 740], [320, 568]]) {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: OUT && w === 375 ? 2 : 1, hasTouch: true })).newPage();
    p.on('pageerror', e => errs.push(`${lang} ${w}: ${e.message}`));
    await p.addInitScript(l => localStorage.setItem('sff_lang', l), lang);
    await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(1500);
    await p.evaluate(() => { document.getElementById('fbLogin')?.remove(); document.getElementById('intro')?.remove(); document.getElementById('sffLoad')?.remove();
      document.documentElement.classList.remove('booting'); kids.push({ id: 'k1', name: 'נועה', grade: 4, color: '#FF5C8A' }); activeKid = 'k1'; });
    const tag = `${lang} ${w}×${h}`;
    // a chapter whose first round is layout A (math4: short exercises)
    const start = id => p.evaluate(async id => { const s = applyImport(await loadShare(id), kidById('k1')).set, C = getChapters(s);
      for (let ch = 0; ch < C.length; ch++) { try { quitGame(); } catch (e) {} startGame(getSet(s.id), null, 'match', ch); await new Promise(r => setTimeout(r, 150));
        if (G.mode === 'match' && G.m && G.m.lay === 'A' && G.m.slice.length >= 2) return ch; }
      return -1; }, id);
    const howto = () => p.evaluate(() => { const e = document.getElementById('mhow'), cs = e && getComputedStyle(e);
      return e ? { one: e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().height < parseFloat(cs.fontSize) * 1.12 * 1.6, f: parseFloat(cs.fontSize), wt: +cs.fontWeight, col: cs.color,
        ink: getComputedStyle(document.documentElement).getPropertyValue('--ink').trim(), t: e.innerText } : null; });
    const ch = await start('math4');
    ok(ch >= 0, `${tag}: a math4 chapter with an A round (chapter ${ch + 1})`);
    if (ch < 0) { await p.close(); continue; }
    let H = await howto();
    ok(H && H.one && H.f >= 14 && H.f <= 17 && H.wt >= 700 && H.t.startsWith('👆') && (lang === 'he' ? /[֐-׿]/.test(H.t) : !/[֐-׿]/.test(H.t)),
      `${tag}: the instruction – one line, ${H && H.f}px, bold, "${H && H.t}"`);
    const rgb = await p.evaluate(c => { const d = document.createElement('div'); d.style.color = c; document.body.append(d); const v = getComputedStyle(d).color; d.remove(); return v; }, H.ink || '#000');
    ok(H.col === rgb, `${tag}: the instruction in --ink (${H.col})`);
    let s = await p.evaluate(() => ({ sel: G.m.sel, cls: !!document.querySelector('#mq0.sel'), n: G.m.slice.length }));
    ok(s.sel === 0 && s.cls, `${tag}: the round starts with the first question chosen`);
    if (OUT && w === 375) { await p.evaluate(() => document.getElementById('burst').replaceChildren()); await p.screenshot({ path: `${OUT}/match_select_${lang}.png` }); }
    // nothing chosen: a tap on an answer is no mistake, the open cards and the instruction flash
    const before = await p.evaluate(() => ({ res: G.res.length, first: Object.keys(G.m.first).length, streak: G.streak }));
    await p.evaluate(() => { G.m.sel = null; document.querySelectorAll('#mrows .mqa').forEach(c => c.classList.remove('sel')); });
    await p.click('#mtray .mtans:not(.used)');
    const nudge = await p.evaluate(() => ({ cards: document.querySelectorAll('#mrows .mqa.nudge').length, how: document.getElementById('mhow').classList.contains('flash'),
      res: G.res.length, first: Object.keys(G.m.first).length, streak: G.streak }));
    if (OUT && w === 375) await p.screenshot({ path: `${OUT}/match_nudge_${lang}.png` });
    ok(nudge.cards === s.n && nudge.how && nudge.res === before.res && nudge.first === before.first && nudge.streak === before.streak,
      `${tag}: an answer with nothing chosen – no mistake, ${nudge.cards} cards and the instruction flash`);
    // choose the first again; its right answer solves it and the next open one is chosen
    await p.click('#mq0'); await p.waitForTimeout(450);
    const right = i => p.evaluate(i => { const M = G.m, j = M.rep ? M.rep[i] : i; return '#ma' + j; }, i);
    await p.click(await right(0)); await p.waitForTimeout(150);
    s = await p.evaluate(() => ({ done0: !!G.m.done[0], sel: G.m.sel, cls: !!document.querySelector('#mq1.sel'), mist: Object.keys(G.m.first).length }));
    ok(s.done0 && s.sel === 1 && s.cls && s.mist === 0, `${tag}: a right answer solves the first; the second is chosen by itself`);
    // solve the rest in order (each time the chosen one), then a tap after all are solved: no mistake
    for (let i = 1; i < (await p.evaluate(() => G.m.slice.length)); i++) {
      const sel = await p.evaluate(() => G.m.sel); if (sel == null) break;
      if (await p.evaluate(i => G.m.done[i], sel)) continue;
      await p.click(await right(sel)); await p.waitForTimeout(120);
    }
    const all = await p.evaluate(() => Object.keys(G.m.done).length === G.m.slice.length && G.m.sel == null);
    const res0 = await p.evaluate(() => G.res.length);
    const left = await p.$('#mtray .mtans:not(.used)');
    if (left) await left.click({ timeout: 1000 }).catch(() => {});
    const res1 = await p.evaluate(() => ({ res: G.res.length, mist: Object.keys(G.m.first).length }));
    ok(all && res1.res === res0 && res1.mist === 0, `${tag}: all solved with no mistake; a tap after that counts nothing`);
    // every kind of instruction fits one line: words (en4-nov26) and listening (en1)
    for (const id of ['en4-nov26', 'en1']) {
      const c = await p.evaluate(async id => { const s = applyImport(await loadShare(id), kidById('k1')).set, C = getChapters(s);
        for (let ch = 0; ch < C.length; ch++) { try { quitGame(); } catch (e) {} startGame(getSet(s.id), null, 'match', ch); await new Promise(r => setTimeout(r, 150));
          if (G.mode === 'match' && G.m && G.m.lay === 'A') return { ch, sel: G.m.sel }; } return null; }, id);
      if (id === 'en1') {   // grades 1–2 (12.12): always B – the listening line stays, one line, and the word in the middle is said by itself
        const r = await p.evaluate(async id => { const s = getSet(sets.find(x => x.src === id).id); try { quitGame(); } catch (e) {} window.__said = []; const o = window.listenSay; window.listenSay = w => { window.__said.push(w); };
          startGame(s, null, 'match', 0); await new Promise(r => setTimeout(r, 300)); G.m.sayOn = true; matchRenderB(); window.listenSay = o; return { lay: G.m.lay, said: window.__said.length, speak: !!document.querySelector('#mrows .mBspeak') }; }, id);
        H = await howto();
        ok(!c && r.lay === 'B' && r.speak && r.said > 0 && H && H.one && H.f >= 14, `${tag} ${id}: always B (no A round), a 🔊 in the middle that is said by itself; "${H && H.t}" – one line (${H && H.f}px)`);
        if (OUT && w === 375) await p.screenshot({ path: `${OUT}/match_listen_${lang}.png` });
        continue; }
      if (!c) { ok(false, `${tag} ${id}: no A round`); continue; }
      H = await howto();
      ok(H && H.one && H.f >= 14 && c.sel === 0, `${tag} ${id}: "${H && H.t}" – one line (${H && H.f}px), the first chosen`);
      if (OUT && w === 375 && id === 'en1') await p.screenshot({ path: `${OUT}/match_listen_${lang}.png` });
    }
    await p.close();
  }
  console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
  if (errs.length) process.exitCode = 1;
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
