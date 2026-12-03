// The catalog's "tick the topics" card (a bug from an Android phone, 3.12): the add button (.pickgo) sticks to the bottom of the
// screen ONLY while the topics are there (it sits in .pickwrap with them) – never over the set's title or the "tick the topics"
// row; disabled it is opaque (no text shows through it); its text may take two lines and is never cut; scrolled to the end the
// last topic shows above it. The top bar in a large system font: "‹ חזרה" / "‹ Back" stays on the screen, the title shortens (…),
// the kid's grade tab is in view. He + en, at 360×740, 412×892 and a Galaxy S9+ (320×658), at font sizes ×1, ×1.3 and ×1.5
// (Android's large font = the whole page bigger: a viewport / zoom, deviceScaleFactor × zoom).
// Usage: the app served (PORT, default 8765) → node tools/tests/local_catalog_pick.js
const { chromium } = require('playwright');
const APP = `http://localhost:${process.env.PORT || 8765}/`;
(async () => {
  const b = await chromium.launch(); let fails = 0, n = 0;
  const ok = (c, m) => { n++; if (!c) { fails++; console.log('  ✗ ' + m); } };
  for (const lang of ['he', 'en']) for (const [W, H, dpr] of [[360, 740, 2], [412, 892, 2.6], [320, 658, 4.5]]) for (const z of [1, 1.3, 1.5]) {
    const tag = `${lang} ${W}×${H} ×${z}`;
    const ctx = await b.newContext({ viewport: { width: Math.round(W / z), height: Math.round(H / z) }, deviceScaleFactor: dpr * z, isMobile: true, hasTouch: true });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(l => { localStorage.setItem('sff_lang', l); localStorage.setItem('sff_kids', JSON.stringify([{ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A' }])); }, lang);
    await p.goto(APP, { waitUntil: 'load' }); await p.waitForTimeout(1500);
    await p.evaluate(async () => { document.getElementById('fbLogin')?.remove(); document.documentElement.classList.remove('booting'); await openCatalog('k1'); CAT.subj = 'מתמטיקה'; renderCatalog(); });
    await p.waitForFunction(() => document.querySelector('#catList .pickgo') && !document.querySelector('#catList .skel'), null, { timeout: 15000 });
    await p.evaluate(() => { CAT.pick = {}; renderCatalog(); scrollTo(0, 0); }); await p.waitForTimeout(250);
    const R = await p.evaluate(() => {
      const card = document.querySelector('#catList .catcard'), btn = card.querySelector('.pickgo'), rr = e => e.getBoundingClientRect();
      const hit = (a, b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
      const vh = innerHeight, vw = visualViewport.width, out = {};
      const g = rr(btn), onScreen = g.top < vh && g.bottom > 0;
      out.start = { title: onScreen && hit(g, rr(card.querySelector('.catttl'))), hd: onScreen && hit(g, rr(card.querySelector('.pickhd'))) };
      // the topics it covers at the start: only as a bar pinned over the list (never above the list's top)
      out.startAboveList = onScreen && g.top < rr(card.querySelector('.picklist')).top - 1;
      // the middle of the list: pinned, opaque, nothing behind it shows through
      const L = [...card.querySelectorAll('.pick')], mid = L[Math.floor(L.length / 2)];
      scrollTo(0, scrollY + rr(mid).top - vh / 2);
      const g2 = rr(btn), cs = getComputedStyle(btn), x = g2.left + g2.width / 2, y = g2.top + g2.height / 2, at = document.elementFromPoint(x, y);
      out.mid = { pinned: Math.abs(g2.bottom - (vh - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nh')) || 70) - 8)) < 3 || g2.bottom <= vh, opacity: cs.opacity, top: !!at && (at === btn || btn.contains(at)), disabled: btn.disabled };
      // the end: the last topic above the button
      scrollTo(0, document.documentElement.scrollHeight);
      out.end = rr(L[L.length - 1]).bottom <= rr(btn).top + 1;
      out.cut = btn.scrollHeight > btn.clientHeight + 1 || btn.scrollWidth > btn.clientWidth + 1;
      // the top bar
      const hb = document.querySelector('header'), back = document.getElementById('topBack'), tt = document.getElementById('topTitle'), br = rr(back);
      out.back = back.offsetWidth > 0 && br.left >= -1 && br.right <= vw + 1;
      out.hdrFits = hb.scrollWidth <= hb.clientWidth + 1 && rr(tt).right <= vw + 1 && rr(tt).left >= -1;
      const bar = document.getElementById('catGrades'), on = bar.querySelector('.gbtn.on'), bb = rr(bar), ob = on && rr(on);
      out.grade = !!ob && ob.left >= bb.left - 1 && ob.right <= bb.right + 1;
      out.wide = document.documentElement.scrollWidth <= vw + 1 && innerWidth <= vw + 1;   // innerWidth grows with a too-wide page – the screen is the visual viewport
      return out; });
    ok(!R.start.title && !R.start.hd && !R.startAboveList, `${tag}: at the start the button covers neither the set's title nor the "tick the topics" row ${JSON.stringify(R.start)}`);
    ok(R.mid.pinned && R.mid.opacity === '1' && R.mid.top, `${tag}: in the middle of the list it is pinned, opaque, nothing shows through ${JSON.stringify(R.mid)}`);
    ok(R.end, `${tag}: at the end the last topic is above the button`);
    ok(!R.cut, `${tag}: the button's text is not cut`);
    ok(R.back && R.hdrFits, `${tag}: the top bar – back on the screen, the title fits (…)`);
    ok(R.grade, `${tag}: the kid's grade tab is in view`);
    ok(R.wide, `${tag}: no sideways scroll`);
    ok(!errs.length, `${tag}: no page errors ${errs.slice(0, 2).join(' | ')}`);
    if (process.env.OUT) await p.screenshot({ path: `${process.env.OUT}/pick_${lang}_${W}_${z}.png` });
    await ctx.close();
  }
  await b.close(); console.log(`${n - fails}/${n} ok`); if (fails) process.exitCode = 1;
})().catch(e => { console.error('FAIL', e); process.exit(1); });
