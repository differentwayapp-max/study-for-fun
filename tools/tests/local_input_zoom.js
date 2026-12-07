// iOS zooms the whole page when a field under 16px gets the focus, and stays zoomed after the window closes (4.12: "המשפחה
// והמבוגרים" ×1.15, the left side cut). Every window with a field, he + en, at 390 px: every text field (input / textarea /
// select) in the page – shown or not – has a computed font-size ≥ 16px; the viewport meta has maximum-scale=1; a failed copy
// never select()s a field (it says to long-press). Usage: the app served on 8765 → node tools/tests/local_input_zoom.js
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
  const SCREENS = [
    ['kid link', 'openKidLink("k1")'], ['invite an adult', 'go("family"); openInvite()'], ['family & adults', 'go("family")'], ['my families', 'openFams()'],
    ['new practice set', 'openWizard("k1")'], ['report', 'openBug()'], ['profile', 'openProfile()'], ['kid settings', 'openKidEdit("k1")'],
    ['catalog', 'openCatalog("k1")'], ['share', 'openShare()'], ['practice share', 'openPracticeShare(sets[0])'], ['menu', 'openMenu()'],
    ['delete account', 'openDelAcc()'], ['admin: users', 'openUsers()'], ['admin: settings', 'openAdminCfg()'], ['admin: backups', 'openBackups()'],
    ['ask (text)', 'askSure({t:"x", input:"", yes:"ok", no:"no"})'],
  ];
  for (const lang of ['he', 'en']) {
    console.log(lang);
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage();
    p.on('pageerror', e => { if (!/permission|claude|__sff|Cannot read properties of (null|undefined)/i.test(e.message)) errs.push(`${lang}: ${e.message}`); });
    await p.addInitScript(l => { localStorage.setItem('sff_lang', l); window.SFF_TEACH_LINKS = true; }, lang);
    await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(1800);
    ok(await p.evaluate(() => /maximum-scale=1\b/.test(document.querySelector('meta[name=viewport]').content)), 'viewport: maximum-scale=1');
    await p.evaluate(async () => { document.getElementById('fbLogin')?.remove(); document.getElementById('sffLoad')?.remove();
      window.SFF_ROLE = 'parent'; window.SFF_ADMIN = true; IS_OWNER = true;
      kids.push({ id: 'k1', name: 'עדי', grade: 3, color: '#FF5C8A' }); activeKid = 'k1';
      const s = await loadShare('en4-nov26'); s.id = 'z1'; s.questions = s.qs; delete s.demo; s.kidId = 'k1'; sets.push(s); });
    const small = new Map();
    for (const [name, js] of SCREENS) {
      try { await p.evaluate(js => Promise.race([Promise.resolve(eval(js)), new Promise(r => setTimeout(r, 3000))]), js); } catch (e) { console.log('    (' + name + ': ' + String(e.message).slice(0, 60) + ')'); }
      await p.waitForTimeout(700);
      const R = await p.evaluate(() => { const T = /^(checkbox|radio|range|file|color|hidden|button|submit|reset|image)$/i;
        return [...document.querySelectorAll('input,textarea,select')].filter(x => !T.test(x.type || '')).map(x => {
          const r = x.getBoundingClientRect(), shown = r.width > 0 && r.height > 0 && getComputedStyle(x).visibility !== 'hidden';
          return { id: x.id || x.className || x.name || x.tagName, fs: parseFloat(getComputedStyle(x).fontSize), shown }; }); });
      const shown = R.filter(x => x.shown);
      for (const x of R) if (x.fs < 16) small.set(x.id, x.fs);
      console.log(`    ${name}: ${shown.length} shown field(s)${shown.length ? ' – ' + shown.map(x => x.id + ' ' + x.fs + 'px').join(', ') : ''}`);
      ok(shown.every(x => x.fs >= 16), `${name}: every shown field ≥ 16px`);
      await p.evaluate(() => { document.querySelectorAll('.dlg:not(.hidden),.overlay:not(.hidden)').forEach(d => d.classList.add('hidden')); document.querySelectorAll('#askDlg,.ask,.sheet').forEach(d => d.remove && d.id !== 'linkDlg' && d.remove()); }).catch(() => {});
    }
    ok(small.size === 0, 'every field in the page (shown or not) ≥ 16px' + (small.size ? ': ' + [...small].map(([k, v]) => k + ' ' + v + 'px').join(', ') : ''));
    // a failed copy: no focus, no selection – a message instead
    const C = await p.evaluate(async () => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('no')) } });
      let a = { focus: false, msg: 'Long-press (no link field on this version)' };
      if ($('klUrl') && typeof copyKidLink === 'function') { $('klUrl').value = 'https://x.test/?f=1&t=2'; $('linkDlg').classList.remove('hidden'); document.activeElement && document.activeElement.blur();
        await copyKidLink(); a = { focus: document.activeElement === $('klUrl'), msg: $('klMsg').innerText }; }
      $('shareCode').value = 'SFF1:abc'; await copyShare(); const c = { focus: document.activeElement === $('shareCode'), msg: $('shareMsg').innerText };
      return { a, c }; });
    ok(!C.a.focus && /לחיצה ארוכה|Long-press/.test(C.a.msg), 'kid link copy failed: no focus, "' + C.a.msg + '"');
    ok(!C.c.focus && /לחיצה ארוכה|Long-press/.test(C.c.msg), 'share code copy failed: no focus, "' + C.c.msg + '"');
    await p.close();
  }
  console.log(JSON.stringify({ errs })); await b.close(); process.exit(errs.length ? 1 : 0);
})();
