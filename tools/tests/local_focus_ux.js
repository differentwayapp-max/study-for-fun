// תרגול ממוקד – clear to parents (7.12), the parts the e2e tests don't reach, he + en:
// a. math: the sheet lists the QUESTIONS (never bare answers), its number = the kids row's = focusN; the row says "N שאלות לחזק";
// b. one wrong question only → no row, no button, the sheet never opens (FOCUS_MIN);
// c. "ליצור" → the kids screen: no toast over the new row (it flashes – e2e_focus); a ✓ toast elsewhere: above a pinned bottom button, 4 s; the row turns "מחכה ל<name>";
// d. the focused set first, right before its source, which stays open (focusOrder, setDone) – also the kid's screen (renderKidSets: a kid phone, kid-rest.js too, and an adult opening it);
// e. statsSet for math: topic chips "<topic> · N שאלות", a tap lists the questions.
// Usage: the app served on 8765 → node tools/tests/local_focus_ux.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
  for (const lang of ['he', 'en']) {
    console.log(lang);
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage();
    p.on('pageerror', e => errs.push(lang + ': ' + e.message));
    await p.addInitScript(l => localStorage.setItem('sff_lang', l), lang);
    await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(1800); await p.evaluate(() => document.getElementById('fbLogin')?.remove());
    const R = await p.evaluate(async () => {
      const day = 864e5, now = Date.now(), out = {};
      kids.length = 0; kids.push({ id: 'k1', name: 'נועה', grade: 4, color: '#FF5C8A' }); activeKid = 'k1';
      const base = await loadShare('math4'), M = JSON.parse(JSON.stringify(base));
      Object.assign(M, { id: 'uM', questions: M.qs, kidId: 'k1', subject: 'חשבון', created: now - 5 * day }); delete M.demo;
      const game = (s, ch, bad, at) => { const qs = getChapters(s)[ch].qs, wrong = q => bad.includes(q);
        history.unshift({ at, kidId: 'k1', setId: s.id, ch, right: qs.filter(q => !wrong(q)).length, n: qs.length, mode: 'choice', retry: false,
          qr: qs.map(q => s.questions.indexOf(q) + '.' + (wrong(q) ? '0.' + (q.answer + 1) % q.options.length : '1')),
          qk: qs.map(q => tkey(q.question) + (wrong(q) ? ':' + tkey(q.options[(q.answer + 1) % q.options.length]) : '')), topics: { [qs[0].topic]: { r: qs.length - qs.filter(wrong).length, n: qs.length } } }); };
      const reset = (...S) => { sets.length = 0; history.length = 0; sets.push(...S); };
      const C = getChapters(M), num = q => !/\p{L}/u.test(String(q.options[q.answer]));
      // a. two stations with 2 + 2 wrong (bare-number answers)
      reset(M); game(M, 0, C[0].qs.filter(num).slice(0, 2), now - 3600e3); game(M, 1, C[1].qs.filter(num).slice(0, 2), now - 3000e3);
      const F = focusOf(M); out.n = focusN(M, F); out.nm = kidName(kidById('k1'));
      const row = () => { const d = document.createElement('div'); d.innerHTML = focusRowFor(kidById('k1')); const r = d.querySelector('.kfoc'); return r ? { st: r.dataset.st, t: r.textContent.replace(/\s+/g, ' ').trim() } : null; };
      out.row = row();
      openFocusSheet('uM'); const sh = document.getElementById('focusSheet');
      out.sheet = sh ? { nums: sh.querySelector('#fsNums').textContent, qs: sh.querySelectorAll('ol.fsqs li').length, chips: sh.querySelectorAll('.fslist .wchip').length,
        asQ: (N => [...sh.querySelectorAll('ol.fsqs li')].every((li, i) => li.querySelector('.fsn').textContent === (i + 1) + '.' && N(li.querySelector('.fsq').textContent) === N(qv(F.qs[i]).question) && N(li.querySelector('.fsq').textContent) !== N(qv(F.qs[i]).options[F.qs[i].answer])))(x => String(x).replace(/[\u2066-\u2069\s]/g, '')), title: sh.querySelector('#fsTitle').textContent.trim() } : null;
      out.numSide = (() => { const L = [...sh.querySelectorAll('ol.fsqs li')]; return L.every(li => { const n = li.querySelector('.fsn').getBoundingClientRect(), q = li.querySelector('.fsq').getBoundingClientRect(), rtl = getComputedStyle(li).direction === 'rtl';
        return n.width > 0 && (rtl ? n.left >= q.right - 1 : n.right <= q.left + 1); }) && L.some(li => /^[\s\u2066-\u2069]*\d/.test(li.querySelector('.fsq').textContent)); })();
      closeFocusSheet();
      // e. statsSet topics
      const bad = F.qs.map(q => ({ q })); const d = document.createElement('div'); document.body.appendChild(d); d.innerHTML = statsTopicsHtml(M, bad, null);
      out.topics = [...d.querySelectorAll('button')].map(x => x.textContent.replace(/\s+/g, ' ').trim()); d.remove();
      // b. one wrong question only
      const M1 = JSON.parse(JSON.stringify(M)); M1.id = 'uM1'; reset(M1); game(M1, 0, C[0].qs.filter(num).slice(0, 1), now - 3600e3); game(M1, 1, [], now - 3000e3); game(M1, 2, [], now - 2000e3);
      out.one = { n: focusN(M1, focusOf(M1)), row: row(), btn: focusBtn(M1, focusOf(M1)) };
      openFocusSheet('uM1'); out.one.sheet = !!document.getElementById('focusSheet'); closeFocusSheet();
      return out;
    });
    console.log(JSON.stringify(R));
    const qW = lang === 'he' ? /(\d+) שאלות לחזק/ : /(\d+) questions? to strengthen/;
    ok(R.n >= 2 && R.row && R.row.st === 'open' && +((R.row.t.match(qW) || [])[1]) === R.n, `math: the kids row "${R.row && R.row.t}" = focusN ${R.n}`);
    ok(R.sheet && R.sheet.qs === Math.min(12, R.n) && R.sheet.chips === 0 && R.sheet.asQ, 'math: the sheet lists the questions, not their answers ' + JSON.stringify(R.sheet));
    ok(R.sheet && +R.sheet.nums.match(/\d+/)[0] === R.n && R.sheet.title.includes(R.nm), `the sheet's number = the row's: "${R.sheet && R.sheet.nums}", for ${R.nm}`);
    ok(R.topics.length > 0 && R.topics.every(t => (lang === 'he' ? /· \d+ שאלות?|· 1 שאלה/ : /· \d+ questions?/).test(t)), 'statsSet math: topic · N questions ' + JSON.stringify(R.topics));
    ok(R.numSide, 'every question keeps its number on the start side, a question that starts with a number too');
    ok(R.one.n < 2 && !R.one.row && !/openFocusSheet/.test(R.one.btn) && !R.one.sheet, 'one wrong question: no row, no button, no sheet');
    // c. ליצור – the toast, its time and place; the row
    await p.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<div class="pickgo" id="tPin" style="position:fixed;left:0;right:0;bottom:0;height:60px;background:#ccc"><button class="btn">x</button></div>'); });
    await p.evaluate(() => { const M = sets[0]; sets.length = 0; sets.push(M); history.length = 0; });
    const C2 = await p.evaluate(async () => { const day = 864e5, now = Date.now(), M = JSON.parse(JSON.stringify(await loadShare('math4')));
      Object.assign(M, { id: 'uM2', questions: M.qs, kidId: 'k1', subject: 'חשבון', created: now - 5 * day }); delete M.demo; sets.length = 0; sets.push(M); history.length = 0;
      const C = getChapters(M), num = q => !/\p{L}/u.test(String(q.options[q.answer]));
      [0, 1].forEach(ch => { const qs = C[ch].qs, bad = qs.filter(num).slice(0, 2); history.unshift({ at: now - 3600e3 + ch, kidId: 'k1', setId: M.id, ch, right: qs.length - 2, n: qs.length, mode: 'choice', retry: false,
        qr: qs.map(q => M.questions.indexOf(q) + '.' + (bad.includes(q) ? '0.' + (q.answer + 1) % q.options.length : '1')), qk: qs.map(q => tkey(q.question) + (bad.includes(q) ? ':' + tkey(q.options[(q.answer + 1) % q.options.length]) : '')), topics: {} }); });
      openFocusSheet('uM2'); return focusN(M, focusOf(M)); });
    await p.click('#fsGo'); await p.waitForTimeout(150);
    const T = await p.evaluate(() => { activeKid = 'k1'; renderKidSets(); const cards = [...document.querySelectorAll('#subCar .card')].map(c => c.textContent); const t = [...document.querySelectorAll('.toast')].pop(), pin = document.getElementById('tPin');
      const r = t && t.getBoundingClientRect(), q = pin.getBoundingClientRect();
      const d = document.createElement('div'); d.innerHTML = focusRowFor(kidById('k1')); const row = d.querySelector('.kfoc');
      return { t: t ? t.textContent.trim() : '', above: !!r && r.bottom <= q.top + 1, row: row ? row.dataset.st + ' ' + row.textContent.trim() : '',
        order: focusOrder(sets.filter(x => !setDone(x))).map(x => x.id), srcOpen: !setDone(sets.find(x => x.id === 'uM2')), kidFirst: cards.length >= 2 && /🎯|תרגול ממוקד|Focused/.test(cards[0]), nm: kidName(kidById('k1')) }; });
    ok(!T.t, `"ליצור" → the kids screen: no toast over the new row ("${T.t}")`);
    ok(/^wait/.test(T.row) && T.order[0] === 'ruM2' && T.order[1] === 'uM2' && T.srcOpen && T.kidFirst, 'the row → waiting; the focused set first, its source right after and still open ' + JSON.stringify(T));
    // a toast elsewhere (a confirmation with ✓): above a pinned bottom button, gone after 4 s
    const TT = await p.evaluate(() => { document.querySelectorAll('.toast').forEach(t => t.remove()); toast('🎯 ✓ test'); const t = document.querySelector('.toast'), q = document.getElementById('tPin').getBoundingClientRect();
      return { above: !!t && t.getBoundingClientRect().bottom <= q.top + 1 }; });
    ok(TT.above, 'a toast stays above a pinned bottom button');
    await p.waitForTimeout(4300); ok(await p.evaluate(() => !document.querySelector('.toast')), 'a ✓ toast leaves after 4 s');
    await p.close();
  }
  await b.close();
  console.log(errs.length ? 'FAIL ' + errs.length + '\n' + errs.join('\n') : 'all ok'); process.exit(errs.length ? 1 : 0);
})();
