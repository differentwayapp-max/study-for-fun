// The match game as rows (canvas MatchRows / MatchRowsWords / MatchRowsLong): a row per question with a place for its answer,
// the answers in a tray at the bottom. On 5 phones (iPhone SE / mini / 14 in Safari, Pro Max, Android) × 3 catalog sets
// (arithmetic with "?" – math4, words and their translation – en4-nov26, long questions – sci7) × Hebrew / English:
//  the page never scrolls, the rows and the tray are on the screen (only the rows may scroll – when even 3 do not fit);
//  no text runs out of its row, no question under 17px; the place is where the "?" / "_" was; no picture repeats the exercise;
//  a right answer fills the place (green ✓), a wrong one does not; the round ends when every row is solved.
// Usage: the app served on 8765 → node tools/tests/local_match_rows.js   (OUT=dir: a screenshot of each)
const { chromium } = require('playwright');
const OUT = process.env.OUT || '';
const DEV = [['SE', 375, 548], ['mini', 375, 629], ['14', 390, 664], ['ProMax', 430, 740], ['Android', 360, 740]];
const SETS = [['math4', 'gap'], ['en4-nov26', 'words'], ['sci7', 'long']];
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
      // the chapter to play: the most "?" / "_" exercises (gap), the most word ↔ translation pairs (words), the longest question (long)
      const pick = await p.evaluate(async ([id, kind]) => { const s = applyImport(await loadShare(id), kidById('k1')).set, C = getChapters(s);
        const score = c => { const pool = noClash(modePool({ ...s, questions: c.qs }, 'match'), 'match'); if (pool.length < 4) return -1; const V = pool.map(qv);
          if (kind === 'gap') return V.filter(q => matchParts(q.question).kind === 'in').length;
          if (kind === 'words') return V.filter(q => { const a = String(q.options[q.answer]); return q.question.length <= 24 && ((/[A-Za-z]/.test(q.question) && !/[\u0590-\u05FF]/.test(q.question) && /[\u0590-\u05FF]/.test(a)) || (/[A-Za-z]/.test(a) && !/[\u0590-\u05FF]/.test(a) && /[\u0590-\u05FF]/.test(q.question) && !/[?_]/.test(q.question))); }).length / V.length;
          return Math.max(...V.map(q => q.question.length)); };
        let best = -1, ch = 0; C.forEach((c, i) => { const v = score(c); if (v > best) { best = v; ch = i; } }); return { sid: s.id, ch, best }; }, [id, kind]);
      const r = await p.evaluate(async ([sid, ch]) => { try { quitGame(); } catch (e) {} startGame(getSet(sid), null, 'match', ch); await new Promise(r => setTimeout(r, 450));
        const out = { mode: G.mode, rounds: G.mtparts.length, rows: [] }, R = document.getElementById('mrows'), T = document.getElementById('mtray');
        out.pageScroll = document.scrollingElement.scrollHeight - innerHeight; out.trayBottom = Math.round(T.getBoundingClientRect().bottom - innerHeight);
        out.rowsOver = R.scrollHeight - R.clientHeight; out.howto = document.querySelector('.mhowto').innerText; out.trayH = document.getElementById('mtrayh').innerText;
        document.querySelectorAll('#mrows .mrow').forEach((row, i) => { const q = qv(G.m.slice[i]), t = row.querySelector('.mtx'), slot = row.querySelector('.mslot'), P = matchParts(q.question);
          out.rows.push({ q: q.question.slice(0, 40), font: parseFloat(getComputedStyle(t).fontSize), over: row.scrollWidth > row.clientWidth + 1 || t.scrollWidth > t.clientWidth + 1,
            inPlace: P.kind !== 'in' || slot.parentElement === t, scene: !!row.querySelector('.scene'), dupCard: [...row.querySelectorAll('.mcardtx')].some(c => q.question.includes(c.innerText.trim())),
            visible: row.getBoundingClientRect().bottom <= R.getBoundingClientRect().bottom + 1 || out.rowsOver > 0 }); });
        return out; }, [pick.sid, pick.ch]);
      if (OUT) await p.screenshot({ path: `${OUT}/match_${kind}_${lang}_${dn}.png` });
      const tag = `${lang} ${dn} ${id} ch${pick.ch + 1}`;
      if (r.mode !== 'match') { fails.push(`${tag}: not a match game (${r.mode})`); continue; }
      if (kind === 'words' && !/מילה|word/i.test(r.howto)) fails.push(`${tag}: words ↔ translation, but the instruction is "${r.howto}"`);
      if (r.pageScroll > 0) fails.push(`${tag}: the page scrolls ${r.pageScroll}px`);
      if (r.trayBottom > 0) fails.push(`${tag}: the tray runs ${r.trayBottom}px off the screen`);
      if (r.rowsOver > 0) fails.push(`${tag}: the rows scroll ${r.rowsOver}px (${r.rows.length} rows)`);
      r.rows.forEach((x, i) => { if (x.font < 17) fails.push(`${tag} row ${i + 1}: ${x.font}px text («${x.q}»)`); if (x.over) fails.push(`${tag} row ${i + 1}: text runs out of the row («${x.q}»)`);
        if (!x.inPlace) fails.push(`${tag} row ${i + 1}: the place is not where the "?"/"_" was («${x.q}»)`); if (x.scene || x.dupCard) fails.push(`${tag} row ${i + 1}: a picture repeats the exercise («${x.q}»)`); });
      // play the round: a wrong answer leaves the place empty, the right one fills it; the round ends when all are solved
      const play = await p.evaluate(() => { const M = G.m, k = M.slice.length, out = { wrongKept: true, rightFilled: true };
        if (k > 1) { const other = M.slice.findIndex((q, j) => j > 0 && ansKey(q) !== ansKey(M.slice[0])); if (other > 0) { matchSel(0); matchTo(other);
          out.wrongKept = !M.done[0] && !document.getElementById('ms0').classList.contains('got') && !document.getElementById('ma' + other).classList.contains('used'); } }
        for (let i = 0; i < k; i++) { if (M.done[i]) continue; matchSel(i); matchTo(i); const s = document.getElementById('ms' + i);
          if (!M.done[i] || !s.classList.contains('got') || !/✓/.test(s.innerText) || !document.getElementById('mq' + i).classList.contains('done')) out.rightFilled = false; }
        out.left = document.getElementById('mtrayh').innerText; return out; });
      await p.waitForTimeout(800); const sheet = await p.evaluate(() => document.getElementById('gSheet').className.includes('show'));
      if (!play.wrongKept) fails.push(`${tag}: a wrong answer filled the place`); if (!play.rightFilled) fails.push(`${tag}: a right answer did not fill the place`);
      if (!sheet) fails.push(`${tag}: the round did not end when every row was solved`);
      n++; console.log(`  ${tag}: ${r.rows.length} rows · ${r.rounds} rounds · rows scroll ${Math.max(0, r.rowsOver)}px · "${r.howto}" · "${r.trayH}" → "${play.left}"`);
    }
    // the longest question that enters a match game anywhere in the catalog (this language): first in its round
    const L = await p.evaluate(async () => { const cat = (await (await fetch('/share/catalog.json')).json()).sets.filter(x => x.status !== 'draft');
      let best = null; for (const e of cat) { let s; try { s = applyImport(await loadShare(e.id), kidById('k1')).set; } catch (x) { continue; }
        getChapters(s).forEach((c, ch) => { const pool = noClash(modePool({ ...s, questions: c.qs }, 'match'), 'match');
          pool.forEach(q => { const t = qv(q).question; if (!best || t.length > best.len) best = { len: t.length, id: e.id, sid: s.id, ch, q: t, k: c.qs.indexOf(q) }; }); }); }
      return best; });
    const lr = await p.evaluate(async L => { const s = getSet(L.sid), c = getChapters(s)[L.ch], pool = noClash(modePool({ ...s, questions: c.qs }, 'match'), 'match'), q0 = c.qs[L.k];
      try { quitGame(); } catch (e) {} startGame(s, [q0, ...pool.filter(q => q !== q0)], 'match'); await new Promise(r => setTimeout(r, 450));
      const R = document.getElementById('mrows'), rb = R.getBoundingClientRect().bottom;
      return { rows: R.children.length, over: R.scrollHeight - R.clientHeight, more: R.classList.contains('more'), first: R.children[0].innerText.replace(/\s+/g, ' ').slice(0, 50),
        cut: [...R.children].some(x => { const b = x.getBoundingClientRect(); return b.top < rb && b.bottom > rb + 1 && !R.classList.contains('more'); }), page: document.scrollingElement.scrollHeight - innerHeight }; }, L);
    if (OUT) await p.screenshot({ path: `${OUT}/match_longest_${lang}_${dn}.png` });
    if (lr.page > 0) fails.push(`${lang} ${dn} longest: the page scrolls`);
    if (lr.over > 0 && (!lr.more || lr.cut)) fails.push(`${lang} ${dn} longest (${L.id} ch${L.ch + 1}, ${L.len} letters): a row is cut with no sign of more`);
    console.log(`  ${lang} ${dn} longest – ${L.id} ch${L.ch + 1}, ${L.len} letters «${L.q.slice(0, 50)}…»: ${lr.rows} rows · rows scroll ${Math.max(0, lr.over)}px${lr.more ? ' (with the fade)' : ''}`);
    await p.close();
  }
  console.log(fails.length ? fails.map(x => '  ✗ ' + x).join('\n') : `  ✓ ${n} games: no page scroll, everything on the screen, 17px+, the place where the "?" was, no repeated picture, right fills / wrong does not, the round ends`);
  await b.close(); process.exit(fails.length ? 1 : 0);
})();
