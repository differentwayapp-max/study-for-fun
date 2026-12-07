// Vibration in the iPhone APP: iOS has no navigator.vibrate, so the app vibrates through Capacitor's Haptics plugin –
// a right answer → impact LIGHT, a wrong one → notification ERROR, a station passed → notification SUCCESS; the sound switch
// then has its three states (🔊 → 📳 → 🔇) and 🔇 calls nothing. An app built before the plugin (no Plugins.Haptics) and
// Safari keep two states and nothing breaks; a phone with navigator.vibrate (Android) keeps using it.
// Usage: the app served on 8765 (APP=… for another) → node tools/tests/local_haptics.js
const { chromium } = require('playwright');
const APP = process.env.APP || 'http://localhost:8765/';
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  // kind: 'app' = the iPhone app with the plugin · 'old' = the app built before it · 'reject' = the plugin fails · 'web' = Safari · 'android' = a phone with navigator.vibrate (no Capacitor) · 'appvib' = the iPhone app whose web view has a navigator.vibrate (that does nothing) – the plugin still wins
  for (const lang of ['he', 'en']) for (const kind of ['app', 'old', 'reject', 'web', 'android', 'appvib']) {
    if (lang === 'en' && kind !== 'app') continue;
    const tag = `${lang} ${kind}`;
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(([l, k]) => { localStorage.setItem('sff_lang', l); window.__h = []; window.__vib = [];
      if (k === 'android' || k === 'appvib') Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: x => { window.__vib.push(JSON.stringify(x)); return true; } });
      else { try { delete Navigator.prototype.vibrate; } catch (e) {} }
      if (k === 'web' || k === 'android') return;
      const call = name => o => { window.__h.push(name + ':' + JSON.stringify(o)); return k === 'reject' ? Promise.reject(new Error('no engine')) : new Promise(() => {}); };   // never settles: nothing may wait for it
      const Plugins = k === 'old' ? {} : { Haptics: { impact: call('impact'), notification: call('notification') } };
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', isPluginAvailable: n => !!Plugins[n], Plugins };
    }, [lang, kind]);
    await p.goto(APP, { waitUntil: 'load' }); await p.waitForTimeout(1500);
    const R = await p.evaluate(async () => { document.getElementById('fbLogin')?.remove(); document.getElementById('sffLoad')?.remove();
      kids.push({ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A' }); const s = await loadShare('math4'); s.id = 'g1'; s.questions = s.qs; s.kidId = 'k1'; s.created = Date.now(); sets.push(s);
      const wait = ms => new Promise(r => setTimeout(r, ms)), calls = () => { const x = __h.slice(); __h.length = 0; return x; };
      startGame(s, null, 'choice', 0); await wait(300);
      const out = { can: CAN_VIB, start: SOUND, steps: [] };
      for (let i = 0; i < 4; i++) { calls(); __vib.length = 0; const st = { s: SOUND, ico: document.getElementById('gMute').textContent, aria: document.getElementById('gMute').getAttribute('aria-label') };
        award(true); st.right = calls(); award(false); st.wrong = calls(); st.vib = __vib.slice();
        const t0 = performance.now(); buzz('ok'); buzz('bad'); buzz('win'); st.ms = performance.now() - t0; calls();   // the plugin's promise never settles here
        document.querySelectorAll('.toast').forEach(t => t.remove()); toggleMute(); st.tap = calls(); await wait(120); const t = document.querySelector('.toast'); st.toast = t ? t.innerText : ''; out.steps.push(st); }
      // a station passed: every question answered right → the end screen
      while (SOUND !== 'on') toggleMute(); calls();
      G.res = G.qs.map(q => ({ q, ok: true })); G.quit = false; endGame(); await wait(500); out.win = calls();
      while (SOUND !== 'off') toggleMute(); calls(); await wait(50);
      G.res = G.qs.map(q => ({ q, ok: true })); endGame(); await wait(500); out.winOff = calls();
      return out; });
    const st = R.steps, icons = st.map(x => x.ico).join('');
    if (kind === 'app' || kind === 'reject' || kind === 'appvib') {
      const on = st.find(x => x.s === 'on'), vb = st.find(x => x.s === 'vib'), off = st.find(x => x.s === 'off');
      ok(R.can && icons === '🔊📳🔇🔊', `${tag}: the switch has three states (${st.map(x => x.ico).join(' → ')})`);
      for (const [n, x] of [['🔊', on], ['📳', vb]]) {
        ok(x && x.right.join() === 'impact:{"style":"LIGHT"}', `${tag} ${n}: a right answer → impact LIGHT (${x && x.right})`);
        ok(x && x.wrong.join() === 'notification:{"type":"ERROR"}', `${tag} ${n}: a wrong answer → notification ERROR (${x && x.wrong})`); }
      if (kind === 'appvib') ok(!st.some(x => x.vib.length), `${tag}: the app has a navigator.vibrate too – the phone's haptics are used, never it`);
      ok(off && !off.right.length && !off.wrong.length, `${tag} 🔇: no call`);
      ok(on && on.tap.join() === 'impact:{"style":"LIGHT"}' && vb && !vb.tap.length, `${tag}: moving to 📳 gives one short buzz, moving to 🔇 none`);
      ok(R.win.join() === 'notification:{"type":"SUCCESS"}', `${tag}: a station passed → notification SUCCESS (${R.win})`);
      ok(!R.winOff.length, `${tag}: a station passed in 🔇 → no call`);
      ok(st.every(x => x.ms < 20), `${tag}: the game never waits for the phone (${st.map(x => Math.round(x.ms)).join(', ')} ms)`);
      ok(st.every(x => x.toast && x.aria), `${tag}: a toast and a label each time: ${st.map(x => x.toast + ' [' + x.aria + ']').join(' | ')}`);
      if (lang === 'en') ok(st.every(x => !/[֐-׿]/.test(x.toast + x.aria)) && /Vibration only/.test(st.map(x => x.toast).join()), `${tag}: the toasts and labels are in English`);
    } else if (kind === 'android') {
      ok(R.can && icons === '🔊📳🔇🔊', `${tag}: three states`);  // a phone browser / the Google Play app: no Capacitor
      ok(st[0].vib.length === 2 && !st.some(x => x.right.length || x.wrong.length) && !R.win.length, `${tag}: navigator.vibrate is used (${st[0].vib.join(' / ')}), the plugin is not called`);
    } else {
      ok(!R.can && icons === '🔊🔇🔊🔇', `${tag}: two states only (${st.map(x => x.ico).join(' → ')})`);
      ok(!st.some(x => x.right.length || x.wrong.length || x.vib.length) && !R.win.length, `${tag}: nothing is called`);
    }
    ok(!errs.length, `${tag}: no page errors` + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
