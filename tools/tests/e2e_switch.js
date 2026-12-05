// Family switch: one reload, a spinner over the screen (no white logo screen). Local emulators.
const { chromium } = require('playwright');
const S = process.env.OUT;
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const ctx = {};
  const open = async (who, name, url = 'http://localhost:8765/') => {
    const c = ctx[who] || (ctx[who] = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })); const p = await c.newPage();
    p.on('pageerror', e => console.log('pageerror', e.message));
    await p.addInitScript(g => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; window.SFF_TEST_GOOGLE = g; localStorage.setItem('sff_lang', 'he'); },
      { sub: who, email: who + '@t.local', email_verified: true, name });
    await p.goto(url, { waitUntil: 'load' }); await p.waitForTimeout(2500); if (await p.$('#fbGo')) await p.click('#fbGo');
    await p.waitForFunction(() => window.SFF_ROLE, null, { timeout: 20000 }); await p.waitForTimeout(1500); return p;
  };
  const O = await open('owner', 'טליה');
  await O.evaluate(() => { kids.push({ id: 'k1', name: 'בן', grade: 6, color: '#2F6BFF' }); saveKids(); }); await O.waitForTimeout(1500);
  const inv = await O.evaluate(() => window.__sffFamily.invite('admin', 'רן', []));
  // wait until the kids list is in the cloud (the emulator's admin view) – a family with a kid is a real one, never hidden
  const kidsInCloud = async (p, n) => { const fid = await p.evaluate(() => window.__sffFamily.famId);
    for (let i = 0; i < 60; i++) { const r = await fetch(`http://127.0.0.1:8080/v1/projects/study-for-fun-7b03c/databases/(default)/documents/families/${fid}/fam/kids`, { headers: { Authorization: 'Bearer owner' } });
      if (r.ok && (((await r.json()).fields || {}).list?.arrayValue?.values || []).length >= n) return; await p.waitForTimeout(250); } };
  // the dad has a real family of his own (with a kid) before he joins hers – an invited adult gets no empty family of their own (4.12)
  const D = await open('dad', 'רן');
  await D.evaluate(() => { kids.push({ id: 'd1', name: 'יואב', grade: 2, color: '#24C78E' }); saveKids(); }); await kidsInCloud(D, 1); await D.close();
  const P = await open('dad', 'רן', inv);
  let loads = 0; P.on('load', () => loads++);
  await P.evaluate(() => go('family')); await P.waitForTimeout(800);
  const other = await P.evaluate(() => window.SFF_FAMS.find(f => f.id !== window.__sffFamily.famId).id);
  await P.evaluate(id => window.__sffFamily.switchTo(id), other);
  await P.waitForTimeout(60); if (S) await P.screenshot({ path: S + '/sw_0.png' });
  for (let i = 1; i <= 4; i++) { await P.waitForTimeout(600); if (S) await P.screenshot({ path: S + `/sw_${i}.png` }); }
  await P.waitForTimeout(4000);
  console.log({ loads, fam: await P.evaluate(() => window.__sffFamily.famId), own: await P.evaluate(() => window.SFF_UID),
    spinnerGone: await P.evaluate(() => !document.documentElement.classList.contains('soft')), splashShown: await P.evaluate(() => !!document.getElementById('splash') && getComputedStyle(document.getElementById('splash')).display !== 'none') });
  const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
  ok(await P.evaluate(() => window.__sffFamily.famId === window.SFF_UID), 'switched to the dad\'s own family');
  ok(await P.evaluate(() => kids.map(k => k.name).join()) === 'יואב', 'its kid is there');
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
