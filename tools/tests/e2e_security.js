// Security checks on local emulators (functions + firestore + auth, real rules):
//  1. a kid phone cannot inject HTML/script into the parent's app through its name/picture
//  2. one family cannot use up the AI budget (per-family cap, limited refunds)
//  3. one adult invitation = one adult, with exactly the role and kids it gives
//  4. a kid phone joins with its own kid's link and writes only that kid's progress
//  5. bug reports: no markup through the document id, typed/sized fields, one a minute per user; the admin list runs no script
//  6. catalog suggestions: typed fields; the admin list and the in-app catalog run no script from them
//  7. the server writes a family's error log only for that family's own parents
//  8. app admins need a verified address; the service worker never stores /share/ files
//  9. a tutor reads and writes only the kids of the invitation, never a link secret; helpers and admins as before
// 10. a new kid link: the old link and the phones that joined with it stop working
// 11. teachers' groups: made by the server only (random id, ≤ 10), kind/ownerUid fixed, one teacher never sees another's
// 12. a group: a phone joins only with a parent's consent and reads only its own student; requests/consents: the teacher, by the server
// 13. a family: only its owner renames it (≤ 40 characters) or deletes it (deleteFamily – with content, a recent sign-in); the last family is never deleted there
// 14. notification tokens: the family's full adults write their own, nobody reads them
// firebase emulators:exec --only functions,firestore,auth --project study-for-fun-7b03c "node tools/tests/e2e_security.js"
const { chromium } = require('playwright');
const FS = 'http://127.0.0.1:8080', AU = 'http://127.0.0.1:9099', PROJ = 'study-for-fun-7b03c';
const ROOT = `projects/${PROJ}/databases/(default)/documents`, DOCS = `${FS}/v1/${ROOT}`;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const enc = x => x === null || x === undefined ? { nullValue: null } : typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x }
  : typeof x === 'number' ? (Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x }) : Array.isArray(x) ? { arrayValue: { values: x.map(enc) } } : { mapValue: { fields: encF(x) } };
const encF = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v)]));
const admin = (path, obj) => fetch(`${DOCS}/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: encF(obj) }) });
// an adult = an email account whose address is verified (as an email sign-in link gives); no email = a kid device (anonymous)
const user = async (email, verified = true) => {
  let r = await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(email ? { email, password: 'pw123456', returnSecureToken: true } : { returnSecureToken: true }) }).then(r => r.json());
  if (email && verified) {
    await fetch(`${AU}/identitytoolkit.googleapis.com/v1/projects/${PROJ}/accounts:update`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({ localId: r.localId, emailVerified: true }) });
    r = await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'pw123456', returnSecureToken: true }) }).then(r => r.json());
  }
  return { uid: r.localId, H: { Authorization: 'Bearer ' + r.idToken, 'Content-Type': 'application/json' } };
};
const write = (u, path, obj, q = '') => fetch(`${DOCS}/${path}${q}`, { method: 'PATCH', headers: u.H, body: JSON.stringify({ fields: encF(obj) }) }).then(r => r.status);
const commit = (u, writes) => fetch(`${DOCS}:commit`, { method: 'POST', headers: u.H, body: JSON.stringify({ writes }) }).then(r => r.status);
const upd = (path, obj, mask) => ({ update: { name: `${ROOT}/${path}`, fields: encF(obj) }, ...(mask ? { updateMask: { fieldPaths: mask } } : {}) });
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights'] });
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { window.SFF_TEACH_LINKS = true; window.SFF_REST_EMU = { fs: 'http://127.0.0.1:8080', auth: 'http://127.0.0.1:9099' };
    window.SFF_TEST_GOOGLE = { sub: 'secparent', email: 'secparent@t.local', email_verified: true, name: 'Parent' }; localStorage.setItem('sff_lang', 'he'); });
  await p.goto('http://localhost:8765/', { waitUntil: 'load' }); await p.waitForTimeout(2500); if (await p.$('#fbGo')) await p.click('#fbGo');
  await p.waitForFunction(() => window.SFF_ROLE && window.__sffAI, null, { timeout: 20000 }); await p.waitForTimeout(1000);
  await p.evaluate(() => { kids.push({ id: 'k1', name: 'Noa', grade: 3, color: '#FF5C8A' }, { id: 'k2', name: 'Ben', grade: 5, color: '#2F6BFF' }); saveKids(); });
  await p.waitForTimeout(2500);
  const fam = await p.evaluate(() => window.__sffFamily.famId);
  // a phone is connected by the server only (pairApprove – the whole flow: e2e_pair.js); here: what the server writes, and the rules
  const DEV = kid => ({ kid, at: Date.now(), ua: 'Test phone', by: fam, v: 2 });

  console.log('4. a kid phone: connected by the server only, to one kid');
  ok(await p.evaluate(() => !window.__sffFamily.kidLink && !window.SFF_APP_URL) && !((await (await fetch(`${DOCS}/families/${fam}`, { headers: { Authorization: 'Bearer owner' } })).json()).fields || {}).kidTokens, 'no kid link and no token anywhere: not in the app, not in the family document');
  const fake = await user(null);
  ok(await write(fake, `families/${fam}/devices/${fake.uid}`, DEV('k1'), '?currentDocument.exists=false') === 403 && await write(fake, `families/${fam}/devices/${fake.uid}`, { kid: 'k1', at: Date.now() }, '?currentDocument.exists=false') === 403
    && await write(fake, `families/${fam}/devices/${fake.uid}`, { token: 'guess', kid: 'k1', at: Date.now() }, '?currentDocument.exists=false') === 403, 'a phone cannot connect itself (whatever it writes in its device document)');
  ok(await write(fake, `families/${fam}/progress/k1`, { history: [], profile: { nick: 'x' } }) === 403 && await fetch(`${DOCS}/families/${fam}/fam/kids`, { headers: fake.H }).then(r => r.status) === 403, '…and reads / writes nothing of the family');
  const old = await user(null); await admin(`families/${fam}/devices/${old.uid}`, { kid: 'k1', at: Date.now() - 864e5 });           // a phone that joined with a link, before the switch
  ok(await write(old, `families/${fam}/progress/k1`, { history: [], profile: { nick: 'Noa' } }) === 403 && await fetch(`${DOCS}/families/${fam}/progress/k1`, { headers: old.H }).then(r => r.status) === 403
    && await fetch(`${DOCS}/families/${fam}/fam/kids`, { headers: old.H }).then(r => r.status) === 403, 'a phone connected the old way (no v: 2) reads and writes nothing');
  ok(await write(old, `families/${fam}/devices/${old.uid}`, { kid: 'k1', at: Date.now(), v: 2 }) === 403, '…and cannot upgrade itself');
  const d = await user(null); await admin(`families/${fam}/devices/${d.uid}`, DEV('k1'));
  ok(await fetch(`${DOCS}/families/${fam}/progress/k1`, { headers: d.H }).then(r => r.status) !== 403, "Noa's phone, connected by the server, reads");
  ok(await write(d, `families/${fam}/progress/k2`, { history: [], profile: { nick: 'x' } }) === 403, "Noa's phone cannot overwrite Ben's progress");
  ok(await write(d, `families/${fam}/progress/k1`, { history: [{ at: 1, setId: 's', n: 1, right: 1 }], profile: { nick: 'Noa' } }) === 200, "Noa's phone saves Noa's progress");
  ok(await write(d, `families/${fam}/progress/k1`, { history: [], profile: { nick: 'Noa' }, mem: { r: 0, s: { s: { abc: '2.20000' } } } }) === 200, "…with its per-question memory (mem)");
  ok(await write(d, `families/${fam}/progress/k1`, { history: [], profile: { nick: 'Noa' }, other: 1 }) === 403, "…but no other field");
  ok(await write(d, `families/${fam}/devices/${d.uid}`, DEV('k2')) === 403 && await fetch(`${DOCS}/families/${fam}/devices/${d.uid}`, { method: 'DELETE', headers: d.H }).then(r => r.status) === 403, 'the phone cannot move itself to Ben, nor delete its device document');
  await admin(`families/${fam}/devices/${d.uid}`, DEV('k2'));
  ok(await write(d, `families/${fam}/progress/k1`, { history: [], profile: { nick: 'Noa' } }) === 403 && await write(d, `families/${fam}/progress/k2`, { history: [], profile: { nick: 'Ben' } }) === 200, 'moved to Ben by the server: it no longer writes Noa');
  ok(await fetch(`${DOCS}/pairCodes/x`, { headers: d.H }).then(r => r.status) === 403 && await fetch(`${DOCS}/pairWait/${fake.uid}`, { headers: d.H }).then(r => r.status) === 403 && await write(d, `pairWait/${d.uid}`, { ok: true, fam, kid: 'k1' }) === 403
    && await fetch(`${DOCS}/pairLimits/p_${d.uid}`, { headers: d.H }).then(r => r.status) === 403, 'the pairing documents: no codes, no one else\'s wait document, nothing written by a phone');

  console.log('1. a kid phone cannot inject script through its name or picture');
  const k = await user(null);
  await admin(`families/${fam}/devices/${k.uid}`, DEV('k1'));
  const evil = '<img src=x onerror="window.__PWNED=1">';
  const w = await write(k, `families/${fam}/progress/k1`, { history: [{ at: 2, setId: 's', kid: evil, subject: evil, n: 1, right: evil, mode: evil, qr: [evil], topics: { [evil]: { r: evil, n: 1 } } }],
    profile: { nick: evil, avatar: { type: 'emoji', value: evil } } });
  ok(w === 200, 'malicious profile and game written (as an attacker with a connected phone could)');
  await write(k, `families/${fam}/progress/k1`, { history: [], profile: { nick: 'Noa', avatar: { type: 'mascot', value: '"/><img src=x onerror="window.__PWNED=2">' } } });
  await p.waitForTimeout(3000); await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(6000);
  await p.evaluate(() => { try { openKidLink('k1'); go('stats'); } catch (e) {} }); await p.waitForTimeout(1500);
  ok(await p.evaluate(() => window.__PWNED) === undefined, 'no script ran in the parent\'s app');
  const kid1 = await p.evaluate(() => kidById('k1'));
  ok(!/[<>]/.test(JSON.stringify(kid1)), 'the kid keeps a clean name/picture: ' + JSON.stringify({ nick: kid1.nick, avatar: kid1.avatar }));
  ok(await p.evaluate(() => avatarHtml({ avatar: { type: 'emoji', value: '<b>x</b>' } }).includes('&lt;b&gt;')) && await p.evaluate(() => !mascot('happy', '"><b>').includes('"><b>')), 'avatar and colours are escaped when drawn');

  { const nv = await user('unverified@t.local', false);
    ok(await write(nv, `users/${nv.uid}`, { x: 1 }) === 403, 'an email account that never verified its address is not a parent'); }
  console.log('3. one invitation = one adult');
  await admin(`families/${fam}/invites/INV1`, { role: 'tutor', name: 'Tutor', kids: ['k1'], by: fam, exp: Date.now() + 864e5, used: false });
  const a1 = await user('tutor1@t.local'), a2 = await user('tutor2@t.local'), a3 = await user('tutor3@t.local');
  ok(await write(a1, `families/${fam}/members/${a1.uid}`, { role: 'tutor', name: 'T1', kids: ['k1'], invite: 'INV1', at: Date.now() }) === 403, 'joining without using up the invitation is refused');
  ok(await commit(a1, [upd(`families/${fam}/members/${a1.uid}`, { role: 'tutor', name: 'T1', kids: [], invite: 'INV1', at: Date.now() }),
    upd(`families/${fam}/invites/INV1`, { used: true, usedBy: a1.uid }, ['used', 'usedBy'])]) === 403, 'a tutor cannot widen the kids the invitation gives');
  ok(await commit(a1, [upd(`families/${fam}/invites/INV1`, { used: true, usedBy: a1.uid }, ['used', 'usedBy'])]) === 403, 'an invitation cannot be burned without joining');
  ok(await commit(a1, [upd(`families/${fam}/members/${a1.uid}`, { role: 'tutor', name: 'T1', kids: ['k1'], invite: 'INV1', at: Date.now() }),
    upd(`families/${fam}/invites/INV1`, { used: true, usedBy: a1.uid }, ['used', 'usedBy'])]) === 200, 'the invited adult joins (join + invitation used, together)');
  ok(await commit(a2, [upd(`families/${fam}/members/${a2.uid}`, { role: 'tutor', name: 'T2', kids: ['k1'], invite: 'INV1', at: Date.now() }),
    upd(`families/${fam}/invites/INV1`, { used: true, usedBy: a2.uid }, ['used', 'usedBy'])]) === 403, 'a second adult with the same invitation is refused');
  ok(await write(a3, `families/${fam}/members/${a3.uid}`, { role: 'tutor', name: 'T3', kids: ['k1'], invite: 'INV1', at: Date.now() }) === 403, '…also without the batch');

  console.log('9. a tutor: only the kids of the invitation, never the family document or the phones');
  // a1 = the tutor of Noa (k1). The parent's data: a set for each kid, a tutor view for a1's invitation and one for another
  await admin(`families/${fam}/sets/sN`, { set: { id: 'sN', kidId: 'k1', name: 'Noa', subject: 'math', questions: [] } });
  await admin(`families/${fam}/sets/sB`, { set: { id: 'sB', kidId: 'k2', name: 'Ben', subject: 'math', questions: [] } });
  await admin(`families/${fam}/tutorView/INV1`, { famName: 'F', kids: [{ id: 'k1', name: 'Noa', grade: 3, color: '#FF5C8A' }] });
  await admin(`families/${fam}/tutorView/OTHER`, { famName: 'F', kids: [{ id: 'k2', name: 'Ben', grade: 5, color: '#2F6BFF' }] });
  const rd = (u, path) => fetch(`${DOCS}/${path}`, { headers: u.H }).then(r => r.status);
  const del = (u, path) => fetch(`${DOCS}/${path}`, { method: 'DELETE', headers: u.H }).then(r => r.status);
  const query = (u, col, field, value) => fetch(`${DOCS}/families/${fam}:runQuery`, { method: 'POST', headers: u.H, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: col }],
    ...(field ? { where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: { stringValue: value } } } } : {}) } }) }).then(async r => r.ok ? ((await r.json())[0] || {}).document ? 'docs' : 'none' : r.status);
  const T = a1;
  ok(await rd(T, `families/${fam}`) === 403, 'cannot read the family document');
  ok(await rd(T, `families/${fam}/fam/kids`) === 403, 'cannot read the kids list (fam/kids)');
  ok(await rd(T, `families/${fam}/devices`) === 403 && await rd(T, `families/${fam}/devices/${d.uid}`) === 403, 'cannot read the kids\' phones (devices)');
  ok(await rd(T, `families/${fam}/invites`) === 403, 'cannot list invitations');
  ok(await rd(T, `families/${fam}/members`) === 403, 'cannot list the other adults');
  ok(await rd(T, `families/${fam}/members/${T.uid}`) === 200, '…reads its own membership');
  ok(await rd(T, `families/${fam}/builds`) === 403, 'cannot read the builds');
  ok(await rd(T, `families/${fam}/usage/${await p.evaluate(() => monthKeyIL())}`) !== 403, 'reads the monthly quota (to build)');
  ok(await rd(T, `families/${fam}/progress/k2`) === 403, "cannot read Ben's progress");
  ok(await rd(T, `families/${fam}/progress/k1`) === 200, "reads Noa's progress");
  ok(await write(T, `families/${fam}/progress/k1`, { history: [{ at: 5, setId: 'sN', n: 1, right: 1 }], profile: { nick: 'Noa' } }) === 200, "writes Noa's progress");
  ok(await write(T, `families/${fam}/progress/k2`, { history: [], profile: { nick: 'x' } }) === 403, "cannot write Ben's progress");
  ok(await rd(T, `families/${fam}/sets/sB`) === 403, "cannot read Ben's practice set");
  ok(await rd(T, `families/${fam}/sets/sN`) === 200, "reads Noa's practice set");
  ok(await query(T, 'sets', 'set.kidId', 'k1') === 'docs', "asks for Noa's practice sets – allowed");
  ok(await query(T, 'sets') === 403 && await query(T, 'sets', 'set.kidId', 'k2') === 403, 'asking for all the sets or for Ben\'s: refused');
  ok(await write(T, `families/${fam}/sets/sT`, { set: { id: 'sT', kidId: 'k2', name: 'Ben', questions: [] } }) === 403, 'cannot make a practice set for Ben');
  ok(await write(T, `families/${fam}/sets/sT`, { set: { id: 'sT', kidId: 'k1', name: 'Noa', questions: [] } }) === 200, 'makes a practice set for Noa');
  ok(await write(T, `families/${fam}/sets/sN`, { set: { id: 'sN', kidId: 'k2', name: 'Ben', questions: [] } }) === 403, "cannot move Noa's practice set to Ben");
  ok(await write(T, `families/${fam}/sets/sB`, { set: { id: 'sB', kidId: 'k1', name: 'Noa', questions: [] } }) === 403, "cannot take Ben's practice set for Noa");
  ok(await del(T, `families/${fam}/sets/sN`) === 403, 'cannot delete a practice set (the parent / an admin only)');
  ok(await rd(T, `families/${fam}/tutorView/INV1`) === 200, 'reads its own tutor view');
  ok(await rd(T, `families/${fam}/tutorView/OTHER`) === 403, "cannot read another tutor's view");
  ok(await write(T, `families/${fam}/tutorView/INV1`, { famName: 'F', kids: [{ id: 'k2', name: 'Ben' }] }) === 403, 'cannot widen its own view');
  ok(await write(T, `families/${fam}/devices/${T.uid}`, DEV('k1')) === 403, 'cannot join as a kid device');
  ok(await write(T, `families/${fam}/devices/${d.uid}`, DEV('k1')) === 403 && await del(T, `families/${fam}/devices/${d.uid}`) === 403, 'cannot connect, move or disconnect a kid\'s phone');
  { const st = await user('stranger@t.local');
    ok(await rd(st, `families/${fam}/invites`) === 403, 'a stranger who knows the family id (it is in every kid link) cannot list invitations'); }
  // helpers and admins: as before
  await admin(`families/${fam}/invites/INVH`, { role: 'helper', name: 'H', kids: [], by: fam, exp: Date.now() + 864e5, used: false });
  const h = await user('helper9@t.local');
  ok(await commit(h, [upd(`families/${fam}/members/${h.uid}`, { role: 'helper', name: 'H', kids: [], invite: 'INVH', at: Date.now() }),
    upd(`families/${fam}/invites/INVH`, { used: true, usedBy: h.uid }, ['used', 'usedBy'])]) === 200, 'a helper joins');
  { const hs = [await rd(h, `families/${fam}`), await rd(h, `families/${fam}/fam/kids`), await rd(h, `families/${fam}/progress/k2`), await rd(h, `families/${fam}/sets/sB`), await rd(h, `families/${fam}/devices`)];
    ok(!hs.includes(403), 'a helper: reads the whole family, as before ' + hs.join(',')); }   // (404 = allowed, not there)
  ok(await rd(h, `families/${fam}/invites`) === 403, '…but not the invitations list (parent and admins only)');
  await admin(`families/${fam}/invites/INVA`, { role: 'admin', name: 'A', kids: [], by: fam, exp: Date.now() + 864e5, used: false });
  const ad = await user('admin9@t.local');
  await commit(ad, [upd(`families/${fam}/members/${ad.uid}`, { role: 'admin', name: 'A', kids: [], invite: 'INVA', at: Date.now() }), upd(`families/${fam}/invites/INVA`, { used: true, usedBy: ad.uid }, ['used', 'usedBy'])]);
  ok(await rd(ad, `families/${fam}`) === 200 && await rd(ad, `families/${fam}/invites`) === 200 && await rd(ad, `families/${fam}/tutorView/INV1`) === 200, 'an admin: everything, as before');

  console.log('10. a disconnected phone loses its access at once');
  const kn = await user(null); await admin(`families/${fam}/devices/${kn.uid}`, DEV('k1'));
  ok(await rd(kn, `families/${fam}/progress/k1`) === 200 && await rd(kn, `families/${fam}/sets/sN`) === 200, 'a connected phone reads its kid');
  ok(await del(h, `families/${fam}/devices/${kn.uid}`) === 403, 'a helper cannot disconnect a phone');
  ok(await del(ad, `families/${fam}/devices/${kn.uid}`) === 200, 'a manager disconnects it');
  ok(await rd(kn, `families/${fam}/progress/k1`) === 403 && await rd(kn, `families/${fam}/sets/sN`) === 403 && await write(kn, `families/${fam}/progress/k1`, { history: [], profile: { nick: 'Noa' } }) === 403, 'the phone lost its access');
  ok(await write(kn, `families/${fam}/devices/${kn.uid}`, DEV('k1')) === 403, '…and cannot connect itself back');

  console.log('11. teachers\' groups');
  {
    const FN = 'http://127.0.0.1:5001/study-for-fun-7b03c/europe-west1';
    const call = (u, name, data) => fetch(`${FN}/${name}`, { method: 'POST', headers: u ? u.H : { 'Content-Type': 'application/json' }, body: JSON.stringify({ data }) })
      .then(async r => { const j = await r.json().catch(() => ({})); return r.ok ? j.result : 'ERR:' + ((j.error && (j.error.details && j.error.details.reason || j.error.message)) || r.status); });
    const rd2 = (u, path) => fetch(`${DOCS}/${path}`, { headers: u.H }).then(r => r.status);
    const tA = await user('teacherA@t.local'), tB = await user('teacherB@t.local'), par = await user('parentX@t.local'), anon = await user(null);
    const ca = await call(tA, 'createClass', { teach: 'class', name: "ד'2", grade: 3, subject: 'math' });
    const cb = await call(tB, 'createClass', { teach: 'private', name: 'mine', grade: 5, subject: '' });
    ok(ca && /^[A-Za-z0-9]{20}$/.test(ca.classId) && cb && cb.classId, 'the server makes a group (a random 20-character id)');
    const A = ca.classId, B = cb.classId;
    ok(String(await call(anon, 'createClass', { teach: 'class', name: 'x', grade: 1 })).startsWith('ERR'), 'a kid device (anonymous) cannot make a group');
    ok(String(await call(tA, 'createClass', { teach: 'boss', name: 'x', grade: 1 })).startsWith('ERR'), 'bad input is refused');
    // the rules
    ok(await write(par, `families/${tA.uid}`, { kind: 'class', ownerUid: par.uid, name: 'x' }, '?currentDocument.exists=false') === 403, "a group on someone else's uid: refused");
    ok(await write(par, `families/abcdefghij0123456789`, { kind: 'class', ownerUid: par.uid, name: 'x' }, '?currentDocument.exists=false') === 403, 'a group made by an app (not the server): refused');
    ok(await write(par, `families/${par.uid}`, { kind: 'class', ownerUid: par.uid, name: 'x' }, '?currentDocument.exists=false') === 403, 'a family with kind/ownerUid at its start: refused');
    ok(await write(par, `families/${par.uid}`, { name: 'Parent X', inviteToken: 'abc' }, '?currentDocument.exists=false') === 200, '…a normal family: fine');
    ok(await write(par, `families/${par.uid}`, { ownerUid: tA.uid }, '?updateMask.fieldPaths=ownerUid') === 403, 'adding ownerUid to a family: refused');
    ok(await write(par, `families/${par.uid}`, { kind: 'class' }, '?updateMask.fieldPaths=kind') === 403, 'adding kind to a family: refused');
    ok(await write(tA, `families/${A}`, { ownerUid: tB.uid }, '?updateMask.fieldPaths=ownerUid') === 403, "changing a group's ownerUid: refused");
    ok(await write(tA, `families/${A}`, { kind: 'family' }, '?updateMask.fieldPaths=kind') === 403, "changing a group's kind: refused");
    ok(await write(tA, `families/${A}`, { name: 'ד\'2 – חשבון' }, '?updateMask.fieldPaths=name') === 200, 'the teacher renames the group');
    ok(await rd2(tA, `families/${A}`) === 200 && await write(tA, `families/${A}/sets/s1`, { set: { id: 's1', kidId: 'k1', questions: [] } }) === 200, 'the teacher reads the group and writes its practice sets (the students list: the server only)');
    ok(await rd2(tA, `families/${B}`) === 403 && await rd2(tA, `families/${B}/fam/kids`) === 403 && await write(tA, `families/${B}/fam/kids`, { list: [] }) === 403, "teacher A cannot read or write teacher B's group");
    ok(await rd2(par, `families/${A}`) === 403 && await rd2(par, `families/${A}/fam/kids`) === 403, 'a parent cannot read a group');
    ok(await write(tA, `families/${A}/invites/I1`, { role: 'admin', name: '', kids: [], by: tA.uid, exp: Date.now() + 864e5, used: false }) === 403, 'no other adults in a group (no invitations)');
    ok(await write(anon, `families/${A}/devices/${anon.uid}`, { kid: 'k1', at: Date.now(), v: 2 }) === 403, 'no kid devices in a group written by a phone');
    ok(await rd2(tA, `teachers/${tA.uid}`) === 200 && await rd2(tB, `teachers/${tA.uid}`) === 403 && await write(tA, `teachers/${tA.uid}`, { classes: [] }) === 403, "the server's group count: read by its teacher, written by no one");
    let last; for (let i = 0; i < 10; i++) last = await call(tA, 'createClass', { teach: 'class', name: 'g' + i, grade: 1 });
    ok(String(last) === 'ERR:class_limit', 'at most 10 groups a teacher: ' + JSON.stringify(last));

  console.log('12. a group: parents\' consent and students\' phones');
  {
    const FN = 'http://127.0.0.1:5001/study-for-fun-7b03c/europe-west1';
    const call = (u, name, data) => fetch(`${FN}/${name}`, { method: 'POST', headers: u.H, body: JSON.stringify({ data }) })
      .then(async r => { const j = await r.json().catch(() => ({})); return r.ok ? 'ok' : ((j.error && j.error.details && j.error.details.reason) || (j.error && j.error.status) || r.status); });
    const rd3 = (u, path) => fetch(`${DOCS}/${path}`, { headers: u.H }).then(r => r.status);
    const ok3 = st => st !== 403;
    const tc = await user('teacher12@t.local'), C = 'GrpTestAbcdefghij123';
    await admin(`families/${C}`, { kind: 'class', ownerUid: tc.uid, name: 'G', grade: 3, createdAt: Date.now() });
    await admin(`families/${C}/fam/info`, { kind: 'class', name: 'G', teacher: 'T' });
    await admin(`families/${C}/fam/kids`, { list: [{ id: 'kA', name: 'A' }, { id: 'kB', name: 'B' }, { id: 'kP', name: 'P' }] });
    await admin(`families/${C}/consents/kA`, { status: 'digital', letterV: '0.9' });
    await admin(`families/${C}/consents/kB`, { status: 'digital', letterV: '0.9' });
    await admin(`families/${C}/consents/kP`, { status: 'pending' });
    await admin(`families/${C}/kidpub/kA`, { list: [{ id: 'kA', name: 'A' }] }); await admin(`families/${C}/kidpub/kB`, { list: [{ id: 'kB', name: 'B' }] });
    await admin(`families/${C}/progress/kB`, { history: [], profile: { nick: 'B' } });
    await admin(`families/${C}/sets/sA`, { set: { id: 'sA', kidId: 'kA', questions: [] } }); await admin(`families/${C}/sets/sB`, { set: { id: 'sB', kidId: 'kB', questions: [] } });
    await admin(`families/${C}/joinReqs/R1abcdefghij12345678`, { parentName: 'X', kidName: 'Y', status: 'pending', keyHash: 'h' });
    const dP = await user(null), dA = await user(null), dX = await user(null);
    ok(await write(dP, `families/${C}/devices/${dP.uid}`, DEV('kP'), '?currentDocument.exists=false') === 403 && await write(dA, `families/${C}/devices/${dA.uid}`, DEV('kA'), '?currentDocument.exists=false') === 403, 'a phone cannot join a group by itself – with or without a consent');
    ok(String(await call(dA, 'pairApprove', { classId: C, reqId: 'R1abcdefghij12345678', statusKey: 'wrong', code: 'ABCDEFGH' })) === 'not_found' && String(await call(tc, 'pairApprove', { famId: C, kid: 'kA', code: 'ABCDEFGH' })) === 'not_allowed',
      'only the approved parent (the request\'s key) connects a student\'s phone – not a wrong key, not the teacher as a family');
    await admin(`families/${C}/devices/${dA.uid}`, DEV('kA'));                         // what pairApprove writes for a student with a consent
    ok(await rd3(dA, `families/${C}/fam/kids`) === 403, "a student's phone cannot read the students list (fam/kids)");
    ok(ok3(await rd3(dA, `families/${C}/fam/info`)) && ok3(await rd3(dA, `families/${C}/kidpub/kA`)) && await rd3(dA, `families/${C}/kidpub/kB`) === 403, '…reads the group name and its own student only');
    ok(await rd3(dA, `families/${C}/progress/kB`) === 403 && ok3(await rd3(dA, `families/${C}/progress/kA`)), "…its own progress, not a classmate's");
    ok(await rd3(dA, `families/${C}/sets/sB`) === 403 && ok3(await rd3(dA, `families/${C}/sets/sA`)), "…its own practice sets, not a classmate's");
    ok(await rd3(dA, `families/${C}/joinReqs`) === 403 && await rd3(dA, `families/${C}/consents/kA`) === 403 && await rd3(dA, `families/${C}/joinLink/main`) === 403, '…no requests, consents or the group link');
    await admin(`families/${C}/notes/kA`, { text: 'private', at: 1 });
    ok(await rd3(dA, `families/${C}/notes/kA`) === 403 && await write(dA, `families/${C}/notes/kA`, { text: 'x', at: 2 }) === 403, "…nor the teacher's private notes (not even on itself)");
    ok(await rd3(par, `families/${C}/notes/kA`) === 403 && await rd3(tB, `families/${C}/notes/kA`) === 403 && await rd3(anon, `families/${C}/notes/kA`) === 403, "a parent, another teacher or an anonymous phone cannot read a group's notes");
    ok(ok3(await rd3(tc, `families/${C}/notes/kA`)) && await write(tc, `families/${C}/notes/kB`, { text: 'n', at: 3 }) === 200 && await write(tc, `families/${C}/notes/kB`, { text: 'n', at: 3, extra: 1 }) === 403, "the group's teacher reads and writes notes (only text + time)");
    // the fixed lessons and "the parents' update was sent" (sched/{kid}) – the group's teacher only, as the notes
    const SC = { slots: [{ d: 2, t: '17:00' }], from: 1, last: 0, upd: 0 };
    await admin(`families/${C}/sched/kA`, SC);
    ok(await rd3(dA, `families/${C}/sched/kA`) === 403 && await write(dA, `families/${C}/sched/kA`, SC) === 403, "a student's phone cannot read or write the lessons (not even its own)");
    ok(await rd3(par, `families/${C}/sched/kA`) === 403 && await rd3(tB, `families/${C}/sched/kA`) === 403 && await rd3(anon, `families/${C}/sched/kA`) === 403 && await write(tB, `families/${C}/sched/kA`, SC) === 403, "a parent, another teacher or an anonymous phone: no lessons");
    ok(ok3(await rd3(tc, `families/${C}/sched/kA`)) && await write(tc, `families/${C}/sched/kB`, { ...SC, upd: 5 }) === 200, "the group's teacher reads and writes the lessons (and when the update was sent)");
    ok(await write(tc, `families/${C}/sched/kB`, { ...SC, note: 'x' }) === 403 && await write(tc, `families/${C}/sched/kB`, { ...SC, slots: Array(8).fill({ d: 1, t: '10:00' }) }) === 403 && await write(tc, `families/${C}/sched/kB`, { ...SC, upd: 'x' }) === 403,
      "…only slots (≤ 7) + from + last + upd, as numbers");
    ok(await write(dA, `families/${C}/progress/kB`, { history: [], profile: {} }) === 403 && await write(dA, `families/${C}/progress/kA`, { history: [], profile: {} }) === 200, "…writes its own progress only");
    ok(await rd3(dX, `families/${C}/joinReqs/R1abcdefghij12345678`) === 403 && await rd3(dX, `families/${C}/joinReqs`) === 403, 'an anonymous phone (a parent) cannot read requests');
    ok(String(await call(dX, 'joinStatus', { classId: C, reqId: 'R1abcdefghij12345678', statusKey: 'wrong' })) === 'not_found', 'a wrong status key shows nothing');
    ok(await write(tc, `families/${C}/consents/kP`, { status: 'digital' }) === 403 && await write(tc, `families/${C}/joinReqs/R1abcdefghij12345678`, { status: 'approved' }) === 403, 'the teacher cannot write consents or requests directly (only through the server)');
    ok(await write(tc, `families/${C}/fam/kids`, { list: [] }) === 403, "…nor the group's students list");
    ok(ok3(await rd3(tc, `families/${C}/consents/kA`)) && ok3(await rd3(tc, `families/${C}/joinReqs`)), 'the teacher reads the consents and the requests');
    ok(await rd3(par, `families/${C}/consents/kA`) === 403, 'a parent of a family cannot read a group');
    ok(String(await call(tB, 'startBuild', { famId: C, subject: 'x' })) === 'PERMISSION_DENIED' && String(await call(tB, 'ask', { famId: C, step: 'match', data: {} })) === 'PERMISSION_DENIED'
      && String(await call(tB, 'submitBuild', { famId: C, input: {} })) === 'PERMISSION_DENIED', "a teacher cannot build or call the AI in another teacher's group");
    ok(await write(tc, `teachers/${tc.uid}/usage/2026-01`, { builds: 0 }) === 403 && await write(tc, `teachers/${tc.uid}`, { builds: 0 }) === 403, "a teacher cannot write their own AI quota (the server only)");
    ok(await rd3(tB, `teachers/${tc.uid}/usage/2026-01`) === 403, "…nor read another teacher's");
    ok(await write(dA, `families/${C}/sets/sA`, { set: { id: 'sA', kidId: 'kA', questions: [] } }) === 403 && await write(dA, `families/${C}/sets/zz`, { set: { id: 'zz', to: 'all' } }) === 403, "a student's phone writes no practice set or assignment");
    ok(await write(tc, `families/${C}/sets/zz`, { set: { id: 'zz', to: ['kA'], toMap: { kB: true } } }) === 403, "an assignment's toMap must name only its students (no reaching a kid it wasn't given to)");
    ok(String(await call(tc, 'approveJoin', { classId: B, reqId: 'R1abcdefghij12345678' })) !== 'ok' && String(await call(tB, 'revokeConsent', { classId: C, kidId: 'kA' })) !== 'ok', "a teacher cannot approve or remove in another teacher's group");
  }
  }
  console.log('2. AI budget: limited refunds, a cap per family');
  const ends = [];
  for (let i = 0; i < 3; i++) ends.push(await p.evaluate(async () => { const s = await window.__sffAI.start('מתמטיקה'); return (await window.__sffAI.end(s.buildId, false)).refunded; }));
  ok(ends[0] === true && ends[1] === true && ends[2] === false, 'failed-at-the-start builds are given back twice a month, not more: ' + ends.join(','));
  const month = await p.evaluate(() => monthKeyIL());
  await admin(`families/${fam}/usage/${month}`, { usd: 8.01, builds: 1, refunds: 2, month });
  const st = await p.evaluate(async () => { try { await window.__sffAI.start('אנגלית'); return 'started'; } catch (e) { return e.code; } });
  ok(st === 'family_budget', 'a family at its $8 share cannot start a build: ' + st);
  const ask = await p.evaluate(async () => { try { await (await window.claude.use('sample')).json('match', { ctx: { gi: 0, grade: "א'", subject: "מתמטיקה", topics: ["חיבור"] }, want: ["חיבור"], pool: [{ ref: "a", title: "חיבור", topics: ["חיבור"] }] }); return 'ok'; } catch (e) { return e.code; } });
  ok(ask === 'family_budget', '…nor make AI calls: ' + ask);
  console.log('5. bug reports');
  const rid = () => Array.from({ length: 20 }, () => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[Math.floor(Math.random() * 62)]).join('');
  const bug = (u, extra = {}) => ({ by: u.uid, byName: 'x', at: Date.now(), kind: 'bug', text: 'hi', where: 'vKids', ver: 'sff-v1', ua: 'ua', role: '', ...extra });
  const report = (u, id, data) => commit(u, [{ update: { name: `${ROOT}/bugLimits/${u.uid}`, fields: {} }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }] },
    { update: { name: `${ROOT}/bugReports/${id}`, fields: encF(data) }, currentDocument: { exists: false } }]);
  const atk = await user(null), evilId = 'x" onmouseover="window.__PWNED=5" y="';
  ok(await report(atk, encodeURIComponent(evilId), bug(atk)) !== 200, 'a report whose id carries markup is refused');
  ok(await report(atk, rid(), bug(atk, { byName: 'n'.repeat(61) })) === 403, 'a too long name is refused');
  ok(await report(atk, rid(), bug(atk, { at: 'now' })) === 403, 'a time that is not a number is refused');
  ok(await report(atk, rid(), bug(atk)) === 200, 'a normal report is accepted');
  ok(await report(atk, rid(), bug(atk)) === 403, 'a second report within a minute is refused');
  await p.evaluate(ev => { const L = window.__sffRoot.list; window.__sffRoot.list = async c => c === 'bugReports'
    ? [{ id: ev, by: 'x', byName: '<img src=x onerror="window.__PWNED=6">', at: Date.now(), kind: 'bug', text: '<b onmouseover="window.__PWNED=7">t</b>', where: 'w', ver: 'v', ua: 'u', role: 'r' },
       { id: "');window.__PWNED=8;('", at: Date.now(), kind: 'idea', text: 't' }] : L(c); openBugList(); }, evilId);
  await p.waitForTimeout(400);
  // the admin moves the mouse over every part of the list and presses 🗑 (inline handlers would fire on these events)
  await p.evaluate(() => document.querySelectorAll('#moreDlg *').forEach(el => ['mouseover', 'mouseenter', 'focus'].forEach(t => el.dispatchEvent(new MouseEvent(t, { bubbles: true })))));
  await p.evaluate(() => document.querySelectorAll('#moreDlg .bugdel').forEach(b => b.click())); await p.waitForTimeout(400);
  ok(await p.evaluate(() => window.__PWNED) === undefined && await p.evaluate(() => [...document.querySelectorAll('#moreDlg .bugdel')].every(b => !b.getAttribute('onmouseover') && !b.getAttribute('onclick'))),
    'admin report list: no script runs from an id, a name or a text (hover + click)');
  await p.evaluate(() => closeMore());

  console.log('6. catalog suggestions');
  const sug = extra => p.evaluate(async x => { try { await window.__sffRoot.add('catalogSuggestions', { by: window.SFF_UID, byName: 'P', at: Date.now(), subject: 'מדעים', grade: 3, topics: ['a'], chapters: 2, questions: 10, code: 'SFF1:x', ...x }); return 'ok'; } catch (e) { return 'denied'; } }, extra);
  ok(await sug({ chapters: '<img src=x onerror="window.__PWNED=9">' }) === 'denied', 'a suggestion with markup instead of a number is refused');
  ok(await sug({ subject: 's'.repeat(61) }) === 'denied', 'a too long subject is refused');
  ok(await sug({}) === 'ok', 'a normal suggestion is accepted');
  await p.evaluate(() => { const L = window.__sffRoot.list; window.__sffRoot.list = async c => c === 'catalogSuggestions'
    ? [{ id: 'a', by: 'x', byName: '<img src=x onerror="window.__PWNED=10">', at: Date.now(), subject: '<img src=x onerror="window.__PWNED=11">', grade: '"><img src=x onerror="window.__PWNED=12">',
        topics: ['<img src=x onerror="window.__PWNED=13">'], chapters: '<img src=x onerror="window.__PWNED=14">', questions: '<svg onload="window.__PWNED=15">', code: 'x' }]
    : c === 'catalog' ? [{ id: "x');window.__PWNED=16;('", title: 'evil', grade: 3, subject: 'מדעים' },
        { id: 'okid', title: '<img src=x onerror="window.__PWNED=17">', subject: 'מדעים', grade: '"><img src=x onerror="window.__PWNED=18">', tags: ['<img src=x onerror="window.__PWNED=19">'], questions: '<b>', chapters: 1, samples: [{ q: '<img src=x onerror="window.__PWNED=20">', e: '<b>' }] }]
    : L(c); openSuggestions(); });
  await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelectorAll('#uList *').forEach(el => el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))));
  await p.evaluate(() => openCatalog()); await p.waitForTimeout(1500);
  for (let g = 0; g < 8; g++) for (const sb of ['מתמטיקה', 'עברית / לשון', 'מדעים', 'אנגלית']) await p.evaluate(([g, sb]) => { CAT.grade = g; CAT.subj = sb; renderCatalog();
    document.querySelectorAll('#vCat *').forEach(el => el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))); }, [g, sb]);
  await p.waitForTimeout(600);
  ok(await p.evaluate(() => window.__PWNED) === undefined, 'admin suggestion list and the in-app catalog: no script runs');
  ok(await p.evaluate(() => !(CAT.list || []).some(x => /[^A-Za-z0-9_-]/.test(String(x.id).replace(/^fs-/, '')))), 'a catalog entry with a strange id is not shown');

  console.log('7. the server error log');
  const famLog = async () => ((await (await fetch(`${DOCS}/families/${fam}/errlog?pageSize=300`, { headers: { Authorization: 'Bearer owner' } })).json()).documents || []).length;
  const callAsk = (H, data) => fetch(`http://127.0.0.1:5001/${PROJ}/europe-west1/ask`, { method: 'POST', headers: H, body: JSON.stringify({ data }) }).then(r => r.status);
  const n0 = await famLog();
  const srvLog = async () => ((await (await fetch(`${DOCS}/serverLog?pageSize=300`, { headers: { Authorization: 'Bearer owner' } })).json()).documents || []);
  const s0 = (await srvLog()).length;
  const anon = await user(null), mail = await user('stranger@t.local');
  await callAsk(anon.H, { step: 'match', data: {}, famId: fam }); await callAsk(mail.H, { step: 'match', data: {}, famId: fam });
  ok(await famLog() === n0, "an anonymous or non-Google caller cannot write into a family's error log");
  const sl = await srvLog();
  ok(sl.length >= s0 + 2 && sl.every(d => !JSON.stringify(d.fields).includes(fam)), 'the admins\' server log gets the failures (function, code, time – no family id)');
  ok(await fetch(`${DOCS}/serverLog`, { headers: anon.H }).then(r => r.status) === 403, 'a non-admin cannot read the server log');
  await p.evaluate(async () => { try { await (await window.claude.use('sample')).json('nope', {}); } catch (e) {} });
  await p.waitForTimeout(800);
  ok(await famLog() >= n0, "the family's own parent still gets server errors in the log");

  console.log('8. admins and the service worker');
  const fsr = require('fs'), pth = require('path');
  const rules = fsr.readFileSync(pth.join(__dirname, '../../firestore.rules'), 'utf8'), sw = fsr.readFileSync(pth.join(__dirname, '../../public/sw.js'), 'utf8');
  ok(/function appAdmin\(\)[^}]*email_verified == true/.test(rules), 'appAdmin() requires a verified address');
  ok(sw.includes("if (url.pathname.startsWith('/share/')) return;"), 'the service worker never caches /share/ files');
  // the terms' approvals log: only its own adult reads it – not even an app admin's phone (the admin screen gets it from adminUsers)
  { const adm = (rules.match(/function appAdmin\(\)[^}]*\[\s*'([^']+)'/) || [])[1];
    const A = await user(adm), P = await user('consent-owner@t.local'), rdx = (u, path) => fetch(`${DOCS}/${path}`, { headers: u.H }).then(r => r.status);
    await admin(`users/${P.uid}/consentLog/c1`, { terms: '2026-11-21', privacy: '2026-12-01', at: 1, app: 'family', provider: 'google.com' });
    ok(await rdx(A, `users/${P.uid}/consentLog/c1`) === 403, "an app admin's phone cannot read another adult's approvals log");
    ok(await rdx(P, `users/${P.uid}/consentLog/c1`) === 200, '…its own adult can'); }

  console.log('13. a family: only its owner renames or deletes it');
  { const FN = 'http://127.0.0.1:5001/study-for-fun-7b03c/europe-west1';
    const call = (u, data) => fetch(`${FN}/deleteFamily`, { method: 'POST', headers: u.H, body: JSON.stringify({ data }) }).then(async r => { const j = await r.json().catch(() => ({})); return r.status === 200 ? 'ok' : ((j.error && j.error.details && j.error.details.reason) || (j.error && j.error.status) || r.status); });
    const O = await user('famowner@t.local'), X = await user('faminvited@t.local'), Tt = await user('famtutor@t.local'), K = await user(null);
    const F = 'secAddedFamily0000001';
    await admin(`families/${O.uid}`, { name: 'Owner', inviteToken: 'x'.repeat(24), createdAt: 1 });
    await admin(`families/${O.uid}/members/${O.uid}`, { role: 'admin', name: 'Owner', at: 1 });
    await admin(`users/${O.uid}`, { fams: [F], ownFams: [F], ownFamKeep: true });
    await admin(`families/${F}`, { name: 'בית שני', ownerUid: O.uid, inviteToken: 'y'.repeat(24), createdAt: 1 });
    await admin(`families/${F}/members/${O.uid}`, { role: 'admin', name: 'Owner', own: true, at: 1 });
    await admin(`families/${F}/members/${X.uid}`, { role: 'admin', name: 'Invited', at: 1 });
    await admin(`families/${F}/members/${Tt.uid}`, { role: 'tutor', name: 'Tutor', kids: [], at: 1 });
    await admin(`families/${F}/devices/${K.uid}`, { kid: 'k1', at: 1 });
    const title = (u, t) => write(u, `families/${F}`, { title: t }, '?updateMask.fieldPaths=title');
    ok(await title(X, 'שלי') === 403, 'an invited admin cannot rename the family');
    ok(await title(Tt, 'שלי') === 403 && await title(K, 'שלי') === 403, '…nor a tutor or a kid phone');
    ok(await title(O, 'x'.repeat(41)) === 403, 'a name over 40 characters is refused');
    ok(await title(O, 7) === 403, 'a name that is not text is refused');
    ok(await title(O, 'בית סבא') === 200, 'the owner renames it');
    // a practice's display name (sname, 8.12): text ≤ 40, never markup – a family's set and a shared (assignment) set alike
    const sset = (id, extra) => write(O, `families/${F}/sets/${id}`, { set: { id, kidId: 'k1', questions: [], ...extra } });
    ok(await sset('sN1', { sname: 'שברים ועשרוניים' }) === 200 && await sset('sN2', { sname: 'כל השנה · כיתה ד׳', snameP: true }) === 200, 'a set with a short name is saved');
    ok(await sset('sN3', { sname: 'x'.repeat(41) }) === 403, 'a name over 40 characters is refused');
    ok(await sset('sN4', { sname: '<b>x</b>' }) === 403 && await sset('sN5', { sname: 7 }) === 403, 'a name with < > or not text is refused');
    ok(await write(O, `families/${F}/sets/sN6`, { set: { id: 'sN6', to: 'all', sname: 'x'.repeat(41) } }) === 403 && await write(O, `families/${F}/sets/sN7`, { set: { id: 'sN7', to: 'all', sname: 'ABC · Colors' } }) === 200, 'a shared set: the same check');
    ok(await call(X, { famId: F }) === 'not_owner', 'deleteFamily: an invited admin is refused');
    ok(await call(Tt, { famId: F }) === 'not_owner', '…a tutor too');
    ok(await call(K, { famId: F }) !== 'ok', '…and a kid phone');
    ok(await call(X, { famId: O.uid }) === 'not_owner', "…and another adult's first family");
    ok(await call(O, { famId: fam }) === 'not_owner', "the owner of one family cannot delete someone else's");
    const dry = await fetch(`${FN}/deleteFamily`, { method: 'POST', headers: O.H, body: JSON.stringify({ data: { famId: F, dry: true } }) }).then(r => r.json());
    ok(dry.result && dry.result.adults === 2 && dry.result.phones === 1 && !dry.result.first && !!(await fetch(`${DOCS}/families/${F}`, { headers: { Authorization: 'Bearer owner' } })).ok, 'a dry run counts and deletes nothing: ' + JSON.stringify(dry.result));
    ok(await call(O, { famId: F, testAge: 3600 }) === 'recent_login' && (await fetch(`${DOCS}/families/${F}`, { headers: { Authorization: 'Bearer owner' } })).ok, 'a family with content and an old sign-in: refused (recent_login), nothing deleted');
    ok(await call(O, { famId: F }) === 'ok' && (await fetch(`${DOCS}/families/${F}`, { headers: { Authorization: 'Bearer owner' } })).status === 404, 'the owner deletes it');
    ok(await call(O, { famId: O.uid }) === 'last_family', 'the last family is never deleted (deleteAccount does that)'); }
  console.log('14. notification tokens (families/{f}/push): written by the family\'s full adults, each its own; read by nobody but the server');
  { const O = await user('push-owner@t.local'), Tu = await user('push-tutor@t.local'), Kd = await user(null), F = `families/${O.uid}`;
    await admin(F, { ownerUid: O.uid, name: 'x' }); await admin(`${F}/members/${Tu.uid}`, { role: 'tutor', kids: ['k1'] });
    await admin(`${F}/devices/${Kd.uid}`, { kid: 'k1', at: Date.now(), ua: 'x', by: O.uid, v: 2 });
    const tok = u => ({ token: 'fake-token-' + u.uid, kind: 'adult', uid: u.uid, platform: 'web', lang: 'he', at: 1, last: 1 }), rd = (u, path) => fetch(`${DOCS}/${path}`, { headers: u.H }).then(r => r.status);
    ok(await write(O, `${F}/push/a`, tok(O)) === 200 && await rd(O, `${F}/push/a`) === 403, 'the owner writes its own phone\'s token and cannot read it back');
    ok(await write(Tu, `${F}/push/b`, tok(Tu)) === 403 && await write(Kd, `${F}/push/c`, tok(Kd)) === 403, 'a tutor and a kid\'s phone cannot');
    ok(await write(O, `${F}/push/d`, { ...tok(O), uid: Tu.uid }) === 403 && await write(O, 'pushQueue/x', { famId: O.uid }) === 403, 'not in another\'s name; the queue is the server\'s'); }

  console.log('15. server-only state: the AI quota (with its update counters), an update\'s leftovers, the league, the server\'s marks');
  { const O = await user('sv-owner@t.local'), H2 = await user('sv-helper@t.local'), Tu = await user('sv-tutor@t.local'), Kd = await user(null), X = await user('sv-out@t.local'), F = `families/${O.uid}`;
    await admin(F, { ownerUid: O.uid, name: 'x' }); await admin(`${F}/members/${H2.uid}`, { role: 'helper' }); await admin(`${F}/members/${Tu.uid}`, { role: 'tutor', kids: ['k1'] });
    await admin(`${F}/devices/${Kd.uid}`, { kid: 'k1', at: Date.now(), ua: 'x', by: O.uid, v: 2 });
    await admin(`${F}/usage/2026-12`, { usd: 1, builds: 1, month: '2026-12', updates: { s1: 1 } });
    await admin(`${F}/setPend/s1`, { topics: ['a'], saved: false, scan: { detected_topics: ['a'] } });
    await admin(`${F}/fam/league`, { on: true, goal: 100, prize: 'x' });
    for (const m of ['appcheck_2026-12-18', 'alertpush', 'ai_spend_2026-12', 'ai_day_2026-12-18', 'fake_flaky']) await admin(`meta/${m}`, { n: 1 });
    const rd = (u, path) => fetch(`${DOCS}/${path}`, { headers: u.H }).then(r => r.status);
    ok(await write(O, `${F}/usage/2026-12`, { updates: { s1: 0 } }, '?updateMask.fieldPaths=updates') === 403 && await write(O, `${F}/usage/2027-01`, { builds: 0 }) === 403, 'the owner cannot reset the month\'s builds or update counters');
    ok(await rd(Kd, `${F}/usage/2026-12`) === 403 && await rd(X, `${F}/usage/2026-12`) === 403, 'a kid\'s phone and a stranger cannot read the quota');
    ok(await rd(O, `${F}/setPend/s1`) === 200 && await rd(H2, `${F}/setPend/s1`) === 200, 'the full adults read an update\'s leftovers');
    ok(await rd(Tu, `${F}/setPend/s1`) === 403 && await rd(Kd, `${F}/setPend/s1`) === 403 && await rd(X, `${F}/setPend/s1`) === 403, '…a tutor, a kid\'s phone and a stranger cannot (what was read from the pages)');
    ok(await write(O, `${F}/setPend/s1`, { saved: true }, '?updateMask.fieldPaths=saved') === 403 && await write(O, `${F}/setPend/s2`, { topics: ['b'] }) === 403, 'nobody writes them but the server (savePend / cancelPend)');
    ok(await write(Kd, `${F}/fam/league`, { on: false }, '?updateMask.fieldPaths=on') === 403 && await write(Tu, `${F}/fam/league`, { on: false }, '?updateMask.fieldPaths=on') === 403 && await write(X, `${F}/fam/league`, { on: false }, '?updateMask.fieldPaths=on') === 403, 'the league: a kid\'s phone, a tutor and a stranger cannot change it');
    ok(await rd(X, `${F}/fam/league`) === 403, '…nor does a stranger read it');
    let metaOk = true; for (const m of ['appcheck_2026-12-18', 'alertpush', 'ai_spend_2026-12', 'ai_day_2026-12-18']) for (const u of [O, Kd]) if (await rd(u, `meta/${m}`) !== 403 || await write(u, `meta/${m}`, { n: 0 }) !== 403) metaOk = false;
    ok(metaOk, 'meta (App Check counts, the alert marks, the AI spend and its reservations): no phone reads or writes it'); }

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
