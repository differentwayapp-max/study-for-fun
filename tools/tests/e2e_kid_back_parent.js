// A kid's link opened on a phone where no parent is signed in (another adult, or the parent tested it on their own phone
// after signing out): ☰ → "חזרה למצב הורה" → the adults' sum → "כניסה כהורה" → the kid's link is gone from this phone and
// the sign-in screen opens (the parent can sign in). The family's own parent keeps the old way back (parent mode, no sign-out).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const errs = [], ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
  const mk = async g => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await c.addInitScript(g => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' };
      if (g) window.SFF_TEST_GOOGLE = g; localStorage.setItem('sff_lang', 'he'); }, g); return c; };
  // 1. a parent with a kid and a kid link
  const pc = await mk({ sub: 'kbp1', email: 'kbp@t.local', email_verified: true, name: 'דנה' }); const P = await pc.newPage();
  P.on('pageerror', e => errs.push('parent: ' + e.message));
  await P.goto('http://localhost:8765/', { waitUntil: 'load' }); await P.waitForTimeout(2500); if (await P.$('#fbGo')) await P.click('#fbGo');
  await P.waitForFunction(() => window.SFF_ROLE, null, { timeout: 25000 }); await P.waitForTimeout(1500);
  await P.evaluate(() => { document.getElementById('intro')?.remove(); document.getElementById('onb')?.remove(); kids.push({ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A' }); saveKids(); }); await P.waitForTimeout(1500);
  await P.waitForTimeout(1500); const link = await P.evaluate(() => window.__sffFamily.kidLink('k1')); ok(/[?&]t=/.test(link), 'a kid link: ' + link.replace(/t=[^&]+/, 't=…'));
  // 2. the link on another phone (no one signed in)
  const kc = await mk(null); const K = await kc.newPage(); K.on('pageerror', e => errs.push('kid: ' + e.message));
  await K.goto(link, { waitUntil: 'load' });
  await K.waitForFunction(() => typeof kids !== 'undefined' && kids.some(k => k.name === 'נועה'), null, { timeout: 30000 }).catch(() => {}); await K.waitForTimeout(2500);
  await K.evaluate(() => { document.getElementById('intro')?.remove(); document.getElementById('onb')?.remove(); });
  ok(await K.evaluate(() => !!window.SFF_KID_DEVICE && document.body.classList.contains('locked')), 'the phone is the kid\'s (locked)');
  ok(await K.evaluate(() => !document.getElementById('ownerExit').classList.contains('hidden')), '☰ has "חזרה למצב הורה" on a kid phone with no parent signed in');
  await K.evaluate(() => { ownerUnlock(); }); await K.waitForTimeout(400);
  const sum = await K.evaluate(() => { const m = document.getElementById('sureT').textContent.match(/(\d+)\s*×\s*(\d+)/); return m ? (+m[1]) * (+m[2]) : null; });
  ok(sum > 0, 'the adults\' sum is asked');
  await K.fill('#sureIn', String(sum)); await K.click('#sureYes'); await K.waitForTimeout(500);
  ok(/כניסה כהורה/.test(await K.textContent('#sureT')), 'then: "sign in as a parent on this phone?"');
  await Promise.all([K.waitForNavigation({ timeout: 20000 }).catch(() => {}), K.click('#sureYes')]);
  await K.waitForSelector('#fbGo', { timeout: 20000 }).catch(() => {});
  ok(!!(await K.$('#fbGo')), 'the sign-in screen opens (the parent can sign in)');
  ok(await K.evaluate(() => !localStorage.getItem('sff_tok') && !localStorage.getItem('sff_lock') && !window.SFF_KID_DEVICE), 'the kid\'s link is gone from this phone');
  await K.reload({ waitUntil: 'load' }); await K.waitForTimeout(2500);
  ok(!!(await K.$('#fbGo')), 'opening the app again: still the sign-in, not the kid');
  console.log(errs.length ? 'FAIL ' + JSON.stringify(errs) : 'OK'); await b.close(); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
