// The map's top bar (7.12, an iPhone in production): "🎨 העולם שלי" and "‹ חזרה" both sit INSIDE the bar (the back link used to
// fall to a second row, under the bar and over the map's header), nothing overlaps, and the bar's height (--hh) follows a safe
// area that arrives after the first measure (the header is border-box: a plain ResizeObserver never heard it – the bar then
// covered the top of the screen by the notch's height). 320 / 360 / 390 / 430 wide × he / en × parent / kid × safe area 0 / 59.
// Usage: the app served on 8765 → node tools/tests/local_topbar.js   (OUT=dir for screenshots)
const { chromium } = require('playwright');
const OUT = process.env.OUT;
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const lang of ['he', 'en']) for (const w of [320, 360, 390, 430]) for (const sat of [0, 59]) for (const kidMode of [false, true]) {
  const p = await (await b.newContext({ viewport: { width: w, height: 780 }, deviceScaleFactor: 1 })).newPage();
  p.on('pageerror', e => { console.log('ERR', e.message); bad++; });
  await p.addInitScript(l => localStorage.setItem('sff_lang', l), lang);
  await p.goto(`http://localhost:${process.env.PORT || 8765}/`, { waitUntil: 'load' }); await p.waitForTimeout(1500);
  await p.evaluate(() => { ['fbLogin','sffLoad','intro','splash'].forEach(i => document.getElementById(i)?.remove()); document.documentElement.classList.remove('booting'); });
  await p.evaluate(async km => {
    kids.push({ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A', world: 'princess' });
    const base = await loadShare('en4'); const s = JSON.parse(JSON.stringify(base)); Object.assign(s, { id: 'sA', questions: s.qs.slice(0, 40), kidId: 'k1', created: Date.now() }); delete s.demo; delete s.examDate; sets.push(s);
    activeKid = 'k1'; go(km ? 'kid' : 'kids'); openRoad('sA');
  }, kidMode);
  await p.waitForTimeout(400);
  await p.evaluate(s => { document.documentElement.style.setProperty('--sat', s + 'px'); }, sat);   // the safe area arrives late
  await p.waitForTimeout(700);
  const m = await p.evaluate(() => { const r = e => { const x = e && e.getBoundingClientRect(); return x && x.width ? { t: Math.round(x.top), b: Math.round(x.bottom), l: Math.round(x.left), r: Math.round(x.right) } : null; };
    const T = document.getElementById('topTitle');
    return { hh: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hh')), header: r(document.querySelector('header')), back: r(document.getElementById('topBack')), world: r(document.getElementById('worldBtn')), menu: r(document.getElementById('menuBtn')), title: r(T), cut: T.scrollWidth > T.clientWidth, tw: T.clientWidth, roadhdr: r(document.querySelector('#vRoad .roadhdr')), sx: document.documentElement.scrollWidth }; });
  const H = m.header, inBar = x => x && x.t >= H.t && x.b <= H.b, noOv = (a, c) => !a || !c || a.r <= c.l || c.r <= a.l;
  const ok = m.hh === H.b && inBar(m.back) && inBar(m.world) && inBar(m.menu) && m.roadhdr.t >= H.b && noOv(m.back, m.world) && noOv(m.world, m.title) && noOv(m.title, m.menu) && noOv(m.back, m.title) && m.sx <= w && m.back.l >= 0 && m.menu.r <= w;
  if (!ok) bad++;
  console.log((ok ? '✓' : '✗') + ` ${lang} ${w} sat${sat} ${kidMode ? 'kid' : 'parent'} hh=${m.hh} bar=${H.b} back=${m.back && m.back.t}-${m.back && m.back.b} hdr=${m.roadhdr.t} titleW=${m.tw}${m.cut ? ' (ellipsis)' : ''}`);
  if (OUT && lang === 'he' && !kidMode) await p.screenshot({ path: `${OUT}/fixed-${w}-sat${sat}.png` });
  await p.close();
  }
  console.log(bad ? `${bad} BAD` : 'all good'); await b.close(); if (bad) process.exit(1);
})();
