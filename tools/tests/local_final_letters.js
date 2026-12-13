// Final letters (TestFlight 7.12: "ך and ר look very alike"): a Hebrew letter alone (or two, with niqqud) in the games is drawn in
// SFF Letters (Noto Sans Hebrew, cut to Hebrew) – its tails go clearly below the line. Where: a choice option, a match answer,
// a memory card, a spelling slot / tile, a picture's text card. Everything else keeps its font.
// Checks: the font is used there (and only there), it loaded from /fonts, ך's ink goes deeper than ר's by ≥ 15% of the size.
// Usage: the app served on 8765 → node tools/tests/local_final_letters.js   (OUT=dir: screenshots)
const { chromium } = require('playwright');
const OUT = process.env.OUT || '', BASE = process.env.BASE || 'http://localhost:8765/';
(async () => {
  const b = await chromium.launch(); const fails = []; const ok = (c, m) => { if (!c) fails.push(m); console.log(`  ${c ? '✓' : '✗'} ${m}`); };
  const p = await (await b.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: OUT ? 2 : 1, hasTouch: true })).newPage();
  p.on('pageerror', e => fails.push('page error ' + e.message));
  await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1500);
  await p.evaluate(() => { document.getElementById('fbLogin')?.remove(); document.getElementById('intro')?.remove(); document.getElementById('sffLoad')?.remove();
    document.documentElement.classList.remove('booting'); kids.push({ id: 'k1', name: 'נועה', grade: 1, color: '#FF5C8A' }); activeKid = 'k1'; });
  // a small set of letter questions (every final letter and its look-alike)
  await p.evaluate(() => { const L = [['ך', 'ר'], ['ן', 'ו'], ['ץ', 'צ'], ['ף', 'פ'], ['ם', 'ס'], ['כ', 'ב']];
    const qs = L.map(([a, d], i) => ({ topic: 'אותיות', question: `איזו אות היא ${['כ סופית', 'נ סופית', 'צ סופית', 'פ סופית', 'מ סופית', 'כ'][i]}?`, options: [a, d, 'ת', 'ש'], answer: 0, explanation: 'זו האות.', scene: [{ e: a, x: 50, y: 50, s: 40 }] }));
    const set = { id: 'sLet', kidId: 'k1', name: 'נועה', grade: 1, subject: 'עברית / לשון', topics: ['אותיות'], questions: qs, qs2: [], examDate: '', dailyGoal: 2, perRound: 6, created: Date.now(), coverage: {}, suggestions: [], qa: { log: [] } };
    sets.unshift(set); });
  const inHl = sel => p.evaluate(sel => [...document.querySelectorAll(sel)].map(e => ({ t: e.innerText.replace(/\s+/g, ''), f: getComputedStyle(e.querySelector('.hl') || e).fontFamily })), sel);
  const isHl = f => /SFF Letters/.test(f);
  // choice
  await p.evaluate(() => startGame(getSet('sLet'), null, 'choice', 0)); await p.waitForTimeout(500);
  let r = await inHl('#gPlay .opt'); ok(r.length === 4 && r.every(x => isHl(x.f)), 'choice: every one-letter option in SFF Letters ' + JSON.stringify(r.map(x => x.t)));
  r = await p.evaluate(() => [...document.querySelectorAll('#gPlay .scene .tx')].map(e => ({ t: e.textContent, f: getComputedStyle(e).fontFamily, c: e.className })));
  ok(r.length && r.every(x => isHl(x.f) && / hl/.test(' ' + x.c)), 'the picture\'s letter card in SFF Letters ' + JSON.stringify(r.map(x => x.t)));
  r = await p.evaluate(() => getComputedStyle(document.querySelector('#gPlay .qbox')).fontFamily); ok(!isHl(r), 'the question itself keeps its font (' + r.split(',')[0] + ')');
  if (OUT) await p.screenshot({ path: `${OUT}/letters_choice.png` });
  // the ink: ך goes deeper than ר (same size, measured on a canvas in the font the option uses)
  const ink = await p.evaluate(async () => { await document.fonts.ready; await document.fonts.load("700 100px 'SFF Letters'", 'ךר');
    const c = document.createElement('canvas').getContext('2d'), m = (ch, f) => { c.font = f; const x = c.measureText(ch); return x.actualBoundingBoxDescent; };
    const F = "700 100px 'SFF Letters'", O = '600 100px Rubik';
    return { kaf: m('ך', F), resh: m('ר', F), nun: m('ן', F), vav: m('ו', F), oldKaf: m('ך', O), oldResh: m('ר', O), loaded: document.fonts.check("700 100px 'SFF Letters'", 'ך'),
      files: performance.getEntriesByType('resource').map(e => new URL(e.name).pathname).filter(n => /noto-sans-hebrew/.test(n)) }; });
  ok(ink.loaded && ink.files.length && ink.files.every(f => f.startsWith('/fonts/')), 'the font is the app\'s own (/fonts) ' + JSON.stringify(ink.files));
  ok(ink.kaf - ink.resh >= 15 && ink.nun - ink.vav >= 15, `ך / ן go below the line (descent at 100px: ך ${ink.kaf.toFixed(0)} vs ר ${ink.resh.toFixed(0)}, ן ${ink.nun.toFixed(0)} vs ו ${ink.vav.toFixed(0)}; before: ך ${ink.oldKaf.toFixed(0)} vs ר ${ink.oldResh.toFixed(0)})`);
  // match
  await p.evaluate(() => { try { quitGame(); } catch (e) {} startGame(getSet('sLet'), null, 'match', 0); }); await p.waitForTimeout(600);
  r = await inHl('#gPlay .mtans:not(.used)'); ok(r.length >= 2 && r.every(x => isHl(x.f)), 'match: the answers in SFF Letters ' + JSON.stringify(r.map(x => x.t)));
  if (OUT) await p.screenshot({ path: `${OUT}/letters_match.png` });
  // memory
  await p.evaluate(() => { try { quitGame(); } catch (e) {} startGame(getSet('sLet'), null, 'memory', 0); }); await p.waitForTimeout(600);
  r = await inHl('#gPlay .mcard .aside'); ok(r.length >= 2 && r.every(x => isHl(x.f)), 'memory: the answer cards in SFF Letters ' + JSON.stringify(r.map(x => x.t)));
  if (OUT) { await p.evaluate(() => document.querySelectorAll('#gPlay .mcard').forEach(c => c.classList.add('flip', 'open'))); await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/letters_memory.png` }); }
  // spelling tiles: a word's letters
  await p.evaluate(() => { try { quitGame(); } catch (e) {} const s = getSet('sLet');
    const W = [['מלך', 'מלכ', '👑'], ['ארון', 'ארונ', '🚪'], ['עץ', 'עצ', '🌳'], ['כף', 'כפ', '🥄']].map(([a, d, e]) => ({ topic: 'אותיות', question: 'איך כותבים את המילה?', options: [a, d, a + 'ה', 'ש' + a], answer: 0, explanation: 'אות סופית בסוף מילה.', scene: [{ e, x: 50, y: 50, s: 40 }] }));
    s.questions.push(...W); G = null; startGame(s, W, 'riddle'); }); await p.waitForTimeout(600);
  r = await p.evaluate(() => [...document.querySelectorAll('#rTiles .tile')].map(e => ({ t: e.innerText, f: getComputedStyle(e.querySelector('.hl') || e).fontFamily })));
  ok(r.length >= 3 && r.every(x => isHl(x.f)), 'spelling: the letter tiles in SFF Letters ' + JSON.stringify(r.map(x => x.t)));
  if (OUT && r.length) await p.screenshot({ path: `${OUT}/letters_spell.png` });
  // not a letter → no change
  r = await p.evaluate(() => [hlTxt('ך'), hlTxt('בָּ'), hlTxt('שׁ'), hlTxt('אב'), hlTxt('מלך'), hlTxt('a'), hlTxt('5'), hlTxt('ך ר')]);
  ok(JSON.stringify(r) === JSON.stringify([true, true, true, true, false, false, false, false]), 'only a letter alone or two (with niqqud) ' + JSON.stringify(r));
  await b.close();
  console.log(fails.length ? `✗ ${fails.length} failed` : '✓ local_final_letters');
  process.exit(fails.length ? 1 : 0);
})();
