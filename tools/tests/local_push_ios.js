// Push in the iPhone app (@capacitor-firebase/messaging, launch 12.26) and PUSH_PARENTS_ON, with a made-up plugin:
// - the iPhone app with the plugin → pushKind 'native', the token saved as 'ios', and no createChannel (Android only);
// - Android's packed app → 'native', 'android', createChannel called;
// - an iPhone app built before the plugin → '' (no push, no error);
// - PUSH_PARENTS_ON off: a parent gets no build-ready card, an app admin (body.aiadmin) does; window.SFF_PUSH_PARENTS turns it on.
// Usage: the app served on 8765 (APP=… for another) → node tools/tests/local_push_ios.js
const { chromium } = require('playwright');
const APP = process.env.APP || 'http://localhost:8765/';
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  // kind: 'ios' = the iPhone app with the plugin · 'old' = an iPhone app built before it · 'android' = the packed Android app
  for (const lang of ['he', 'en']) for (const kind of ['ios', 'old', 'android']) {
    if (lang === 'en' && kind !== 'ios') continue;
    const tag = `${lang} ${kind}`;
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(([l, k]) => { localStorage.setItem('sff_lang', l); window.__h = []; }, [lang, kind]);
    await p.goto(APP, { waitUntil: 'load' }); await p.waitForTimeout(1500);
    // the plugin goes in after the start (the site's own start never sees a Capacitor – only what these functions read)
    const R = await p.evaluate(async k => {
      document.getElementById('fbLogin')?.remove(); document.getElementById('sffLoad')?.remove();
      const rec = (n, v) => (...a) => { __h.push(n); return Promise.resolve(typeof v === 'function' ? v(...a) : v); };
      const M = { getToken: rec('getToken', { token: 'tok-' + k + '-1234567890' }), createChannel: rec('createChannel', {}),
        checkPermissions: rec('check', { receive: 'prompt' }), requestPermissions: rec('request', { receive: 'granted' }), addListener: rec('listen', {}) };
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => k === 'android' ? 'android' : 'ios', Plugins: k === 'old' ? {} : { FirebaseMessaging: M } };
      if (k === 'android') window.SFF_PACKED = true;
      window.SFF_ROLE = 'owner'; window.SFF_KID_DEVICE = false;
      const out = { kind: pushKind() };
      if (out.kind === 'native') { out.tok = await pushToken('native'); out.calls = __h.slice(); }
      // the build-ready card: a parent (off) / with the test switch / an app admin
      const card = async () => { $('bPush')?.remove(); try { localStorage.removeItem('sff_push_no'); } catch (e) {} await pushOffer(); return !!$('bPush'); };
      document.body.classList.remove('aiadmin'); out.parent = await card();
      window.SFF_PUSH_PARENTS = true; out.parentOn = pushAllowed(); window.SFF_PUSH_PARENTS = false;
      document.body.classList.add('aiadmin'); out.admin = await card();
      return out; }, kind);
    if (kind === 'ios') {
      ok(R.kind === 'native', `${tag}: pushKind = native`);
      ok(R.tok && R.tok[1] === 'ios' && /^tok-ios/.test(R.tok[0]), `${tag}: the token is registered as ios`);
      ok(!R.calls.includes('createChannel'), `${tag}: no createChannel on an iPhone (${R.calls.join(',')})`);
      ok(!R.parent && R.admin, `${tag}: PUSH_PARENTS_ON off – a parent gets no card, an admin does`);
    } else if (kind === 'old') {
      ok(R.kind === '' && !R.parent && !R.admin, `${tag}: an app built before the plugin – no push, no card`);
    } else {
      ok(R.kind === 'native' && R.tok && R.tok[1] === 'android' && R.calls.includes('createChannel'), `${tag}: the packed Android app – native, android, its channel`);
    }
    // PUSH_PARENTS_ON is read once at the start: the test switch is seen only when set before it (e2e_push does that)
    ok(R.parentOn === false, `${tag}: PUSH_PARENTS_ON is a start-time constant (off here)`);
    ok(!errs.length, `${tag}: no page errors (${errs.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  // the test switch before the start → a parent is allowed
  const ctx = await b.newContext(); const p = await ctx.newPage();
  await p.addInitScript(() => { window.SFF_PUSH_PARENTS = true; });
  await p.goto(APP, { waitUntil: 'load' }); await p.waitForTimeout(800);
  ok(await p.evaluate(() => { document.body.classList.remove('aiadmin'); return pushAllowed(); }), 'window.SFF_PUSH_PARENTS before the start turns it on (tests)');
  await b.close();
  console.log(process.exitCode ? '\nFAILED' : '\nall passed');
})().catch(e => { console.error(e); process.exit(1); });
