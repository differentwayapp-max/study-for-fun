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
  .replace(/(\d|\}|')cq([hwi])(?=[,)'\s;"`])/g, '$1xq$2')
  .replace('<script type="module">', '<script>');   // no top-level await before Chrome 89: as a plain script, a top-level await is a syntax error – the whole sign-in would never run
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
      delete Element.prototype.replaceChildren; delete Document.prototype.replaceChildren; delete DocumentFragment.prototype.replaceChildren;   // Chrome 86+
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
    // the main script ran (Firebase, the sign-in): not just what the phone saved
    ok(await p.evaluate(() => !!window.__sffStage && typeof window.__sffResolve === 'function'), `${lang}: the main script runs (stage: ${await p.evaluate(() => window.__sffStage)})`);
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
    await p.evaluate(() => { window.SFF_FAMS = [{ id: 'fx1', role: 'owner', name: 'נועה' }]; famActs('fx1'); }); await p.waitForTimeout(350); await cover('#famActDlg', "a family's ⋯ sheet");
    await p.evaluate(() => closeFamActs()); await p.waitForTimeout(350);
    // a picture and a memory card have a height; the match game's stage has its look
    const pics = await p.evaluate(async () => { const s = getSet('o1'); startGame(s, null, 'choice', 0); await new Promise(r => setTimeout(r, 400));
      const sc = document.querySelector('#vGame .scene'), out = { scene: sc ? Math.round(sc.getBoundingClientRect().height) : -1, items: sc ? [...sc.querySelectorAll('[data-cs]')].map(e => parseFloat(getComputedStyle(e).fontSize)) : [] };
      // a drawn shape (an SVG – no aspect-ratio / container units in it): the frame has a height, the drawing fills it, its labels 11px+
      const d = document.createElement('div'); d.style.cssText = 'position:fixed;top:0;left:0;width:336px;z-index:99999'; d.innerHTML = sceneHtml([{ e: SHAPE_E, shape: { k: 'trap', l: { a: '5 ס״מ', b: '9 ס״מ', h: '?' } } }]);
      document.body.appendChild(d); await new Promise(r => setTimeout(r, 120)); const sv = d.querySelector('svg.shape'), sf = d.firstElementChild.getBoundingClientRect();
      out.shape = { h: Math.round(sf.height), svg: Math.round(sv.getBoundingClientRect().height), px: +(sv.getScreenCTM().a * 11).toFixed(1) }; d.remove();
      quitGame && document.getElementById('vGame') && (G.res = []); startGame(s, null, 'match', 0); await new Promise(r => setTimeout(r, 500));
      const st = document.querySelector('#vGame .stage'); out.hasm = st.classList.contains('hasm'); out.stageBg = getComputedStyle(st).backgroundColor;
      return out; });
    ok(pics.scene !== 0 && (pics.scene < 0 || pics.scene > 100), `${lang}: a picture keeps its height (${pics.scene}px)`);
    ok(!pics.items.length || pics.items.every(x => x > 8), `${lang}: the picture's items have a size (${pics.items.slice(0, 4).join(', ')}px)`);
    ok(pics.shape.h > 100 && pics.shape.svg >= pics.shape.h - 6 && pics.shape.px >= 11, `${lang}: a drawn shape keeps its size (frame ${pics.shape.h}px, drawing ${pics.shape.svg}px, labels ${pics.shape.px}px)`);
    ok(pics.hasm && /228, 241, 255/.test(pics.stageBg), `${lang}: the match game's stage has its look (${pics.stageBg})`);
    // the dialogs written with style="" in the page: the kid's link, a report, adding a practice set, deleting the account
    for (const [fn, sel, what] of [["openKidLink('k1')", '#linkDlg', "the kid's link"], ["openReport(getSet('o1'),0)", '#repDlg', 'a report'],
      ["openAddDialog('math4')", '#addDlg', 'adding a practice set'], ['openDelAcc()', '#delAccDlg', 'deleting the account']]) {
      await p.evaluate(f => { G = null; go('kids'); try { const r = eval(f); if (r && r.catch) r.catch(() => {}); } catch (e) {} }, fn); await p.waitForTimeout(500);
      await cover(sel, what); await p.evaluate(s => document.querySelector(s)?.classList.add('hidden'), sel);
    }
    // the progress ring on the kid's card: its number inside the ring
    const ring = await p.evaluate(async () => { go('kids'); renderKids(); await new Promise(r => setTimeout(r, 300));
      return [...document.querySelectorAll('.kring, .prring, .sring')].filter(e => e.offsetParent).slice(0, 3).map(e => { const o = e.getBoundingClientRect(), c = e.querySelector(':scope>b, :scope>span, b');
        if (!c) return null; const i = c.getBoundingClientRect(); return { inside: i.left >= o.left - 1 && i.right <= o.right + 1 && i.top >= o.top - 1 && i.bottom <= o.bottom + 1, o: [o.x, o.y, o.width, o.height].map(Math.round), i: [i.x, i.y, i.width, i.height].map(Math.round) }; }).filter(Boolean); });
    ok(ring.length && ring.every(r => r.inside), `${lang}: the kid card's progress ring holds its number (${JSON.stringify(ring[0])})`);
    // a whole game in every mode, to the end screen; in multiple choice the number never covers the answer's text
    const keys = await p.evaluate(async () => { G = null; startGame(getSet('o1'), null, 'choice', 0); await new Promise(r => setTimeout(r, 400));
      return [...document.querySelectorAll('#gPlay .opt')].map(o => { const k = o.querySelector('.key'); if (!k) return true; const kr = k.getBoundingClientRect();
        const t = document.createRange(); const tn = [...o.childNodes].filter(n => n !== k && (n.textContent || '').trim()); if (!tn.length) return true;
        t.setStartBefore(tn[0]); t.setEndAfter(tn[tn.length - 1]); const tr = t.getBoundingClientRect(); return kr.right <= tr.left + 1 || kr.left >= tr.right - 1; }); });
    ok(keys.length && keys.every(Boolean), `${lang}: in multiple choice the answer's number never covers its text (${keys.join(',')})`);
    await p.evaluate(async () => { const en1 = await loadShare('en1'); en1.id = 'L1'; en1.questions = en1.qs; en1.kidId = 'k1'; en1.created = Date.now(); sets.push(en1); });
    for (const [mode, sid] of [['choice', 'o1'], ['match', 'o1'], ['memory', 'o1'], ['riddle', 'o1'], ['spell', 'o1'], ['choice', 'L1'], ['match', 'L1']]) {
      const before = errs.length;
      await p.evaluate(([m, id]) => { G = null; const s = getSet(id), c = getChapters(s).findIndex(x => x.qs.length >= 4); startGame(s, null, m, Math.max(0, c)); }, [mode, sid]); await p.waitForTimeout(300);
      let end = false;
      for (let g = 0; g < 120 && !end; g++) {
        const st = await p.evaluate(() => ({ end: !$('vEnd').classList.contains('hidden'), mode: G && G.mode, sheet: $('gSheet').classList.contains('show'), riddle: !!document.querySelector('#rTiles'), opts: !!document.querySelector('#gPlay .opt') }));
        if (st.end) { end = true; break; }
        if (st.sheet) { await p.evaluate(() => { const b = [...document.querySelectorAll('#gSheet .btn')].pop(); b && b.click(); }); await p.waitForTimeout(250); continue; }
        if (st.mode === 'memory') { await p.evaluate(() => { const M = G.mem; const left = M.cards.map((c, i) => ({ c, i })).filter(x => !$('mc' + x.i).classList.contains('got')); if (!left.length) return; const a = left[0], b2 = left.find(x => x.c.p === a.c.p && x.i !== a.i); memFlip(a.i); if (b2) memFlip(b2.i); }); await p.waitForTimeout(700); continue; }
        if (st.mode === 'match') { await p.evaluate(() => { const M = G.m; const i = M.lay === 'B' ? M.cur : M.slice.findIndex((_, k) => !M.done[k]); if (i < 0) return; const a = M.slice[i] && M.slice[i].options ? M.slice[i].options[M.slice[i].answer] : null;
          if (M.lay === 'A') matchSel(i); const j = [...document.querySelectorAll('[id^="ma"], [id^="m"]')].length; matchTo(i); }); await p.waitForTimeout(400); continue; }
        if (st.riddle) { await p.evaluate(() => { const R = G.r; [...R.ans.replace(/ /g, '')].forEach(c => riddleTap(R.tiles.findIndex(t => !t.used && t.c === c))); }); await p.waitForTimeout(1900); continue; }
        if (st.opts) { await p.evaluate(() => choicePick(curQ().answer)); await p.waitForTimeout(1900); continue; }
        await p.waitForTimeout(300);
      }
      ok(end && errs.length === before, `${lang}: a whole ${sid === 'L1' ? 'listening ' : ''}${mode} game to the end screen, no page errors ${errs.slice(before, before + 2).join(' | ')}`);
    }
    ok(!errs.length, `${lang}: no page errors ${errs.slice(0, 2).join(' | ')}`);
    await ctx.close();
  }
  await b.close(); console.log(fails ? `${fails} failed` : 'all passed'); if (fails) process.exitCode = 1;
})().catch(e => { console.error('FAIL', e); process.exit(1); });
