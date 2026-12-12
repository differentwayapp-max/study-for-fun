// Listening sets (listen: true – English enrichment for grades 1–2, en1 / en2): the kid does not read. The question is a big 🔊
// that speaks the word in English by itself (no question text), the options are pictures; in match / memory the question
// card is a 🔊 that says its word; no riddles / spelling; no voice → the word shows big; the catalog marks the set "העשרה".
// OUT=dir: a screenshot of the first question of every chapter, at 390×844 and 260×520.
// Usage: the app served on 8765 → node tools/tests/local_listen.js
const { chromium } = require('playwright');
const OUT = process.env.OUT || '';
(async () => {
  const b = await chromium.launch(); const errs = [], out = {};
  const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
  const page = async (w, h, voice) => {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: OUT ? 2 : 1 })).newPage();
    p.on('pageerror', e => errs.push('page: ' + e.message));
    await p.addInitScript(([voice]) => { localStorage.setItem('sff_lang', 'he');
      // a stand-in for the phone's voice: records what is said; with voice=false it never starts (a phone with no English voice)
      window.__said = [];
      const fake = { speaking: false, pending: false, getVoices: () => voice ? [{ name: 'Test EN', lang: 'en-US' }, { name: 'Test HE', lang: 'he-IL' }] : [], cancel() {}, onvoiceschanged: null,
        speak(u) { window.__said.push({ t: u.text, lang: u.lang }); if (voice) setTimeout(() => { u.onstart && u.onstart({}); setTimeout(() => u.onend && u.onend({}), 30); }, 20); } };
      Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true }); }, [voice]);
    await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(1800);
    await p.evaluate(() => { document.getElementById('fbLogin')?.remove(); document.getElementById('sffLoad')?.remove();
      kids.push({ id: 'k1', name: 'נועה', grade: 0, color: '#FF5C8A' }); activeKid = 'k1'; });
    return p; };
  const p = await page(390, 844, true);
  out.set = await p.evaluate(async () => { const r = {};
    for (const id of ['en1', 'en2']) { const s = applyImport(await loadShare(id), kidById('k1')).set; const C = getChapters(s);
      r[id] = { id: s.id, listen: s.listen === true, chapters: C.length, qs: s.questions.length,
        noTiles: !gameOn(s, 'riddle') && !gameOn(s, 'spell') && gameOn(s, 'match') && gameOn(s, 'memory'),
        modes: [...new Set(C.map((_, i) => pickMode(s, i)))].join(),
        optsPics: s.questions.every(q => q.options.every(o => /\p{Extended_Pictographic}/u.test(o) || /^[A-Za-z0-9]{1,2}$/.test(o.trim()))) }; }
    return r; });
  for (const id of ['en1', 'en2']) { const r = out.set[id];
    ok(r.listen && r.optsPics, `${id}: a listening set, every option a picture / a letter / a number (${r.qs} questions, ${r.chapters} chapters)`);
    ok(r.noTiles && !/riddle|spell/.test(r.modes), `${id}: no riddles / spelling – the stations play ${r.modes}`); }
  // multiple choice: the 🔊, no text, picture options, the word said in English by itself
  out.choice = await p.evaluate(id => { window.__said.length = 0; const s = getSet(id); startGame(s, null, 'choice', 0);
    const q = curQ(); return { btn: !!document.querySelector('#gPlay .lsnbtn'), qbox: !!document.querySelector('#gPlay .qbox'), pics: document.querySelectorAll('#gPlay .opt .pic').length,
      word: getComputedStyle(document.getElementById('lsWord')).display, q: q.question, said: window.__said.map(x => x.t + '|' + x.lang) }; }, out.set.en1.id);
  await p.waitForTimeout(400); out.choice.said = await p.evaluate(() => window.__said.map(x => x.t + '|' + x.lang));
  ok(out.choice.btn && !out.choice.qbox && out.choice.pics === 4, 'choice: a big 🔊, no question text, 4 picture options');
  ok(out.choice.said[0] === 'לחצו על מה ששמעתם|he-IL', 'choice: the Hebrew instruction first (a phone with a Hebrew voice)');
  ok(out.choice.said.includes(out.choice.q + '|en-US') && out.choice.word === 'none', `choice: the word is said in English by itself ("${out.choice.q}"), not shown`);
  await p.evaluate(() => { window.__said.length = 0; document.querySelector('#gPlay .lsnbtn').click(); }); await p.waitForTimeout(200);
  ok((await p.evaluate(() => window.__said.length)) > 0, 'choice: 🔊 says it again');
  // match: the question side is a 🔊 that says its word; the answers are pictures
  out.match = await p.evaluate(id => { try { quitGame(); } catch (e) {} const s = getSet(id); window.__said.length = 0; startGame(s, null, 'match', 0); const he = window.__said.map(x => x.t + '|' + x.lang); window.__said.length = 0;
    const q = document.querySelector('#mrows .mqa, #mrows .mBspeak'); q && q.click();   // (grades 1–2: layout B – one 🔊 in the middle, 12.12)
    return { mode: G.mode, lsn: document.querySelectorAll('#mrows .mqa.lsn, #mrows .mBspeak').length, text: [...document.querySelectorAll('#mrows .mqt')].map(x => x.innerText).join('').replace(/[🔊\s]/gu, ''), pics: document.querySelectorAll('.mtans .pic').length, said: window.__said.map(x => x.lang), he, howto: document.querySelector('.mhowto').innerText}; }, out.set.en1.id);
  ok(out.match.mode === 'match' && out.match.lsn > 0 && !out.match.text && out.match.pics > 0 && out.match.said.includes('en-US'), `match: 🔊 cards (${out.match.lsn}) that say their word, picture answers – no text to read`);
  ok(out.match.he.join() === 'לחצו על הרמקול, ואז על התמונה המתאימה|he-IL' && /הרמקול/.test(out.match.howto), 'match: the Hebrew instruction is said once at the start ("לחצו על הרמקול, ואז על התמונה המתאימה") and shown');
  // memory: a flipped question card says its word
  out.mem = await p.evaluate(id => { try { quitGame(); } catch (e) {} const s = getSet(id); startGame(s, getChapters(s)[0].qs.slice(0, 4), 'memory'); window.__said.length = 0;
    const i = G.mem.cards.findIndex(c => c.side === 'q'); memFlip(i);
    return { mode: G.mode, lsn: document.querySelectorAll('.mcard .f.lsn').length, said: window.__said.map(x => x.lang) }; }, out.set.en1.id);
  ok(out.mem.mode === 'memory' && out.mem.lsn > 0 && out.mem.said.includes('en-US'), 'memory: the question card is a 🔊 and says its word when turned');
  // the catalog: "העשרה"
  out.cat = await p.evaluate(async () => { try { quitGame(); } catch (e) {} openCatalog('k1'); await new Promise(r => setTimeout(r, 800));
    const c = (await (await fetch('/share/catalog.json')).json()).sets.filter(x => ['en1', 'en2'].includes(x.id));
    return c.map(x => ({ id: x.id, enrich: x.enrich, listen: x.listen, grade: x.grade, title: x.title })); });
  ok(out.cat.length === 2 && out.cat.every(x => x.enrich && x.listen && /העשרה/.test(x.title)), 'the catalog: both sets marked enrichment ("העשרה") and listening');
  await p.close();
  // no English voice: the word shows big after a moment
  const q = await page(390, 844, false);
  out.novoice = await q.evaluate(async () => { const s = applyImport(await loadShare('en1'), kidById('k1')).set; startGame(s, null, 'choice', 0);
    await new Promise(r => setTimeout(r, 1900)); const w = document.getElementById('lsWord'); return { shown: getComputedStyle(w).display !== 'none', text: w.innerText }; });
  ok(out.novoice.shown && out.novoice.text, `no English voice: the word shows instead ("${out.novoice.text}")`);
  await q.close();
  // every chapter's first question fits the phone (390×844 and 260×520): the 🔊 and the 4 pictures on the screen, nothing cut
  for (const [w, h] of [[390, 844], [260, 520]]) {
    const r = await page(w, h, true);
    const ids = await r.evaluate(async () => { const o = {}; for (const id of ['en1', 'en2']) o[id] = applyImport(await loadShare(id), kidById('k1')).set.id; return o; });
    for (const id of ['en1', 'en2']) { const n = await r.evaluate(sid => getChapters(getSet(sid)).length, ids[id]);
      for (let ch = 0; ch < n; ch++) {
        await r.evaluate(([sid, ch]) => { try { quitGame(); } catch (e) {} startGame(getSet(sid), null, 'choice', ch); }, [ids[id], ch]);
        await r.waitForTimeout(300);   // the screen's slide in (≤ 220 ms) is over
        const f = await r.evaluate(() => {
          const opts = [...document.querySelectorAll('#gPlay .opt')].map(o => o.getBoundingClientRect()), b = document.querySelector('#gPlay .lsnbtn').getBoundingClientRect();
          const pics = [...document.querySelectorAll('#gPlay .opt .pic')].map(x => x.scrollWidth <= x.parentElement.clientWidth + 2 && x.getBoundingClientRect().height <= x.parentElement.getBoundingClientRect().height + 2);
          return { fit: opts.every(o => o.bottom <= innerHeight && o.right <= innerWidth + 1 && o.left >= -1) && b.top >= 0, pics: pics.every(Boolean) }; });
        if (!f.fit || !f.pics) errs.push(`${id} ch${ch + 1} at ${w}×${h}: ${f.fit ? '' : 'out of the screen '}${f.pics ? '' : 'a picture wider than its button'}`);
        if (OUT) await r.screenshot({ path: `${OUT}/listen_${id}_ch${ch + 1}_${w}x${h}.png` }); } }
    await r.close(); }
  ok(!errs.some(e => / at \d+×\d+/.test(e)), 'every chapter\'s first question fits 390×844 and 260×520 – the 🔊 and the 4 pictures, nothing cut');
  console.log(JSON.stringify({ errs })); await b.close(); process.exit(errs.length ? 1 : 0);
})();
