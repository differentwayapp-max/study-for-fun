// No network (4.12, the iPhone app: "nothing works and there is no message").
//  1. The app (he + en): offline after it loaded → the bar "📴 אין אינטרנט – התרגול ממשיך…" shows, and goes with online; it takes
//     no taps; a new practice set / an invitation / a kid's phone link / a bug report / the catalog with nothing loaded → "צריך
//     אינטרנט בשביל זה" at once (no spinner); a game goes on offline and is kept (the history – Firestore sends it when back).
//  2. The iPhone app (apple/): capacitor.config.json has server.errorPath, the file is in apple/www, its "try again" goes to
//     server.url (the same address), it opens by itself on 'online', he / en by the phone's language, nothing from the network.
// Usage: the app served on 8765 → node tools/tests/local_offline.js   (OUT=dir for screenshots)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const OUT = process.env.OUT || '';
const ROOT = path.join(__dirname, '..', '..');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };

  for (const lang of ['he', 'en']) {
    console.log(`1. the app · ${lang}`);
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }), p = await ctx.newPage();
    p.on('pageerror', e => errs.push(`${lang}: ${e.message}`));
    await p.addInitScript(l => localStorage.setItem('sff_lang', l), lang);
    await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(1800);
    await p.evaluate(async () => { document.getElementById('fbLogin')?.remove(); document.getElementById('sffLoad')?.remove();
      const s = await loadShare('math4'); s.id = 'o1'; s.questions = s.qs; delete s.demo; s.kidId = 'k1';
      kids.push({ id: 'k1', name: 'עדי', grade: 3, color: '#FF5C8A' }); activeKid = 'k1'; sets.push(s); window.SFF_ROLE = 'owner'; });
    const bar = () => p.evaluate(() => { const e = document.getElementById('netBar'), r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      return { shown: !e.classList.contains('hidden') && r.height > 0, text: e.innerText, taps: cs.pointerEvents !== 'none', top: r.top, w: r.width }; });
    ok(!(await bar()).shown, 'online: no bar');
    await ctx.setOffline(true); await p.waitForTimeout(300);
    const B = await bar();
    ok(B.shown && (lang === 'he' ? /📴 אין אינטרנט – התרגול ממשיך, השמירה תושלם כשהחיבור יחזור/ : /📴 No internet – practice goes on/).test(B.text) && !B.taps && B.w <= 390,
      `offline: the bar "${B.text}" (takes no taps, inside the screen)`);
    if (OUT) await p.screenshot({ path: `${OUT}/offline_bar_${lang}.png` });
    // what needs the server: a message at once, nothing spins
    const need = lang === 'he' ? /צריך אינטרנט בשביל זה/ : /This needs the internet/;
    const tryIt = async (name, js, dlgOk) => {
      const r = await p.evaluate(async js => { const v0 = [...document.querySelectorAll('.view:not(.hidden)')].map(v => v.id).join();
        try { await Promise.race([Promise.resolve(eval(js)), new Promise(r => setTimeout(r, 1500))]); } catch (e) {}
        await new Promise(r => setTimeout(r, 200));
        const d = document.getElementById('sureDlg'), t = d && !d.classList.contains('hidden') ? d.innerText : '';
        const dlg = [...document.querySelectorAll('#invDlg,#linkDlg,#bugDlg')].filter(x => !x.classList.contains('hidden')).map(x => x.id);
        if (d && t) document.getElementById('sureYes').click();
        return { t, dlg, views: [...document.querySelectorAll('.view:not(.hidden)')].map(v => v.id).join(), v0 }; }, js);
      ok(need.test(r.t) && (dlgOk || !r.dlg.length) && !/vWizard|vBuild/.test(r.views), `${name}: "${r.t.replace(/\s+/g, ' ').slice(0, 70)}"`);
      await p.waitForTimeout(250);
    };
    await tryIt('new practice set', 'openWizard("k1")');
    await tryIt('the build itself', 'build()');
    await tryIt('invite an adult', 'openInvite()');
    await tryIt('a kid\'s phone link', 'openKidLink("k1")');
    await p.evaluate(() => { openBug(); document.getElementById('bugText').value = 'x'; });   // writing one offline is fine; sending says so
    await tryIt('a bug report', 'sendBug()', true);
    await p.evaluate(() => document.getElementById('bugDlg').classList.add('hidden'));
    await tryIt('the catalog, nothing loaded', '(CAT.list=[], openCatalog("k1"))');
    // a game goes on, and is kept
    const G1 = await p.evaluate(async () => { const s = getSet('o1'), n0 = history.length; startGame(s, null, 'choice', 0);
      const ingame = !document.getElementById('vGame').classList.contains('hidden'), sure = !document.getElementById('sureDlg').classList.contains('hidden');
      G.res = G.qs.map(q => ({ q, ok: true })); G.i = G.qs.length; endGame(); await new Promise(r => setTimeout(r, 300));
      return { ingame, sure, kept: history.length === n0 + 1 && history[0].setId === 'o1', end: !document.getElementById('vEnd').classList.contains('hidden'),
        bar: !document.getElementById('netBar').classList.contains('hidden') }; });
    ok(G1.ingame && !G1.sure && G1.kept && G1.end && G1.bar, 'a game offline: plays, no message, ends, kept in the history; the bar stays');
    await ctx.setOffline(false); await p.waitForTimeout(300);
    ok(!(await bar()).shown, 'online again: the bar goes');
    const on = await p.evaluate(async () => { openWizard('k1'); await new Promise(r => setTimeout(r, 200)); return { wiz: !document.getElementById('vWizard').classList.contains('hidden'), sure: !document.getElementById('sureDlg').classList.contains('hidden') }; });
    ok(on.wiz && !on.sure, 'online: a new practice set opens as before');
    // a call that failed for the network (online, but the server cannot be reached) also shows it, until a call works
    const F = await p.evaluate(() => { netMark({ code: 'functions/unavailable', message: 'Failed to fetch' }); const a = !document.getElementById('netBar').classList.contains('hidden');
      netOk(); const b2 = !document.getElementById('netBar').classList.contains('hidden'); netMark({ code: 'quota' }); const c = !document.getElementById('netBar').classList.contains('hidden'); return { a, b2, c }; });
    ok(F.a && !F.b2 && !F.c, 'a network failure shows the bar, a working call hides it, another error does not show it');
    await ctx.close();
  }

  console.log('2. the iPhone app');
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'apple/capacitor.config.json'), 'utf8'));
  const ep = cfg.server && cfg.server.errorPath, file = ep && path.join(ROOT, 'apple', cfg.webDir || 'www', ep);
  ok(!!ep && fs.existsSync(file), `server.errorPath = "${ep}" and the file is in apple/${cfg.webDir}`);
  const html = file ? fs.readFileSync(file, 'utf8') : '';
  ok(!/<(script|link|img)[^>]+(src|href)=["']https?:/i.test(html) && !/@import|url\(\s*["']?https?:/i.test(html), 'the page loads nothing from the network');
  const srv = (html.match(/var SERVER = '([^']+)'/) || [])[1];
  ok(srv === String(cfg.server.url).replace(/\/$/, ''), `"try again" goes to server.url (${srv})`);
  for (const loc of ['he-IL', 'en-US']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: loc, deviceScaleFactor: 1 }), p = await ctx.newPage();
    let went = 0; await ctx.route(srv + '/**', r => { went++; r.fulfill({ status: 200, contentType: 'text/html', body: '<p>the app</p>' }); });
    p.on('pageerror', e => errs.push(`offline page ${loc}: ${e.message}`));
    await p.goto('file://' + file); await p.waitForTimeout(200);
    const T = await p.evaluate(() => ({ t: document.getElementById('t').textContent, b: document.getElementById('go').textContent, dir: document.documentElement.dir,
      fit: document.documentElement.scrollWidth <= innerWidth }));
    ok(loc === 'he-IL' ? T.t === 'אין חיבור לאינטרנט' && T.b === 'לנסות שוב' && T.dir === 'rtl' : T.t === 'No internet connection' && T.b === 'Try again' && T.dir === 'ltr',
      `${loc}: "${T.t}" · "${T.b}" (${T.dir})${T.fit ? '' : ' – wider than the screen!'}`);
    if (OUT) await p.screenshot({ path: `${OUT}/offline_ios_${loc}.png` });
    await p.evaluate(() => window.dispatchEvent(new Event('online'))); await p.waitForTimeout(600);
    ok(went >= 1 && /the app/.test(await p.content()), `${loc}: the connection back ('online') → opens the app by itself`);
    if (loc === 'he-IL') { await p.goto('file://' + file); went = 0; await p.click('#go'); await p.waitForTimeout(600); ok(went >= 1, 'the "try again" button opens the app'); }
    await ctx.close();
  }
  await b.close();
  if (errs.length) { console.log('FAIL', errs.slice(0, 5)); process.exit(1); }
  console.log('ok');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
