// The kid's daily reminder end to end with the real rules (local emulators: firestore,auth): the parent turns it on in the kid's
// settings (18:00) → fam/kids holds kids[].remind → the kid's phone (a made-up LocalNotifications, SFF_FAKE_LN) asks once and schedules
// the next days at 18:00 Israel time → progress/k1.profile.rst = 'on' → the parent's form says "✓ פועלת"; the parent's own progress
// write keeps it; the parent turns it off → the phone cancels everything ('off'). A kid's phone cannot write the setting. Also a phone
// with the module script blocked (Lockdown Mode: kid-rest.js).
// Usage: firebase emulators:exec --only firestore,auth … "node tools/tests/e2e_kid_remind.js"
const { chromium } = require('playwright');
const { openKid, DOCS } = require('./_pair.js');
const core = require('../../public/build-core.js');
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const get = path => fetch(`${DOCS}/${path}`, { headers: { Authorization: 'Bearer owner' } }).then(r => r.json());
const until = async (fn, ms = 15000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn().catch(() => null); if (v) return v; await new Promise(r => setTimeout(r, 400)); } return v; };
const FAKE_LN = () => { window.SFF_FAKE_LN = { perm: 'prompt', log: [], pending: [],
  checkPermissions() { return Promise.resolve({ display: this.perm }); },
  requestPermissions() { this.perm = 'granted'; return Promise.resolve({ display: 'granted' }); },
  schedule(o) { this.log.push('schedule'); this.pending = o.notifications.map(n => ({ id: n.id, at: +n.schedule.at, body: n.body })); return Promise.resolve({}); },
  cancel() { this.log.push('cancel'); this.pending = []; return Promise.resolve(); } }; };
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const emu = () => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' }; localStorage.setItem('sff_lang', 'he'); };
  // the parent
  const oc = await b.newContext({ viewport: { width: 390, height: 844 } }), O = await oc.newPage(); const oErr = []; O.on('pageerror', e => oErr.push(e.message));
  await O.addInitScript(emu); await O.addInitScript(g => { window.SFF_TEST_GOOGLE = g; }, { sub: 'mom', email: 'mom@t.local', email_verified: true, name: 'אמא' });
  await O.goto('http://localhost:8765/', { waitUntil: 'load' }); await O.waitForTimeout(2500); if (await O.$('#fbGo')) await O.click('#fbGo');
  await O.waitForFunction(() => window.SFF_ROLE && window.__sffDone && window.__sffStage === 'ready', null, { timeout: 25000 }); await O.waitForTimeout(1500);
  await O.evaluate(() => { kids.push({ id: 'k1', name: 'בן', grade: 3, color: '#2F6BFF' }); saveKids(); }); await O.waitForTimeout(1500);
  const fam = await O.evaluate(() => window.__sffFamily.famId);
  const kidsDoc = async () => { const d = await get(`families/${fam}/fam/kids`); const k = ((d.fields && d.fields.list.arrayValue.values) || []).map(v => v.mapValue.fields).find(f => f.id.stringValue === 'k1');
    const r = k && k.remind && k.remind.mapValue.fields; return r ? { on: r.on.booleanValue, at: r.at.stringValue } : null; };
  const rst = async () => { const d = await get(`families/${fam}/progress/k1`); const p = d.fields && d.fields.profile && d.fields.profile.mapValue.fields; return p && p.rst ? p.rst.stringValue || null : null; };
  const setRemind = (on, at) => O.evaluate(async ([on, at]) => { openKidEdit('k1'); await new Promise(r => setTimeout(r, 150)); if ($('keRem').checked !== on) $('keRem').click();
    await new Promise(r => setTimeout(r, 150)); if (on && at) { $('keRemAt').value = at; $('keRemAt').dispatchEvent(new Event('change')); } saveKidEdit(); }, [on, at]);

  console.log('1. the parent turns it on');
  await setRemind(true, '18:00');
  const K = await until(async () => { const r = await kidsDoc(); return r && r.on ? r : null; });
  ok(K && K.on && K.at === '18:00', 'fam/kids: kids[].remind = ' + JSON.stringify(K));

  for (const mode of ['sdk', 'lockdown']) {
    console.log(`2. the kid's phone (${mode})`);
    if (mode === 'lockdown') { await setRemind(false); await new Promise(r => setTimeout(r, 1500)); await setRemind(true, '18:00'); await until(async () => (await kidsDoc() || {}).on); }
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, ...(mode === 'lockdown' ? { serviceWorkers: 'block' } : {}) }), P = await c.newPage(); const errs = []; P.on('pageerror', e => errs.push(e.message));
    await P.addInitScript(emu); await P.addInitScript(FAKE_LN);
    if (mode === 'lockdown') await P.route('http://localhost:8765/**', async r => { if (r.request().resourceType() !== 'document') return r.continue(); const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('<script type="module">', '<script type="text/x-blocked">') }); });
    await openKid(P, 'http://localhost:8765/', fam, 'k1', 40000);
    const asked = await until(() => P.evaluate(() => !document.getElementById('sureDlg').classList.contains('hidden') && document.getElementById('sureT').textContent), 20000);
    ok(/ההורה ביקש להזכיר לך לתרגל/.test(asked || ''), `${mode}: the kid is asked: ${asked}`);
    if (asked) await P.click('#sureYes');
    const pend = await until(() => P.evaluate(() => window.SFF_FAKE_LN.pending.length && window.SFF_FAKE_LN.pending));
    ok(pend && pend.length > 0 && pend.every(x => core.ilAt(x.at).min === 18 * 60 && core.ilAt(x.at).wd <= 4 && !core.heHoliday(x.at)), `${mode}: ${pend && pend.length} reminders at 18:00, Sun–Thu, no holiday`);
    ok(await until(async () => (await rst()) === 'on'), `${mode}: progress/k1.profile.rst = "on" (written by the kid's phone)`);
    const denied = await P.evaluate(async () => { try { await DB.doc('fam/kids').set({ list: [{ id: 'k1', name: 'בן', grade: 3, color: '#2F6BFF', remind: { on: false, at: '07:30', t: Date.now() } }] }); return false; } catch (e) { return true; } });
    ok(denied, `${mode}: the kid's phone cannot write the setting`);
    if (mode === 'sdk') {
      console.log('3. the parent sees it');
      const st = await until(() => O.evaluate(async () => { if (kidById('k1').rst !== 'on') return ''; openKidEdit('k1'); await new Promise(r => setTimeout(r, 150)); return $('kidEditBody').querySelector('.kerst')?.innerText || ''; }), 20000);
      ok(/פועלת בטלפון של בן/.test(st || ''), 'the parent\'s form: ' + st);
      await O.evaluate(() => { $('kidEditDlg').classList.add('hidden'); pushProgress('k1'); }); await O.waitForTimeout(2000);
      ok((await rst()) === 'on', 'the parent\'s own progress write keeps it');
      console.log('4. the parent turns it off');
      await setRemind(false);
      ok(await until(() => P.evaluate(() => window.SFF_FAKE_LN.log.includes('cancel') && !window.SFF_FAKE_LN.pending.length)), 'the kid\'s phone cancels everything');
      ok(await until(async () => (await rst()) === 'off'), 'progress/k1.profile.rst = "off"');
    }
    ok(!errs.length, `${mode}: no page errors ${errs.slice(0, 2).join(' | ')}`);
    await c.close();
  }
  ok(!oErr.length, 'the parent: no page errors ' + oErr.slice(0, 2).join(' | '));
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
