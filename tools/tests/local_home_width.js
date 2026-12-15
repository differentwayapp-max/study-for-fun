// The parent's home (two kids) never scrolls to the side (TestFlight 7.12, English, iPhone: "cut at the side, scrolls"):
// at 375 / 390 / 430 × he / en – the page is no wider than the screen, the open kid card is whole, the next card only peeks
// (the carousel, on purpose), and nothing inside the open card runs out of it.
// Usage: the app served on 8765 → node tools/tests/local_home_width.js   (OUT=dir: screenshots)
const { chromium } = require('playwright');
const OUT = process.env.OUT || '', BASE = process.env.BASE || 'http://localhost:8765/';
(async () => {
  const b = await chromium.launch(); const fails = []; const ok = (c, m) => { if (!c) fails.push(m); console.log(`  ${c ? '✓' : '✗'} ${m}`); };
  for (const lang of ['he', 'en']) for (const w of [375, 390, 430]) {
    const p = await (await b.newContext({ viewport: { width: w, height: 812 }, deviceScaleFactor: OUT ? 2 : 1, hasTouch: true, isMobile: true })).newPage();
    p.on('pageerror', e => fails.push(`${lang} ${w}: page error ${e.message}`));
    await p.addInitScript(l => localStorage.setItem('sff_lang', l), lang);
    await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1500);
    await p.evaluate(async () => { document.getElementById('fbLogin')?.remove(); document.getElementById('intro')?.remove(); document.getElementById('sffLoad')?.remove();
      document.documentElement.classList.remove('booting'); window.SFF_ROLE = window.SFF_ROLE || 'owner';
      kids.push({ id: 'k1', name: 'Alexandra', grade: 3, color: '#FF5C8A' }, { id: 'k2', name: 'Jonathan', grade: 5, color: '#2F6BFF' });
      for (const [s, k] of [['en4', 'k1'], ['math4', 'k1'], ['en6', 'k2']]) { try { applyImport(await loadShare(s), kidById(k)); } catch (e) {} }
      store.save(); go('kids'); });
    await p.waitForTimeout(900); await p.evaluate(() => { ['intro', 'onb', 'focusNew', 'worldSheet'].forEach(i => document.getElementById(i)?.remove()); go('kids'); }); await p.waitForTimeout(500);
    for (const at of [0, 1]) {
      if (at) { await p.evaluate(() => { const c = document.getElementById('kidCar'); const s = c && c.querySelectorAll('.slide')[1]; if (s) s.scrollIntoView({ inline: 'center', block: 'nearest' }); }); await p.waitForTimeout(700); }
      const r = await p.evaluate(() => { const se = document.scrollingElement, car = document.getElementById('kidCar');
        const S = [...(car ? car.querySelectorAll('.slide') : [])].map(x => { const q = x.getBoundingClientRect(); return { l: Math.round(q.left), r: Math.round(q.right), name: (x.querySelector('h2') || {}).textContent || '' }; });
        const open = S.reduce((a, x) => { const v = Math.min(x.r, innerWidth) - Math.max(x.l, 0); return v > a.v ? { v, x } : a; }, { v: -1 }).x;
        const card = open && [...car.querySelectorAll('.slide')][S.indexOf(open)], R = card && card.getBoundingClientRect();
        const out = card ? [...card.querySelectorAll('*')].filter(e => { const q = e.getBoundingClientRect(); return q.width && q.height && getComputedStyle(e).visibility !== 'hidden' && (q.left < R.left - 1 || q.right > R.right + 1) && !e.closest('[style*="overflow"]'); }).map(e => e.className || e.tagName).slice(0, 4) : [];
        return { side: se.scrollWidth - innerWidth, bodyW: document.body.scrollWidth - innerWidth, open, out, n: S.length }; });
      const tag = `${lang} ${w} card ${at + 1}`;
      ok(r.side <= 0 && r.bodyW <= 0, `${tag}: no page scroll to the side (${r.side}px)`);
      ok(r.open && r.open.l >= -1 && r.open.r <= w + 1, `${tag}: the open card is whole ${r.open && r.open.name} [${r.open && r.open.l}, ${r.open && r.open.r}]`);
      ok(!r.out.length, `${tag}: nothing runs out of the open card ${JSON.stringify(r.out)}`);
      if (OUT) await p.screenshot({ path: `${OUT}/home_${lang}_${w}_${at + 1}.png` });
    }
    await p.close();
  }
  await b.close();
  console.log(fails.length ? `✗ ${fails.length} failed` : '✓ local_home_width');
  process.exit(fails.length ? 1 : 0);
})();
