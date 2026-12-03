// Tests: a kid's phone and its connection to a family (the emulators).
// A kid's phone has no link any more: it opens the app, shows a barcode and waits; an adult approves on the server (pairApprove).
// Most tests are not about the pairing itself, so this helper does what the server does when an adult approves – it writes the
// phone's device doc (v: 2) and its wait doc with the emulator's owner rights – and the phone enters by itself, exactly as after a
// real approval. No Functions emulator is needed for that. The real flow (codes, limits, the parent's window, the scanner) is
// tested in e2e_pair.js.
const FS = 'http://127.0.0.1:8080', PROJ = process.env.SFF_PROJ || 'study-for-fun-7b03c';
const DOCS = `${FS}/v1/projects/${PROJ}/databases/(default)/documents`;
const enc = x => x === null || x === undefined ? { nullValue: null } : typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x }
  : typeof x === 'number' ? (Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x }) : Array.isArray(x) ? { arrayValue: { values: x.map(enc) } } : { mapValue: { fields: encF(x) } };
const encF = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v)]));
const put = (path, obj) => fetch(`${DOCS}/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: encF(obj) }) })
  .then(r => { if (!r.ok) throw new Error(path + ' ' + r.status); });
const del = path => fetch(`${DOCS}/${path}`, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } });

// a context's pages start as a kid's phone on its way (the barcode screen) – before the first goto
// (once a phone: what the app does to its own marks later – connected, disconnected, taken back by a parent – is the app's)
const KID_INIT = () => { try { if (localStorage.getItem('t_kid_phone')) return; localStorage.setItem('t_kid_phone', '1'); if (!localStorage.getItem('sff_paired') && !localStorage.getItem('sff_pairing')) localStorage.setItem('sff_pairing', '1'); } catch (e) {} };
// the phone's own sign-in (its anonymous uid), once the barcode screen is up
async function phoneUid(page, ms = 20000) {
  await page.waitForFunction(() => window.__sffPair && window.__sffPair.uid, null, { timeout: ms });
  return page.evaluate(() => window.__sffPair.uid);
}
// what pairApprove writes: the phone is this kid's
async function approve(uid, fam, kid) {
  await put(`families/${fam}/devices/${uid}`, { kid, at: Date.now(), ua: 'Test phone', by: 'test', v: 2 });
  await put(`pairWait/${uid}`, { ok: true, fam, kid, at: Date.now() });
}
// the whole thing for a page that shows (or is about to show) the barcode screen: → the phone's uid, once it entered
async function pairKid(page, fam, kid, ms = 20000) {
  const uid = await phoneUid(page, ms);
  await approve(uid, fam, kid);
  await page.waitForFunction(() => !window.__sffPair && !window.__sffPairing, null, { timeout: ms });
  return uid;
}
// open the app as a new kid's phone and connect it
async function openKid(page, base, fam, kid, ms = 20000) {
  await page.addInitScript(KID_INIT);
  await page.goto(base, { waitUntil: 'load' });
  return pairKid(page, fam, kid, ms);
}
// the family of an adult's page
const famOf = page => page.evaluate(() => window.__sffFamily.famId);
// in place of "the parent makes a kid link and the phone opens it": a new phone opens the app and the parent's family connects it
async function kidOpen(page, base, parentPage, kid, ms) { return openKid(page, base, await famOf(parentPage), kid, ms); }
// for a test that watches the screen frame by frame: call it again and again – it approves once, when the barcode screen is up
const approver = (fam, kid) => { let done = false; const f = async page => { if (done) return; const uid = await page.evaluate(() => window.__sffPair && window.__sffPair.uid).catch(() => null); if (!uid) return; done = true; f.uid = uid; await approve(uid, fam, kid); }; return f; };   // (f.uid: the phone, once approved)
module.exports = { famOf, kidOpen, approver,  KID_INIT, phoneUid, approve, pairKid, openKid, put, del, enc, encF, DOCS };
