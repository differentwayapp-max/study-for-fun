// WhatsApp and the phone's share menu (16.12, TestFlight: "שליחה בוואטסאפ" did nothing in the iPhone app, and a link shared to a mail
// came as one long text with no link):
//  1. the packed app (a made-up Capacitor): every wa.me button – a.wa, invWa, shWa, thWa, "to myself", "the parents' group", a
//     reminder, thUpdSend (wa.me/<number>) – goes to wa.me with the whole text (Capacitor opens it outside), never a new window,
//     and still says WhatsApp;
//  2. a browser with navigator.share: share gets the message without its address as text and the address as url;
//  3. a browser with no share: a new window of wa.me, as before.
const { chromium } = require('playwright');
const MSG = 'שלום! הנה הקישור לתרגול 🙂\nhttps://study.example/?add=abc';
const ENC = encodeURIComponent(MSG);
const BTNS = `<div id="wbox" style="position:fixed;top:0;left:0;right:0;z-index:99999;background:#fff">
  <a class="btn wa small" id="b1" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=${ENC}">💬 לשלוח לעצמי בוואטסאפ</a>
  <a class="btn wa" id="invWa" target="_blank" href="https://wa.me/?text=${ENC}">💬 שליחה בוואטסאפ</a>
  <a class="btn wa" id="shWa" target="_blank" href="https://wa.me/?text=${ENC}">💬 שליחה בוואטסאפ</a>
  <a class="btn wa" id="thWa" target="_blank" href="https://wa.me/?text=${ENC}">💬 שליחה בוואטסאפ</a>
  <a class="btn wa" id="b5" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=${ENC}">💬 שליחה לקבוצת ההורים</a>
  <a class="btn wa" id="b6" target="_blank" href="https://wa.me/?text=${ENC}">💬 תזכורת בוואטסאפ</a>
  <textarea id="up_k1">${MSG}</textarea></div>`;
const IDS = ['b1', 'invWa', 'shWa', 'thWa', 'b5', 'b6'];
let fails = 0; const ok = (c, m, d) => { console.log((c ? '  ✓ ' : '  ✗ ') + m + (c ? '' : ' ' + JSON.stringify(d || ''))); if (!c) fails++; };
async function page(b, init) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 } }); const p = await ctx.newPage();
  const went = []; await ctx.route('https://wa.me/**', r => { went.push(r.request().url()); r.fulfill({ status: 200, contentType: 'text/html', body: '<p>wa</p>' }); });
  await p.addInitScript(init);
  await p.addInitScript(() => { window.__opened = []; const o = window.open; window.open = (u, ...a) => { window.__opened.push(String(u)); return null; }; localStorage.setItem('sff_lang', 'he'); });
  await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(1800);
  await p.addStyleTag({ content: '#fbLogin,#splash,#sffLoad,#intro{display:none!important;pointer-events:none!important}' });
  await p.evaluate(h => document.body.insertAdjacentHTML('beforeend', h), BTNS); await p.waitForTimeout(150);
  return { p, ctx, went };
}
const txt = u => { try { return new URL(u).searchParams.get('text'); } catch (e) { return null; } };
(async () => {
  const b = await chromium.launch();
  // 1. the packed app
  console.log('1. the packed app (Capacitor)');
  { const { p, ctx, went } = await page(b, () => { window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: {}, addListener() {} }; });
    ok(await p.evaluate(() => WA_NATIVE === true && CAN_SHARE === false), 'seen as the packed app, no share menu');
    ok(await p.evaluate(() => ['invWa', 'shWa'].every(i => (document.querySelectorAll('#' + i)[0] || {}).tagName === 'A')), 'the app\'s own invWa / shWa are links (the click handler catches them by their wa.me address)');
    for (const id of IDS) {
      const before = went.length;
      await p.evaluate(h => { const w = document.getElementById('wbox'); if (!w) document.body.insertAdjacentHTML('beforeend', h); }, BTNS);
      const label = await p.$eval('#wbox #' + id, a => a.textContent);
      await Promise.all([p.waitForURL(/wa\.me/, { timeout: 5000 }).catch(() => {}), p.click('#wbox #' + id)]);
      const u = went[before];
      ok(u && /^https:\/\/wa\.me\/\?text=/.test(u) && txt(u) === MSG, `${id}: goes to wa.me with the whole text`, u);
      ok(/וואטסאפ|WhatsApp|ההורים|לעצמי/.test(label) && !/📤|שיתוף/.test(label), `${id}: still says WhatsApp ("${label.trim()}")`);
      const op = await p.evaluate(() => window.__opened && window.__opened.length).catch(() => 0);
      ok(!op, `${id}: no new window`);
      await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(1200);
      await p.addStyleTag({ content: '#fbLogin,#splash,#sffLoad,#intro{display:none!important;pointer-events:none!important}' });
      await p.evaluate(h => document.body.insertAdjacentHTML('beforeend', h), BTNS);
    }
    const before = went.length;
    await Promise.all([p.waitForURL(/wa\.me/, { timeout: 5000 }).catch(() => {}), p.evaluate(() => thUpdSend('k1', '972500000000'))]);
    const u = went[before];
    ok(u && /^https:\/\/wa\.me\/972500000000\?text=/.test(u) && txt(u) === MSG, 'thUpdSend: wa.me/<number> with the whole text', u);
    await ctx.close(); }
  // 2. a browser with navigator.share
  console.log('2. a browser with the share menu');
  { const { p, ctx } = await page(b, () => { window.__shared = []; Object.defineProperty(navigator, 'share', { configurable: true, value: d => { window.__shared.push(d); return Promise.resolve(); } }); });
    ok(await p.evaluate(() => WA_NATIVE === false && CAN_SHARE === true), 'a browser, share menu');
    await p.click('#wbox #invWa'); await p.waitForTimeout(200);
    const s = await p.evaluate(() => window.__shared);
    ok(s.length === 1 && s[0].text === 'שלום! הנה הקישור לתרגול 🙂' && s[0].url === 'https://study.example/?add=abc', 'share: the message as text, the address as url', s);
    ok(/שיתוף|📤/.test(await p.$eval('#wbox #invWa', a => a.textContent)), 'the button says share (as before)');
    ok(await p.evaluate(() => JSON.stringify(shareSplit('אין כאן קישור')) === '{"text":"אין כאן קישור"}' && JSON.stringify(shareSplit('https://a.b/c')) === '{"url":"https://a.b/c"}'), 'shareSplit: no address → text only; only an address → url only');
    // closing the menu is quiet; a real failure falls back to wa.me in a new window
    await p.evaluate(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: () => { window.__shared.push('abort'); return Promise.reject(Object.assign(new Error('x'), { name: 'AbortError' })); } }); }); await p.click('#wbox #shWa'); await p.waitForTimeout(150);
    ok((await p.evaluate(() => window.__opened.length === 0 && window.__shared.includes('abort'))), 'closing the menu: nothing else');
    await p.evaluate(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: () => Promise.reject(new Error('boom')) }); }); await p.click('#wbox #thWa'); await p.waitForTimeout(150);
    ok((await p.evaluate(() => window.__opened[0] || '')).startsWith('https://wa.me/?text='), 'a share that fails: wa.me in a new window');
    await ctx.close(); }
  // 3. a browser with no share
  console.log('3. a browser with no share menu');
  { const { p, ctx } = await page(b, () => { try { delete Navigator.prototype.share; } catch (e) {} Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }); });
    ok(await p.evaluate(() => WA_NATIVE === false && CAN_SHARE === false), 'no share menu');
    const [pop] = await Promise.all([p.context().waitForEvent('page', { timeout: 4000 }).catch(() => null), p.click('#b5')]);
    ok(pop && /^https:\/\/wa\.me\/\?text=/.test(pop.url()) && txt(pop.url()) === MSG, 'a link opens wa.me in a new tab, as before', pop && pop.url());
    ok(/וואטסאפ|ההורים/.test(await p.$eval('#b5', a => a.textContent)), 'the button says WhatsApp');
    await p.evaluate(() => thUpdSend('k1', '972500000000'));
    ok((await p.evaluate(() => window.__opened[0] || '')).startsWith('https://wa.me/972500000000?text='), 'thUpdSend: window.open of wa.me/<number>, as before');
    await ctx.close(); }
  await b.close(); console.log(JSON.stringify({ fails })); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
