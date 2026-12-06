// Drawn shapes (geometry questions – shapeSvg in index.html): every kind × Hebrew / English labels × a 360px phone and an
// iPhone SE (375×548, the short in-game picture) – every label inside the frame, on-screen at 11px or more, no two labels on
// each other, a Hebrew label right-to-left with its number whole. Then every shape of the catalog (he + en): the same, and no
// label that is the answer. Also: cleanScene keeps the item (and reads the AI's "SHAPE …" text), an app from before shapes
// draws nothing for it. OUT=dir → screenshots. Needs the app served on :8765.
const { chromium } = require('playwright');
const OUT = process.env.OUT || '';
const HE = { len: n => n + ' ס״מ', area: 'שטח 112.5 סמ״ר', per: 'היקף 112.5 ס״מ' }, EN = { len: n => n + ' cm', area: 'Area 112.5 cm²', per: 'Perimeter 112 cm' };
const kinds = L => [
  { k: 'tri', l: { b: L.len(12.5), h: L.len(4.5), s1: L.len(13), s2: L.len(10.5) } }, { k: 'tri', l: { b: L.len(8), h: '?', area: L.area } },
  { k: 'rtri', l: { a: L.len(12.5), b: L.len(16.5), c: '?' } }, { k: 'rtri', r: 1, l: { a: L.len(1), b: L.len(1), c: '?' } }, { k: 'rtri', r: .35, l: { a: '?', b: L.len(24), c: L.len(25) } },
  { k: 'iso', l: { b: L.len(12.5), s: L.len(13), h: L.len(10.5) } }, { k: 'iso', l: { b: L.len(12), s: '?', per: L.per } }, { k: 'iso', r: .77, l: { b: L.len(10), s: L.len(13), h: '?' } }, { k: 'iso', r: .57, l: { b: L.len(4), s: L.len(7.5), per: L.per } },
  { k: 'para', l: { b: L.len(12.5), h: L.len(4.5), s: L.len(10.5), area: L.area } },
  { k: 'para', r: .6, l: { b: L.len(12.5), h: L.len(24.5), s: L.len(26.5), area: L.area } }, { k: 'trap', r: .6, l: { a: L.len(14.5), b: L.len(16.5), h: L.len(20.5), s: L.len(21.5) } }, { k: 'para', r: .6, l: { b: L.len(2.5), h: '?' } },
  { k: 'trap', l: { a: L.len(12.5), b: L.len(17.5), h: L.len(2.5), s: L.len(10.5) } }, { k: 'trap', l: { a: L.len(3), b: L.len(7), h: '?', area: L.area } },
  { k: 'rect', l: { a: L.len(12.5), b: L.len(35), d: L.len(37.5) } }, { k: 'rect', r: 1, l: { a: L.len(20), b: L.len(21), d: '?' } }, { k: 'rect', r: .35, l: { a: L.len(35), b: L.len(12), d: '?', per: L.per, area: L.area } },
  { k: 'sq', l: { a: L.len(12.5), d: L.len(17) } }, { k: 'sq', l: { a: '?', area: L.area } },
  { k: 'sqc', l: { a: L.len(12.5), r: L.len(5), area: L.area } },
  { k: 'iso', l: { v: 'ABC', m: 'D', n1: 'BC = 10', n2: 'BD = ?' } }, { k: 'iso', r: .6, l: { v: 'ABC', m: 'D', s: L.len(12.5) } }, { k: 'tri', l: { v: 'ABC', b: L.len(12.5), s1: L.len(13), s2: L.len(10.5) } }, { k: 'rtri', l: { v: 'ABC', a: L.len(12.5), b: L.len(16.5), c: '?' } },
  { k: 'para', l: { v: 'ABCD', t: L.len(12.5), b: '?', s: L.len(10.5) } }, { k: 'para', l: { v: 'ABCD', x: 'M', n1: 'AC = 12', n2: 'AM = ?' } }, { k: 'trap', l: { v: 'ABCD', a: L.len(12.5), b: L.len(17.5), s: L.len(10.5) } },
  { k: 'rect', l: { v: 'ABCD', x: 'M', a: L.len(12.5), b: L.len(35), n1: 'AC = 14', n2: 'BM = ?' } }, { k: 'sq', l: { v: 'ABCD', x: '.', a: L.len(12.5) } }, { k: 'rhomb', l: { v: 'ABCD', a: '2x+1', a2: 'x+6' } },
  { k: 'rhomb', l: { a: L.len(12.5), d1: L.len(24.5), d2: L.len(10.5), per: L.per } }, { k: 'rhomb', l: { a: '?', per: L.per } },
];
(async () => {
  const b = await chromium.launch(); let bad = 0; const fail = m => { bad++; console.log('  ✗ ' + m); };
  for (const [name, vp] of [['360', { width: 360, height: 740 }], ['SE', { width: 375, height: 548 }]]) for (const lang of ['he', 'en']) {
    const p = await (await b.newContext({ viewport: vp, deviceScaleFactor: OUT ? 2 : 1 })).newPage();
    await p.addInitScript(l => { try { localStorage.setItem('sff_lang', l); } catch (e) {} }, lang);   // Hebrew is a right-to-left page: the labels' anchors must not turn with it
    await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(1200);
    const measure = (items, game) => p.evaluate(async ({ items, game }) => {
      const box = document.createElement('div'); box.id = 'shpTest'; box.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:99999;background:#fff;padding:12px;overflow:auto';
      document.body.appendChild(box); if (game) document.body.classList.add('ingame'); const out = [];
      for (const it of items) {
        box.innerHTML = sceneHtml([{ e: SHAPE_E, x: 50, y: 50, s: 10, shape: it.sh }]); await new Promise(r => requestAnimationFrame(r));
        const sc = box.firstElementChild, F = sc.getBoundingClientRect(), svg = sc.querySelector('svg'), T = [...svg.querySelectorAll('text')], probs = [];
        if (!svg || F.height < 100) probs.push('no drawing / a frame under 100px (' + Math.round(F.height) + ')');
        const k = svg.getScreenCTM().a, R = T.map(t => t.getBoundingClientRect());
        if (k * 11 < 11) probs.push(`labels at ${(k * 11).toFixed(1)}px`);
        // the drawing itself (the viewBox, letterboxed in the frame): nothing outside it
        const vb = { l: F.left + (F.width - 200 * k) / 2, t: F.top + (F.height - 100 * k) / 2 }; vb.r = vb.l + 200 * k; vb.b = vb.t + 100 * k;
        T.forEach((t, j) => { const r = R[j], s = t.textContent.replace(/[‪-‮]/g, '');
          if (r.left < Math.max(F.left, vb.l) - .5 || r.right > Math.min(F.right, vb.r) + .5 || r.top < Math.max(F.top, vb.t) - .5 || r.bottom > Math.min(F.bottom, vb.b) + .5) probs.push(`"${s}" (${t.dataset.k}) goes out of the frame`);
          const asked = T.some(x => x.textContent.includes('?'));   // a datum that equals the answer is fine when the asked measure is marked ("AB = 7. DC?")
          if (it.ans != null && !asked && s.replace(/\s/g, '').toLowerCase() === String(it.ans).replace(/[\s⁦-⁩]/g, '').toLowerCase()) probs.push(`the label "${s}" is the answer`);
          if (/[֐-׿]/.test(s) && !t.textContent.startsWith('‫')) probs.push(`"${s}" is not marked right-to-left`); });
        for (let a = 0; a < R.length; a++) for (let c = a + 1; c < R.length; c++) {
          const ox = Math.min(R[a].right, R[c].right) - Math.max(R[a].left, R[c].left), oy = Math.min(R[a].bottom, R[c].bottom) - Math.max(R[a].top, R[c].top);
          if (ox > 1 && oy > 3) probs.push(`"${T[a].textContent}" and "${T[c].textContent}" overlap`); }
        // a label never sits on the shape's outline (its middle line against every edge of the polygon)
        const pts = svg.querySelector('polygon').getAttribute('points').split(' ').map(Number), M = svg.getScreenCTM();
        const scr = (x, y) => ({ x: M.a * x + M.e, y: M.d * y + M.f });
        const E = []; for (let i = 0; i < pts.length; i += 2) E.push([scr(pts[i], pts[i + 1]), scr(pts[(i + 2) % pts.length], pts[(i + 3) % pts.length])]);
        const cross = (p1, p2, p3, p4) => { const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x); if (!d) return false;
          const u = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d, v = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d; return u > 0 && u < 1 && v > 0 && v < 1; };
        T.forEach((t, j) => { const r = R[j], y = (r.top + r.bottom) / 2; if (E.some(e => cross({ x: r.left + 1, y }, { x: r.right - 1, y }, e[0], e[1]))) probs.push(`"${t.textContent}" (${t.dataset.k}) is on the shape's outline`); });
        if (!sc.classList.contains('shp') || sc.querySelector('span')) probs.push('text cards drawn beside the shape');
        out.push({ name: it.name, probs, h: Math.round(F.height), px: +(k * 11).toFixed(1) });
        if (it.keep) await new Promise(r => setTimeout(r, 0));
      }
      box.remove(); document.body.classList.remove('ingame'); return out;
    }, { items, game });
    // 1. every kind, long labels
    const L = lang === 'he' ? HE : EN, items = kinds(L).map((sh, i) => ({ sh, name: `${sh.k}#${i}` }));
    for (const game of [false, true]) { const res = await measure(items, game); let n = 0;
      res.forEach(x => x.probs.forEach(m => { n++; fail(`${name} ${lang}${game ? ' in a game' : ''} ${x.name}: ${m}`); }));
      console.log(`${name} ${lang}${game ? ' (in a game)' : ''}: ${res.length} shapes, ${n} problems · picture ${res[0].h}px, labels ${res[0].px}px`); }
    // 2. the catalog's own shapes
    const cat = await p.evaluate(async () => { const ids = (await (await fetch('/share/catalog.json')).json()).sets.filter(x => x.shapes).map(x => x.id), out = [];
      for (const id of ids) { const set = await loadShare(id); set.qs.concat(set.qs2 || []).forEach(q0 => { const q = qv(q0), sh = sceneShape(q.scene); if (sh) out.push({ sh, name: id + ' «' + q.question + '»', ans: q.options[q.answer] }); }); }
      return out; });
    if (cat.length) { const res = await measure(cat, true); let n = 0; res.forEach(x => x.probs.forEach(m => { n++; fail(`${name} ${lang} ${x.name}: ${m}`); }));
      console.log(`${name} ${lang}: ${cat.length} catalog shapes, ${n} problems`);
      if (lang === 'en') cat.forEach(x => Object.values(x.sh.l).forEach(v => { if (/[֐-׿]/.test(v)) fail(`${x.name}: Hebrew label "${v}" in English`); })); }
    else console.log(`${name} ${lang}: no catalog set with shapes yet`);
    if (OUT) { await p.evaluate(items => { const box = document.createElement('div'); box.style.cssText = 'position:absolute;top:0;left:0;width:100%;z-index:99999;background:#fff;padding:12px';
        box.innerHTML = items.map(it => sceneHtml([{ e: SHAPE_E, shape: it.sh }])).join(''); document.body.appendChild(box); }, items);
      await p.screenshot({ path: `${OUT}/shapes_${name}_${lang}.png`, fullPage: true }); }
    // 3. the cleaner and an older app
    if (name === '360' && lang === 'he') { const r = await p.evaluate(() => { const o = {};
        const a = cleanScene([{ e: 'בסיס 7 ס״מ', x: 50, y: 30, s: 20 }, { e: SHAPE_E, x: 50, y: 50, s: 10, shape: { k: 'para', l: { b: '7 ס״מ', h: '?', zz: 'x' } } }]);
        o.keeps = a.length === 2 && a[1].shape && a[1].shape.k === 'para' && a[1].shape.l.h === '?' && !('zz' in a[1].shape.l);
        const ai = cleanScene([{ e: 'SHAPE trap a=5 ס״מ | b=9 ס״מ | h=?', x: 50, y: 50, s: 40 }]); o.ai = ai.length === 1 && ai[0].shape.k === 'trap' && ai[0].shape.l.b === '9 ס״מ';
        o.unknown = cleanScene([{ e: '🔺', x: 50, y: 50, s: 40 }, { e: SHAPE_E, shape: { k: 'star', l: { a: '1' } } }]).length === 1;
        o.clean = !!clean([{ topic: 't', question: 'q', options: ['1', '2', '3', '4'], answer: 0, scene: a }], ['t'])[0].scene[1].shape;
        o.check = codeChecks([{ question: 'מה הגובה?', options: ['5 ס״מ', '1', '2', '3'], answer: 0, scene: [{ e: SHAPE_E, shape: { k: 'para', l: { h: '5 ס״מ' } } }] }]).length === 1;
        o.data = dataPic({ question: 'q', options: [], scene: a }) === true && matchPic({ scene: a }).length === 0;
        // an app from before shapes: its cleaner keeps {e,x,y,s} only, its picture draws each item as a span – nothing to see
        const d = document.createElement('div'); d.style.cssText = 'position:fixed;top:0;left:0;width:336px'; d.innerHTML = `<div class="scene"><span dir="auto" style="left:50%;top:50%;font-size:20px">${SHAPE_E}</span></div>`;
        document.body.appendChild(d); o.oldApp = d.querySelector('span').getBoundingClientRect().width < 2; d.remove(); return o; });
      Object.entries(r).forEach(([k, v]) => { if (!v) fail('cleaner / older app: ' + k); }); console.log('cleaner, code check, older app:', JSON.stringify(r)); }
    await p.close();
  }
  await b.close(); console.log(bad ? `FAIL: ${bad} problems` : 'local_shapes: ok'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(2); });
