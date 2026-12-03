// The verdict on a reported question is a message to the parent: written in the parent's language (the owner's decision, 29.11).
// Inside the emulators with functions (the server's fake AI): Hebrew mode → a Hebrew verdict; English mode → an English verdict,
// with the dialog around it in English too; the check itself stays on the set's own (Hebrew) question.
// Usage: firebase emulators:exec --only functions,firestore,auth … "node tools/tests/e2e_report_lang.js"
const { chromium } = require('playwright');
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  for (const lang of ['he', 'en']) {
    const p = await (await b.newContext({ viewport: { width: 360, height: 760 } })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    const sent = []; p.on('request', r => { if (/\/ask\b/.test(r.url()) && r.method() === 'POST') sent.push(r.postData() || ''); });
    await p.addInitScript(l => { window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099', fn: 'http://127.0.0.1:5001' };
      window.SFF_FAKE_AI = true; window.SFF_TEST_GOOGLE = { sub: 'rep' + l, email: `rep${l}@t.local`, email_verified: true, name: 'טליה' }; localStorage.setItem('sff_lang', l); }, lang);
    await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(2500); if (await p.$('#fbGo')) await p.click('#fbGo');
    await p.waitForFunction(() => window.SFF_ROLE, null, { timeout: 20000 }); await p.waitForTimeout(1200);
    await p.evaluate(() => document.querySelector('#termsDlg:not(.hidden) #termsOk, .terms:not(.hidden) button')?.click());
    await p.evaluate(async () => { kids.push({ id: 'k1', name: 'בן', grade: 2, color: '#2F6BFF' }); saveKids();
      const s = applyImport(await loadShare('math3'), kidById('k1')).set; const i = s.questions.findIndex(q => q.en && q.en.k === q.question);
      openReport(s, i); document.getElementById('repText').value = 'נראה לי שהתשובה לא נכונה'; await sendReport(); });
    await p.waitForFunction(() => !/…$/.test(document.getElementById('repResult').innerText), null, { timeout: 30000 });
    const r = await p.evaluate(() => document.getElementById('repResult').innerText);
    if (lang === 'he') ok(/השאלה תקינה/.test(r), `Hebrew mode: the verdict in Hebrew ("${r}")`);
    else ok(/The question is correct/.test(r) && !/[֐-׿]/.test(r), `English mode: the verdict and the dialog in English ("${r}")`);
    const body = sent.join('\n'); ok(body.includes(`"lang":"${lang}"`) && (lang === 'he' ? !body.includes('"shown"') : body.includes('"shown"')),
      `the request carries lang "${lang}"${lang === 'en' ? ' and what the parent saw (the English view)' : ''}`);
    ok(!errs.length, `${lang}: no page errors ${errs.join(' | ')}`);
    await p.close(); }
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
