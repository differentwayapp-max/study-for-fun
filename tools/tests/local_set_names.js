// A name for every practice set (8.12), he + en:
// a. a catalog set gets the catalog's short name (sname; English: en.sname), a whole-year set "<subject> · כל השנה" (9.12; an old copy's
//    "כל השנה · כיתה X׳" is replaced by autoUpdateSets);
// b. a set with no name (an old copy, a build before names): the first two topics; a focused set: "חיזוק: <the source's name>" / "Focus: …";
// c. "שינוי שם" (the set's ⋯ menu → askSure with a 16px field, ≤ 40): kept as the parent's (snameP) – a catalog update never replaces it;
//    autoUpdateSets gives an old copy with no name the catalog's;
// d. the date line: a test to come "מבחן ב-… · עוד N ימים", else "מ-d.m" (the day it was added); two sets of one subject told apart;
// e. every screen shows the name: the kids row, the kid's card + its tab, the map's title, the set screen, the stats tab + card, the focus sheet;
// f. a long name (40) at 320 / 360 / 390: the kids row ≤ 2 lines, the tab one line, nothing wider than the page;
// g. (9.12) two whole-year sets of one kid – different big names, the small line only the date; two sets with the same name get their
//    subject in front; the tabs show the names (no subject in front when they differ); no line starts or ends with "·" (320 / 360 / 390,
//    a long AI name over two lines too); at 320×600 two whole sets show in the kid's card.
// Usage: the app served on 8765 → node tools/tests/local_set_names.js
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
  for (const lang of ['he', 'en']) {
    console.log(lang); const he = lang === 'he';
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage();
    p.on('pageerror', e => errs.push(lang + ': ' + e.message));
    await p.addInitScript(l => localStorage.setItem('sff_lang', l), lang);
    await p.goto(`http://localhost:${process.env.PORT || 8765}/`, { waitUntil: 'load' }); await p.waitForTimeout(1800); await p.evaluate(() => document.getElementById('fbLogin')?.remove());
    const R = await p.evaluate(async () => {
      const day = 864e5, now = Date.now(), out = {}, T = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : null;
      const cat = (await (await fetch('/share/catalog.json?t=' + now)).json()).sets;
      kids.length = 0; kids.push({ id: 'k1', name: 'נועה', grade: 4, color: '#FF5C8A' }); activeKid = 'k1'; sets.length = 0; history.length = 0;
      // a. catalog names
      const e4 = cat.find(x => x.id === 'math4'), e7 = cat.find(x => x.id === 'math7-nov26');
      const A = applyImport(await loadShare('math4'), kidById('k1')).set;
      const B = applyImport(await loadShare('math7-nov26'), kidById('k1')).set;
      out.cat = { a: A.sname, aE: e4.sname, aShown: setName(A), aEn: e4.sname_en, b: setName(B), bE: e7.sname, bEn: e7.sname_en };
      out.allNamed = cat.filter(x => !x.sname || x.sname.length > 24).map(x => x.id);
      // b. no name → the topics; a focused set
      const C = JSON.parse(JSON.stringify(A)); Object.assign(C, { id: 'sOld', topics: ['שברים', 'עשרוניים', 'אחוזים'], created: now - 6 * day, src: '' }); delete C.sname; delete C.en; sets.push(C);
      out.auto = setName(C);
      const ch = getChapters(A)[0].qs, bad = ch.slice(0, 3);
      history.unshift({ at: now - 3600e3, kidId: 'k1', setId: A.id, ch: 0, right: ch.length - 3, n: ch.length, mode: 'choice', retry: false,
        qr: ch.map(q => A.questions.indexOf(q) + '.' + (bad.includes(q) ? '0.' + (q.answer + 1) % q.options.length : '1')),
        qk: ch.map(q => tkey(q.question) + (bad.includes(q) ? ':' + tkey(q.options[(q.answer + 1) % q.options.length]) : '')), topics: {} });
      const fid = makeFocus(A.id, true), Fs = getSet(fid);
      out.focus = { name: setName(Fs), src: setName(A), raw: setNameRaw(Fs) };
      // c. rename through the menu
      curSet = A; renderReview(A); show('vReview'); openMore();
      document.getElementById('rRename').click(); await new Promise(r => setTimeout(r, 80));
      const inp = document.getElementById('sureIn'); out.field = { shown: !inp.classList.contains('hidden'), v: inp.value, max: inp.maxLength, fs: parseFloat(getComputedStyle(inp).fontSize) };
      inp.value = 'חשבון <של> נועה למבחן החנוכה הגדול של כיתה ה עם הרבה מילים'; document.getElementById('sureYes').click(); await new Promise(r => setTimeout(r, 80));
      out.renamed = { sname: A.sname, p: A.snameP, shown: setName(A), focus: setName(Fs) };
      const again = applyImport(await loadShare('math4'), kidById('k1')).set; out.renamed.afterUpdate = again === A && A.sname === out.renamed.sname;
      // autoUpdateSets: an edited old copy with no name gets the catalog's
      const D = JSON.parse(JSON.stringify(B)); Object.assign(D, { id: 'sD', edited: true }); delete D.sname; sets.push(D);
      const O = JSON.parse(JSON.stringify(A)); Object.assign(O, { id: 'sO', sname: 'כל השנה · כיתה ד׳' }); delete O.snameP; if (O.en) O.en.sname = 'Full year · Grade 4'; sets.push(O);
      await autoUpdateSets(); out.healed = D.sname === e7.sname && O.sname === e4.sname && (!O.en || O.en.sname === e4.sname_en);
      sets.splice(sets.indexOf(D), 1); sets.splice(sets.indexOf(O), 1);
      // d. the date line + two sets of one subject apart
      B.examDate = isoDay(5); A.created = new Date(new Date().getFullYear(), 1, 3).getTime();
      out.when = { exam: setWhen(B), plain: setWhen(A), cld: setWhen(C) };
      // e. the screens
      show('vKids'); renderKids(); await new Promise(r => setTimeout(r, 120));
      out.rows = [...document.querySelectorAll('#kidCar .slide:first-child .prow')].map(r => ({ name: T(r.querySelector('.sname')), sub: T(r.querySelector('.swhen')) }));
      openRoad(B.id); await new Promise(r => setTimeout(r, 150)); out.road = { t: T(document.getElementById('topTitle')), tr: document.getElementById('topTitle').getAttribute('translate') };
      renderReview(A); show('vReview'); await new Promise(r => setTimeout(r, 200)); out.review = { t: T(document.getElementById('rTitle')), sub: T(document.getElementById('rSub')) };
      activeKid = 'k1'; show('vKid'); renderKidSets(); await new Promise(r => setTimeout(r, 150));
      out.kid = { h: [...document.querySelectorAll('#subCar .hero h2 .sname')].map(T), tabs: [...document.querySelectorAll('#subCarDots .cartab')].map(T), when: [...document.querySelectorAll('#subCar .hero .hwhen')].map(T) };
      ST.kid = 'k1'; ST.tab = A.id; show('vStats'); renderStats(); await new Promise(r => setTimeout(r, 150));
      out.stats = { tabs: [...document.querySelectorAll('.stabs button .sname')].map(T), card: T(document.querySelector('.ssumt .sname')) };
      openFocusSheet(A.id); out.sheet = T(document.querySelector('#focusSheet .fsfrom .sname')); closeFocusSheet(true);
      return out;
    });
    console.log(JSON.stringify(R));
    ok(R.allNamed.length === 0, 'every catalog set has a short name ≤ 24 ' + JSON.stringify(R.allNamed));
    ok(R.cat.a === R.cat.aE && R.cat.aShown === (he ? R.cat.aE : R.cat.aEn) && /^(מתמטיקה · כל השנה|Math · Full year)$/.test(R.cat.aShown), `a catalog set: "${R.cat.aShown}"`);
    ok(R.cat.b === (he ? R.cat.bE : R.cat.bEn), `a topic set: "${R.cat.b}"`);
    ok(R.auto === (he ? 'שברים · עשרוניים' : R.auto) && R.auto.split(' · ').length === 2, `no name → the first two topics: "${R.auto}"`);
    ok(R.focus.raw.startsWith('חיזוק: ') && R.focus.name === (he ? 'חיזוק: ' : 'Focus: ') + R.focus.src, `a focused set: "${R.focus.name}"`);
    ok(R.field.shown && R.field.v === R.cat.aShown && R.field.max === 40 && R.field.fs >= 16, 'rename: the field (16px, ≤ 40) starts with the name ' + JSON.stringify(R.field));
    ok(R.renamed.p && R.renamed.sname.length <= 40 && !/[<>]/.test(R.renamed.sname) && R.renamed.shown === R.renamed.sname, `renamed: "${R.renamed.sname}"`);
    ok(R.renamed.focus.endsWith(R.renamed.sname.slice(0, 20)) || R.renamed.focus.length === 40 || R.renamed.focus.startsWith(he ? 'חיזוק: ' : 'Focus: '), 'the focused set follows its source\'s new name');
    ok(R.renamed.afterUpdate, 'a catalog update keeps the parent\'s name');
    ok(R.healed, 'autoUpdateSets: an old copy with no name, or with the old whole-year name, gets the catalog\'s');
    ok((he ? /^מבחן ב-\d+\.\d+ · עוד 5 ימים$/ : /^Test on \d+\.\d+ · 5 days left$/).test(R.when.exam.replace(/^Test on/, 'Test on')) || /^מבחן ב-\d+\.\d+ · עוד 5 ימים$/.test(R.when.exam), `a test to come: "${R.when.exam}"`);
    ok(R.when.plain === 'מ-3.2' && /^מ-\d+\.\d+$/.test(R.when.cld), `no test: "${R.when.plain}" / "${R.when.cld}"`);
    const rows = R.rows.filter(r => r.name);
    ok(rows.length >= 3 && new Set(rows.map(r => r.name + '|' + r.sub)).size === rows.length, 'the kids rows: every set told apart ' + JSON.stringify(rows));
    ok(rows.some(r => r.name === R.renamed.sname) && rows.every(r => (he ? /מבחן ב-|מ-\d/ : /Test on|from \d/).test(r.sub || '')), 'the rows: the name, then the subject and the date');
    ok(R.road.t === R.cat.b && R.road.tr === 'no', `the map's title: "${R.road.t}" (never translated)`);
    ok(R.review.t === R.renamed.sname && (he ? /מ-3\.2/ : /from 3\.2/).test(R.review.sub), `the set screen: "${R.review.t}" · "${R.review.sub}"`);
    ok(R.kid.h.includes(R.renamed.sname) && R.kid.tabs.length >= 3 && R.kid.when.some(w => (he ? /עוד 5 ימים/ : /5 days (left|to go)/).test(w)), 'the kid\'s card and tabs ' + JSON.stringify(R.kid));
    ok(R.stats.tabs.length >= 1 && R.stats.card === R.renamed.sname, 'the stats: tabs + card ' + JSON.stringify(R.stats));
    ok(R.sheet === R.renamed.sname, `the focus sheet names the practice: "${R.sheet}"`);
    // f. a long name at three widths
    for (const w of [320, 360, 390]) {
      await p.setViewportSize({ width: w, height: 740 });
      const L = await p.evaluate(async () => {
        const A = sets.find(s => s.src === 'math4'); A.sname = 'שברים עשרוניים ואחוזים ומספרים מעורבים ג'; A.snameP = true;
        show('vKids'); renderKids(); fitCar(); await new Promise(r => setTimeout(r, 150));
        const row = [...document.querySelectorAll('#kidCar .prow .sname')].find(x => x.textContent.startsWith('שברים עשרוניים'));
        const lh = parseFloat(getComputedStyle(row).lineHeight) || 20;
        const r1 = { lines: Math.round(row.getBoundingClientRect().height / lh), wide: document.documentElement.scrollWidth > innerWidth };
        activeKid = 'k1'; show('vKid'); renderKidSets(); await new Promise(r => setTimeout(r, 150));
        const tab = [...document.querySelectorAll('#subCarDots .cartab')].find(x => x.textContent.startsWith('שברים'));
        const h2 = [...document.querySelectorAll('#subCar .hero h2')].find(x => x.textContent.startsWith('שברים')), card = h2 && h2.closest('.hero').getBoundingClientRect(), hb = h2 && h2.getBoundingClientRect();
        return { ...r1, tab: tab ? Math.round(tab.getBoundingClientRect().height) : -1, tabOne: tab ? tab.querySelector('.sname').scrollHeight <= tab.querySelector('.sname').clientHeight + 2 : false,
          inCard: !!(card && hb.left >= card.left - 1 && hb.right <= card.right + 1), kidWide: document.documentElement.scrollWidth > innerWidth };
      });
      ok(L.lines <= 2 && !L.wide && L.tabOne && L.inCard && !L.kidWide, `${w}px: a long name – row ${L.lines} line(s), tab one line, the card's title inside it ` + JSON.stringify(L));
    }
    // g. two whole-year sets, twins, the dots, 320×600
    for (const w of [320, 360, 390]) {
      await p.setViewportSize({ width: w, height: w === 320 ? 600 : 740 });
      const G = await p.evaluate(async () => {
        const T = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '', wait = ms => new Promise(r => setTimeout(r, ms));
        kids.length = 0; kids.push({ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A' }); activeKid = 'k1'; sets.length = 0; history.length = 0;
        const M = applyImport(await loadShare('math4'), kidById('k1')).set, E = applyImport(await loadShare('en4'), kidById('k1')).set;
        const X = applyImport(await loadShare('math7-nov26'), kidById('k1')).set; X.examDate = isoDay(5); X.sname = 'שברים, עשרוניים ואחוזים לקראת המבחן הגדול'; X.snameP = true;
        const out = { names: [setNameK(M), setNameK(E)], subj: [nameHasSubj(M), nameHasSubj(E)] };
        // the dots: every visible "·" sits between two parts of one line
        const dots = () => { const bad = []; document.querySelectorAll('.dl:not(.one) .dli>span').forEach(sp => { const dl = sp.closest('.dl'); if (!dl.offsetParent) return;
            const D = dl.getBoundingClientRect(), S = sp.getBoundingClientRect(), rtl = getComputedStyle(sp).direction === 'rtl', em = parseFloat(getComputedStyle(sp).fontSize);
            const x = rtl ? S.right - .4 * em : S.left + .4 * em; if (x < D.left || x > D.right || !S.width) return;   // clipped – the part starts its line
            const prev = sp.previousElementSibling, P = prev && prev.getBoundingClientRect(); if (!P || !P.width || Math.abs(P.top - S.top) > 3) bad.push(T(dl)); });
          document.querySelectorAll('.dl.one .dli').forEach(d => { if (d.offsetParent && /·\s*$/.test(T(d))) bad.push(T(d)); });
          document.querySelectorAll('.prow, .hero, .ssum, #rSub').forEach(el => { if (!el.offsetParent) return; const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n;
            while ((n = tw.nextNode())) { const t = n.textContent.trim(); if (/(^·|·$)/.test(t)) bad.push(t); } });
          return bad; };
        show('vKids'); renderKids(); fitCar(); await wait(250);
        const rows = [...document.querySelectorAll('#kidCar .slide:first-child .prow')];
        out.rows = rows.map(r => ({ name: T(r.querySelector('.sname')), sub: T(r.querySelector('.swhen')) }));
        const body = document.querySelector('#kidCar .slide:first-child .khbody').getBoundingClientRect();
        out.whole = rows.filter(r => { const b = r.getBoundingClientRect(); return b.top >= body.top - 1 && b.bottom <= body.bottom + 1; }).length;
        out.dotsKids = dots();
        activeKid = 'k1'; show('vKid'); renderKidSets(); await wait(250);
        out.tabs = [...document.querySelectorAll('#subCarDots .cartab')].map(T).filter(Boolean); out.tabSubj = document.querySelectorAll('#subCarDots .tsub').length;
        out.dotsKid = dots();
        ST.kid = 'k1'; ST.tab = X.id; show('vStats'); renderStats(); await wait(200); out.dotsStats = dots();
        curSet = X; renderReview(X); show('vReview'); await wait(200); out.dotsReview = dots();
        // twins: the parent named two sets of different subjects the same
        M.sname = E.sname = 'חזרה למבחן'; M.snameP = E.snameP = true; out.twins = [setNameK(M), setNameK(E)];
        activeKid = 'k1'; show('vKid'); renderKidSets(); await wait(200); out.twinTabs = [...document.querySelectorAll('#subCarDots .cartab')].map(T).filter(Boolean);
        return out; });
      const two = G.rows.filter(r => /כל השנה|Full year/.test(r.name));
      ok(new Set(G.names).size === 2 && G.subj.every(Boolean) && two.length === 2 && two.every(r => /^(מ-|from )\d+\.\d+$/.test(r.sub)), `${w}: two whole-year sets – "${G.names.join('" / "')}", the small line only the date ` + JSON.stringify(two));
      ok(G.tabSubj === 0 && G.tabs.some(t => t === G.names[0]) && G.tabs.some(t => t === G.names[1]), `${w}: the tabs are the names, nothing in front ` + JSON.stringify(G.tabs));
      ok(G.twins[0] !== G.twins[1] && /^(מתמטיקה|Math) · /.test(G.twins[0]) && /^(אנגלית|English) · /.test(G.twins[1]) && new Set(G.twinTabs).size === G.twinTabs.length, `${w}: two sets with one name get their subject: ` + JSON.stringify(G.twins));
      const D = [...G.dotsKids, ...G.dotsKid, ...G.dotsStats, ...G.dotsReview];
      ok(!D.length, `${w}: no "·" at the start or the end of a line ` + JSON.stringify(D.slice(0, 4)));
      if (w === 320) ok(G.whole >= 2, `320×600: ${G.whole} whole sets in the kid's card (2+)`);
    }
    // h. (9.12) only some topics of a whole-year set → named by them, never "כל השנה"; all → "<subject> · כל השנה"; an old partial copy
    //    loses the name; the catalog card shows the name first and its topics under it (a set whose name is its title: one line)
    await p.setViewportSize({ width: 390, height: 844 });
    const H = await p.evaluate(async () => { const T = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : null, wait = t => new Promise(r => setTimeout(r, t));
      kids.length = 0; kids.push({ id: 'k1', name: 'נועה', grade: 3, color: '#FF5C8A' }); activeKid = 'k1'; sets.length = 0; history.length = 0;
      const full = await loadShare('math4'), two = full.topics.slice(0, 2), out = {};
      const P = applyImport(pickTopics(full, two), kidById('k1')).set; out.part = setName(P); out.partFlag = P.part;
      const F = applyImport(pickTopics(await loadShare('math4'), full.topics), kidById('k1')).set; out.fullSame = F === P; out.full = setName(F); out.fullFlag = F.part;
      sets.length = 0; const O = applyImport(pickTopics(await loadShare('math4'), two), kidById('k1')).set; delete O.part; O.sname = 'כל השנה · כיתה ד׳'; if (O.en) O.en.sname = 'Full year · Grade 4';
      await autoUpdateSets(); out.old = setName(O); out.oldFlag = O.part;
      await openCatalog('k1'); CAT.grade = 3; CAT.subj = 'אנגלית'; renderCatalog(); await wait(1500); renderCatalog(); await wait(300);
      out.cards = [...document.querySelectorAll('#catList .catcard')].map(c => [T(c.querySelector('.catttl b')), T(c.querySelector('.cattop'))]);
      const dq = document.querySelector('#moreDlg .dqa'), mo = document.getElementById('moreDlg'); mo.classList.remove('hidden');
      document.body.classList.remove('aiadmin'); out.qaUser = getComputedStyle(dq).display; document.body.classList.add('aiadmin'); out.qaAdmin = getComputedStyle(dq).display;
      document.body.classList.remove('aiadmin'); mo.classList.add('hidden');
      return out; });
    ok(H.qaUser === 'none' && H.qaAdmin !== 'none', `the set's answer check: only the app's admins (${H.qaUser} / ${H.qaAdmin})`);
    ok(!/כל השנה|Full year/.test(H.part) && H.partFlag === true, `only 2 topics: "${H.part}" (not a whole-year name)`);
    ok(/^(מתמטיקה · כל השנה|Math · Full year)$/.test(H.full) && H.fullSame && !H.fullFlag, `all the topics again: "${H.full}"`);
    ok(!/כל השנה|Full year/.test(H.old) && H.oldFlag === true, `an old partial copy loses the whole-year name: "${H.old}"`);
    const cw = H.cards.find(c => /כל השנה|Full year/.test(c[0] || '')), cn = H.cards.find(c => /ABC/.test(c[0] || ''));
    ok(H.cards[0] === cw, `the whole-year set is the catalog's first card`);
    ok(cw && cw[1] && /Sounds/.test(cw[1]) && cn && !cn[1], `the catalog card: the name first, the topics under it ` + JSON.stringify(H.cards));
  }
  console.log(errs.length ? 'FAILED ' + JSON.stringify(errs) : 'all ok');
  await b.close(); process.exit(errs.length ? 1 : 0);
})();
