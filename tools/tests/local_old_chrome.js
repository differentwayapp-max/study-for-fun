// An older Chrome (80–86 – the Google Play app on an old Android, reported twice, 1.12): no inset / inset-inline* (Chrome 87),
// no :has (105), no aspect-ratio (88), no container units (105). Simulated here: the page is served with those words broken
// ("inset:" → "x-inset:", ":has(" → ":xhas(", "aspect-ratio:" → "x-aspect-ratio:", "cqh/cqw/cqi" → "xqh…") and CSS.supports
// answering "no" for them – so every rule that depends on them is dropped, as an old browser does. At 360×740, he and en:
// - the splash and "רגע…" (#sffLoad) cover the whole screen; "רגע…" is hidden while the splash is up and over the sign-in;
// - the sign-in (#fbLogin), the intro (parent, kid, teacher), ☰, a question window (askSure), a document (privacy),
//   the readiness / history sheets: each covers the whole screen (before the fix: a small box in the corner / under the screen);
// - a picture (.scene) and a memory card still have a height; the match game's stage keeps its look (no :has);
// - no element that should cover the screen is smaller than it; no page errors.
// Usage: the app served (PORT, default 8765) → node tools/tests/local_old_chrome.js
const { chromium } = require('playwright');
const PORT = process.env.PORT || 8765, APP = `http://localhost:${PORT}/`;
const W = 360, H = 740;
const old = t => t.replace(/(inset(-inline(-start|-end)?)?):/g, 'x-$1:').replace(/:has\(/g, ':xhas(').replace(/aspect-ratio:/g, 'x-aspect-ratio:')
  .replace(/(\d|\}|')cq([hwi])(?=[,)'\s;"`])/g, '$1xq$2');
(async () => {
  const b = await chromium.launch(); let fails = 0;
  const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails++; };
  for (const lang of ['he', 'en']) {
    console.log(`== ${lang}`);
    const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true });
    await ctx.route(new RegExp(`^${APP.replace(/[/.]/g, '\\$&')}(\\?.*)?(#.*)?$`), async r => { const res = await r.fetch(); r.fulfill({ response: res, body: old(await res.text()) }); });
    await ctx.route(/\/kid-rest\.js/, async r => { const res = await r.fetch(); r.fulfill({ response: res, body: old(await res.text()) }); });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(l => { localStorage.setItem('sff_lang', l);
      const s0 = CSS.supports.bind(CSS); CSS.supports = function (a, v) { const t = String(a) + ' ' + String(v || '');
        return /inset|aspect-ratio|cq[hwib]\b|:has/.test(t) ? false : s0.apply(CSS, arguments); }; }, lang);
    await p.goto(APP, { waitUntil: 'commit' });
    // the splash and "רגע…" while booting
    await p.waitForSelector('#splash', { state: 'attached', timeout: 10000 }).catch(() => {});
    const boot = await p.evaluate(() => { const r = id => { const e = document.getElementById(id); if (!e) return null; const b = e.getBoundingClientRect(), cs = getComputedStyle(e);
      return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), shown: cs.display !== 'none' && cs.visibility !== 'hidden' }; };
      return { sp: r('splash'), ld: r('sffLoad'), spOut: (document.getElementById('splash') || {}).className, booting: document.documentElement.classList.contains('booting') }; });
    if (boot.sp && boot.sp.shown) ok(boot.sp.x === 0 && boot.sp.y === 0 && boot.sp.w === W && boot.sp.h === H, `${lang}: the splash covers the screen (${JSON.stringify(boot.sp)})`);
    ok(!(boot.ld && boot.ld.shown && boot.sp && boot.sp.shown && !/\bout\b/.test(boot.spOut)), `${lang}: "רגע…" is not shown over the splash (${JSON.stringify(boot.ld)})`);
    await p.waitForTimeout(2500);
    const cover = async (sel, what) => { const r = await p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect();
      return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; }, sel);
      ok(r && r.x === 0 && r.y === 0 && r.w === W && r.h === H, `${lang}: ${what} covers the screen (${JSON.stringify(r)})`); };
    // the sign-in (the terms' approval uses the same #fbLogin), and no "רגע…" over it
    await cover('#fbLogin', 'the sign-in');
    ok(await p.evaluate(() => { const e = document.getElementById('sffLoad'); return !e || getComputedStyle(e).display === 'none' || !document.documentElement.classList.contains('booting'); }), `${lang}: no "רגע…" over the sign-in`);
    // the intros
    await p.evaluate(() => { document.getElementById('fbLogin')?.remove(); document.documentElement.classList.remove('booting'); });
    for (const [fn, what] of [['openIntro(false)', 'the parent intro'], ['openIntro(true)', 'the kid intro'], ["openTeacherIntro('tutor')", 'the teacher intro']]) {
      await p.evaluate(f => { document.getElementById('intro')?.remove(); try { eval(f); } catch (e) { window.__ie = String(e); } }, fn); await p.waitForTimeout(250);
      await cover('#intro', what); await p.evaluate(() => document.getElementById('intro')?.remove());
    }
    // the family's screens: ☰, a question window, a document, the readiness and history sheets
    await p.evaluate(async () => { kids.push({ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A' }); saveKidsLocal();
      const s = await loadShare('math4'); s.id = 'o1'; s.questions = s.qs; s.kidId = 'k1'; s.created = Date.now() - 4 * 864e5; s.examDate = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10); sets.push(s);
      history.unshift({ at: Date.now() - 864e5, kidId: 'k1', setId: 'o1', ch: 0, right: 7, n: 10, mode: 'choice', qr: [], qk: [], topics: {} }); });
    await p.evaluate(() => openMenu()); await p.waitForTimeout(300); await cover('#sideMenu', '☰');
    const panel = await p.evaluate(() => { const e = document.querySelector('#sideMenu .dpanel'); const b = e.getBoundingClientRect(); return { x: Math.round(b.x), r: Math.round(b.right), w: Math.round(b.width) }; });
    ok(lang === 'he' ? panel.r === W : panel.x === 0, `${lang}: ☰'s panel at the ${lang === 'he' ? 'right' : 'left'} edge (${JSON.stringify(panel)})`);
    await p.evaluate(() => closeMenu && closeMenu()); await p.waitForTimeout(300);
    const sure = p.evaluate(() => askSure({ title: 'בדיקה', text: 'x' })); await p.waitForTimeout(250); await cover('#sureDlg', 'a question window (askSure)');
    await p.evaluate(() => document.getElementById('sureNo').click()); await sure;
    await p.evaluate(() => openDoc('privacy.html')); await p.waitForTimeout(400); await cover('#docView', 'a document (privacy)');
    await p.evaluate(() => closeDoc && closeDoc()); await p.waitForTimeout(300);
    await p.evaluate(() => openRoad('o1')); await p.waitForTimeout(400);
    await p.evaluate(() => openReadySheet()); await p.waitForTimeout(350); await cover('#rdSheet', 'the readiness sheet');
    await p.evaluate(() => closeReadySheet()); await p.waitForTimeout(350);
    await p.evaluate(() => openSetHistory('o1')); await p.waitForTimeout(350); await cover('#histDlg', 'the history sheet');
    await p.evaluate(() => closeSetHistory()); await p.waitForTimeout(350);
    // a picture and a memory card have a height; the match game's stage has its look
    const pics = await p.evaluate(async () => { const s = getSet('o1'); startGame(s, null, 'choice', 0); await new Promise(r => setTimeout(r, 400));
      const sc = document.querySelector('#vGame .scene'), out = { scene: sc ? Math.round(sc.getBoundingClientRect().height) : -1, items: sc ? [...sc.querySelectorAll('[data-cs]')].map(e => parseFloat(getComputedStyle(e).fontSize)) : [] };
      quitGame && document.getElementById('vGame') && (G.res = []); startGame(s, null, 'match', 0); await new Promise(r => setTimeout(r, 500));
      const st = document.querySelector('#vGame .stage'); out.hasm = st.classList.contains('hasm'); out.stageBg = getComputedStyle(st).backgroundColor;
      return out; });
    ok(pics.scene !== 0 && (pics.scene < 0 || pics.scene > 100), `${lang}: a picture keeps its height (${pics.scene}px)`);
    ok(!pics.items.length || pics.items.every(x => x > 8), `${lang}: the picture's items have a size (${pics.items.slice(0, 4).join(', ')}px)`);
    ok(pics.hasm && /228, 241, 255/.test(pics.stageBg), `${lang}: the match game's stage has its look (${pics.stageBg})`);
    ok(!errs.length, `${lang}: no page errors ${errs.slice(0, 2).join(' | ')}`);
    await ctx.close();
  }
  await b.close(); console.log(fails ? `${fails} failed` : 'all passed'); if (fails) process.exitCode = 1;
})().catch(e => { console.error('FAIL', e); process.exit(1); });
