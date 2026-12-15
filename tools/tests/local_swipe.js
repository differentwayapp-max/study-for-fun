// A swipe between questions (choice / riddle / spell / a listening set; the owner, 14.12): the same steps as the buttons
// (nextQ / pastView / pastNext), never a skipped question, an unanswered question comes back as it was left; not from the edge,
// not in a row that scrolls, not on the letter tiles, not in match / memory; a tap with a small move is a choice, a swipe never is.
// he / en × 390 / 320; the hint once a phone; OUT=dir → screenshots (the question with "› הקודם", the hint, mid-swipe).
// Usage: the app served on 8765 → node tools/tests/local_swipe.js
const { chromium } = require('playwright');
const OUT = process.env.OUT || '', APP = process.env.APP || 'http://localhost:8765/';
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
  const open = async (w, h, lang, extra) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: OUT ? 2 : 1 }); const p = await ctx.newPage();
    p.on('pageerror', e => errs.push('page: ' + e.message));
    await p.addInitScript(([lang, extra]) => { localStorage.setItem('sff_lang', lang); if (extra) localStorage.setItem(extra, '1');
      window.__said = []; const f = { speaking: false, pending: false, getVoices: () => [{ name: 'T', lang: 'en-US' }, { name: 'T', lang: 'he-IL' }], cancel() {}, onvoiceschanged: null,
        speak(u) { window.__said.push(u.text); setTimeout(() => { u.onstart && u.onstart({}); setTimeout(() => u.onend && u.onend({}), 20); }, 10); } };
      Object.defineProperty(window, 'speechSynthesis', { value: f, configurable: true }); }, [lang, extra]);
    await p.goto(APP, { waitUntil: 'load' }); await p.waitForTimeout(1800);
    await p.evaluate(async () => { document.getElementById('fbLogin')?.remove(); document.getElementById('sffLoad')?.remove();
      kids.push({ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A' }); activeKid = 'k1';
      window.SETS = {}; for (const id of ['math4', 'en4-nov26', 'en1']) { try { window.SETS[id] = applyImport(await loadShare(id), kidById('k1')).set; } catch (e) { window.__err = String(e); } } });
    return p; };
  // a synthetic finger: touchstart / moves / touchend on the element at (x0,y0)
  const finger = (p, x0, y0, x1, y1, o = {}) => p.evaluate(([x0, y0, x1, y1, o]) => new Promise(res => {
    const el = o.target ? document.querySelector(o.target) : document.elementFromPoint(x0, y0), mk = (x, y) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
    const fire = (t, x, y) => el.dispatchEvent(new TouchEvent(t, { bubbles: true, cancelable: true, touches: t === 'touchend' ? [] : [mk(x, y)], changedTouches: [mk(x, y)], targetTouches: t === 'touchend' ? [] : [mk(x, y)] }));
    fire('touchstart', x0, y0); const n = o.steps || 5; let i = 0;
    const step = () => { i++; const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; fire('touchmove', x, y);
      if (o.hold && i === n) { window.__mid = true; return setTimeout(() => { fire('touchend', x1, y1); res(); }, o.hold); }
      if (i < n) setTimeout(step, o.gap == null ? 8 : o.gap); else { fire('touchend', x1, y1); res(); } };
    step(); }), [x0, y0, x1, y1, o]);
  const st = p => p.evaluate(() => ({ i: G.i, view: G.view, res: G.res.length, score: G.score, streak: G.streak, hist: history.length, sheet: $('gSheet').classList.contains('show'), count: $('gCount').textContent,
    q: (G.qs[G.i] || {}).question, mode: G.mode, ok: G.res.map(r => +r.ok).join(''), screen: !document.getElementById('vEnd').classList.contains('hidden') ? 'end' : 'game',
    opts: [...document.querySelectorAll('#gPlay .opt')].map(x => x.innerText.trim()).join('|'), pastbar: !!document.querySelector('#gPlay .pastbar'), left: $('gPlay').style.left }));
  const wait = (p, ms = 330) => p.waitForTimeout(ms);
  const W = 390, H = 844;
  for (const [lang, w, h] of [['he', 390, 844], ['en', 390, 844], ['he', 320, 600], ['en', 320, 600]]) {
    console.log(`== ${lang} ${w}×${h}`);
    const p = await open(w, h, lang), rtl = lang === 'he'; const FW = rtl ? 1 : -1;   // the finger's way for "forward": Hebrew to the right, English to the left
    const mid = h / 2 + 40, A = w * .3, B = w * .7, fwd = (o) => finger(p, FW > 0 ? A : B, mid, FW > 0 ? B : A, mid, o), back = (o) => finger(p, FW > 0 ? B : A, mid, FW > 0 ? A : B, mid, o);
    await p.evaluate(() => { startGame(SETS['math4'], null, 'choice', 0); G.set.perRound = 10; });
    // a card with no answer yet: the question is on the screen, the "› הקודם" only from the second one
    ok(!(await p.evaluate(() => /הקודם|Previous/.test($('gPlay').innerText))), 'question 1: no "› הקודם"');
    let s0 = await st(p);
    await fwd(); await wait(p); let s = await st(p);
    ok(s.i === 0 && s.res === 0 && s.hist === s0.hist && s.view == null && s.q === s0.q, 'forward before an answer: stays, nothing moved or recorded');
    await back(); await wait(p); s = await st(p);
    ok(s.i === 0 && !s.pastbar && s.view == null, 'back on the first question: the card bounces, nothing happens');
    await p.waitForTimeout(150); ok((await st(p)).left === '', 'the card is back in place (no leftover offset)');
    // answer 1 right, 2 wrong, 3 right (by the page's own function)
    const answer = (right) => p.evaluate(r => { const q = curQ(); choicePick(r ? q.answer : (q.answer + 1) % q.options.length); return q.question; }, right);
    const q1 = await answer(true); await p.evaluate(() => { G.tok++; }); await wait(p, 100);   // (autoNext off: the sheet stays so the test decides)
    s = await st(p); ok(s.sheet && s.res === 1, 'answered: the sheet is open');
    ok(!(await p.evaluate(() => /הקודם|Previous/.test($('gSheet').innerText))), 'the sheet of question 1: no "› הקודם"');
    if (OUT && rtl && w === 390) await p.screenshot({ path: `${OUT}/swipe-hint-${lang}-${w}.png` });
    ok(await p.evaluate(() => !!document.querySelector('#gSheet .swhint')), 'the hint shows after the first answer (touch screen)');
    const hintTxt = await p.evaluate(() => document.querySelector('#gSheet .swhint').innerText); ok(rtl ? /להחליק/.test(hintTxt) && /→/.test(hintTxt) : /swipe/.test(hintTxt) && /←/.test(hintTxt), `hint text + arrow for ${lang}: "${hintTxt.replace(/\n/g, ' ')}"`);
    // two quick forwards from the open sheet → ONE question forward (the second one: not answered → stays)
    s0 = await st(p); await fwd(); await fwd({ gap: 2 }); await wait(p); s = await st(p);
    ok(s.i === 1 && s.res === 1 && !s.sheet && s.view == null, 'swipe forward on the open sheet → question 2; a second one right away does not skip it');
    ok(s.count !== s0.count, 'the counter moved');
    await answer(false); await p.evaluate(() => { G.tok++; }); s = await st(p);
    ok(s.sheet && s.res === 2 && s.streak === 0, 'question 2 answered wrong');
    ok(await p.evaluate(() => /הקודם|Previous/.test($('gSheet').innerText)), 'the sheet of question 2: "› הקודם" (the same as a swipe back)');
    const sc = { score: s.score, streak: s.streak, ok: s.ok, hist: s.hist };
    await back(); await wait(p); s = await st(p);
    ok(s.view === 0 && s.pastbar && !s.sheet, 'swipe back from the sheet → question 1 for viewing (the one before, not the answered one)');
    await back(); await wait(p); s = await st(p); ok(s.view === 0, 'back at the first one: stays');
    await fwd(); await wait(p); s = await st(p); ok(s.view === 1 && s.pastbar, 'forward → question 2 (the past view)');
    await fwd(); await wait(p); s = await st(p); ok(s.view == null && s.i === 2 && !s.sheet && s.res === 2, 'forward from the last answered → question 3, unanswered');
    ok(s.score === sc.score && s.streak === sc.streak && s.ok === sc.ok && s.hist === sc.hist, 'score, streak, G.res and history unchanged by all the moving around');
    // back before an answer, and forward again: the same question with the same order of options
    s0 = await st(p); await back(); await wait(p); s = await st(p);
    ok(s.view === 1 && s.pastbar, 'back before answering question 3 → question 2 (view)');
    await fwd(); await wait(p); await fwd(); await wait(p); s = await st(p);
    ok(s.i === 2 && s.view == null && s.q === s0.q && s.opts === s0.opts && s.res === 2, 'forward twice → question 3 again, the same options in the same order, still unanswered');
    // many steps back to the first, forward to the current: nothing changed
    await back(); await wait(p); await back(); await wait(p); s = await st(p); ok(s.view === 0, 'back, back → question 1');
    await fwd(); await wait(p); await fwd(); await wait(p); s = await st(p); ok(s.i === 2 && s.view == null && s.score === sc.score && s.ok === sc.ok, 'and forward again to the current one');
    // the button on the question screen = the swipe
    ok(await p.evaluate(() => !!document.querySelector('#gPlay .helpers button[aria-label]') && /הקודם|Previous/.test($('gPlay').querySelector('.helpers').innerText)), 'question 3: the small "› הקודם" button in the helpers row');
    if (OUT) await p.screenshot({ path: `${OUT}/swipe-question-${lang}-${w}.png` });
    await p.evaluate(() => document.querySelector('#gPlay .helpers button[onclick*="pastView"]').click()); await wait(p, 100); s = await st(p); ok(s.view === 1, 'the button does what the swipe does (→ question 2)');
    await p.evaluate(() => document.querySelector('#gPlay .helpers button[onclick*="pastNext"]').click()); await wait(p, 100);
    // answered → forward is the button's "הבא"
    // not a swipe: short, vertical, slanted, from the edge, in a scrolling row, on a text field
    s0 = await st(p); await finger(p, A, mid, A + (FW * 40), mid); await wait(p); s = await st(p); ok(s.i === s0.i && s.view == null && s.q === s0.q, 'a short move (40px): no swipe');
    await finger(p, A, mid, A + FW * 30, mid + 120); await wait(p); s = await st(p); ok(s.view == null && s.i === s0.i, 'a vertical move: no swipe');
    await finger(p, A, mid, A - 70, mid + 80); await wait(p); s = await st(p); ok(s.view == null, 'a slanted move (70 across, 80 down): no swipe');
    await finger(p, 8, mid, 8 + 120, mid); await wait(p); s = await st(p); ok(s.view == null, 'from 8px of the edge: no swipe');
    await finger(p, w - 8, mid, w - 128, mid); await wait(p); s = await st(p); ok(s.view == null, 'from the other edge: no swipe');
    await p.evaluate(() => { const d = document.createElement('div'); d.id = 'swRow'; d.style.cssText = 'overflow-x:auto;width:200px;height:40px;white-space:nowrap'; d.innerHTML = '<div style="width:900px;height:30px">row</div>'; $('gPlay').appendChild(d); });
    const bb = await p.evaluate(() => { const r = document.getElementById('swRow').getBoundingClientRect(); return { x: r.left + 20, y: r.top + 10 }; });
    await finger(p, bb.x, bb.y, bb.x + 120, bb.y, { target: '#swRow' }); await wait(p); s = await st(p); ok(s.view == null, 'inside a row that scrolls sideways: no swipe');
    await p.evaluate(() => { document.getElementById('swRow').remove(); const t = document.createElement('input'); t.id = 'swIn'; t.style.fontSize = '16px'; $('gPlay').appendChild(t); });
    await finger(p, A, mid, B, mid, { target: '#swIn' }); await wait(p); s = await st(p); ok(s.view == null, 'on a text field: no swipe'); await p.evaluate(() => document.getElementById('swIn').remove());
    await p.evaluate(() => { const d = document.createElement('div'); d.id = 'swOv'; d.className = 'dlgwrap'; d.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:99'; document.body.appendChild(d); });
    await finger(p, A, mid, B, mid, { target: '#swOv' }); await wait(p); s = await st(p); ok(s.view == null, 'a window over the game: no swipe'); await p.evaluate(() => document.getElementById('swOv').remove());
    // a tap with a small move is a choice; a swipe starting on an answer never picks it
    await p.evaluate(() => { document.querySelectorAll('#gPlay .opt').length || 0; });
    const ob = await p.evaluate(() => { const r = document.querySelector('#gPlay .opt').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await finger(p, ob.x, ob.y, ob.x + 4, ob.y + 2, { steps: 2 }); await p.evaluate(() => document.elementFromPoint(0, 0)); // (a touch with no click event in synthetic mode)
    s = await st(p); ok(s.res === 2 && s.view == null, 'a tiny move on an answer is not a swipe');
    await p.touchscreen.tap(ob.x, ob.y); await wait(p, 100); s = await st(p); ok(s.res === 3, 'a real tap on an answer picks it');
    await p.evaluate(() => { G.tok++; });
    // swipe during autoNext: one move only
    await p.evaluate(() => { nextQ(); });
    const iBefore = (await st(p)).i; await p.evaluate(() => { const q = curQ(); choicePick(q.answer); }); await fwd(); await p.waitForTimeout(2200); s = await st(p);
    ok(s.i === iBefore + 1, `a swipe while autoNext is waiting: one move only (question ${iBefore + 1} → ${s.i})`);
    // swipe on an answer: never picks it
    s0 = await st(p); const nres = s0.res; await finger(p, ob.x, ob.y, FW > 0 ? w * .85 : w * .15, ob.y); await wait(p); s = await st(p);
    ok(s.res === nres, 'a swipe that starts on an answer does not pick it (or anything else)');
    // the last question: forward from the open sheet → the end
    await p.evaluate(() => { G.i = G.qs.length - 1; G.res.length = G.i; G.view = null; choiceRender(); const q = curQ(); choicePick(q.answer); G.tok++; });
    await wait(p, 100); await fwd(); await wait(p, 400); s = await st(p); ok(s.screen === 'end', 'the last question: forward from the sheet → the end screen');
    await p.close();
  }
  console.log('== riddle / spell: the typed letters and hints stay; the sound does not repeat');
  {
    const p = await open(390, 844, 'he'), FW = 1, mid = 440, fwd = o => finger(p, 120, mid, 270, mid, o), back = o => finger(p, 270, mid, 120, mid, o);
    for (const mode of ['riddle', 'spell']) {
      await p.evaluate(m => { try { quitGame(); } catch (e) {} const S = SETS['en4-nov26']; const qs = S.questions.filter(q => (m === 'spell' ? spellEasy : riddleOK)(q)).slice(0, 4); window.__q = qs.length; startGame(S, qs, m); }, mode);
      const n = await p.evaluate(() => window.__q); if (n < 3) { ok(false, `${mode}: not enough questions (${n})`); continue; }
      // answer question 1 by the letters, go to question 2 with a hint + 1 letter typed, back, forward
      await p.evaluate(() => { const R = G.r; R.slots.forEach((c, i) => { if (R.chars[i] === ' ') return; const k = R.tiles.findIndex(t => !t.used && t.c === R.chars[i]); riddleTap(k); }); G.tok++; }); await wait(p, 100);
      let s = await st(p); ok(s.res === 1 && s.sheet, `${mode}: question 1 solved`);
      await fwd(); await wait(p, 400); s = await st(p); ok(s.i === 1 && !s.sheet, `${mode}: forward → question 2`);
      const snap = () => p.evaluate(() => ({ ans: G.r.ans, tiles: G.r.tiles.map(t => t.c + (t.used ? '*' : '')).join(''), slots: G.r.slots.map(c => c && c.c ? c.c + (c.hint ? '!' : '') : '_').join(''), hints: G.r.hints, score: G.score, said: window.__said.length }));
      if (mode === 'riddle') await p.evaluate(() => riddleHint()); await p.evaluate(() => { const R = G.r, i = R.slots.findIndex((c, j) => c === null && R.chars[j] !== ' '); if (i >= 0) { const k = R.tiles.findIndex(t => !t.used); if (R.slots.filter(x => x === null).length > 1) riddleTap(k); } });
      const before = await snap(); await back(); await wait(p, 400); s = await st(p); ok(s.view === 0 && s.pastbar, `${mode}: back before answering → question 1 (view)`);
      const said0 = await p.evaluate(() => window.__said.length); await fwd(); await wait(p, 600); const after = await snap();
      ok(JSON.stringify({ ...after, said: 0 }) === JSON.stringify({ ...before, said: 0 }), `${mode}: back at question 2 – the same tiles, typed letters and hints (${before.slots} / ${before.hints} hint)`);
      ok((await p.evaluate(() => window.__said.length)) === said0, `${mode}: coming back does not say the word again by itself`);
      ok(after.score === before.score, `${mode}: no score change`);
      if (OUT && mode === 'riddle') await p.screenshot({ path: `${OUT}/swipe-riddle-he-390.png` });
      // riddle: the tiles are not a swipe area
      s = await st(p); await finger(p, 60, await p.evaluate(() => { const r = document.querySelector('#rTiles').getBoundingClientRect(); return r.top + 10; }), 300, 0 + (await p.evaluate(() => { const r = document.querySelector('#rTiles').getBoundingClientRect(); return r.top + 10; })), { target: '#rTiles .tile' }); await wait(p, 300);
      ok((await st(p)).view == null, `${mode}: a swipe that starts on the letter tiles does nothing`);
      ok(await p.evaluate(() => /הקודם/.test($('gPlay').querySelector('.helpers').innerText)), `${mode}: "› הקודם" in the helpers row`);
    }
    await p.close();
  }
  console.log('== a listening set: no sound by itself when coming back; 🔊 still says it');
  {
    const p = await open(390, 844, 'he'), mid = 440;
    await p.evaluate(() => startGame(SETS['en1'], null, 'choice', 0));
    await p.evaluate(() => { choicePick(curQ().answer); G.tok++; }); await wait(p, 100);
    await finger(p, 120, mid, 270, mid); await wait(p, 600); let s = await st(p); ok(s.i === 1, 'listening: forward → question 2');
    await finger(p, 270, mid, 120, mid); await wait(p, 400); s = await st(p); ok(s.view === 0, 'listening: back → question 1 (view)');
    await p.evaluate(() => { window.__said.length = 0; }); await finger(p, 120, mid, 270, mid); await wait(p, 600);
    s = await st(p); ok(s.i === 1 && s.view == null, 'listening: forward → question 2 again');
    ok((await p.evaluate(() => window.__said.length)) === 0, 'listening: the word is not said again by itself'); await p.evaluate(() => document.querySelector('#gPlay .lsnbtn').click()); await wait(p, 300);
    ok((await p.evaluate(() => window.__said.length)) > 0, 'listening: the 🔊 button says it');
    await p.close();
  }
  console.log('== match / memory: a swipe does nothing; the hint: once a phone, only a touch screen; REDUCED');
  {
    const p = await open(390, 844, 'he');
    await p.evaluate(() => startGame(SETS['math4'], null, 'match', 0));
    const m0 = await p.evaluate(() => ({ r: G.round, h: history.length, res: G.res.length })); await finger(p, 120, 440, 270, 440); await finger(p, 270, 440, 120, 440); await wait(p, 300);
    ok(JSON.stringify(await p.evaluate(() => ({ r: G.round, h: history.length, res: G.res.length }))) === JSON.stringify(m0) && !(await p.evaluate(() => !!G.view)), 'match: a swipe does nothing');
    await p.evaluate(() => { quitGame(); startGame(SETS['math4'], getChapters(SETS['math4'])[0].qs.slice(0, 6), 'memory'); });
    await finger(p, 120, 440, 270, 440); ok(await p.evaluate(() => G.mode === 'memory' && G.view == null), 'memory: a swipe does nothing');
    await p.close();
    const q = await open(390, 844, 'he'); await q.evaluate(() => startGame(SETS['math4'], null, 'choice', 0));
    await q.evaluate(() => { choicePick(curQ().answer); G.tok++; }); await q.waitForTimeout(100);
    ok(await q.evaluate(() => !!document.querySelector('.swhint') && localStorage.getItem('sff_swipe_hint') === '1'), 'the hint shown, and remembered (sff_swipe_hint)');
    ok(await q.evaluate(() => getComputedStyle(document.querySelector('.swhint i')).animationName !== 'none'), 'the arrow moves (motion allowed)');
    await q.evaluate(() => { nextQ(); choicePick(curQ().answer); G.tok++; }); ok(await q.evaluate(() => !document.querySelector('.swhint')), 'not again in the same game');
    await q.evaluate(() => { quitGame(); startGame(SETS['math4'], null, 'choice', 0); choicePick(curQ().answer); G.tok++; }); ok(await q.evaluate(() => !document.querySelector('.swhint')), 'not in the next game either');
    ok(await q.evaluate(() => (SFF_KEEP || window.SFF_KEEP || []).includes?.('sff_swipe_hint') ?? true), 'kept across a sign-out (SFF_KEEP)');
    await q.close();
    const r = await open(390, 844, 'he', 'sff_swipe_hint'); await r.evaluate(() => { startGame(SETS['math4'], null, 'choice', 0); choicePick(curQ().answer); G.tok++; });
    ok(await r.evaluate(() => !document.querySelector('.swhint')), 'already seen on this phone: no hint'); await r.close();
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: false, deviceScaleFactor: 1 }); const d = await c.newPage(); // a computer: a mouse
    await d.addInitScript(() => localStorage.setItem('sff_lang', 'he')); await d.goto(APP, { waitUntil: 'load' }); await d.waitForTimeout(1800);
    await d.evaluate(async () => { document.getElementById('fbLogin')?.remove(); document.getElementById('sffLoad')?.remove(); kids.push({ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A' }); activeKid = 'k1'; const s = applyImport(await loadShare('math4'), kidById('k1')).set; startGame(s, null, 'choice', 0); choicePick(curQ().answer); G.tok++; });
    ok(await d.evaluate(() => !document.querySelector('.swhint') && !localStorage.getItem('sff_swipe_hint')), 'a computer (no touch): no hint, and it is not marked seen'); await c.close();
    const e = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }); const f = await e.newPage();
    await f.addInitScript(() => localStorage.setItem('sff_lang', 'he')); await f.goto(APP, { waitUntil: 'load' }); await f.waitForTimeout(1800);
    await f.evaluate(async () => { document.getElementById('fbLogin')?.remove(); document.getElementById('sffLoad')?.remove(); kids.push({ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A' }); activeKid = 'k1'; window.S1 = applyImport(await loadShare('math4'), kidById('k1')).set; startGame(S1, null, 'choice', 0); choicePick(curQ().answer); G.tok++; choicePick; });
    ok(await f.evaluate(() => !!document.querySelector('.swhint.still') && getComputedStyle(document.querySelector('.swhint i')).animationName === 'none'), 'REDUCED: the hint does not animate');
    await finger(f, 120, 440, 270, 440); ok(await f.evaluate(() => G.i === 1 && $('gPlay').style.left === '' && $('gPlay').style.transition === ''), 'REDUCED: the move is at once, no animation left on the card'); await e.close();
  }
  if (OUT) { // mid-swipe screenshots
    for (const [w, h] of [[390, 844], [320, 600]]) { const p = await open(w, h, 'he'); await p.evaluate(() => { startGame(SETS['math4'], null, 'choice', 0); choicePick(curQ().answer); G.tok++; nextQ(); });
      const f = finger(p, 100, h / 2 + 40, 100 + 110, h / 2 + 40, { hold: 900, steps: 6 }); await p.waitForTimeout(400);
      await p.screenshot({ path: `${OUT}/swipe-mid-he-${w}.png` }); await f; }
  }
  await b.close(); console.log(errs.length ? `\n${errs.length} failed` : '\nall ok'); process.exit(errs.length ? 1 : 0);
})();
