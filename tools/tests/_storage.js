// The Storage emulator (STORAGE_EMU – tools/test_all.sh then starts it): the pages kept with a practice set (functions keepPages).
// "Bearer owner" passes the (closed) storage.rules, like the Firestore emulator's.
const PROJ = 'study-for-fun-7b03c', ST = 'http://127.0.0.1:9199';
// the functions emulator's default bucket is the project's own name from Firebase (cached by firebase-tools), else <project>.appspot.com
const serverBucket = (() => { try { const c = JSON.parse(require('fs').readFileSync(require('path').join(require('os').homedir(), '.config/configstore/firebase-tools.json'), 'utf8'));
  return (((c.adminsdkconfig || {})[PROJ] || {}).storageBucket) || `${PROJ}.appspot.com`; } catch (e) { return `${PROJ}.appspot.com`; } })();
const BUCKETS = [...new Set([serverBucket, `${PROJ}.appspot.com`, `${PROJ}.firebasestorage.app`])];
const H = { Authorization: 'Bearer owner' };
// every object under a prefix (both default bucket names – the emulator's functions use one of them)
async function listObjects(prefix) {
  const out = [];
  for (const b of BUCKETS) {
    const r = await fetch(`${ST}/storage/v1/b/${b}/o?prefix=${encodeURIComponent(prefix)}`, { headers: H }).catch(() => null);
    if (r && r.ok) { const j = await r.json(); (j.items || []).forEach(x => out.push(x.name)); }
  }
  return out;
}
async function upload(path, bytes, type, bucket = BUCKETS[0]) {
  const r = await fetch(`${ST}/upload/storage/v1/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(path)}`, { method: 'POST', headers: { ...H, 'Content-Type': type }, body: bytes });
  if (!r.ok) throw new Error('upload ' + r.status + ' ' + (await r.text()).slice(0, 200));
}
// a phone with no rights (no "owner"): may it read an object straight from the bucket?
async function openRead(path) {
  const codes = [];
  for (const b of BUCKETS) { const r = await fetch(`${ST}/v0/b/${b}/o/${encodeURIComponent(path)}?alt=media`).catch(() => null); codes.push(r ? r.status : 0); }
  return codes;
}
// a tiny JPEG (1×1) and a one-page PDF
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF');
module.exports = { listObjects, upload, openRead, JPEG, PDF, BUCKETS };
