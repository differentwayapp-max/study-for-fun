// "העולם שלי" – the kid's world on the road map (docs/road-worlds-plan.md, mockup docs/road-worlds-mockup.html).
// Every world × he / en × maps of 3, 7, 9 and 14 chapters × with a test date + test-level stars / without a date, at two
// points of progress (half way, all done): no attraction overlaps a station, a badge, a label, the avatar or the goal (getBBox);
// an attraction is awake exactly when its station is passed; the goal opens only at the end; no world → no world on the map;
// every emoji up to 2019 (tools/pic_rules.py); a tap on an awake attraction hops and starts no game; the picker (6 worlds,
// the phone's back closes it, "אחר כך" not asked again, the choice saved in the kid's profile → progress/{kid}.profile.world).
// REF=<url of the app before this change> (e.g. main served on another port): the map without a world is byte-for-byte the same.
// Usage: the app served (PORT, default 8765) → node tools/tests/local_worlds.js   (OUT=dir: screenshots)
const { chromium } = require('playwright'); const { execFileSync } = require('child_process'); const path = require('path');
const BASE = `http://localhost:${process.env.PORT || 8765}/`, REF = process.env.REF || '', OUT = process.env.OUT || '';
const TOO_NEW = execFileSync('python3', ['-I', '-c', 'import sys; sys.path.insert(0, sys.argv[1]); from pic_rules import TOO_NEW, TOO_NEW_SEQ; print("".join(TOO_NEW)); print("|".join(TOO_NEW_SEQ))', path.join(__dirname, '..')], { encoding: 'utf8' }).split('\n');
const fails = []; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails.push(m); };
const setup = async (p, lang) => { await p.addInitScript(l => localStorage.setItem('sff_lang', l), lang); await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1500);
  await p.evaluate(async () => { ['fbLogin', 'sffLoad', 'intro'].forEach(i => document.getElementById(i)?.remove()); document.documentElement.classList.remove('booting');
    kids.push({ id: 'k1', name: 'נועה', grade: 6, color: '#FF5C8A' }); activeKid = 'k1'; window.__base = await loadShare('sci7'); }); };
// one map: N chapters, `done` passed, a test date or not, test-level questions or not, the world
const MAP = async (p, o) => p.evaluate(async o => {
  history.length = 0; sets.length = 0; const k = kidById('k1'); k.world = o.world || null;
  const s = applyImport(JSON.parse(JSON.stringify(window.__base)), k).set; s.chapters = s.chapters.slice(0, o.N); s.questions = s.questions.filter(q => q.ch < o.N);
  s.examDate = o.exam ? new Date(Date.now() + (o.past ? -2 : 6) * 864e5).toISOString().slice(0, 10) : ''; s.qs2 = o.lvl2 ? s.questions.filter((q, i, a) => a.findIndex(x => x.ch === q.ch) === i).map(q => ({ ...q, lvl: 2, question: q.question + ' ⭐' })) : [];
  const C = getChapters(s); for (let i = 0; i < o.done; i++) history.unshift({ at: Date.now() - i * 1000, kidId: 'k1', setId: s.id, ch: i, right: C[i].qs.length, n: C[i].qs.length, topics: {}, qr: [] });
  if (o.lvl2 && o.done) history.unshift({ at: Date.now(), kidId: 'k1', setId: s.id, ch: 0, lvl: 2, right: 1, n: 1, topics: {}, qr: [], mode: 'choice' });
  store.save(); openRoad(s.id); await new Promise(r => setTimeout(r, 150));
  const svg = document.querySelector('#rdMap svg'), P = roadPlan(s), bb = el => { const b = el.getBBox(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
  const keep = [...svg.querySelectorAll(':scope>.st,:scope>.goal,:scope>text,:scope>foreignObject')].map(bb).filter(b => b.w || b.h);
  const atts = [...svg.querySelectorAll('.att')], hit = atts.filter(a => { const b = bb(a); return keep.some(k => b.x < k.x + k.w && k.x < b.x + b.w && b.y < k.y + k.h && k.y < b.y + b.h); }).length;
  const state = atts.filter(a => a.classList.contains('awake') !== P.dn.has(+a.dataset.st)).length, goal = svg.querySelector('.goal');
  const emo = [...svg.querySelectorAll('.att .hop text, .goal text')].map(t => t.textContent).join('');
  return { world: svg.dataset.world || '', atts: atts.length, awake: atts.filter(a => a.classList.contains('awake')).length, hit, state, goal: !!goal, open: !!(goal && goal.classList.contains('open')),
    allDone: P.dn.size >= P.N, past: P.dl != null && P.dl < 0, emo, bg: document.getElementById('rdMap').style.background, html: document.getElementById('rdMap').innerHTML.split(s.id).join('SET'), N: P.N };
}, o);
(async () => {
  const b = await chromium.launch(); const W = ['dragon', 'princess', 'space', 'pirate', 'sea', 'dino'];
  for (const lang of ['he', 'en']) {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1 })).newPage(); p.on('pageerror', e => fails.push(`${lang}: page error ${e.message}`));
    await setup(p, lang);
    let maps = 0, drawn = 0, total = 0; const bad = [];
    for (const world of W) for (const N of [3, 7, 9, 14]) for (const [exam, lvl2] of [[true, true], [false, false]]) for (const done of [Math.floor(N / 2), N]) {
      const r = await MAP(p, { world, N, exam, lvl2, done }); maps++; drawn += r.atts;
      const tag = `${lang} ${world} N=${N}${exam ? ' exam+⭐' : ''} done=${done}`;
      if (r.world !== world) bad.push(`${tag}: the map is not dressed (${r.world})`);
      if (r.hit) bad.push(`${tag}: ${r.hit} attraction(s) over a station / label / badge`);
      if (r.state) bad.push(`${tag}: ${r.state} attraction(s) awake/asleep against their station`);
      if (!r.goal || r.open !== (r.allDone || r.past)) bad.push(`${tag}: the goal ${r.goal ? (r.open ? 'open' : 'closed') : 'missing'} (all done: ${r.allDone})`);
      if ([...r.emo].some(ch => TOO_NEW[0].includes(ch)) || TOO_NEW[1].split('|').some(x => x && r.emo.includes(x))) bad.push(`${tag}: an emoji newer than 2019 – ${r.emo}`);
      if (!r.bg) bad.push(`${tag}: the map's frame keeps its own colour`);
      if (OUT && N === 9 && done === 4 + (N === 9 ? 0 : 0) && exam) await p.screenshot({ path: `${OUT}/world_${world}_${lang}.png` });
      if (OUT && N === 9 && done === N && exam && world === 'dragon') { await p.evaluate(() => { const g = document.querySelector('#rdMap .goal'); g && g.scrollIntoView({ block: 'center' }); }); await p.screenshot({ path: `${OUT}/world_goal_${lang}.png` }); }
    }
    // the possible places: a small one per pair in a row, a big one per row turn – how many were dropped for an overlap
    const places = await p.evaluate(() => 0);
    ok(!bad.length, `${lang}: ${maps} maps (6 worlds × 3/7/9/14 chapters × with / without a test × half / all done) – no overlap, awake = passed, the goal opens at the end, emoji ≤ 2019 (${drawn} attractions drawn)` + (bad.length ? '\n      ' + bad.slice(0, 8).join('\n      ') : ''));
    // the goal: also open once the test date passed, even with stations left
    const past = await MAP(p, { world: 'space', N: 7, exam: true, past: true, lvl2: false, done: 2 });
    ok(past.open, `${lang}: the goal opens when the test is over (2 of 7 done)`);
    // no world: no world on the map, nothing added
    const none = await MAP(p, { world: null, N: 9, exam: true, lvl2: true, done: 4 });
    ok(!none.world && !none.atts && !/class="goal|rdg-|wmap/.test(none.html) && !none.bg, `${lang}: no world – the map as before (no background, attractions or goal)`);
    if (REF) { const q = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); const B0 = BASE; await q.addInitScript(l => localStorage.setItem('sff_lang', l), lang);
      await q.goto(REF, { waitUntil: 'load' }); await q.waitForTimeout(1500);
      await q.evaluate(async () => { ['fbLogin', 'sffLoad', 'intro'].forEach(i => document.getElementById(i)?.remove()); kids.push({ id: 'k1', name: 'נועה', grade: 6, color: '#FF5C8A' }); activeKid = 'k1'; window.__base = await loadShare('sci7'); });
      let same = 0, diff = ''; for (const N of [3, 9, 14]) { const o = { world: null, N, exam: N !== 3, lvl2: N === 9, done: Math.floor(N / 2) }; const a = await MAP(p, o), r = await MAP(q, o); if (a.html === r.html) same++; else if (!diff) diff = `N=${N}`; }
      ok(same === 3, `${lang}: no world – #rdMap byte-for-byte as in ${REF} (3 maps)${diff ? ' – differs at ' + diff : ''}`); await q.close(); }
    // a tap on an awake attraction: a hop + the world's fx, no game, nothing counted
    const tap = await p.evaluate(async () => { const k = kidById('k1'); k.world = 'dragon'; openRoad(sets[0].id); await new Promise(r => setTimeout(r, 100));
      const a = document.querySelector('#rdMap .att.awake'); if (!a) return null; const h = history.length, v = document.getElementById('vRoad').classList.contains('hidden');
      a.dispatchEvent(new MouseEvent('click', { bubbles: true })); await new Promise(r => setTimeout(r, 60));
      const pop = a.classList.contains('pop'), fx = a.querySelector('.wfx')?.textContent || ''; await new Promise(r => setTimeout(r, 900));
      return { pop, fx, back: a.classList.contains('awake'), still: !document.getElementById('vRoad').classList.contains('hidden') && !v, h: history.length === h }; });
    ok(tap && tap.pop && tap.back && tap.still && tap.h, `${lang}: a tap on an awake attraction – it hops${tap && tap.fx ? ' and ' + tap.fx + ' flies' : ''}, stays on the map, nothing counted`);
    // the picker: from the top bar button, 6 worlds, a choice → saved in the kid's profile; the phone's back closes it
    const pk = await p.evaluate(async () => { const k = kidById('k1'); k.world = null; renderRoad(); document.getElementById('worldBtn').click(); await new Promise(r => setTimeout(r, 120));
      const cards = [...document.querySelectorAll('#wGrid .wc')].map(c => c.innerText.replace(/\s+/g, ' ').trim()), on = document.querySelector('#wGrid .wc.on')?.dataset.w;
      document.querySelector('#wGrid .wc[data-w="sea"]').click(); let body = null; const orig = window.pushWorld; window.pushWorld = kk => { body = { world: cleanWorld(kk.world) }; orig(kk); };
      document.getElementById('wGo').click(); window.pushWorld = orig; await new Promise(r => setTimeout(r, 120));
      const map = document.querySelector('#rdMap svg').dataset.world, local = JSON.parse(localStorage.getItem('sff_kids')).find(x => x.id === 'k1').world;
      document.getElementById('worldBtn').click(); await new Promise(r => setTimeout(r, 80)); const open = !!document.getElementById('wPick'); window.history.back(); await new Promise(r => setTimeout(r, 300));
      return { cards, on, body, map, local, open, closed: !document.getElementById('wPick'), btn: document.getElementById('worldBtn').innerText.trim(), dark: document.getElementById('rdMap').classList.contains('wdark') }; });
    ok(pk.cards.length === 6 && pk.on === 'dragon', `${lang}: the picker – 6 worlds (${pk.cards.join(' | ')}), "${pk.btn}" in the top bar`);
    ok(pk.body && pk.body.world === 'sea' && pk.map === 'sea' && pk.local === 'sea' && pk.dark, `${lang}: "sea" chosen → the map in it, kept on the phone and sent in the kid's profile (world: ${pk.body && pk.body.world})`);
    ok(pk.open && pk.closed, `${lang}: the phone's back closes the picker`);
    // the first opening of a map with no world: the picker once; "אחר כך" → not asked again on this phone
    const ask = await p.evaluate(async () => { window.SFF_WORLD_ASK = true; localStorage.removeItem('sff_wseen_k1'); const k = kidById('k1'); k.world = null; openRoad(sets[0].id); await new Promise(r => setTimeout(r, 100));
      const first = !!document.getElementById('wPick'); document.getElementById('wLater').click(); await new Promise(r => setTimeout(r, 100)); go('kid'); openRoad(sets[0].id); await new Promise(r => setTimeout(r, 100));
      const again = !!document.getElementById('wPick'); window.SFF_WORLD_ASK = false; return { first, again, seen: localStorage.getItem('sff_wseen_k1') }; });
    ok(ask.first && !ask.again && ask.seen, `${lang}: the first map with no world asks once; "אחר כך" – not again on this phone`);
    // the parent's phone gets the kid's world from progress/{kid}.profile
    const parent = await p.evaluate(() => { const k = kidById('k1'); k.world = null; const was = IS_OWNER; IS_OWNER = true;
      progDocs([{ id: 'k1', data: () => ({ history: [], profile: { nick: null, avatar: null, world: 'dino' } }) }]); const w1 = k.world;
      progDocs([{ id: 'k1', data: () => ({ history: [], profile: { world: 'nope' } }) }]); const w2 = k.world; IS_OWNER = was; return { w1, w2 }; });
    ok(parent.w1 === 'dino' && parent.w2 === null, `${lang}: progress/{kid}.profile.world reaches the other phones (dino), an unknown world is ignored`);
    // the kid's settings (the parent's edit form): "עיצוב המסלול" → the same picker; the choice shows on the row, and an adult's phone
    // writes only profile.world (a merge – never the kid's history / name / picture), the kid's own phone its whole progress
    const kf = await p.evaluate(async () => { const k = kidById('k1'); k.world = null; go('kids'); resetKidForm(); const added = !!document.getElementById('kfWorld');
      editKid('k1'); await new Promise(r => setTimeout(r, 120)); const b0 = document.getElementById('kfWorld')?.innerText.replace(/\s+/g, ' ').trim();
      const writes = []; const realDB = DB; DB = { collection: c => ({ doc: d => ({ set: (body, opt) => { writes.push({ c, d, body, opt }); return Promise.resolve(); } }) }) };
      document.getElementById('kfWorld').click(); await new Promise(r => setTimeout(r, 120)); const on = document.querySelector('#wGrid .wc.on')?.dataset.w;
      document.querySelector('#wGrid .wc[data-w="space"]').click(); document.getElementById('wGo').click(); await new Promise(r => setTimeout(r, 1000));   // (the carousel holds a redraw up to 750 ms while it moves)
      const b1 = document.getElementById('kfWorld')?.innerText.replace(/\s+/g, ' ').trim(), still = document.getElementById('kfTitle')?.innerText.trim(), closed = !document.getElementById('wPick');
      window.SFF_KID_DEVICE = true; k.world = 'sea'; pushWorld(k); await new Promise(r => setTimeout(r, 100)); window.SFF_KID_DEVICE = false;
      DB = realDB; resetKidForm(); return { added, b0, on, b1, still, closed, world: k.world, writes: JSON.parse(JSON.stringify(writes)) }; });
    const w0 = kf.writes[0] || {}, w1 = kf.writes[1] || {};
    ok(!kf.added && kf.b0 && kf.on === 'dragon' && kf.closed && kf.b1 && kf.b1 !== kf.b0 && /חלל|Space/.test(kf.b1) && kf.still,
      `${lang}: the kid's settings – "${kf.b0}" → the picker → "${kf.b1}" on the row, the form stays open (not on a new kid's form)`);
    ok(kf.writes.length === 2 && w0.c === 'progress' && w0.d === 'k1' && JSON.stringify(w0.body) === '{"profile":{"world":"space"}}' && w0.opt && w0.opt.merge
      && w1.body && Array.isArray(w1.body.history) && w1.body.profile.world === 'sea' && !w1.opt,
      `${lang}: an adult's phone writes only profile.world (merge); the kid's phone its whole progress`);
    if (OUT) { await p.evaluate(() => { kidById('k1').world = 'dino'; go('kids'); editKid('k1'); }); await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/world_settings_${lang}.png` }); }
    if (OUT) { await p.evaluate(() => { kidById('k1').world = 'princess'; openRoad(sets[0].id); document.getElementById('worldBtn').click(); }); await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/world_picker_${lang}.png` }); }
    await p.close();
  }
  console.log(JSON.stringify({ fails: fails.length })); await b.close(); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
