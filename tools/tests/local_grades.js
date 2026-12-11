// Grades 1–8 only (MAX_GRADE = 7, gradeIx – the owner's decision 1.12), and a catalog set keeps its own content's grade:
// a. a kid saved in grade י"ב (11) is ח' (7) after loading; its form shows "כיתה ח'"; every grade picker (kfGrade, fGrade, adGrade,
//    the teacher's tsGrade, the catalog's tabs) has exactly 8 (א'–ח'); the catalog opens on ח' with a tab chosen and no "י"ב" anywhere;
// b. a first-grader gets sci8 from the catalog → set.grade 7 (not the kid's 0), not "young", the set's screen says "כיתה ח'";
// c. an old copy of sci8 saved with the kid's grade 0 gets 7 back from autoUpdateSets (the parent's phone), progress kept.
// Usage: the app served on 8765 → node tools/tests/local_grades.js
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const errs = [], pageErrs = [];
  const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) errs.push(m); };
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  p.on('pageerror', e => pageErrs.push(e.message));
  await p.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1');
    localStorage.setItem('sff_lang', 'he'); localStorage.setItem('sff_kids', JSON.stringify([{ id: 'k1', name: 'ברכה', grade: 11, color: '#FF5C8A' }, { id: 'k2', name: 'דן', grade: 0, color: '#2F6BFF' }]));
    localStorage.setItem('sff_sets', JSON.stringify([{ id: 'sOld', kidId: 'k1', name: 'ברכה', grade: 11, subject: 'מתמטיקה', topics: ['חיבור'], questions: [{ topic: 'חיבור', question: '2 + 2 = ?', options: ['4', '3', '5', '6'], answer: 0, explanation: '2+2=4' }], examDate: '', dailyGoal: 2, perRound: 10, qa: {}, created: Date.now() }])); } });
  await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(1800); await p.evaluate(() => document.getElementById('fbLogin')?.remove());
  const A = await p.evaluate(() => {
    const so = sets.find(x => x.id === 'sOld'); renderReview(so);
    const out = { sg: so.grade, ssub: $('rSub').textContent, saved: JSON.parse(localStorage.getItem('sff_kids'))[0].grade, g: kidById('k1').grade, max: MAX_GRADE, ix: [gradeIx(11), gradeIx(-3), gradeIx('5'), gradeIx('x'), gradeIx(undefined)].join(',') };
    editKid('k1'); out.form = $('kfGrade').options[$('kfGrade').selectedIndex].textContent; out.kf = $('kfGrade').options.length;
    out.fg = $('fGrade').options.length;
    return out; });
  ok(A.sg === 7 && /כיתה ח'/.test(A.ssub), `a set with no catalog source saved in grade 11 → ${A.sg}, its screen "${A.ssub}"`);
  ok(A.saved === 7, `the kid's fix is saved on the phone at once (${A.saved})`);
  ok(A.g === 7 && A.max === 7, `a kid saved in grade 11 is grade ${A.g} (ח') after loading`);
  ok(A.ix === '7,0,5,0,0', `gradeIx: 11→7, -3→0, "5"→5, bad→0 (${A.ix})`);
  ok(A.form === "כיתה ח'", `the kid's form shows "${A.form}"`);
  ok(A.kf === 8 && A.fg === 8, `kfGrade ${A.kf}, fGrade ${A.fg} options (8 = א'–ח')`);
  // the add-a-kid card (11.12, an iPhone: "אין אפשרויות"): a drawing held back behind a finger on the cards comes 750 ms later –
  // its grade list is full again and what was typed stays; while a field of the card is in use the cards are not redrawn under it
  const K = await p.evaluate(async () => {
    resetKidForm && resetKidForm(); go('kids'); await new Promise(r => setTimeout(r, 300));
    $('kfName').value = 'רון'; $('kfGrade').value = '4';
    CAR_BUSY.kidCar = Date.now(); KF.color = KID_COLORS.find(c => c !== KF.color); renderKids();
    await new Promise(r => setTimeout(r, 1000));
    const out = { n: $('kfGrade').options.length, name: $('kfName').value, g: $('kfGrade').value };
    const el = $('kfGrade'); el.focus(); KF.color = KID_COLORS.find(c => c !== KF.color); renderKids(); await new Promise(r => setTimeout(r, 900));
    out.kept = $('kfGrade') === el && el.options.length === 8; el.blur(); await new Promise(r => setTimeout(r, 900));
    out.after = $('kfGrade').options.length; out.g2 = $('kfGrade').value; out.redrawn = $('kfGrade') !== el; return out; });
  ok(K.n === 8 && K.name === 'רון' && K.g === '4', 'a held-back drawing of the cards: the grade list full, the name and grade kept ' + JSON.stringify(K));
  ok(K.kept && K.redrawn && K.after === 8 && K.g2 === '4', 'the grade list in use is not redrawn under the finger; after it, the cards are drawn, still full');
  // the add dialog (a grade-11 payload → ח') and the catalog
  const B = await p.evaluate(async () => {
    const out = {}; await openAddDialog('sci8'); out.ad = $('adGrade').options.length;
    out.adv = $('adGrade').value;
    try { closeMore && closeMore(); } catch (e) {} document.querySelectorAll('.dlg:not(.hidden), dialog[open]').forEach(d => { try { d.close ? d.close() : d.classList.add('hidden'); } catch (e) {} });
    await openCatalog('k1');
    await new Promise(r => setTimeout(r, 1200)); renderCatalog();
    const tabs = [...document.querySelectorAll('#catGrades .gbtn')]; out.tabs = tabs.length; out.on = (tabs.find(t => t.classList.contains('on')) || {}).textContent || '';
    out.yb = /י"ב|י״ב/.test(document.body.innerText); return out; });
  ok(B.ad === 8 && B.adv === '7', `adGrade: ${B.ad} options, sci8 opens on ${B.adv} (ח')`);
  ok(B.tabs === 8 && /ח/.test(B.on), `the catalog: ${B.tabs} grade tabs, "${B.on.trim()}" chosen`);
  ok(!B.yb, 'no "כיתה י"ב" on the screen');
  const src = await (await fetch('http://localhost:8765/')).text();
  ok(/id="tsGrade">\$\{GRADES\.slice\(0, MAX_GRADE \+ 1\)/.test(src), "tsGrade (a teacher's new group) lists GRADES.slice(0, MAX_GRADE + 1)");
  // b. a first-grader gets sci8
  const C = await p.evaluate(async () => {
    const k = kidById('k2'), r = applyImport(pickTopics(await loadShare('sci8'), null), k), s = r.set;
    const out = { g: s.grade, kid: k.grade, young: !!track(s.grade).young };
    renderReview(s); out.rsub = $('rSub').textContent;
    // the same set again: merged (no copy), still grade 7
    const again = applyImport(pickTopics(await loadShare('sci8'), null), k); out.same = again.set === s; out.n = sets.filter(x => x.kidId === 'k2' && x.src === s.src).length;
    // a payload from another family's link, with its own grade
    const q = JSON.parse(JSON.stringify(await loadShare('math4'))); q.src = ''; q.grade = 3; out.link = applyImport(q, k).set.grade;
    return out; });
  ok(C.g === 7 && C.kid === 0, `a first-grader gets sci8: set.grade ${C.g} (the kid stays ${C.kid})`);
  ok(!C.young, 'a grade-8 set is not "young" for a first-grader');
  ok(/כיתה ח'/.test(C.rsub), `the set's screen: "${C.rsub}"`);
  ok(C.same && C.n === 1, 'adding it again updates the same set (no copy)');
  ok(C.link === 3, `a set from a link keeps its content's grade (${C.link})`);
  // c. an old copy saved with the kid's grade
  const D = await p.evaluate(async () => {
    const s = sets.find(x => x.kidId === 'k2' && x.src); s.grade = 0; s.ver = 'old-ver'; s.order = ['x']; store.save();
    IS_OWNER = true; await autoUpdateSets(); await new Promise(r => setTimeout(r, 300));
    return { g: s.grade, saved: (JSON.parse(localStorage.getItem('sff_sets') || '[]').find(x => x.id === s.id) || {}).grade }; });
  ok(D.g === 7 && D.saved === 7, `autoUpdateSets: an old sci8 copy with grade 0 → ${D.g} (saved ${D.saved})`);
  ok(!pageErrs.length, `no page errors ${pageErrs.slice(0, 2).join(' | ')}`);
  await b.close(); if (errs.length) process.exitCode = 1;
})().catch(e => { console.error('FAIL', e); process.exit(1); });
