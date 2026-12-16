// "It should feel like an app, not a website in a wrapper" (a Google Play reviewer, 29.11). At phone size:
// 1. touch: no tap highlight, no text selection on buttons (an input stays selectable), no pull-to-refresh at the top;
// 2. the guide / privacy / terms open INSIDE the app (no new page / tab), in the app's language, and the phone's back closes them;
// 3. a new screen slides in and is clickable at once; the readiness sheet and the history sheet open, and close (✕ and back);
// 4. the opening screen (#splash) leaves as soon as the first screen is ready; the app never calls the browser's
//    alert / prompt / confirm (the question for adults, a teacher refusing a request, a group that could not open).
// Needs only the app served on 8765 (no emulators): node tools/tests/e2e_native_feel.js   (OUT=dir: screenshots)
const { chromium } = require('playwright');
const APP = 'http://localhost:8765/', OUT = process.env.OUT || '';
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  for (const lang of ['he', 'en']) {
    console.log(`\n== ${lang}`);
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, hasTouch: true, isMobile: true });
    const pages = []; ctx.on('page', x => pages.push(x));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(l => { localStorage.setItem('sff_lang', l);
      // the browser's own windows must never open: count every call
      window.__native = { alert: 0, prompt: 0, confirm: 0 };
      for (const k of ['alert', 'prompt', 'confirm']) window[k] = () => { window.__native[k]++; return null; }; }, lang);
    const t0 = Date.now(); await p.goto(APP, { waitUntil: 'commit' });
    // 4a. the opening screen goes as soon as the first screen (here: the sign-in) is up
    await p.waitForSelector('#splash', { state: 'attached', timeout: 10000 }).catch(() => {});   // the page is parsed that far (at 'commit' it may not be yet)
    await p.waitForFunction(() => !document.getElementById('splash'), null, { timeout: 15000 }).catch(() => {});
    const sp = await p.evaluate(() => ({ gone: !document.getElementById('splash'), login: !!document.getElementById('fbLogin'), ready: document.body.classList.contains('ready') }));
    ok(sp.gone && sp.ready, `the opening screen left when the first screen was ready (${Date.now() - t0} ms, sign-in up: ${sp.login}) – not after a fixed time`);
    // 2a. the terms on the sign-in screen open inside the app
    await p.waitForSelector('#fbLogin a[href*="terms.html"]', { timeout: 15000 }).catch(() => {});
    const before = pages.length;
    if (await p.$('#fbLogin a[href*="terms.html"]')) {
      await p.click('#fbLogin a[href*="terms.html"]'); await p.waitForSelector('#docView iframe', { timeout: 5000 }).catch(() => {});
      const d = await p.evaluate(() => { const f = document.querySelector('#docView iframe'); return f && { src: f.getAttribute('src'), title: document.querySelector('#docView .dvbar b').innerText }; });
      ok(d && /\/terms\.html\?lang=/.test(d.src) && d.src.includes('lang=' + lang) && pages.length === before, `the sign-in's terms link opens inside the app in its language (${d && d.src}, "${d && d.title}"), no new page`);
      await p.waitForTimeout(400);
      const inner = await p.evaluate(() => { try { const d = document.querySelector('#docView iframe').contentDocument; const a = d.querySelector('.top>a[href="/"]'); return { loaded: !!d.body.innerText.trim(), backHidden: !a || getComputedStyle(a).display === 'none' }; } catch (e) { return { err: e.message }; } });
      ok(inner.loaded && inner.backHidden, 'the page is shown (same site) and its own "back to the app" link is hidden – the window has ✕');
      if (OUT) await p.screenshot({ path: `${OUT}/native_doc_${lang}.png` });
      await p.goBack(); await p.waitForTimeout(350);
      ok(!(await p.$('#docView')) && p.url().startsWith(APP), "the phone's back closes it (the app stays)");
    } else ok(false, 'the sign-in screen has a terms link');
    // the rest without signing in: a family on this phone only
    await p.evaluate(() => { document.getElementById('fbLogin')?.remove(); document.getElementById('sffLoad')?.remove(); document.documentElement.classList.remove('booting'); });
    // 1. touch
    const st = await p.evaluate(() => { const cs = (el, k) => el ? getComputedStyle(el)[k] || getComputedStyle(el).getPropertyValue(k) : null; const btn = document.querySelector('#vKids button, button');
      const inp = document.createElement('input'); document.body.appendChild(inp); const r = { tap: getComputedStyle(document.documentElement).webkitTapHighlightColor,
        btnSel: cs(btn, 'userSelect') || cs(btn, '-webkit-user-select'), inpSel: cs(inp, 'userSelect') || cs(inp, '-webkit-user-select'),
        over: getComputedStyle(document.documentElement).overscrollBehaviorY + '/' + getComputedStyle(document.body).overscrollBehaviorY,
        inner: getComputedStyle(document.querySelector('.dlgwrap') ? document.querySelector('.dlgwrap').firstElementChild || document.body : document.body).overflowY }; inp.remove(); return r; });
    ok(/rgba\(0, 0, 0, 0\)|transparent/.test(st.tap), `no tap highlight (${st.tap})`);
    ok(st.btnSel === 'none' && /text|auto/.test(st.inpSel), `a button's text is not selectable (${st.btnSel}), an input's is (${st.inpSel})`);
    ok(st.over === 'none/none', `no pull-to-refresh / glow at the top (overscroll-behavior-y ${st.over})`);
    // 2b. the menu's guide / privacy / terms
    for (const [sel, page] of [['#sideMenu a[href^="/guide.html"]', 'guide'], ['#sideMenu a[href^="/privacy.html"]', 'privacy'], ['#sideMenu a[href^="/terms.html"]', 'terms']]) {
      await p.evaluate(() => openMenu()); await p.waitForTimeout(250); const n = pages.length;
      await p.click(sel); await p.waitForSelector('#docView iframe', { timeout: 4000 }).catch(() => {});
      const src = await p.evaluate(() => document.querySelector('#docView iframe')?.getAttribute('src'));
      ok(src && src.startsWith('/' + page + '.html?lang=' + lang) && pages.length === n, `☰ → ${page}: inside the app (${src})`);
      await p.goBack(); await p.waitForTimeout(300); ok(!(await p.$('#docView')), `  back closes ${page}`);
      await p.evaluate(() => { try { closeMenu(); } catch (e) {} });
    }
    // 3a. a screen slides in, clickable at once; the screen before it is gone at once
    const tr = await p.evaluate(async () => { kids.push({ id: 'k1', name: 'נועה', grade: 7, color: '#FF5C8A' }); activeKid = 'k1'; go('kids'); await new Promise(r => setTimeout(r, 300));
      go('stats'); const tab = document.getElementById('vStats').className; await new Promise(r => setTimeout(r, 300));
      openCatalog('k1'); const v = document.getElementById('vCat'), cls = v.className, shown = VIEWS.filter(x => !document.getElementById(x).classList.contains('hidden'));
      const r = v.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, Math.min(innerHeight - 100, r.top + 80)); return { tab, cls, shown, hit: !!(hit && v.contains(hit)) }; });
    ok(/vin-f/.test(tr.cls) && /vin-t/.test(tr.tab) && tr.shown.length === 1 && tr.hit, `forward: the new screen slides in (${tr.cls}; a tab beside a tab fades: ${tr.tab}), only it is shown and it takes a tap at once`);
    await p.waitForTimeout(300);
    const bk = await p.evaluate(() => { goBack(); const v = VIEWS.find(x => !document.getElementById(x).classList.contains('hidden')); return v + ':' + document.getElementById(v).className; });
    ok(/vin-b/.test(bk), `back: in from the other side (${bk})`);
    // 3b. the readiness sheet: opens, ✕ closes, back closes
    await p.evaluate(async () => { const s = await loadShare('math8'); s.id = 'rd1'; s.questions = s.qs; s.kidId = 'k1'; s.examDate = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10); s.created = Date.now() - 4 * 864e5;
      sets.push(s); history.unshift({ at: Date.now() - 864e5, kidId: 'k1', setId: 'rd1', ch: 0, right: 7, n: 10, mode: 'choice', qr: [], qk: [], topics: {} }); openRoad('rd1'); });
    await p.waitForTimeout(400);
    for (const how of ['✕', 'back']) {
      await p.evaluate(() => openReadySheet()); await p.waitForTimeout(300);
      const open = await p.evaluate(() => !!document.querySelector('#rdSheet .rsheet'));
      if (OUT && how === '✕') await p.screenshot({ path: `${OUT}/native_ready_${lang}.png` });
      if (how === '✕') await p.click('#rdSheet .rsx'); else await p.goBack();
      const gone = await p.evaluate(() => !document.getElementById('rdSheet')); await p.waitForTimeout(300);
      const after = await p.evaluate(() => ({ copies: document.querySelectorAll('.slideaway').length, road: !document.getElementById('vRoad').classList.contains('hidden') }));
      ok(open && gone && after.copies === 0 && after.road, `the readiness sheet opens, ${how} closes it at once (it slides away, nothing left behind), the map stays`);
    }
    // the history sheet (the tracking screen)
    for (const how of ['✕', 'back']) {
      await p.evaluate(() => openSetHistory('rd1')); await p.waitForTimeout(300);
      const open = await p.evaluate(() => !document.getElementById('histDlg').classList.contains('hidden'));
      if (how === '✕') await p.click('#histDlg .hx'); else await p.goBack();
      await p.waitForTimeout(300);
      ok(open && await p.evaluate(() => document.getElementById('histDlg').classList.contains('hidden') && !document.querySelector('.slideaway')), `the history sheet opens and ${how} closes it`);
    }
    ok(p.url().startsWith(APP), 'after all the backs the app is still open');
    // 3c. a sheet closed with ✕ and another opened at once (the first one's back is still on its way): back closes the new one
    await p.evaluate(() => { openReadySheet(); }); await p.waitForTimeout(300);
    await p.evaluate(() => { document.querySelector('#rdSheet .rsx').click(); openSetHistory('rd1'); }); await p.waitForTimeout(400);
    const raceOpen = await p.evaluate(() => !document.getElementById('histDlg').classList.contains('hidden'));
    await p.goBack(); await p.waitForTimeout(400);
    const race = await p.evaluate(() => ({ closed: document.getElementById('histDlg').classList.contains('hidden'), road: !document.getElementById('vRoad').classList.contains('hidden') }));
    ok(raceOpen && race.closed && race.road && p.url().startsWith(APP), `✕ on one sheet and another opened at once: back closes the new one, the app stays (${JSON.stringify(race)})`);
    // 4b. no browser windows: the question for adults (with a number pad), a teacher refusing, a group that could not open
    const adult = await p.evaluate(async () => { ownerUnlock(); await new Promise(r => setTimeout(r, 100)); const inp = document.getElementById('sureIn');
      const r = { open: !document.getElementById('sureDlg').classList.contains('hidden'), mode: inp.getAttribute('inputmode'), shown: !inp.classList.contains('hidden'), title: document.getElementById('sureT').innerText };
      inp.value = '1'; sureAns(true); await new Promise(r => setTimeout(r, 100)); return r; });
    ok(adult.open && adult.shown && adult.mode === 'numeric', `the question for adults is the app's window with a number pad ("${adult.title}")`);
    const rej = await p.evaluate(async () => { window.__sffClass = { reject: async d => { window.__rej = d; return {}; } }; const pr = tReject('r1'); await new Promise(r => setTimeout(r, 100));
      const open = !document.getElementById('sureDlg').classList.contains('hidden'); document.getElementById('sureIn').value = 'not this year'; sureAns(true); await pr; return { open, sent: window.__rej }; });
    ok(rej.open && rej.sent && rej.sent.reason === 'not this year', 'a teacher refusing a request: the reason in the app\'s window, sent to the server');
    const msg = await p.evaluate(async () => { const pr = window.sayMsg('לא הצלחנו לפתוח את הקבוצה', '(test)'); await new Promise(r => setTimeout(r, 100));
      const r = { open: !document.getElementById('sureDlg').classList.contains('hidden'), no: document.getElementById('sureNo').classList.contains('hidden'), t: document.getElementById('sureT').innerText };
      document.getElementById('sureYes').click(); await pr; return r; });
    ok(msg.open && msg.no, `"the group could not open" is the app's message with one button ("${msg.t}")`);
    const nat = await p.evaluate(() => window.__native);
    ok(!nat.alert && !nat.prompt && !nat.confirm, `the browser's alert / prompt / confirm never called (${JSON.stringify(nat)})`);
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
    await ctx.close();
  }
  // 5. vibration + the sound switch (🔊 sound and vibration → 📳 vibration only → 🔇 silent), and the phone's share menu
  for (const lang of ['he', 'en']) for (const vib of [true, false]) {
    const tag = `${lang} ${vib ? 'vibrates' : 'no vibration'}`;
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(([l, v, mute]) => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', 1); localStorage.setItem('sff_lang', l); if (mute) localStorage.setItem('sff_mute', '1'); }
      window.__vib = []; window.__share = []; window.__sfx = [];
      if (v) Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: x => { window.__vib.push(JSON.stringify(x)); return true; } });
      else { try { delete Navigator.prototype.vibrate; } catch (e) {} }
      Object.defineProperty(Navigator.prototype, 'share', { configurable: true, value: d => { window.__share.push(d); return Promise.resolve(); } }); }, [lang, vib, lang === 'en' && vib]);
    await p.goto(APP); await p.waitForTimeout(1500);
    const R = await p.evaluate(async () => { document.getElementById('fbLogin')?.remove();
      kids.push({ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A' }); const s = await loadShare('math4'); s.id = 'g1'; s.questions = s.qs; s.kidId = 'k1'; s.created = Date.now(); sets.push(s);
      const o0 = window.sfx; window.sfx = ok => { window.__sfx.push(MUTE ? 'muted' : (ok ? 'ok' : 'bad')); return o0(ok); };
      startGame(s, null, 'choice', 0); await new Promise(r => setTimeout(r, 300));
      const play = () => { __vib.length = 0; __sfx.length = 0; award(true); award(false); return { vib: __vib.slice(), sfx: __sfx.filter(x => x !== 'muted').length }; };
      const out = { start: SOUND, steps: [] };
      for (let i = 0; i < 4; i++) { const r = play(); out.steps.push({ s: SOUND, ico: document.getElementById('gMute').textContent, aria: document.getElementById('gMute').getAttribute('aria-label'), ...r, note: (() => { document.querySelectorAll('.toast').forEach(t => t.remove()); mutedNote(); const t = document.querySelector('.toast'); return t ? t.innerText : ''; })() });
        document.querySelectorAll('.toast').forEach(t => t.remove()); toggleMute(); await new Promise(r => setTimeout(r, 120)); const t = document.querySelector('.toast'); out.steps[i].toast = t ? t.innerText : ''; }
      // the share menu instead of wa.me (a link with no number); a number stays WhatsApp
      const a = document.createElement('a'); a.className = 'btn wa'; a.href = 'https://wa.me/?text=' + encodeURIComponent('שלום 🎮\nhttps://x.test/?k=1'); a.textContent = '💬 שליחה בוואטסאפ'; document.body.appendChild(a);
      await new Promise(r => setTimeout(r, 120)); out.label = a.textContent; a.click(); out.shared = __share.map(x => [x.text, x.url]);
      return out; });
    const st = R.steps;
    if (vib) {
      ok(R.start === (lang === 'en' ? 'off' : 'on'), `${tag}: starts in ${R.start}${lang === 'en' ? ' (an older phone with sff_mute=1 → 🔇)' : ''}`);
      const on = st.find(x => x.s === 'on'), vb = st.find(x => x.s === 'vib'), off = st.find(x => x.s === 'off');
      ok(on && on.vib.length === 2 && on.vib[0] !== on.vib[1] && on.sfx === 2, `${tag}: 🔊 – right and wrong vibrate differently (${on && on.vib.join(' / ')}) and sound plays`);
      ok(vb && vb.vib.length === 2 && vb.sfx === 0 && /📳/.test(vb.note), `${tag}: 📳 – vibrates, no sound, the note fits ("${vb && vb.note}")`);
      ok(off && off.vib.length === 0 && off.sfx === 0, `${tag}: 🔇 – no vibration and no sound`);
      ok(st.map(x => x.ico).join('') === (lang === 'en' ? '🔇🔊📳🔇' : '🔊📳🔇🔊'), `${tag}: the round of taps: ${st.map(x => x.ico).join(' → ')}`);
      ok(st.every(x => x.toast && x.aria), `${tag}: a toast and a label each time: ${st.map(x => x.toast + ' [' + x.aria + ']').join(' | ')}`);
      if (lang === 'en') ok(st.every(x => !/[֐-׿]/.test(x.toast + x.aria)), `${tag}: the toasts and labels are in English`);
    } else {
      ok(st.map(x => x.ico).join('') === '🔊🔇🔊🔇' && st.every(x => !x.vib.length), `${tag}: two states only (${st.map(x => x.ico).join(' → ')}), no vibration`);
    }
    ok(/📤/.test(R.label) && !/WhatsApp|וואטסאפ/.test(R.label), `${tag}: the WhatsApp button is "share" ("${R.label}")`);
    ok(R.shared.length === 1 && R.shared[0][1] === "https://x.test/?k=1" && /שלום/.test(R.shared[0][0]) && !/x\.test/.test(R.shared[0][0]), `${tag}: the phone's share menu gets the same message, its link apart (url)`);
    // kept after a reload and after signing out
    if (vib && lang === 'he') {
      const last = await p.evaluate(() => SOUND); await p.reload(); await p.waitForTimeout(1200);
      const again = await p.evaluate(() => SOUND);
      await p.evaluate(() => { try { wipeLocal(); } catch (e) {} }); await p.reload(); await p.waitForTimeout(1200);
      ok(again === last && await p.evaluate(() => SOUND) === last, `${tag}: kept after a reload and after signing out (${last})`);
    }
    ok(!errs.length, `${tag}: no page errors ${errs.slice(0, 2).join(' | ')}`);
    await ctx.close();
  }
  // no share menu: the wa.me link stays as today
  { const ctx = await b.newContext(); const p = await ctx.newPage(); await p.addInitScript(() => { try { delete Navigator.prototype.share; } catch (e) {} });
    await p.goto(APP); await p.waitForTimeout(1000);
    const r = await p.evaluate(async () => { const a = document.createElement('a'); a.className = 'btn wa'; a.href = 'https://wa.me/?text=x'; a.textContent = '💬 שליחה בוואטסאפ'; document.body.appendChild(a); await new Promise(r => setTimeout(r, 120)); return a.textContent + '|' + a.href; });
    ok(/^💬 /.test(r) && !/📤/.test(r) && r.endsWith('|https://wa.me/?text=x'), `no share menu: the WhatsApp link stays as it is (${r})`); await ctx.close(); }
  // the icon's shortcuts: in the manifest, and /?go= with no sign-in does nothing
  { const m = await (await fetch(APP + 'manifest.webmanifest')).json();
    ok(Array.isArray(m.shortcuts) && m.shortcuts.length === 2 && m.shortcuts.every(x => /^\/\?go=(continue|track)$/.test(x.url) && x.icons[0].sizes === '96x96'), `manifest shortcuts: ${(m.shortcuts || []).map(x => x.name + ' ' + x.url).join(', ')}`);
    const ctx = await b.newContext(); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(APP + '?go=continue'); await p.waitForTimeout(2500);
    ok(!errs.length && await p.evaluate(() => !!document.getElementById('fbLogin')), 'a shortcut with no sign-in: the sign-in, nothing else');
    await ctx.close(); }
  // shot=1 (the store pictures) and reduced motion: nothing moves
  const q = await (await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })).newPage();
  await q.goto(APP); await q.waitForTimeout(1500);
  const rm = await q.evaluate(() => { document.getElementById('fbLogin')?.remove(); kids.push({ id: 'k1', name: 'x', grade: 3 }); go('stats'); openCatalog('k1'); return document.getElementById('vCat').className; });
  ok(!/vin-/.test(rm), 'reduced motion: a screen changes with no slide');
  await b.close();
})();
