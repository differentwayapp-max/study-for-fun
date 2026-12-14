// הסברים – a topic's short lesson (set.explain; the owner's decisions, 11–12.12): opened only by a tap – the 📘 mark of a
// station on the map, "להסבר המלא" after a wrong answer, "מה אני יודע" – never by itself, never in "⭐ שלב מבחן".
// Checks math7 (the first set with explanations), sci7 and en7: every topic × every card × he/en × 320 / 360 / 390 – nothing runs out of the
// sheet, no Hebrew left in English mode; the mark / the legend / the link only where there is an explanation; the game goes on
// after the sheet; the phone's back closes it; a focused set shows its source's; a share code / an assignment carry them;
// a copy an older app updated (the same version, no explanations) gets them back once; junk in set.explain never reaches the page.
// Usage: the app served on 8765 (APP=… for another) → node tools/tests/local_explain.js   (OUT=<dir> → screenshots)
const { chromium } = require('playwright'); const fs = require('fs');
const APP = process.env.APP || 'http://localhost:8765/', OUT = process.env.OUT || '';
const SIZES = [[320, 568], [360, 740], [390, 844]];
(async () => {
  const b = await chromium.launch(); const bad = [], pageErrs = []; let cards = 0;
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  for (const lang of ['he', 'en']) for (const [w, h] of SIZES) {
    const tag = `${lang} ${w}`, p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: OUT ? 2 : 1 })).newPage();
    p.on('pageerror', e => pageErrs.push(tag + ': ' + e.message));
    await p.addInitScript(l => localStorage.setItem('sff_lang', l), lang);
    await p.goto(APP, { waitUntil: 'load' }); await p.waitForTimeout(1800);
    await p.evaluate(() => { document.getElementById('fbLogin')?.remove(); document.getElementById('sffLoad')?.remove(); });
    const r = await p.evaluate(async () => {
      const out = {}, pl = await loadShare('math7'), p5 = await loadShare('math5');
      kids.push({ id: 'k1', name: 'נועה', grade: 6, color: '#FF5C8A' });
      const S = applyImport(pl, kidById('k1')).set, N = applyImport(p5, kidById('k1')).set; window.S = S; window.N = N;
      out.topics = Object.keys(S.explain || {}).length; out.all = S.topics.every(t => (explainFor(S, t) || []).length >= 2);
      out.none = !N.explain && !explainFor(N, N.topics[0]) && !expTopics(N, 0).length;
      openRoad(N.id); out.noMarks = !document.querySelector('#rdMap .stx') && !document.querySelector('.rdexp');
      openRoad(S.id); const C = getChapters(S);
      out.marks = document.querySelectorAll('#rdMap .stx').length; out.chapters = C.length; out.legend = !!document.querySelector('.rdexp');
      out.auto = !document.getElementById('xpSheet');                                  // never by itself
      return out;
    });
    if (r.topics !== 16 || !r.all) bad.push(`${tag}: math7 explanations ${r.topics}/16, all=${r.all}`);
    if (!r.none || !r.noMarks) bad.push(`${tag}: a set with no explanations shows a mark / a legend`);
    if (r.marks !== r.chapters || !r.legend) bad.push(`${tag}: marks ${r.marks} of ${r.chapters} stations, legend ${r.legend}`);
    if (!r.auto) bad.push(`${tag}: the sheet opened by itself`);
    if (OUT) await p.screenshot({ path: `${OUT}/map-${lang}-${w}.png` });
    // a tap on the mark: the sheet, and no game
    await p.evaluate(() => document.querySelector('#rdMap .stx').dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await p.waitForTimeout(250);
    const tap = await p.evaluate(() => ({ sheet: !!document.getElementById('xpSheet'), road: !document.getElementById('vRoad').classList.contains('hidden'), ovl: OVL.some(o => o.id === 'xp') }));
    if (!tap.sheet || !tap.road || !tap.ovl) bad.push(`${tag}: a tap on the mark ${JSON.stringify(tap)}`);
    await p.evaluate(() => ovBack()); await p.waitForTimeout(350);
    if (await p.$('#xpSheet')) bad.push(`${tag}: the phone's back did not close the sheet`);
    // every topic, every card
    // … of math7, and of the sets that came after it: sci7 (sentences only – no formulas), en7 (English big lines, word lists, Unseen tips)
    const more = await p.evaluate(async () => { window.SETS = { math7: S }; const out = {};
      for (const id of ['sci7', 'en7']) { const X = applyImport(await loadShare(id), kidById('k1')).set; SETS[id] = X; out[id] = [X.topics.length, X.topics.filter(t => (explainFor(X, t) || []).length >= 2).length, X.topics.filter(t => (explainFor(X, t) || []).some(c => c.k === 'words')).length]; }
      return out; });
    if (more.sci7[0] !== 18 || more.sci7[1] !== 18 || more.sci7[2]) bad.push(`${tag}: sci7 explanations ${more.sci7}`);
    if (more.en7[0] !== 16 || more.en7[1] !== 16 || more.en7[2] !== 3) bad.push(`${tag}: en7 explanations ${more.en7}`);
    for (const sid of ['math7', 'sci7', 'en7']) {
    const topics = await p.evaluate(sid => SETS[sid].topics, sid);
    for (const t of topics) {
      await p.evaluate(([sid, t]) => openExplain(SETS[sid].id, t), [sid, t]); await p.waitForTimeout(120);
      const n = await p.evaluate(() => explainFor(XP.set, XP.topic).length);
      for (let i = 0; i < n; i++) {
        await p.waitForTimeout(lang === 'en' ? 260 : 80);
        const m = await p.evaluate(() => { const sh = document.querySelector('#xpSheet .rsheet'), c = explainFor(XP.set, XP.topic)[XP.i], out = [];
          const R = sh.getBoundingClientRect(); if (R.top < 0) out.push('taller than the screen');
          if (sh.scrollWidth > sh.clientWidth + 1) out.push('wider than the sheet');
          sh.querySelectorAll('.xpc, .xpc *, .xph *, .xpf *').forEach(e => { if (e.closest('svg') && e.tagName !== 'svg') return; const q = e.getBoundingClientRect(); if (q.width && (q.left < R.left - 1 || q.right > R.right + 1)) out.push('out: ' + (e.className.baseVal ?? e.className) + ' ' + e.textContent.slice(0, 20)); });
          sh.querySelectorAll('input,button,.xpt,.xpnote,.xpsteps span').forEach(e => { if (parseFloat(getComputedStyle(e).fontSize) < 12) out.push('small text'); });
          if (c.arc && sh.querySelectorAll('.xparc svg path').length !== c.arc.length * 2) out.push('arrows not drawn');
          if (c.shape && !sh.querySelector('.xpshape svg.shape polygon')) out.push('shape not drawn');
          if (!!c.ok !== !!sh.querySelector('.xpok')) out.push('ok / bad rows');
          return { out, text: sh.innerText, label: sh.querySelector('.xpk').textContent, i: XP.i }; });
        cards++;
        m.out.forEach(x => bad.push(`${tag} «${t}» card ${i + 1}: ${x}`));
        if (lang === 'en' && /[֐-׿]/.test(m.text.replace(/₪/g, ''))) bad.push(`${tag} «${t}» card ${i + 1}: Hebrew in English mode – ${m.text.match(/[֐-׿][^\n]*/)[0].slice(0, 40)}`);
        if (lang === 'he' && !['הכלל', 'דוגמה פתורה', 'שימו לב', 'מילים'].includes(m.label)) bad.push(`${tag}: label ${m.label}`);
        if (OUT && (w === 360 || /פילוג|שטח/.test(t) || (w === 320 && /^Words/.test(t)))) await p.screenshot({ path: `${OUT}/${sid === 'math7' ? '' : sid + '-'}${lang}-${w}-${topics.indexOf(t) + 1}-${i + 1}.png` });
        await p.click('#xpNext'); await p.waitForTimeout(60);
      }
      await p.waitForTimeout(300);
      if (await p.$('#xpSheet')) { bad.push(`${tag} «${t}»: the last card did not close the sheet`); await p.evaluate(() => closeExplain()); }
    }
    }
    // a station with several topics (the review chapter): a list first, "הקודם" goes back to it
    const multi = await p.evaluate(() => { const C = getChapters(S), i = C.findIndex((c, k) => expTopics(S, k).length > 1); if (i < 0) return null;
      openExplain(S.id, null, i); const list = document.querySelectorAll('#xpBody .xplist .btn').length; xpPick(1); const card = !!document.querySelector('#xpBody .xpc'); xpStep(-1);
      const back = document.querySelectorAll('#xpBody .xplist .btn').length; closeExplain(); return { n: expTopics(S, i).length, list, card, back }; });
    if (multi && (multi.list !== multi.n || !multi.card || multi.back !== multi.n)) bad.push(`${tag}: the topics list ${JSON.stringify(multi)}`);
    // in a game: the link only after a wrong answer, the game goes on after the sheet; never in the test level
    const g = await p.evaluate(async () => { const out = {}, wait = ms => new Promise(r => setTimeout(r, ms));
      startGame(S, null, 'choice', 6); const q0 = curQ(); out.before = !document.getElementById('gExplain');
      choicePick((q0.answer + 1) % 4); await wait(60); out.wrong = !!document.getElementById('gExplain');
      document.getElementById('gExplain')?.click(); await wait(60); out.sheet = !!document.getElementById('xpSheet') && XP.topic === q0.topic;
      const z = +getComputedStyle(document.getElementById('xpSheet')).zIndex, el = document.elementFromPoint(innerWidth / 2, innerHeight - 40); out.onTop = !!el && !!el.closest('#xpSheet');
      closeExplain(); await wait(350); out.same = curQ() === q0 && !document.getElementById('vGame')?.classList.contains('hidden');
      nextQ(); const q1 = curQ(); choicePick(q1.answer); await wait(60); out.right = !document.getElementById('gExplain'); G.tok++; quitGame();
      const L = getChapters(S).findIndex((c, i) => lvl2Of(S, i).length); out.lvl = L;
      if (L >= 0) { startLvl2(S.id, L); const q = curQ(); choicePick((q.answer + 1) % 4); await wait(60); out.lvl2 = !document.getElementById('gExplain'); G.tok++; quitGame(); }
      return out; });
    if (!g.before || !g.wrong || !g.sheet || !g.onTop || !g.same || !g.right || (g.lvl >= 0 && !g.lvl2)) bad.push(`${tag}: in a game ${JSON.stringify(g)}`);
    if (OUT) { await p.evaluate(() => { startGame(S, null, 'choice', 6); const q = curQ(); choicePick((q.answer + 1) % 4); }); await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}/wrong-${lang}-${w}.png` }); await p.evaluate(() => { G.tok++; G.res = []; quitGame(); }); }
    // "מה אני יודע", a focused set, a share code, an assignment, an old app's copy, junk
    const o = await p.evaluate(async () => { const out = {}, wait = ms => new Promise(r => setTimeout(r, ms));
      history.length = 0; const Q = S.questions.filter(q => q.ch === 6).slice(0, 8);
      history.unshift({ at: Date.now(), kidId: 'k1', setId: S.id, ch: 6, right: 0, n: Q.length, mode: 'choice', qr: Q.map(q => S.questions.indexOf(q) + '.0.' + ((q.answer + 1) % 4)), qk: Q.map(q => tkey(q.question) + ':' + tkey(q.options[(q.answer + 1) % 4])), topics: {} });
      activeKid = 'k1'; openMe(); out.me = document.querySelectorAll('#meBody .mexp .btn').length; document.querySelector('#meBody .mexp .btn')?.click(); out.meSheet = !!document.getElementById('xpSheet'); closeExplain();
      const n0 = sets.length; try { makeFocus(S.id, true); } catch (e) { out.focusErr = e.message; } const F = sets.find(s => s.reinf === S.id);
      out.focus = !!F && !F.explain && (explainFor(F, 'חוק הפילוג') || []).length >= 2;
      out.code = Object.keys((await loadShare(codeOf(setPayload(S)))).explain || {}).length; out.asg = Object.keys(asgCopy(await loadShare('math7')).explain || {}).length;
      const ver = S.ver; delete S.explain; try { localStorage.removeItem('sff_exp_' + S.id); } catch (e) {} await autoUpdateSets(); out.heal = Object.keys(S.explain || {}).length; out.healVer = S.ver === ver;
      delete S.explain; await autoUpdateSets(); out.healOnce = !S.explain;
      const J = cleanExplain({ 'נושא': [{ k: 'rule', t: '<img src=x onerror=window.__xss=1>', m: 'x'.repeat(200), arc: [[0, 999], [5, 5], 'a'], s: 'no', shape: { k: 'nope' } }, { k: 'bad' }, null, 5], 'ריק': 'x', 'ריק2': [] });
      out.junk = !!J && Object.keys(J).length === 1 && J['נושא'].length === 1 && J['נושא'][0].m.length === 30 && !J['נושא'][0].arc && !J['נושא'][0].shape && !J['נושא'][0].s;
      S.explain = { 'חוק הפילוג': [{ k: 'rule', t: '<img src=x onerror=window.__xss=1>' }, { k: 'ex', s: [['<b>a</b>', '<i>1</i>']] }] }; if (S.en) S.en = { ...S.en, explain: S.explain }; openExplain(S.id, 'חוק הפילוג'); await wait(50);
      out.esc = !document.querySelector('#xpBody img') && !window.__xss && document.querySelector('#xpBody .xpt').textContent.includes('<img'); closeExplain();
      return out; });
    if (!(o.me >= 1) || !o.meSheet) bad.push(`${tag}: "מה אני יודע" ${o.me} ${o.meSheet}`);
    if (!o.focus) bad.push(`${tag}: a focused set has no explanations of its source ${o.focusErr || ''}`);
    if (o.code !== 16 || o.asg !== 16) bad.push(`${tag}: a share code ${o.code} / an assignment ${o.asg} of 16`);
    if (o.heal !== 16 || !o.healVer || !o.healOnce) bad.push(`${tag}: an old app's copy ${JSON.stringify([o.heal, o.healVer, o.healOnce])}`);
    if (!o.junk || !o.esc) bad.push(`${tag}: junk ${o.junk}, escaped ${o.esc}`);
    await p.context().close();
  }
  await b.close();
  pageErrs.forEach(e => bad.push('page error: ' + e));
  console.log(`explanations: ${cards} cards drawn (he/en × ${SIZES.length} phones)`);
  if (bad.length) { console.log('FAILED\n' + [...new Set(bad)].slice(0, 40).join('\n')); process.exit(1); }
  console.log('OK');
})();
