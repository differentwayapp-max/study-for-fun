// Renders every picture scene of catalog sets in the real app CSS and checks each emoji is fully
// inside the frame, is drawn on one line, does not cover another of the same, and no two text cards cover each other (sceneFix). IDS=math1,heb1 OUT=dir (optional)
// SFF_LANG=en: the English pictures (the cards of tools/sets_en/<id>.json); SFF_LANG=he: the Hebrew ones
const { chromium } = require('playwright');
const IDS = (process.env.IDS || '').split(',').filter(Boolean);
const OUT = process.env.OUT || require('os').tmpdir();   // screenshots never land in the repo
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 360, height: 720 }, deviceScaleFactor: 1 })).newPage();
  if (process.env.SFF_LANG) await p.addInitScript(l => { try { localStorage.setItem('sff_lang', l); } catch (e) {} }, process.env.SFF_LANG);   // he / en (none: the browser's own)
  await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(1500);
  const ids = IDS.length ? IDS : await p.evaluate(async () => (await (await fetch('/share/catalog.json')).json()).sets.filter(x => x.status === 'ready').map(x => x.id));
  let bad = 0; const fixedAll = [];
  for (const id of ids) {
    const res = await p.evaluate(async id => {
      const set = await loadShare(id); const out = [], fixed = [];
      const box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#fff;padding:12px;width:336px;overflow:auto';
      document.body.appendChild(box);
      for (const [i, q0] of set.questions.entries()) { const q = qv(q0);
        if (!q.scene || !q.scene.length) continue;
        box.innerHTML = sceneHtml(q.scene); await new Promise(r => requestAnimationFrame(r));
        const sc = box.firstElementChild.getBoundingClientRect(), sp = [...box.querySelectorAll('span')];
        const R = sp.map(s => s.getBoundingClientRect()), probs = [], tx = sp.map(s => s.classList.contains('tx')), ln = sp.map(s => /^[━─│┃|_—\-–·.:]+$/.test(s.textContent.trim()));
        if (sceneFix(q.scene) !== q.scene) fixed.push(`${id} #${i} ${q.question.slice(0, 40)}`);   // drawn by sceneFix (a catalog picture should need none)
        R.forEach((r, j) => { const fs = parseFloat(getComputedStyle(sp[j]).fontSize);
          if (r.left < sc.left - 1 || r.right > sc.right + 1 || r.top < sc.top - 1 || r.bottom > sc.bottom + 1) probs.push(`"${sp[j].textContent}" goes out of the frame`);
          if (r.height > fs * 1.6 + 6) probs.push(`"${sp[j].textContent}" wraps to 2 lines`); });   // + 6: the card's border and padding in px (a small card is not 2 lines)
        for (let a = 0; a < R.length; a++) for (let c = a + 1; c < R.length; c++) {
          const ox = Math.min(R[a].right, R[c].right) - Math.max(R[a].left, R[c].left), oy = Math.min(R[a].bottom, R[c].bottom) - Math.max(R[a].top, R[c].top);
          const small = Math.min(R[a].width * R[a].height, R[c].width * R[c].height);
          // an emoji sitting on another one (cat on a chair) is fine; two of the same that overlap make counting wrong
          if (ox > 0 && oy > 0 && ox * oy > small * .25 && sp[a].textContent === sp[c].textContent) probs.push(`two "${sp[a].textContent}" overlap`);
          // two text cards that cover each other (any two – an AI's "و ن م ل" pushed on each other), as sceneFix counts it: a quarter of the
          // narrower one's width and half its height; a number line's line / ticks (━━ with | on it) are drawn over each other on purpose
          else if (tx[a] && tx[c] && !ln[a] && !ln[c] && ox > .25 * Math.min(R[a].width, R[c].width) && oy > .5 * Math.min(R[a].height, R[c].height)) probs.push(`the cards "${sp[a].textContent}" and "${sp[c].textContent}" cover each other`);
        }
        if (probs.length) out.push({ i, q: q.question, probs });
      }
      box.remove(); return { n: set.questions.length, out, fixed };
    }, id);
    bad += res.out.length;
    console.log(`${id}: ${res.n} questions, ${res.out.length} bad scenes`);
    res.out.forEach(x => console.log(`  #${x.i} ${x.q} → ${x.probs.join('; ')}`)); fixedAll.push(...res.fixed);
  }
  console.log(`laid again by sceneFix (cards that covered each other): ${fixedAll.length}`); fixedAll.forEach(x => console.log('  ' + x));
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(2); });
