// The sign-in screen when the adult cancels (TestFlight, 12.12): Apple's "…wants to use google.com" window, Google's page or
// Apple's own sheet closed – a calm line in the screen's message place ("ההתחברות בוטלה – לוחצים שוב על 'אני הורה'…"), the card
// is not left marked, the line goes at the next tap; a real error shows as before. The iPhone app (a made-up native sign-in plugin
// that throws "cancel" / Apple's 1001 / another error) and the browser (Google's popup closed by the user).
// Usage: the app served on 8765 → node tools/tests/local_signin_cancel.js   (BASE= another address)
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/';
let fails = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails++; };
const CANCEL = { he: "ההתחברות בוטלה – לוחצים שוב על 'אני הורה' כדי להמשיך", en: "Sign-in was cancelled – tap 'I'm a parent' again to continue" };
(async () => {
  const b = await chromium.launch();
  let B_swapped = false;
  const open = async (lang, native, pre) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } }); if (pre) await pre(c); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(([lang, native]) => {
      localStorage.setItem('sff_lang', lang);
      if (native) { window.__nativeThrow = 'cancel';   // what the made-up plugin throws next
        const fail = () => Promise.reject(Object.assign(new Error(window.__nativeThrow), { code: window.__nativeThrow === 'net' ? 'auth/network-request-failed' : undefined }));
        window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: { FirebaseAuthentication: { signInWithGoogle: fail, signInWithApple: fail, signOut: () => Promise.resolve() } } }; }
    }, [lang, native]);
    await p.goto(BASE, { waitUntil: 'load' }); await p.waitForSelector('#fbGo', { timeout: 30000 }); await p.waitForTimeout(600);
    return { c, p, errs };
  };
  const state = p => p.evaluate(() => ({ msg: document.getElementById('fbErr').textContent.trim(), cls: document.getElementById('fbErr').className,
    on: ['#fbGo', '#fbTeach', '#fbKid'].filter(x => document.querySelector(x)?.classList.contains('on')), want: localStorage.getItem('sff_want') }));
  for (const lang of ['he', 'en']) {
    console.log(`the iPhone app (${lang})`);
    const A = await open(lang, true);
    for (const [kind, thr, btn] of [['Google "cancel"', 'The user canceled the sign-in flow.', '#fbGo'], ['Apple 1001', 'The operation couldn’t be completed. (com.apple.AuthenticationServices.AuthorizationError error 1001.)', '#fbApple']]) {
      await A.p.evaluate(t => { window.__nativeThrow = t; }, thr);
      await A.p.click(btn); await A.p.waitForTimeout(700);
      const s = await state(A.p);
      ok(s.msg === CANCEL[lang], `${kind}: the calm line ("${s.msg}")`);
      ok(!s.msg.includes('⚠️') && /fbcancel/.test(s.cls), `${kind}: not an error (${s.cls})`);
      ok(!s.on.length && !s.want, `${kind}: no card left marked (${s.on.join() || 'none'})`);
      if (lang === 'he' && kind.startsWith('Google') && process.env.OUT) await A.p.screenshot({ path: `${process.env.OUT}/signin_cancel_he.png` });
      await A.p.click('.fbq').catch(() => A.p.mouse.click(10, 10)); await A.p.waitForTimeout(200);
      ok((await state(A.p)).msg === '', `${kind}: the line goes at the next tap`);
    }
    // a real error: the message as before
    await A.p.evaluate(() => { window.__nativeThrow = 'net'; }); await A.p.click('#fbGo'); await A.p.waitForTimeout(700);
    const e = await state(A.p);
    ok(e.msg.startsWith('⚠️') && /network-request-failed/.test(e.msg) && !/fbcancel/.test(e.cls), `a real error is shown as before ("${e.msg}")`);
    await A.p.click('.fbq').catch(() => {}); await A.p.waitForTimeout(200);
    ok((await state(A.p)).msg === e.msg, 'a real error stays at the next tap');
    ok(!A.errs.length, `no page errors ${A.errs.slice(0, 2).join(' | ')}`); await A.c.close();
  }
  // the browser: Google's popup closed by the user → auth/popup-closed-by-user
  console.log('the browser (popup closed)');
  // (Google's real popup needs apis.google.com, which a test machine may not reach: the SDK's signInWithPopup is swapped for one
  //  that fails the way a closed popup does – the app's own handling of the error is what is checked)
  const B = await open('he', false, async c => c.route('**/firebase-auth.js', async r => { const res = await r.fetch(); let t = await res.text();
    const m = t.includes('async function signInWithPopup(');
    if (m) t = t.replace('async function signInWithPopup(', 'async function __sffRealPopup(') + "\nfunction signInWithPopup(){ return Promise.reject(Object.assign(new Error('Firebase: Error (auth/popup-closed-by-user).'), { code: 'auth/popup-closed-by-user' })); }";
    B_swapped = !!m; r.fulfill({ response: res, body: t }); }));
  ok(B_swapped, 'the browser: the popup sign-in is swapped for a closed popup');
  await B.p.click('#fbGo');
  let s = null; for (let t = 0; t < 30; t++) { await B.p.waitForTimeout(500); s = await state(B.p); if (s.msg) break; }
  ok(s.msg === CANCEL.he, `popup closed: the calm line ("${s.msg}")`);
  ok(!s.on.length, `popup closed: no card left marked (${s.on.join() || 'none'})`);
  ok(!B.errs.length, `no page errors ${B.errs.slice(0, 2).join(' | ')}`);
  await b.close();
  console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
