// Study for fun – the only server code. `ask` runs one STEP of building / checking a practice set with Claude: the app
// sends the step's name (a closed list) and structured data; the prompts, the rules, the model, effort and limits of each
// step live on the server (functions/prompts.js), so the app cannot use the AI for anything else.
// The Anthropic API key stays here as a secret and never reaches the browser.
//
//   firebase functions:secrets:set ANTHROPIC_API_KEY
//
const { onCall: onCallRaw, HttpsError } = require('firebase-functions/v2/https');
// every call logs one short line: which function, ok or which error (no prompt text, no personal data)
// The app admins' server log (serverLog, read in the app: ☰ → ניהול האפליקציה → יומן שרת): failures, slow calls
// (a timeout at 540 s cannot write anything – a call over 7 minutes is the warning) and model fallbacks.
// No prompt text and no personal data; at most 500 entries a day, so nobody can flood it.
// a log keeps the error's code and its message without document paths (families/…/… carries ids)
const noPaths = m => String(m || '').replace(/\b(families|users|teachers|bugLimits|joinLimits|pairCodes|pairWait|pairLimits)\/[^\s'"`,)]+/g, '$1/…');
async function serverLog(entry) {
  if (entry && entry.msg) entry = { ...entry, msg: noPaths(entry.msg).slice(0, 300) };
  try {
    const d = getFirestore(), cnt = d.doc(`meta/serverlog_${new Date().toISOString().slice(0, 10)}`);
    const ok = await d.runTransaction(async t => { const c = await t.get(cnt), n = (c.exists && c.data().n) || 0; if (n >= 500) return false; t.set(cnt, { n: n + 1 }, { merge: true }); return true; });
    if (ok) await d.collection('serverLog').add({ at: Date.now(), ...entry });
  } catch (_) {}
}
const SLOW_MS = 5 * 60 * 1000;                // a call this slow is noted in the server log
const AI_TIMEOUT_MS = 7 * 60 * 1000;          // one AI request at most (the function itself is killed at 9 minutes)
const onCall = (opts, fn) => onCallRaw(opts, async (req) => {
  const t = Date.now(), name = (fn.name || 'call');
  try { const r = await fn(req); const ms = Date.now() - t; console.log(`${name} ok ${ms}ms`);
    if (ms > SLOW_MS) await serverLog({ fn: name, kind: 'slow', code: 'ok', msg: 'slow call – over 5 minutes (an AI request stops at 7)', ms });
    return r; }
  catch (e) {
    console.warn(`${name} failed: ${e.code || ''} ${e.message || e} ${Date.now() - t}ms`);
    await serverLog({ fn: name, kind: 'error', code: String(e.code || e.name || 'error').slice(0, 60), msg: String(e.message || e).slice(0, 300), ms: Date.now() - t });
    const fam = req.data && req.data.famId, uid = req.auth && req.auth.uid;
    const google = req.auth && req.auth.token && req.auth.token.firebase && (req.auth.token.firebase.sign_in_provider === 'google.com' || (req.auth.token.firebase.sign_in_provider !== 'anonymous' && req.auth.token.email_verified === true));   // a parent (Google or a verified email link)
    if (typeof fam === 'string' && /^[A-Za-z0-9_-]{6,128}$/.test(fam) && e.code !== 'resource-exhausted' && uid && google) {
      try {
        // only into the caller's own family: the owner, or a member (a stranger's famId writes nothing)
        const member = fam === uid || (await getFirestore().doc(`families/${fam}/members/${uid}`).get()).exists;
        if (member) await getFirestore().collection(`families/${fam}/errlog`).add({ at: Date.now(), where: 'server:' + name, code: String(e.code || e.name || 'error'),
        msg: noPaths(e.message || e).slice(0, 300), subject: '', ver: 'server', by: '' }); } catch (_) {}
    }
    throw e;
  }
});
const { defineSecret, defineString } = require('firebase-functions/params');
const admin = require('firebase-admin');
const Anthropic = require('@anthropic-ai/sdk').default;
admin.initializeApp();
const { getFirestore, FieldValue, FieldPath } = require('firebase-admin/firestore');
const db = getFirestore();

const ANTHROPIC_API_KEY = defineSecret('ANTHROPIC_API_KEY');

const { SYSTEM, STEPS, Bad } = require('./prompts');

// ---- limits ------------------------------------------------------------------------------
// Every family gets FREE_BUILDS new practice sets a month – the launch's free tier, meant to stay (the owner's decision,
// 17.12: an app free for everyone, 2 builds a month; a family subscription comes later, once a build's real cost is
// measured on ☰ → 🤖 שימוש ב-AI). More need a paid credit (PRICE_ILS each – a placeholder, never shown while payments are
// off), added to families/{f}/billing/main.credits by the payment provider's webhook once payments open.
// Small AI edits outside a build (fix a question, add pictures) are capped by LIGHT_CALLS a month.
// The whole app stops calling the AI for the day once the day's estimated spend reaches DAILY_CAP_USD (no monthly cap for now:
// MONTHLY_CAP_USD = Infinity; the month is still recorded in meta/ai_spend_<month>).
const FREE_BUILDS = 2;
const PRICE_ILS = 5;
const LIGHT_CALLS = 40;
// AI calls one build may make – counted for the largest build the wizard allows: 10 chapters (defChapters: 5-10) × 20
// questions (the chapter stepper: 5-20) = 200 questions, at most 30 topics (the wizard and prompts.js refuse more).
//   scan 1 + match 1 + select 1 + write 10 (one per chapter) + coverage ≤ 30 (one per topic left with no question;
//   every topic has a chapter, so normally 0) + pictures ≤ 2 rounds × ⌈200/12⌉ = 34 + blind solve ⌈200/40⌉ = 5
//   + review 10 (one per chapter) + fix 10 + re-solve of the fixed 10 + re-review with their chapter 10
//   = 1+1+1+10+30+34+5+10+10+10+10 = 122, + the explanations ≤ 3 (one call per 10 topics) = 125. A typical build (6 chapters ×
//   10 questions) makes ~30 calls.
const BUILD_CALLS = 125;
const BUILD_HOURS = 3;                        // a build token is valid this long
// an update of a set has its own call budget and time, from its size (builds/{id}.maxCalls / .hours – see updBudget)
const buildHours = d => (d && Number.isFinite(d.hours) && d.hours > BUILD_HOURS) ? d.hours : BUILD_HOURS;
const MONTHLY_CAP_USD = Infinity;            // no monthly cap for now (the owner's decision); the daily cap protects
const DAILY_CAP_USD = 30;                     // the whole app, per day (Israel time) – the launch's worst case ≈ $900 a month
                                              // (17.12; was 100). Raise it with the families: past it builds wait for tomorrow.
// The app admins change the daily cap from the app, with no deploy (18.12, the owner: decide BEFORE parents are stopped):
// ☰ → ⚙️ הגדרות מנהל → adminConfig/main.dailyCapUsd (CAP_MIN–CAP_MAX dollars; anything else → DAILY_CAP_USD). Read at most once a minute.
const CAP_MIN = 5, CAP_MAX = 1000;
let CAP_ = { v: DAILY_CAP_USD, at: 0 };
const capOf = c => { const n = Number(c && c.dailyCapUsd); return Number.isFinite(n) && n >= CAP_MIN && n <= CAP_MAX ? n : DAILY_CAP_USD; };
async function dailyCap() {
  if (!FAKE_OK() && Date.now() - CAP_.at < 60e3) return CAP_.v;   // the emulator reads it every time (the tests change it)
  try { CAP_ = { v: capOf((await db.doc('adminConfig/main').get()).data()), at: Date.now() }; } catch (_) { return CAP_.v; }
  return CAP_.v;
}
// One family may use at most this much of the month's AI budget, so a single account can never use up the whole app's
// budget. Admins have no family limit. Kept at $8 with 2 builds (17.12): a large build may cost $3–4, each call reserves its
// most possible cost first, and the family's 2 updates and small edits count here too – a lower cap would stop a build midway.
const FAMILY_CAP_USD = 8;
const REFUNDS_PER_MONTH = 2;
// A teacher's quota is the teacher's – for all their groups together (teachers/{uid}/usage/{month}), never per group, and
// apart from any family of their own. The first build is free to try; after that only with MIN_STUDENTS approved students.
const TEACHER_FREE_BUILDS = 5;
const TEACHER_CAP_USD = 12;
const MIN_STUDENTS = 3;                  // failed-at-the-start builds given back per family per month
// USD per 1M tokens: [input, output] – the models the steps use AND the models the API may fall back to on a refusal,
// so a fallback is never counted at a cheaper rate. An unknown model is counted at the most expensive rate here.
const PRICE = {
  'claude-haiku-5-5': [0.10, 0.50], 'claude-haiku-4-5': [1, 5],
  'claude-sonnet-5-5': [2, 10], 'claude-sonnet-5': [2, 10], 'claude-sonnet-4-6': [3, 15],
  'claude-opus-5-5': [4, 20], 'claude-opus-5': [5, 25], 'claude-opus-4-8': [5, 25], 'claude-opus-4-7': [5, 25], 'claude-opus-4-6': [5, 25],
  'claude-fable-5-2': [8, 40]
};
const PRICE_TOP = Object.values(PRICE).reduce((a, p) => p[1] > a[1] ? p : a);
const FALLBACK_TO = { 'claude-opus-5-5': ['claude-opus-5', 'claude-opus-4-8'], 'claude-sonnet-5-5': ['claude-sonnet-5'] };   // fallbacks: 'default'
const priceOf = m => PRICE[m] || PRICE_TOP;
const ADMIN_EMAILS = defineString('ADMIN_EMAILS', { default: '' });   // comma-separated, no family limits

function monthKey(d = new Date()) {           // Israel time, e.g. "2026-11"
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit' }).format(d).slice(0, 7);
}
function isAdminUser(auth) {
  const list = ADMIN_EMAILS.value().split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  const google = auth.token.firebase?.sign_in_provider === 'google.com';   // Google accounts' emails are Google's own
  return !!auth.token.email && (google || auth.token.email_verified === true) && list.includes(auth.token.email.toLowerCase());
}
function parentOnly(request) {
  const auth = request.auth;
  // a parent: Google, or an email sign-in link (verified address); never a kid device (anonymous) or an unverified email
  if (!auth || auth.token.firebase?.sign_in_provider === 'anonymous'
      || (auth.token.firebase?.sign_in_provider !== 'google.com' && auth.token.email_verified !== true)) {
    throw new HttpsError('permission-denied', 'Only a signed-in parent can build practices.');
  }
  return auth;
}
// the caller must be the family's founder or an adult member of it – or the teacher of a group (kind 'class', ownerUid)
async function checkFamily(uid, famId) {
  if (typeof famId !== 'string' || !/^[A-Za-z0-9_-]{6,128}$/.test(famId)) throw new HttpsError('invalid-argument', 'Missing family.');
  if (uid === famId) return;
  const m = await db.doc(`families/${famId}/members/${uid}`).get();
  if (m.exists) return;
  const f = await db.doc(`families/${famId}`).get();
  if (f.exists && f.data().kind === 'class' && f.data().ownerUid === uid) return;
  throw new HttpsError('permission-denied', 'Not a member of this family.');
}
async function checkBudget() {
  const g = await db.doc(`meta/ai_spend_${monthKey()}`).get();
  const day = await db.doc(`meta/ai_day_${dayKey()}`).get(), cap = await dailyCap();
  if ((day.data()?.usd || 0) >= cap) { await capHit(cap); throw new HttpsError('resource-exhausted', 'budget', { reason: 'budget' }); }
  if ((g.data()?.usd || 0) >= MONTHLY_CAP_USD) throw new HttpsError('resource-exhausted', 'budget', { reason: 'budget' });
}
// this family's share of the month's AI spend (checked after checkFamily, so famId is valid)
async function checkFamilyBudget(auth, famId) {
  if (isAdminUser(auth)) return;
  const sc = await scopeOf(famId), u = await sc.usage().get();
  if ((u.data()?.usd || 0) >= sc.cap) throw new HttpsError('resource-exhausted', sc.capReason, { reason: sc.capReason, cap: sc.cap });
}
/* The day's AI spend against the daily cap (18.12, the owner: hear of it BEFORE parents are stopped): at 50% and 80% of the cap,
   and when the cap stops a call (100% – new builds wait for tomorrow), each once a day (meta/ai_day_<date>.alert50 / alert80 /
   alertCap): a line in the server log (the red dot and the banner for the app admins, the hourly alert email once it is on) and a
   push to the app admins' own phones (push.js toAdmins – only where they turned notifications on). Never to a parent. */
const SPEND_STEPS = [[0.8, 'alert80', '80%'], [0.5, 'alert50', '50%']];
async function spendNotify(code, usd, cap) {
  const pct = Math.min(100, Math.round(usd / cap * 100));
  await serverLog({ fn: 'ask', kind: 'budget', code, msg: code === '100%' ? `AI daily cap reached: $${usd.toFixed(2)} of $${cap} – new builds wait for tomorrow`
    : `AI spend today: $${usd.toFixed(2)} of the $${cap} daily cap (${pct}%)`, ms: 0 });
  try { const uids = await adminUids(), n = await PUSH().toAdmins(uids, { code, usd, cap, pct }); console.log(`spendNotify ${code}: ${n} phone(s) of ${uids.length} admin(s)`); }
  catch (e) { console.error('spendNotify', e.message); }
}
async function spendAlert() {
  const ref = db.doc(`meta/ai_day_${dayKey()}`), cap = await dailyCap();
  const hit = await db.runTransaction(async t => { const d = (await t.get(ref)).data() || {}, u = d.usd || 0;
    // the highest step passed today and not told yet (one message; a lower one passed with it is marked told too)
    const st = SPEND_STEPS.find(([f, k]) => u >= cap * f && !d[k]); if (!st) return null;
    const mark = {}; SPEND_STEPS.forEach(([f, k]) => { if (f <= st[0] && !d[k]) mark[k] = Date.now(); });
    t.set(ref, mark, { merge: true }); return { code: st[2], usd: u }; });
  if (hit) await spendNotify(hit.code, hit.usd, cap);
}
// a call refused by the daily cap: told once a day
async function capHit(cap) {
  const ref = db.doc(`meta/ai_day_${dayKey()}`);
  const usd = await db.runTransaction(async t => { const d = (await t.get(ref)).data() || {};
    if (d.alertCap) return null;
    t.set(ref, { alertCap: Date.now(), alert80: d.alert80 || Date.now(), alert50: d.alert50 || Date.now() }, { merge: true }); return d.usd || 0; }).catch(() => null);
  if (usd != null) await spendNotify('100%', usd, cap);
}
// the app admins' uids (ADMIN_EMAILS → their sign-in accounts), kept 10 minutes
let ADM_ = { at: 0, uids: [] };
async function adminUids() {
  if (Date.now() - ADM_.at < 600e3) return ADM_.uids;
  const mails = ADMIN_EMAILS.value().split(',').map(x => x.trim().toLowerCase()).filter(Boolean).slice(0, 10), uids = [];
  for (const m of mails) { try { uids.push((await require('firebase-admin/auth').getAuth().getUserByEmail(m)).uid); } catch (e) { console.log('adminUids:', e.code || e.message); } }
  ADM_ = { at: Date.now(), uids }; return uids;
}
function dayKey(d = new Date()) {             // Israel time, e.g. "2026-11-20"
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
const famOk = f => typeof f === 'string' && /^[A-Za-z0-9_-]{6,128}$/.test(f);
// Whose quota a family id counts against: a family's own (families/{f}/usage), or a group's teacher (teachers/{owner}/usage).
// kind and ownerUid never change (rules + the server), so the answer is kept for the life of the instance.
const SCOPES = new Map();
async function scopeOf(famId) {
  if (!famOk(famId)) return null;
  let s = SCOPES.get(famId);
  if (!s) { const f = await db.doc(`families/${famId}`).get(), d = f.exists ? f.data() : {};
    s = d.kind === 'class' && typeof d.ownerUid === 'string' ? { cls: true, owner: d.ownerUid, priv: d.teach === 'private' }
      /* a parent's added family (createFamily: families/{random} with ownerUid) counts on the parent's own quota – the same
         usage as their first family (families/{uid}), so opening families never adds free builds */
      : typeof d.ownerUid === 'string' && /^[A-Za-z0-9_-]{6,128}$/.test(d.ownerUid) ? { cls: false, quotaFam: d.ownerUid } : { cls: false };
    if (f.exists) SCOPES.set(famId, s); }
  return s.cls
    /* a teacher's two worlds keep apart: the school's classes (usage/{month}) and the private students (usage/{month}-private) */
    ? { ...s, usage: (m = monthKey()) => db.doc(`teachers/${s.owner}/usage/${m}${s.priv ? '-private' : ''}`), free: TEACHER_FREE_BUILDS, cap: TEACHER_CAP_USD, capReason: 'teacher_budget' }
    : { ...s, usage: (m = monthKey()) => db.doc(`families/${s.quotaFam || famId}/usage/${m}`), free: FREE_BUILDS, cap: FAMILY_CAP_USD, capReason: 'family_budget' };
}
// the price of one answer: every attempt (usage.iterations when the API fell back) at the dearer of the asked and the served model
function usdOf(model, u) {
  const [pi, po] = priceOf(model);
  const inTok = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) * 1.25 + (u.cache_read_input_tokens || 0) * 0.1;
  return (inTok * pi + (u.output_tokens || 0) * po) / 1e6;
}
function costOf(asked, msg) {
  // each attempt names its model (usage.iterations); without one, the dearer of the asked and the served model
  const served = msg.model || asked, m = priceOf(served)[1] > priceOf(asked)[1] ? served : asked;
  const its = Array.isArray(msg.usage?.iterations) && msg.usage.iterations.length ? msg.usage.iterations : [msg.usage || {}];
  return its.reduce((a, u) => a + usdOf((u && u.model) || m, u || {}), 0);
}
// Reserve the most a call can cost (its input estimate + max_tokens, at the dearest model it may run on) BEFORE the call,
// so calls running in parallel can never pass a cap together; settle the real cost after. A reservation is kept in a
// map on the month / day / family documents; one older than RES_TTL (a call that never returned) no longer counts.
const RES_TTL = 15 * 60 * 1000;
function liveRes(d) { let sum = 0; const stale = [], now = Date.now();
  for (const [k, v] of Object.entries((d && d.res) || {})) { if (v && now - (+v.at || 0) < RES_TTL) sum += +v.usd || 0; else stale.push(k); }
  return { sum, stale }; }
async function reserve(admin, famId, usd, id) {
  const cap = await dailyCap(), refs = [[db.doc(`meta/ai_spend_${monthKey()}`), MONTHLY_CAP_USD, 'budget'], [db.doc(`meta/ai_day_${dayKey()}`), cap, 'budget']];
  const sc = await scopeOf(famId);
  if (sc) refs.push([sc.usage(), admin ? Infinity : sc.cap, sc.capReason]);
  let dayFull = false;
  await db.runTransaction(async t => { dayFull = false;
    const snaps = await Promise.all(refs.map(([r]) => t.get(r)));
    const live = snaps.map((sn, k) => { const d = sn.data() || {}, L = liveRes(d);
      if ((d.usd || 0) + L.sum + usd > refs[k][1]) { dayFull = k === 1; throw new HttpsError('resource-exhausted', refs[k][2], { reason: refs[k][2], ...(k === 2 ? { cap: sc.cap } : {}) }); }
      return L; });
    snaps.forEach((sn, k) => { const r = refs[k][0], mine = { usd, at: Date.now() };
      if (sn.exists) t.update(r, { [`res.${id}`]: mine, ...Object.fromEntries(live[k].stale.filter(x => /^[A-Za-z0-9]+$/.test(x)).map(x => [`res.${x}`, FieldValue.delete()])) });
      else t.set(r, { res: { [id]: mine }, ...(k === 2 ? { month: monthKey() } : {}) }, { merge: true }); });
  }).catch(async e => { if (dayFull) await capHit(cap); throw e; });
}
// the real cost: the month (total, calls, per step), the day, the family, the build (total and per step)
async function settle(famId, id, step, buildId, usd, ran = true, tag = '') {   // ran = false: the call never happened – only the reservation goes
  const inc = FieldValue.increment, del = FieldValue.delete();
  const per = ran ? { [`steps.${step}.usd`]: inc(usd), [`steps.${step}.calls`]: inc(1) } : {}, n = ran ? { usd: inc(usd), calls: inc(1) } : {};
  /* an update of an existing set (tag 'update') is also kept apart on the month (upd.usd / upd.calls / upd.steps), so the admins'
     AI usage screen can tell updates from new builds */
  const upd = ran && tag === 'update' ? { 'upd.usd': inc(usd), 'upd.calls': inc(1), [`upd.steps.${step}.usd`]: inc(usd), [`upd.steps.${step}.calls`]: inc(1) } : {};
  const w = [db.doc(`meta/ai_spend_${monthKey()}`).update({ [`res.${id}`]: del, ...n, ...per, ...upd }),
    db.doc(`meta/ai_day_${dayKey()}`).update({ [`res.${id}`]: del, ...n })];
  const sc = await scopeOf(famId).catch(() => null);
  /* a call of no family (the question bank's measure and check – bankAsk) is the app's own cost: kept apart on the month
     (app.usd / app.calls / app.steps), so the admins' AI usage screen can show it beside the families' */
  if (!sc && ran) w.push(db.doc(`meta/ai_spend_${monthKey()}`).update({ 'app.usd': inc(usd), 'app.calls': inc(1), [`app.steps.${step}.usd`]: inc(usd), [`app.steps.${step}.calls`]: inc(1) }));
  if (sc) {
    w.push(sc.usage().update({ [`res.${id}`]: del, ...(ran ? { usd: inc(usd) } : {}), month: monthKey() }));
    if (ran && typeof buildId === 'string' && /^[A-Za-z0-9]{1,40}$/.test(buildId)) w.push(db.doc(`families/${famId}/builds/${buildId}`).update({ usd: inc(usd), ...per }));
  }
  await Promise.all(w.map(p => p.catch(e => console.error('settle', e.message))));
  await spendAlert().catch(() => {});
}

// A teacher's new group: families/{random 20-character id} with kind 'class' and ownerUid – made here only, so the id is never
// someone's uid and a teacher has at most MAX_CLASSES groups (counted in teachers/{uid}, which no client can write).
const MAX_CLASSES = 10;
/* More than one family for a parent (the owner's decision, 6.12): up to MAX_FAMILIES in all – the first is families/{uid}
   (made on the phone), every other one is made here: families/{random 20} with ownerUid (the rules then treat the parent as
   its owner; the phone can never write ownerUid), the parent a member of it (role admin – the phone's family list reads
   members/{uid}) and in users/{uid}.fams + ownFams. Its AI builds count on the parent's first family (scopeOf → quotaFam). */
const MAX_FAMILIES = 5;
exports.createFamily = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 5 }, async function createFamily(request) {
  const auth = parentOnly(request), uid = auth.uid;
  const d = request.data || {};
  const name = typeof d.name === 'string' ? d.name.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40) : '';
  if (!name) throw new HttpsError('invalid-argument', 'bad_input');
  const uref = db.doc(`users/${uid}`), own = db.doc(`families/${uid}`), fref = db.collection('families').doc();
  const myName = String(auth.token.name || (auth.token.email || '').split('@')[0] || '').replace(/[<>]/g, '').slice(0, 60);
  await db.runTransaction(async tx => {
    const u = await tx.get(uref), o = await tx.get(own);
    const have = ((u.exists && Array.isArray(u.data().ownFams)) ? u.data().ownFams : []).length + (o.exists ? 1 : 0);
    if (have >= MAX_FAMILIES) throw new HttpsError('resource-exhausted', 'family_limit', { reason: 'family_limit', max: MAX_FAMILIES });
    tx.set(fref, { ownerUid: uid, name, inviteToken: hex(18), createdAt: Date.now() });
    tx.set(db.doc(`families/${fref.id}/members/${uid}`), { role: 'admin', name: myName, kids: [], own: true, at: Date.now() });
    tx.set(uref, { fams: FieldValue.arrayUnion(fref.id), ownFams: FieldValue.arrayUnion(fref.id) }, { merge: true });
  });
  return { famId: fref.id };
});
/* "המשפחות שלי" (the owner's decision, 7.12): a parent deletes one of their own families – a family opened by mistake, or one
   no longer needed. Only its owner (the rules' isOwner: the uid, or ownerUid of an added family), never a group (deleteClass).
   An added family goes whole, as deleteAccount does: its kids, sets, progress, members, phones (and their sign-in accounts),
   invitations, tutor views, builds; every adult who was in it loses it from users/{uid}.fams (the owner also from ownFams –
   its place among the 5 is free again). The FIRST family (families/{uid}) holds the AI quota of all the parent's families
   (usage + billing/main – scopeOf's quotaFam), so it is never deleted: it is emptied (everything else, the kid links made
   anew – the old ones stop working) and hidden while the parent has another family (the phone's SFF_OWN_HIDDEN: empty and
   no users/{uid}.ownFamKeep), and its usage / billing stay – deleting never gives the quota back. The parent's last family
   is never deleted here (deleteAccount is for that). A family with content (kids, practice sets, other adults or kids'
   phones) needs a recent sign-in, like deleteAccount (RECENT_LOGIN_MIN – the phone signs in again first, then the family's
   name is typed back); an empty one (opened by mistake) goes with one question, no sign-in again (the owner's decision, 7.12).
   { dry: true } only counts what would go (the phone's warning). */
async function famContent(id, owner) {
  const ref = db.doc(`families/${id}`), cnt = async p => (await db.collection(p).count().get()).data().count;
  const k = await db.doc(`${ref.path}/fam/kids`).get();
  const [sets, phones, own] = await Promise.all([cnt(`${ref.path}/sets`), cnt(`${ref.path}/devices`), owner ? db.doc(`${ref.path}/members/${owner}`).get() : null]);
  const adults = (await cnt(`${ref.path}/members`)) - (own && own.exists ? 1 : 0);   // the other adults (an added family has its owner as a member too)
  return { kids: ((k.exists && k.data().list) || []).length, sets, adults, phones };
}
async function otherFamilyOf(uid, id) {
  const u = await db.doc(`users/${uid}`).get(), ud = u.exists ? u.data() : {};
  const ids = new Set([...(ud.ownFams || []), ...(ud.fams || [])].filter(x => typeof x === 'string' && famOk(x) && x !== id && x !== uid));
  for (const f of ids) {
    const fs = await db.doc(`families/${f}`).get(); if (!fs.exists || fs.data().kind === 'class') continue;
    if (fs.data().ownerUid === uid) return true;
    const m = await db.doc(`families/${f}/members/${uid}`).get(); if (m.exists && m.data().role !== 'tutor') return true;
  }
  if (id !== uid) {               // the first family counts while it is shown: kids or sets in it, or opened on purpose
    const o = await db.doc(`families/${uid}`).get();
    if (o.exists && (ud.ownFamKeep || (await famContent(uid)).kids || (await db.collection(`families/${uid}/sets`).limit(1).get()).size)) return true;
  }
  return false;
}
exports.deleteFamily = onCall({ region: 'europe-west1', invoker: 'public', timeoutSeconds: 300, maxInstances: 5 }, async function deleteFamily(request) {
  const auth = parentOnly(request), uid = auth.uid, d = request.data || {}, id = d.famId;
  if (!famOk(id)) throw new HttpsError('invalid-argument', 'bad_input');
  const ref = db.doc(`families/${id}`), fs = await ref.get();
  if (!fs.exists || fs.data().kind === 'class' || !(id === uid || fs.data().ownerUid === uid)) throw new HttpsError('permission-denied', 'not_owner', { reason: 'not_owner' });
  const what = await famContent(id, uid);
  if (d.dry === true) return { ...what, first: id === uid };
  if (!(await otherFamilyOf(uid, id))) throw new HttpsError('failed-precondition', 'last_family', { reason: 'last_family' });
  const empty = !what.kids && !what.sets && !what.adults && !what.phones;
  const age = Date.now() / 1000 - (auth.token.auth_time || 0) + (FAKE_OK() && typeof d.testAge === 'number' ? d.testAge : 0);   // testAge: the emulator only – an old sign-in
  if (!empty && !(age < RECENT_LOGIN_MIN * 60)) throw new HttpsError('failed-precondition', 'recent_login', { reason: 'recent_login' });
  const members = (await db.collection(`${ref.path}/members`).select().get()).docs.map(x => x.id), phones = await deviceUids(ref.path);
  if (id === uid) {
    // the first family: everything but the quota (usage, billing) – then a fresh document (new links), hidden on the phone
    for (const c of await ref.listCollections()) if (c.id !== 'usage' && c.id !== 'billing') await db.recursiveDelete(c);
    const o = fs.data();
    await ref.set({ inviteToken: hex(18), createdAt: o.createdAt || Date.now(), name: o.name || '', emptied: Date.now() });
    await db.doc(`users/${uid}`).set({ ownFamKeep: FieldValue.delete() }, { merge: true });
  } else {
    await db.recursiveDelete(ref);
    await db.doc(`users/${uid}`).set({ fams: FieldValue.arrayRemove(id), ownFams: FieldValue.arrayRemove(id) }, { merge: true });
  }
  await deleteWhere('shares', 'fam', id);   // the links shared from it (shareSet)
  await delPrefix(`families/${id}/`);       // the pages kept with its sets
  await PUSH().forget(null, [id]);   // its phones' notification tokens (went with the family) and its waiting messages
  await deleteAuthUsers(phones);
  for (const m of members) if (m !== uid) await db.doc(`users/${m}`).set({ fams: FieldValue.arrayRemove(id) }, { merge: true });
  SCOPES.delete(id);
  await serverLog({ fn: 'deleteFamily', kind: 'info', code: id === uid ? 'emptied' : 'ok', msg: `kids ${what.kids} · sets ${what.sets} · adults ${members.length} · phones ${phones.length}` });
  return { ok: true, emptied: id === uid, ...what };
});
exports.createClass = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 5 }, async function createClass(request) {
  const auth = parentOnly(request);
  const d = request.data || {};
  const teach = d.teach === 'private' ? 'private' : d.teach === 'class' ? 'class' : null;
  const name = typeof d.name === 'string' ? d.name.replace(/[<>]/g, '').trim().slice(0, 40) : '';
  const grade = Number.isInteger(d.grade) && d.grade >= 0 && d.grade <= 7 ? d.grade : null;
  const subject = typeof d.subject === 'string' ? d.subject.replace(/[<>]/g, '').trim().slice(0, 40) : '';
  if (!teach || !name || grade === null) throw new HttpsError('invalid-argument', 'bad_input');
  // the group's school year: the year whose 1.9 deletes its students – this school year or the next (in July–August: the next)
  const yrs = schoolYearsAt(Date.now()), yearEnds = yrs.choices.includes(d.yearEnds) ? d.yearEnds : yrs.def;
  const tref = db.doc(`teachers/${auth.uid}`), cref = db.collection('families').doc();      // a random 20-character id
  const tok = () => require('crypto').randomBytes(18).toString('hex');
  await db.runTransaction(async tx => {
    const t = await tx.get(tref), have = (t.exists && Array.isArray(t.data().classes)) ? t.data().classes : [];
    if (have.length >= MAX_CLASSES) throw new HttpsError('resource-exhausted', 'class_limit', { reason: 'class_limit', max: MAX_CLASSES });
    // the teacher's name is shown to the parents on the consent page; fam/info is all a student's phone reads of the group
    const teacherName = String(auth.token.name || (auth.token.email || '').split('@')[0] || '').replace(/[<>]/g, '').slice(0, 60);
    tx.set(cref, { kind: 'class', ownerUid: auth.uid, teacherName, teach, name, grade, subject, inviteToken: tok(), createdAt: Date.now(), yearEnds });
    tx.set(db.doc(`families/${cref.id}/fam/info`), { kind: 'class', teacher: teacherName, name, grade, subject });
    tx.set(tref, { classes: FieldValue.arrayUnion(cref.id), at: Date.now() }, { merge: true });
    tx.set(db.doc(`users/${auth.uid}`), { classes: FieldValue.arrayUnion(cref.id), roles: FieldValue.arrayUnion('teacher'), teach, worlds: FieldValue.arrayUnion(teach === 'private' ? 'private' : 'school') }, { merge: true });
  });
  return { classId: cref.id, yearEnds };
});

// A teacher's group goes: everything in it (students, progress, consents, requests, sets), and it leaves the teacher's
// count (teachers/{uid}) and list (users/{uid}.classes) – only here, so the count of 10 always comes down with it.
// the kid phones of a family or a group: their anonymous sign-in accounts (devices/{uid} – the document id is the phone's uid)
async function deviceUids(famPath) { return (await db.collection(`${famPath}/devices`).select().get()).docs.map(d => d.id); }
async function deleteAuthUsers(uids) {
  for (let i = 0; i < uids.length; i += 400) { const b = db.batch(); uids.slice(i, i + 400).forEach(u => b.delete(db.doc(`pairWait/${u}`))); await b.commit(); }   // (the phone's pairing record)
  const { getAuth } = require('firebase-admin/auth'); let failed = 0;
  for (let i = 0; i < uids.length; i += 1000) { const r = await getAuth().deleteUsers(uids.slice(i, i + 1000)); failed += r.failureCount; }
  if (failed) throw new Error(`auth users not deleted: ${failed}`);
}
// a whole group goes (deleteClass, deleteAccount): its documents, its students' phones' accounts, and it leaves the teacher's
// count (teachers/{uid}) and list (users/{uid}.classes) – the one place for it, so the count of 10 always comes down with it
async function wipeClass(id, ownerUid) {
  const ref = db.doc(`families/${id}`), phones = await deviceUids(ref.path);
  await db.recursiveDelete(ref);
  await Promise.all(['req', 'read'].map(k => db.doc(`joinLimits/g_${id}_${k}`).delete()));
  await deleteAuthUsers(phones);
  await db.doc(`teachers/${ownerUid}`).set({ classes: FieldValue.arrayRemove(id), at: Date.now() }, { merge: true });
  await db.doc(`users/${ownerUid}`).set({ classes: FieldValue.arrayRemove(id) }, { merge: true });
  return phones.length;
}
exports.deleteClass = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 5 }, async function deleteClass(request) {
  const auth = parentOnly(request);
  const id = request.data && request.data.classId;
  if (typeof id !== 'string' || !/^[A-Za-z0-9]{20}$/.test(id)) throw new HttpsError('invalid-argument', 'Missing group.');
  const ref = db.doc(`families/${id}`), f = await ref.get();
  if (!f.exists || f.data().kind !== 'class' || f.data().ownerUid !== auth.uid) throw new HttpsError('permission-denied', 'Not your group.');
  await wipeClass(id, auth.uid);
  return { ok: true };
});

/* The terms of use + the privacy policy: an adult approves them ONCE (and again only when a version changes). The record is
   the server's: users/{uid}.terms = { v, privacy, at } – the versions approved last – and users/{uid}/consentLog/{auto},
   one line per approval that is never changed: which version of each, when (the server's clock), in which app, how they
   signed in (and the phone's own time, for reference). Only the server writes them (firestore.rules); the adult reads them. */
const VER_OK = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
exports.acceptTerms = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 10 }, async function acceptTerms(request) {
  const auth = parentOnly(request), d = request.data || {};
  if (!VER_OK(d.terms) || !VER_OK(d.privacy)) throw new HttpsError('invalid-argument', 'bad_version');
  const now = Date.now(), app = d.app === 'teach' ? 'teach' : 'family', clientAt = Number.isFinite(d.clientAt) ? Math.round(d.clientAt) : null;
  const u = db.doc(`users/${auth.uid}`), b = db.batch();
  b.set(u, { terms: { v: d.terms, privacy: d.privacy, at: now } }, { merge: true });
  b.set(u.collection('consentLog').doc(), { terms: d.terms, privacy: d.privacy, at: now, app, provider: String(auth.token.firebase?.sign_in_provider || ''), clientAt });
  await b.commit();
  return { at: now };
});

/* Deleting an account – everything of this adult, on the server (the phone may not delete most of it): the own family with
   all in it (kids, sets, progress, phones, invitations, builds, usage, billing…) and its kids' phones' sign-in accounts; every
   group this adult teaches (as deleteClass); the teacher's record and quota; the account's own document; the memberships in
   other families (as a helper / a private tutor); the limits; bug reports and catalog suggestions they sent. Only when all of
   that went is the sign-in account deleted – a failure stops here and says so, nothing is left orphaned behind a deleted login.
   The sign-in must be recent (RECENT_LOGIN_MIN): the phone signs in again first. */
const RECENT_LOGIN_MIN = 10;
async function deleteWhere(col, field, val) {
  let n = 0;
  for (;;) { const q = await db.collection(col).where(field, '==', val).limit(300).get(); if (q.empty) return n;
    const b = db.batch(); q.docs.forEach(d => b.delete(d.ref)); await b.commit(); n += q.size; }
}
exports.deleteAccount = onCall({ region: 'europe-west1', invoker: 'public', timeoutSeconds: 540, maxInstances: 5 }, async function deleteAccount(request) {
  const auth = parentOnly(request), uid = auth.uid;
  if (!(Date.now() / 1000 - (auth.token.auth_time || 0) < RECENT_LOGIN_MIN * 60)) throw new HttpsError('failed-precondition', 'recent_login', { reason: 'recent_login' });
  const n = { classes: 0, phones: 0, memberships: 0, reports: 0 };
  // 1. the groups this adult teaches (by the group's own ownerUid – also one missing from users/{uid}.classes)
  // (and the families they added – createFamily: the same ownerUid, no kind; deleted with their kids' phones the same way)
  const added = [];
  for (const c of (await db.collection('families').where('ownerUid', '==', uid).get()).docs) { if (c.data().kind !== 'class') added.push(c.id); n.phones += await wipeClass(c.id, uid); if (c.data().kind === 'class') n.classes++; else n.families = (n.families || 0) + 1; }
  // 2. the own family (its id is the uid) and its kids' phones
  const own = db.doc(`families/${uid}`), ownPhones = await deviceUids(own.path);
  await db.recursiveDelete(own);
  await deleteAuthUsers(ownPhones); n.phones += ownPhones.length;
  for (const f of [uid, ...added]) await delPrefix(`families/${f}/`);   // the pages kept with the sets of the families that went
  // 3. memberships in other families: the account's list of families, and every invitation this account used
  const u = await db.doc(`users/${uid}`).get(), fams = new Set(((u.exists && u.data().fams) || []).filter(x => typeof x === 'string' && /^[A-Za-z0-9_-]{6,128}$/.test(x)));
  (await db.collectionGroup('invites').where('usedBy', '==', uid).get()).docs.forEach(d => fams.add(d.ref.parent.parent.id));
  fams.delete(uid);
  for (const f of fams) { const m = db.doc(`families/${f}/members/${uid}`); if ((await m.get()).exists) { await m.delete(); n.memberships++; } }
  // the notification tokens of this adult's phones in every family (the own family's went with it), and its waiting messages
  await PUSH().forget(uid, [uid, ...added]);
  // 4. the teacher's record and quota, the account's document, the limits, what they sent the app's team
  await db.recursiveDelete(db.doc(`teachers/${uid}`));
  await db.recursiveDelete(db.doc(`users/${uid}`));
  await Promise.all([db.doc(`bugLimits/${uid}`).delete(), db.doc(`joinLimits/${uid}`).delete()]);
  n.reports = await deleteWhere('bugReports', 'by', uid) + await deleteWhere('catalogSuggestions', 'by', uid);
  // the links this adult shared, those shared from the families that went (shareSet), and the share limits
  n.shares = await deleteWhere('shares', 'by', uid); for (const f of [uid, ...added]) n.shares += await deleteWhere('shares', 'fam', f);
  for (const k of ['share', 'read']) await db.doc(`shareLimits/${uid}_${k}`).delete();
  // 5. last: the sign-in account
  const { getAuth } = require('firebase-admin/auth');
  await getAuth().deleteUser(uid);
  await serverLog({ fn: 'deleteAccount', kind: 'info', code: 'ok', msg: `groups ${n.classes} · phones ${n.phones} · memberships ${n.memberships} · reports ${n.reports}` });
  return { ok: true, ...n };
});

/* ---------- parents' consent for a teacher's group (stage 2) ----------
   The teacher sends ONE link for the group (/?join=<classId>.<code>, 30 days, can be closed or replaced). A parent opens it
   with no account (anonymous sign-in), reads the letter, fills the form and signs with a finger → requestJoin keeps a
   pending request (families/{c}/joinReqs/{id}) and gives back a secret status key (the parent's own link
   /?req=<classId>.<id>.<key>; only its hash is kept). Only the teacher's approval (approveJoin) makes a student
   (fam/kids + kidpub/{kid}) and the consent (consents/{kid}, status 'digital') – the teacher never types in a student
   list, and there are no paper forms. The approved parent then connects the kid's phone from the status page (the
   phone shows a barcode, the parent scans it – pairApprove with the status key). Without such a consent no kid phone
   can be connected. The parent or the teacher can withdraw it (revokeConsent): the student's progress and
   phones go. Everything here is written by the server only. */
const JOIN_DAYS = 30, MAX_STUDENTS = 40, MAX_PENDING = 60, REQ_PER_HOUR = 5;
// per group too (not only per phone): new requests, and the pages a link opens (the letter, a parent's status)
const GROUP_REQ_PER_HOUR = 20, GROUP_READS_PER_HOUR = 300;
async function groupLimit(classId, kind, max) {
  if (!classIdOk(classId)) return;
  const ref = db.doc(`joinLimits/g_${classId}_${kind}`);
  await db.runTransaction(async tx => { const l = await tx.get(ref), now = Date.now(), t = ((l.exists && l.data().t) || []).filter(x => now - x < 36e5);
    if (t.length >= max) throw new HttpsError('resource-exhausted', 'too_many', { reason: 'too_many' });
    tx.set(ref, { t: [...t, now] }); });
}
// App Check (only a real copy of the app may call these): ready, off until it is set up in the Firebase console (see CLAUDE.md)
const APP_CHECK = false;
const KID_COLORS = ['#2F6BFF', '#FF5C8A', '#24C78E', '#F2A63B', '#B9A7FF', '#14A774', '#E5484D'];
const hex = n => require('crypto').randomBytes(n).toString('hex');
const sha = s => require('crypto').createHash('sha256').update(String(s)).digest('hex');
const txt = (v, n) => typeof v === 'string' ? v.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n) : '';
const classIdOk = id => typeof id === 'string' && /^[A-Za-z0-9]{20}$/.test(id);
const kidIdOk = id => typeof id === 'string' && /^[A-Za-z0-9_-]{2,40}$/.test(id);
function signedIn(request) { if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in first.'); return request.auth; }
// only the group's own teacher – not the app's admins (they have no way into a group's link, requests or consents)
async function teacherOf(auth, classId) {
  if (!classIdOk(classId)) throw new HttpsError('invalid-argument', 'Missing group.');
  const ref = db.doc(`families/${classId}`), f = await ref.get();
  if (!f.exists || f.data().kind !== 'class' || f.data().ownerUid !== auth.uid) throw new HttpsError('permission-denied', 'Not your group.');
  return { ref, d: f.data() };
}
async function groupByLink(classId, code) {
  if (!classIdOk(classId) || typeof code !== 'string' || !/^[a-f0-9]{8,40}$/.test(code)) throw new HttpsError('failed-precondition', 'link_bad', { reason: 'link_bad' });
  const [f, l] = await Promise.all([db.doc(`families/${classId}`).get(), db.doc(`families/${classId}/joinLink/main`).get()]);
  if (!f.exists || f.data().kind !== 'class' || !l.exists || l.data().code !== code) throw new HttpsError('failed-precondition', 'link_bad', { reason: 'link_bad' });
  if (!l.data().open) throw new HttpsError('failed-precondition', 'link_closed', { reason: 'link_closed' });
  if (l.data().exp < Date.now()) throw new HttpsError('failed-precondition', 'link_expired', { reason: 'link_expired' });
  return f.data();
}
// a signature: a small PNG (≤ ~20KB) drawn on a transparent canvas – a blank one (every pixel transparent) is refused
function sigOk(sig) {
  if (typeof sig !== 'string' || !sig.startsWith('data:image/png;base64,') || sig.length > 28000) return false;
  try {
    const b = Buffer.from(sig.slice(22), 'base64');
    if (b.readUInt32BE(12) !== 0x49484452) return false;                      // IHDR
    const w = b.readUInt32BE(16), h = b.readUInt32BE(20), depth = b[24], type = b[25];
    if (w < 50 || h < 20 || w > 1200 || h > 600 || depth !== 8 || type !== 6) return false;   // 8-bit RGBA
    const parts = []; let o = 8;
    while (o + 8 <= b.length) { const len = b.readUInt32BE(o), kind = b.toString('ascii', o + 4, o + 8); if (kind === 'IDAT') parts.push(b.subarray(o + 8, o + 8 + len)); o += 12 + len; }
    const raw = require('zlib').inflateSync(Buffer.concat(parts)), row = 1 + w * 4;
    let ink = 0;
    for (let y = 0; y < h && ink < 30; y++) for (let x = 1; x < row; x++) if (raw[y * row + x]) { ink++; if (ink >= 30) break; }
    return ink >= 30;
  } catch (_) { return false; }
}
// a request that is over (approved / rejected / withdrawn / revoked) keeps no names, no way to reach the parent, no signature
// and not who sent it: only its status, when, the student it became, the key's hash (the parent's status page) and the letter's
// version. The names live on in the student and the consent (approved), or nowhere (the rest).
const REQ_STRIP = () => ({ parentName: FieldValue.delete(), kidName: FieldValue.delete(), contact: FieldValue.delete(), sig: FieldValue.delete(), by: FieldValue.delete() });
const JOINREQ_PENDING_DAYS = 30, JOINREQ_DONE_DAYS = 90;
function letterVOk(v) { return typeof v === 'string' && /^[0-9]{1,2}\.[0-9]{1,2}$/.test(v); }
async function newStudent(tx, ref, d, kidName, consent) {
  const kidsRef = db.doc(`${ref.path}/fam/kids`), ks = await tx.get(kidsRef), list = (ks.exists && Array.isArray(ks.data().list)) ? ks.data().list : [];
  if (list.length >= MAX_STUDENTS) throw new HttpsError('resource-exhausted', 'class_full', { reason: 'class_full', max: MAX_STUDENTS });
  const id = 'k' + hex(5), kid = { id, name: txt(kidName, 30), grade: Number.isInteger(d.grade) ? core.gradeIx(d.grade) : 0, color: KID_COLORS[list.length % KID_COLORS.length] };
  return { id, kid, list, kidsRef, consent };
}
function writeStudent(tx, ref, s) {
  tx.set(s.kidsRef, { list: [...s.list, s.kid] });
  tx.set(db.doc(`${ref.path}/kidpub/${s.id}`), { list: [s.kid] });
  tx.set(db.doc(`${ref.path}/consents/${s.id}`), s.consent);
}

// the teacher's group link: get (made the first time), new (the old one stops working), close, open
exports.joinLink = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 5 }, async function joinLink(request) {
  const auth = parentOnly(request); const { classId, action = 'get' } = request.data || {};
  const { ref } = await teacherOf(auth, classId);
  const lref = db.doc(`${ref.path}/joinLink/main`);
  return db.runTransaction(async tx => {
    const l = await tx.get(lref), now = Date.now(); let d = l.exists ? l.data() : null;
    const fresh = () => ({ code: hex(8), exp: now + JOIN_DAYS * 864e5, open: true, at: now });
    if (!d || action === 'new' || (action === 'open' && d.exp < now)) d = fresh();
    else if (action === 'close') d = { ...d, open: false };
    else if (action === 'open') d = { ...d, open: true };
    tx.set(lref, d);
    return { code: d.code, exp: d.exp, open: d.open };
  });
});

// what a parent sees before signing: the teacher, the group (a closed / old / wrong link: refused)
exports.joinInfo = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 10, enforceAppCheck: APP_CHECK }, async function joinInfo(request) {
  signedIn(request); const { classId, code } = request.data || {};
  await groupLimit(classId, 'read', GROUP_READS_PER_HOUR);
  const d = await groupByLink(classId, code);
  return { teacher: d.teacherName || '', name: d.name || '', grade: d.grade, subject: d.subject || '', teach: d.teach };
});

// a parent's request: the letter's version, the parent's and the kid's names, a way to reach them (optional), the signature
exports.requestJoin = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 10, enforceAppCheck: APP_CHECK }, async function requestJoin(request) {
  const auth = signedIn(request); const r = request.data || {};
  const d = await groupByLink(r.classId, r.code);
  const parentName = txt(r.parentName, 60), kidName = txt(r.kidName, 30), contact = txt(r.contact, 80);
  if (parentName.length < 2 || kidName.length < 2 || r.agree !== true || !letterVOk(r.letterV)) throw new HttpsError('invalid-argument', 'bad_input', { reason: 'bad_input' });
  if (!sigOk(r.sig)) throw new HttpsError('invalid-argument', 'no_signature', { reason: 'no_signature' });
  // at most REQ_PER_HOUR requests an hour from one phone, and MAX_PENDING waiting in a group
  const lim = db.doc(`joinLimits/${auth.uid}`);
  await db.runTransaction(async tx => { const l = await tx.get(lim), now = Date.now(), t = ((l.exists && l.data().t) || []).filter(x => now - x < 36e5);
    if (t.length >= REQ_PER_HOUR) throw new HttpsError('resource-exhausted', 'too_many', { reason: 'too_many' });
    tx.set(lim, { t: [...t, now] }); });
  await groupLimit(r.classId, 'req', GROUP_REQ_PER_HOUR);
  const reqs = db.collection(`families/${r.classId}/joinReqs`);
  const waiting = (await reqs.where('status', '==', 'pending').count().get()).data().count;
  if (waiting >= MAX_PENDING) throw new HttpsError('resource-exhausted', 'too_many_waiting', { reason: 'too_many_waiting' });
  const key = hex(18), ref = reqs.doc();
  await ref.set({ parentName, kidName, contact, sig: r.sig, letterV: r.letterV, at: Date.now(), status: 'pending', keyHash: sha(key), by: auth.uid });
  return { reqId: ref.id, statusKey: key, teacher: d.teacherName || '', name: d.name || '' };
});

// the parent's own status page (with the secret key): waiting / approved (+ the student's id: the page connects the kid's phone) / rejected (+ why) / withdrawn
exports.joinStatus = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 10, enforceAppCheck: APP_CHECK }, async function joinStatus(request) {
  signedIn(request); const { classId, reqId, statusKey } = request.data || {};
  await groupLimit(classId, 'read', GROUP_READS_PER_HOUR);
  const nf = () => new HttpsError('not-found', 'not_found', { reason: 'not_found' });
  if (!classIdOk(classId) || typeof reqId !== 'string' || !/^[A-Za-z0-9]{20}$/.test(reqId) || typeof statusKey !== 'string') throw nf();
  const [q, f] = await Promise.all([db.doc(`families/${classId}/joinReqs/${reqId}`).get(), db.doc(`families/${classId}`).get()]);
  if (!q.exists || !f.exists || q.data().keyHash !== sha(statusKey)) throw nf();
  const R = q.data(), F = f.data(), out = { status: R.status, kidName: R.kidName || '', parentName: R.parentName || '', teacher: F.teacherName || '', name: F.name || '', at: R.at, letterV: R.letterV };
  if (R.status === 'approved' && R.kidId && !out.kidName) { const kp = await db.doc(`families/${classId}/kidpub/${R.kidId}`).get(); out.kidName = ((kp.exists && kp.data().list) || [])[0]?.name || ''; }   // (the request keeps no names once approved)
  if (R.status === 'rejected') out.reason = R.reason || '';
  if (R.status === 'approved' && R.kidId) { out.kidId = R.kidId;
    out.phones = (await db.collection(`families/${classId}/devices`).where('kid', '==', R.kidId).get()).docs.filter(d => d.data().v === 2).map(d => ({ uid: d.id, ua: d.data().ua || '', at: d.data().at || 0 })); }
  return out;
});

// the teacher approves: a new student (with the consent) – or one more parent of a student already there
exports.approveJoin = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 5 }, async function approveJoin(request) {
  const auth = parentOnly(request); const { classId, reqId, attachTo } = request.data || {};
  const { ref } = await teacherOf(auth, classId);
  if (typeof reqId !== 'string' || !/^[A-Za-z0-9]{20}$/.test(reqId)) throw new HttpsError('invalid-argument', 'Missing request.');
  const qref = db.doc(`${ref.path}/joinReqs/${reqId}`);
  return db.runTransaction(async tx => {
    const [q, f] = await Promise.all([tx.get(qref), tx.get(ref)]);
    if (!q.exists || q.data().status !== 'pending') throw new HttpsError('failed-precondition', 'not_pending', { reason: 'not_pending' });
    const R = q.data(), now = Date.now(), parent = { parentName: R.parentName, contact: R.contact || '', sig: R.sig, letterV: R.letterV, at: R.at, reqId, approvedAt: now };
    let kidId;
    if (attachTo) {                                            // a second parent of the same student
      if (!kidIdOk(attachTo)) throw new HttpsError('invalid-argument', 'Missing student.');
      const cref = db.doc(`${ref.path}/consents/${attachTo}`), c = await tx.get(cref);
      if (!c.exists || c.data().status !== 'digital') throw new HttpsError('failed-precondition', 'no_student', { reason: 'no_student' });
      tx.update(cref, { parents: FieldValue.arrayUnion(parent) }); kidId = attachTo;
    } else {
      const s = await newStudent(tx, ref, f.data(), R.kidName, { status: 'digital', letterV: R.letterV, at: R.at, parentName: R.parentName, contact: R.contact || '', sig: R.sig, reqId, approvedBy: auth.uid, approvedAt: now, parents: [parent] });
      writeStudent(tx, ref, s); kidId = s.id;
    }
    tx.update(qref, { status: 'approved', kidId, doneAt: now, ...REQ_STRIP() });   // the names and the signature stay with the consent only
    return { kidId };
  });
});

exports.rejectJoin = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 5 }, async function rejectJoin(request) {
  const auth = parentOnly(request); const { classId, reqId, reason } = request.data || {};
  const { ref } = await teacherOf(auth, classId);
  if (typeof reqId !== 'string' || !/^[A-Za-z0-9]{20}$/.test(reqId)) throw new HttpsError('invalid-argument', 'Missing request.');
  const qref = db.doc(`${ref.path}/joinReqs/${reqId}`), q = await qref.get();
  if (!q.exists || q.data().status !== 'pending') throw new HttpsError('failed-precondition', 'not_pending', { reason: 'not_pending' });
  await qref.update({ status: 'rejected', reason: txt(reason, 200), doneAt: Date.now(), ...REQ_STRIP() });   // nothing of a rejected request is kept
  return { ok: true };
});

// withdrawn – by the parent (the status key) or the teacher: the student's progress and phones go; a waiting request
// is simply withdrawn. The consent record keeps who and when, not the signatures.
async function dropStudent(classId, kidId, by) {
  const ref = db.doc(`families/${classId}`), now = Date.now();
  const devs = await db.collection(`${ref.path}/devices`).where('kid', '==', kidId).get();
  const reqs = await db.collection(`${ref.path}/joinReqs`).where('kidId', '==', kidId).get();
  const sets = await db.collection(`${ref.path}/sets`).where('set.kidId', '==', kidId).get();   // the student's practice sets carry the name
  const asg = await db.collection(`${ref.path}/sets`).where(new FieldPath('set', 'toMap', kidId), '==', true).get();   // assignments given to this student
  await db.runTransaction(async tx => {
    const kidsRef = db.doc(`${ref.path}/fam/kids`), ks = await tx.get(kidsRef);
    const list = ((ks.exists && ks.data().list) || []).filter(k => k && k.id !== kidId);
    tx.set(kidsRef, { list });
    tx.delete(db.doc(`${ref.path}/kidpub/${kidId}`));
    tx.delete(db.doc(`${ref.path}/progress/${kidId}`));
    tx.delete(db.doc(`${ref.path}/notes/${kidId}`));               // the teacher's private notes
    tx.delete(db.doc(`${ref.path}/sched/${kidId}`));               // the private group's fixed lessons
    devs.docs.forEach(d => tx.delete(d.ref));
    sets.docs.forEach(d => tx.delete(d.ref));
    asg.docs.forEach(d => { if (sets.docs.some(x => x.id === d.id)) return; const x = (d.data() || {}).set || {};
      tx.update(d.ref, new FieldPath('set', 'toMap', kidId), FieldValue.delete(), ...(Array.isArray(x.to) ? ['set.to', FieldValue.arrayRemove(kidId)] : [])); });
    reqs.docs.forEach(d => tx.update(d.ref, { status: 'revoked', doneAt: now, ...REQ_STRIP() }));
    tx.set(db.doc(`${ref.path}/consents/${kidId}`), { status: 'revoked', revokedBy: by, revokedAt: now });
  });
  await deleteAuthUsers(devs.docs.map(d => d.id));                 // the student's phones' sign-in accounts
}
exports.revokeConsent = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 5 }, async function revokeConsent(request) {
  const auth = signedIn(request); const { classId, kidId, reqId, statusKey } = request.data || {};
  if (statusKey) {                                             // the parent, from the status page
    if (!classIdOk(classId) || typeof reqId !== 'string' || !/^[A-Za-z0-9]{20}$/.test(reqId)) throw new HttpsError('not-found', 'not_found', { reason: 'not_found' });
    const qref = db.doc(`families/${classId}/joinReqs/${reqId}`), q = await qref.get();
    if (!q.exists || q.data().keyHash !== sha(statusKey)) throw new HttpsError('not-found', 'not_found', { reason: 'not_found' });
    const R = q.data();
    if (R.status === 'pending') { await qref.update({ status: 'withdrawn', doneAt: Date.now(), ...REQ_STRIP() }); return { ok: true }; }
    if (R.status !== 'approved' || !R.kidId) return { ok: true };
    await dropStudent(classId, R.kidId, 'parent');
    return { ok: true };
  }
  const a = parentOnly(request); await teacherOf(a, classId);   // the teacher takes a student out of the group
  if (!kidIdOk(kidId)) throw new HttpsError('invalid-argument', 'Missing student.');
  await dropStudent(classId, kidId, 'teacher');
  return { ok: true };
});

/* ---------- connecting a kid's phone (like WhatsApp's "linked devices") ----------
   No link and no secret that travels: the kid's phone (an anonymous sign-in) asks for a code (pairOpen) and shows it as a
   barcode + 8 characters; a full adult of the family – the founding parent or an admin, never a helper or a tutor – scans or
   types it in the app, sees which phone asked (pairLook) and approves (pairApprove). Only then the server writes
   families/{f}/devices/{uid} = { kid, at, ua, by, v: 2 } – the rules let no phone write it, and a device doc without v: 2
   (a phone that joined with the old kid link) opens nothing. A group: the approved parent does the same from the status page
   (the request's key instead of an account), and only with a consent.
   pairCodes/{sha(code)} – a code's hash → the phone that asked, 5 minutes, single use.
   pairWait/{uid}        – what the phone itself reads: { exp } while it waits, then { ok, fam, kid } (kept while connected,
                           so a phone that moves to another family leaves the one before).
   pairLimits/{key}      – how often: a phone, an address (its hash), an adult, a family. */
const PAIR_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no 0/O, 1/I/L
const PAIR_LEN = 8, PAIR_MIN = 5, MAX_PHONES = 4, PAIR_OLD_DAYS = 30;
const PAIR_PER_PHONE = 40, PAIR_PER_IP = 300, PAIR_TRIES_ADULT = 40, PAIR_TRIES_FAMILY = 80;   // an hour
const pairCodeOk = c => typeof c === 'string' && c.length === PAIR_LEN && [...c].every(x => PAIR_ABC.includes(x));
const pairNorm = c => typeof c === 'string' ? c.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
const pairBad = () => new HttpsError('failed-precondition', 'code_bad', { reason: 'code_bad' });   // wrong, used or expired – one answer
async function pairLimit(key, max) {
  const ref = db.doc(`pairLimits/${key}`);
  await db.runTransaction(async tx => { const l = await tx.get(ref), now = Date.now(), t = ((l.exists && l.data().t) || []).filter(x => now - x < 36e5);
    if (t.length >= max) throw new HttpsError('resource-exhausted', 'too_many', { reason: 'too_many' });
    tx.set(ref, { t: [...t, now], at: now }); });
}
// the phone's short label, from the request itself (never text the phone sends): "Android · Chrome", "iPhone · Safari"
function phoneLabel(ua) {
  ua = String(ua || '');
  const os = /iPad/.test(ua) ? 'iPad' : /iPhone|iPod/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : '';
  const br = /EdgA?\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return [os, br].filter(Boolean).join(' · ').slice(0, 40);
}
// the kid's phone asks for a code (a new one replaces the one before)
exports.pairOpen = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 10, enforceAppCheck: APP_CHECK }, async function pairOpen(request) {
  const auth = signedIn(request);
  if (auth.token.firebase?.sign_in_provider !== 'anonymous') throw new HttpsError('permission-denied', 'not_a_kid_phone', { reason: 'not_a_kid_phone' });   // an adult's account never becomes a kid's phone
  // a phone that was disconnected lost its account, but its sign-in lives on for up to an hour: it gets a new one first
  if (!(await require('firebase-admin/auth').getAuth().getUser(auth.uid).catch(e => e && e.code === 'auth/user-not-found' ? null : true))) throw new HttpsError('permission-denied', 'not_a_kid_phone', { reason: 'not_a_kid_phone' });
  const raw = request.rawRequest || {}, ip = String((raw.headers && raw.headers['x-forwarded-for']) || raw.ip || '').split(',')[0].trim();
  await pairLimit(`p_${auth.uid}`, PAIR_PER_PHONE);
  if (ip) await pairLimit(`i_${sha(ip).slice(0, 24)}`, PAIR_PER_IP);
  const ua = phoneLabel(raw.headers && raw.headers['user-agent']), now = Date.now(), exp = now + PAIR_MIN * 60000;
  const wref = db.doc(`pairWait/${auth.uid}`);
  for (let i = 0; i < 4; i++) {
    const code = Array.from({ length: PAIR_LEN }, () => PAIR_ABC[require('crypto').randomInt(PAIR_ABC.length)]).join(''), h = sha(code), cref = db.doc(`pairCodes/${h}`);
    const ok = await db.runTransaction(async tx => {
      const [c, w] = await Promise.all([tx.get(cref), tx.get(wref)]);
      if (c.exists && c.data().exp > now) return false;                                   // (taken – another code)
      const old = w.exists ? w.data() : {};
      // still connected (the phone only lost its own mark)? only while its device doc is really there
      const still = !!(old.ok && old.fam && /^[A-Za-z0-9_-]{6,128}$/.test(old.fam)) && (d => d.exists && d.data().v === 2 && d.data().kid === old.kid)(await tx.get(db.doc(`families/${old.fam}/devices/${auth.uid}`)));
      if (old.h && old.h !== h) tx.delete(db.doc(`pairCodes/${old.h}`));
      tx.set(cref, { uid: auth.uid, exp, at: now, ua });
      tx.set(wref, { ...(still ? { ok: true, fam: old.fam, kid: old.kid, at: old.at || now } : { at: now }), h, exp });
      return true; });
    if (ok) return { code, exp, min: PAIR_MIN };
  }
  throw new HttpsError('unavailable', 'try_again', { reason: 'try_again' });
});
// who may connect a phone, and to which kid: a full adult of a family (its kid by id) – or, in a group, the approved parent
// with the status key of the request (only that request's own student)
async function pairWho(request) {
  const auth = signedIn(request), d = request.data || {};
  if (d.classId || d.statusKey) {
    const nf = () => new HttpsError('not-found', 'not_found', { reason: 'not_found' });
    if (!classIdOk(d.classId) || typeof d.reqId !== 'string' || !/^[A-Za-z0-9]{20}$/.test(d.reqId) || typeof d.statusKey !== 'string') throw nf();
    await groupLimit(d.classId, 'read', GROUP_READS_PER_HOUR);
    const q = await db.doc(`families/${d.classId}/joinReqs/${d.reqId}`).get();
    if (!q.exists || q.data().keyHash !== sha(d.statusKey) || q.data().status !== 'approved' || !q.data().kidId) throw nf();
    return { auth, famId: d.classId, kid: q.data().kidId, by: 'parent', cls: true, lim: [`r_${d.reqId}`, `f_${d.classId}`] };
  }
  parentOnly(request);
  const famId = d.famId;
  if (typeof famId !== 'string' || !/^[A-Za-z0-9_-]{6,128}$/.test(famId)) throw new HttpsError('invalid-argument', 'Missing family.');
  const f = await db.doc(`families/${famId}`).get();
  if (!f.exists || f.data().kind === 'class') throw new HttpsError('permission-denied', 'not_allowed', { reason: 'not_allowed' });
  if (auth.uid !== famId) { const m = await db.doc(`families/${famId}/members/${auth.uid}`).get();
    if (!m.exists || m.data().role !== 'admin') throw new HttpsError('permission-denied', 'not_allowed', { reason: 'not_allowed' }); }
  return { auth, famId, kid: d.kid, by: auth.uid, cls: false, lim: [`a_${auth.uid}`, `f_${famId}`] };
}
async function pairTry(who) { await pairLimit(who.lim[0], PAIR_TRIES_ADULT); await pairLimit(who.lim[1], PAIR_TRIES_FAMILY); }
// which phone asked: only its label and how long ago
exports.pairLook = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 10 }, async function pairLook(request) {
  const who = await pairWho(request), code = pairNorm((request.data || {}).code);
  await pairTry(who);
  if (!pairCodeOk(code)) throw pairBad();
  const c = await db.doc(`pairCodes/${sha(code)}`).get(), now = Date.now();
  if (!c.exists || c.data().exp < now) throw pairBad();
  return { ua: c.data().ua || '', ago: Math.max(0, Math.round((now - c.data().at) / 1000)) };
});
exports.pairApprove = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 10 }, async function pairApprove(request) {
  const who = await pairWho(request), code = pairNorm((request.data || {}).code), { famId, kid } = who;
  await pairTry(who);
  if (!kidIdOk(kid)) throw new HttpsError('invalid-argument', 'Missing kid.');
  if (!pairCodeOk(code)) throw pairBad();
  const fref = db.doc(`families/${famId}`), cref = db.doc(`pairCodes/${sha(code)}`), now = Date.now();
  const out = await db.runTransaction(async tx => {
    const c = await tx.get(cref);
    if (!c.exists || c.data().exp < now) throw pairBad();
    const phone = c.data().uid, wref = db.doc(`pairWait/${phone}`), dref = db.doc(`${fref.path}/devices/${phone}`);
    const [w, kidsDoc, consent, phones] = await Promise.all([tx.get(wref), who.cls ? tx.get(db.doc(`${fref.path}/kidpub/${kid}`)) : tx.get(db.doc(`${fref.path}/fam/kids`)),
      who.cls ? tx.get(db.doc(`${fref.path}/consents/${kid}`)) : null, tx.get(db.collection(`${fref.path}/devices`).where('kid', '==', kid))]);
    if (!((kidsDoc.exists && kidsDoc.data().list) || []).some(k => k && k.id === kid)) throw new HttpsError('failed-precondition', 'no_kid', { reason: 'no_kid' });
    if (who.cls && !(consent.exists && consent.data().status === 'digital')) throw new HttpsError('failed-precondition', 'no_consent', { reason: 'no_consent' });
    let mine = phones.docs.filter(x => x.data().v === 2 && x.id !== phone), replaced = null;
    if (mine.length >= MAX_PHONES) {
      // 14.12: a kid's phone that lost its storage comes back with a new sign-in – its old connection still counted. A phone of the
      // same kind (the same ua) takes the place of the oldest one of that kind – one each time, never without a new connection
      // (two real phones of one kind may be there); none of that kind → too many phones, as before
      const ua0 = c.data().ua || '', same = ua0 ? mine.filter(x => (x.data().ua || '') === ua0).sort((a, b) => (a.data().at || 0) - (b.data().at || 0)) : [];
      if (!same.length) throw new HttpsError('resource-exhausted', 'too_many_phones', { reason: 'too_many_phones', max: MAX_PHONES });
      replaced = same[0].id; tx.delete(same[0].ref); mine = mine.filter(x => x.id !== replaced);
    }
    const old = w.exists ? w.data() : {};
    if (old.ok && old.fam && old.fam !== famId && /^[A-Za-z0-9_-]{6,128}$/.test(old.fam)) tx.delete(db.doc(`families/${old.fam}/devices/${phone}`));   // the phone leaves the family before
    tx.set(dref, { kid, at: now, ua: c.data().ua || '', by: who.by, v: 2 });
    tx.delete(cref);
    tx.set(wref, { ok: true, fam: famId, kid, at: now });
    // the same kind of phone connected again within 3 days (12.12: a kid's iPhone browser forgot its connection) – counted, never named
    const ua = c.data().ua || '', twin = ua ? mine.filter(x => (x.data().ua || '') === ua && now - (x.data().at || 0) < 3 * 864e5).map(x => x.data().at || 0) : [];
    return { ua, phones: mine.length + 1, again: twin.length ? Math.round((now - Math.max(...twin)) / 36e5) : null, replaced };
  });
  const gone = out.replaced; delete out.replaced;
  if (gone) { await phoneGone(famId, gone); out.replaced = 1;
    await serverLog({ fn: 'pairApprove', kind: 'info', code: 'replaced', msg: `a kid phone took the place of the same kind's old connection (${out.ua || '?'})${who.cls ? ' · group' : ''}` }); }
  if (out.again !== null) await serverLog({ fn: 'pairApprove', kind: 'info', code: 'again', msg: `חיבור חוזר של אותו סוג טלפון אחרי ${out.again} שעות (${out.ua})` });
  await serverLog({ fn: 'pairApprove', kind: 'info', code: 'paired', msg: `a kid phone was connected (${out.ua || '?'}) – ${out.phones} of ${MAX_PHONES}${who.cls ? ' · group' : ''}` });
  return { ok: true, ...out, max: MAX_PHONES };
});
// a phone whose device doc of this family was deleted: its pairing record (when it is this family's) and its sign-in account –
// only an anonymous one that is in no other family (a phone that moved keeps working there). unpairDevice / pairApprove (replaced)
async function phoneGone(famId, phone) {
  const w = await db.doc(`pairWait/${phone}`).get();
  if (w.exists && (!w.data().ok || w.data().fam === famId)) await w.ref.delete();
  try { const { getAuth } = require('firebase-admin/auth'); const u = await getAuth().getUser(phone);
    const moved = w.exists && w.data().ok && w.data().fam !== famId;
    if (!u.providerData.length && !moved) await getAuth().deleteUser(phone); } catch (_) {}
}
// one phone is disconnected: its device doc, its pairing record and its anonymous sign-in account
exports.unpairDevice = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 10 }, async function unpairDevice(request) {
  const who = await pairWho(request), phone = (request.data || {}).uid;
  if (typeof phone !== 'string' || !/^[A-Za-z0-9_-]{6,128}$/.test(phone)) throw new HttpsError('invalid-argument', 'Missing phone.');
  const dref = db.doc(`families/${who.famId}/devices/${phone}`), d = await dref.get();
  if (!d.exists || (who.cls && d.data().kid !== who.kid)) throw new HttpsError('not-found', 'not_found', { reason: 'not_found' });
  await dref.delete(); await phoneGone(who.famId, phone);
  await serverLog({ fn: 'unpairDevice', kind: 'info', code: 'unpaired', msg: `a kid phone was disconnected (${d.data().ua || (d.data().v === 2 ? '?' : 'joined by the old link')})${who.cls ? ' · group' : ''}` });
  return { ok: true };
});
// every night: codes and waits that are over; and, 30 days after the switch to pairing (the first night this ran), the
// device docs of phones that joined with the old kid link and never paired again – with their anonymous accounts
async function cleanPairing(now) {
  let n = 0;
  for (const col of ['pairCodes', 'pairWait', 'pairLimits']) {
    const q = col === 'pairLimits' ? db.collection(col).where('at', '<', now - 2 * 36e5) : db.collection(col).where('exp', '<', now);
    for (;;) { const s = await q.limit(400).get(), docs = s.docs.filter(d => col !== 'pairWait' || !d.data().ok); if (!s.size) break;
      const b = db.batch(); docs.forEach(d => b.delete(d.ref)); s.docs.filter(d => !docs.includes(d)).forEach(d => b.update(d.ref, { exp: FieldValue.delete(), h: FieldValue.delete() }));
      await b.commit(); n += docs.length; if (s.size < 400) break; }
  }
  const sw = db.doc('meta/pairSwitch'), m = await sw.get();
  if (!m.exists) { await sw.set({ at: now }); return n; }
  if (m.data().done || now - m.data().at < PAIR_OLD_DAYS * 864e5) return n;
  let last = null, old = 0;
  for (;;) { let q = db.collection('families').orderBy(FieldPath.documentId()).select().limit(200); if (last) q = q.startAfter(last);
    const fs = await q.get(); if (!fs.size) break; last = fs.docs[fs.size - 1];
    for (const f of fs.docs) { const s = await db.collection(`${f.ref.path}/devices`).get();
    const gone = s.docs.filter(d => d.data().v !== 2);
    if (gone.length) { const b = db.batch(); gone.forEach(d => b.delete(d.ref)); await b.commit();
      const { getAuth } = require('firebase-admin/auth'), anon = [];
      for (const d of gone) { try { const u = await getAuth().getUser(d.id); if (!u.providerData.length && !(await db.doc(`pairWait/${d.id}`).get()).data()?.ok) anon.push(d.id); } catch (_) {} }
      if (anon.length) await getAuth().deleteUsers(anon);
      old += gone.length; } }
    if (fs.size < 200) break; }
  await sw.set({ done: now, old }, { merge: true });
  return n + old;
}

// Every AI call is part of a build (buildId) or a small edit counted in the monthly "light" calls.
async function claimCall(admin, uid, famId, buildId) {
  if (admin) return;
  if (uid) await checkFamily(uid, famId);
  await db.runTransaction(async (tx) => {
    if (buildId) {
      const ref = db.doc(`families/${famId}/builds/${buildId}`), bd = await tx.get(ref);
      const d = bd.data();
      if (!bd.exists || d.status !== 'running' || Date.now() - d.at > buildHours(d) * 36e5) throw new HttpsError('failed-precondition', 'build_closed', { reason: 'build_closed' });
      if (d.calls >= (d.maxCalls || BUILD_CALLS)) throw new HttpsError('resource-exhausted', 'build_calls', { reason: 'build_calls' });
      tx.update(ref, { calls: FieldValue.increment(1) });
    } else {
      const ref = (await scopeOf(famId)).usage(), u = await tx.get(ref);
      if ((u.data()?.light || 0) >= LIGHT_CALLS) throw new HttpsError('resource-exhausted', 'light', { reason: 'light', limit: LIGHT_CALLS });
      tx.set(ref, { light: FieldValue.increment(1), month: monthKey() }, { merge: true });
    }
  });
}

// Admin: the registered accounts – name, email, dates, sign-in type. No kids, no practice sets, no progress.
exports.adminUsers = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 3 }, async function adminUsers(request) {
  const auth = parentOnly(request);
  if (!isAdminUser(auth)) throw new HttpsError('permission-denied', 'Admins only.');
  await serverLog({ fn: 'adminUsers', kind: 'admin', code: 'ok', msg: `the accounts list was read by admin ${auth.uid}` });   // every look at the accounts list is kept
  const { getAuth } = require('firebase-admin/auth');
  const parents = [], month = monthKey(); let kidDevices = 0, token;
  do {
    const page = await getAuth().listUsers(1000, token); token = page.pageToken;
    for (const u of page.users) {
      const prov = (u.providerData[0] || {}).providerId || 'anonymous';
      if (prov === 'anonymous' || !u.email) { kidDevices++; continue; }      // a kid's phone (joined with a kid link)
      parents.push({ uid: u.uid, name: u.displayName || '', email: u.email, created: Date.parse(u.metadata.creationTime) || 0,
        last: Date.parse(u.metadata.lastRefreshTime || u.metadata.lastSignInTime) || 0 });
    }
  } while (token && parents.length < 5000);
  // how many new practice sets each account built this month (a number only)
  await Promise.all(parents.map(async p => { try { p.builds = (await db.doc(`families/${p.uid}/usage/${month}`).get()).data()?.builds || 0; } catch (_) { p.builds = 0; } }));
  // the terms' approval of each parent (users/{uid}.terms, written only by acceptTerms) and whether the intro was seen – the
  // account documents in batches of 100; from consentLog only a count, the first and the last approval (its app and sign-in kind)
  for (let i = 0; i < parents.length; i += 100) {
    const part = parents.slice(i, i + 100), docs = await db.getAll(...part.map(p => db.doc(`users/${p.uid}`)));
    docs.forEach((d, j) => { const x = d.exists ? d.data() : {}, t = x.terms;
      part[j].terms = t && typeof t === 'object' ? { v: String(t.v || '').slice(0, 20), privacy: String(t.privacy || '').slice(0, 20), at: +t.at || 0 } : null;
      part[j].intro = !!x.intro; });
  }
  for (let i = 0; i < parents.length; i += 50) await Promise.all(parents.slice(i, i + 50).map(async p => {
    const c = db.collection(`users/${p.uid}/consentLog`);
    try { const [n, f, l] = await Promise.all([c.count().get(), c.orderBy('at').limit(1).get(), c.orderBy('at', 'desc').limit(1).get()]);
      const fd = f.docs[0] && f.docs[0].data(), ld = l.docs[0] && l.docs[0].data();
      p.consents = n.data().count; p.firstAt = fd ? +fd.at || 0 : 0; p.lastAt = ld ? +ld.at || 0 : 0;
      p.lastApp = ld ? (ld.app === 'teach' ? 'teach' : 'family') : ''; p.lastProvider = ld ? String(ld.provider || '').slice(0, 30) : '';
    } catch (_) { p.consents = 0; p.firstAt = p.lastAt = 0; p.lastApp = p.lastProvider = ''; }
  }));
  parents.sort((a, b) => b.last - a.last);
  // the question bank: how many questions it holds now, and this month's numbers (bankAfterBuild)
  let bank = {};
  try { const m = (await db.doc(`meta/qbank_${month}`).get()).data() || {};
    bank = { live: (await db.collection('qbank').where('live', '==', true).count().get()).data().count,
      ...Object.fromEntries(['builds', 'qs', 'could', 'usd', 'cost', 'added', 'skipped', 'out'].map(k => [k, +m[k] || 0])) }; } catch (_) {}
  return { parents: parents.map(({ uid, ...p }) => p), kidDevices, month, bank };
});

/* Admin: the AI usage of a month (☰ → שימוש ב-AI) – only what the server already records: meta/ai_spend_<month> (total, calls,
   per step, fallbacks, the app's own calls), meta/ai_day_<date> (each day against DAILY_CAP_USD), every quota's usage/<month>
   (a family's – on its first family, families/{owner uid} – or a teacher's) and its builds (count, status, kind, cost).
   A family is shown by its owner's name and email (as adminUsers shows parents) – never a uid, a family id or a kid.
   Three kinds of call (18.12, the owner – hundreds of families pushed the steps and the days screens down, and every family
   went to the phone at once):
   - the main screen ({month}): the month as before + famStats (how many used AI, the sum, the average, how many past 80% of
     their cap, teachers, with refunds) + top (the 5 dearest, with their builds for the details sheet);
   - a page of the families' list ({month, list: {q, sort, filter, offset, limit ≤ 50}}): searched, sorted and filtered here over
     every quota of the month, + total + the chips' numbers; names / emails only for the page's rows (all of them – from the sign-in
     accounts, 100 a call, as adminUsers – only for a search);
   - one family's details ({month, open: k}).
   A row carries `k`, an opaque key (an HMAC of the month and the quota with a server-only secret, meta/auKey) – never an id; the
   search text itself is never logged (it may be an email). */
const AU_SORTS = ['usd', 'builds', 'cap'], AU_FILTERS = ['all', 'hot', 'teachers', 'refunds'];
let AU_SECRET = null;
async function auSecret() {
  if (AU_SECRET) return AU_SECRET;
  const ref = db.doc('meta/auKey');
  AU_SECRET = await db.runTransaction(async tx => { const d = await tx.get(ref); if (d.exists && d.data().k) return d.data().k;
    const k = hex(32); tx.set(ref, { k, at: Date.now() }); return k; });
  return AU_SECRET;
}
exports.adminAiUsage = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 3 }, async function adminAiUsage(request) {
  const auth = parentOnly(request);
  if (!isAdminUser(auth)) throw new HttpsError('permission-denied', 'Admins only.');
  const D = (request.data && typeof request.data === 'object') ? request.data : {};
  const L = D.list && typeof D.list === 'object' ? D.list : null, openK = typeof D.open === 'string' ? D.open.slice(0, 64) : '';
  const q = L ? String(L.q || '').trim().toLowerCase().slice(0, 100) : '';
  const sort = L && AU_SORTS.includes(L.sort) ? L.sort : 'usd', filter = L && AU_FILTERS.includes(L.filter) ? L.filter : 'all';
  const offset = L ? Math.max(0, Math.min(1e5, Math.floor(+L.offset || 0))) : 0, limit = L ? Math.max(1, Math.min(50, Math.floor(+L.limit || 30))) : 0;
  // every look is kept – the list's page and whether it searched, never the search itself
  await serverLog({ fn: 'adminAiUsage', kind: 'admin', code: 'ok', msg: openK ? `a quota's AI usage was opened by admin ${auth.uid}`
    : L ? `the AI usage list was read by admin ${auth.uid} (from ${offset}, ${sort}, ${filter}${q ? ', a search' : ''})` : `the AI usage was read by admin ${auth.uid}` });
  const now = monthKey(), want = String(D.month || now);
  const month = /^\d{4}-\d{2}$/.test(want) ? want : now;
  const num = v => Math.round((+v || 0) * 1e4) / 1e4, cnt = v => Math.max(0, Math.round(+v || 0));
  const steps = o => Object.fromEntries(Object.entries((o && typeof o === 'object') ? o : {}).filter(([k, v]) => /^[a-z]{1,20}$/.test(k) && v && typeof v === 'object')
    .map(([k, v]) => [k, { usd: num(v.usd), calls: cnt(v.calls) }]));
  const caps = { day: await dailyCap(), dayDefault: DAILY_CAP_USD, alert: 0.8, alert50: 0.5, family: FAMILY_CAP_USD, teacher: TEACHER_CAP_USD, month: Number.isFinite(MONTHLY_CAP_USD) ? MONTHLY_CAP_USD : null, refunds: REFUNDS_PER_MONTH, free: FREE_BUILDS };
  // every quota's usage this month (a collection-group query on usage.month – firestore.indexes.json): one read a quota
  const Q = new Map();
  for (const d of (await db.collectionGroup('usage').where('month', '==', month).get()).docs) {
    if (d.id !== month && d.id !== month + '-private') continue;
    const p = d.ref.path.split('/'), t = p[0] === 'teachers', priv = /-private$/.test(d.id);
    const key = t ? 't:' + p[1] + (priv ? ':p' : '') : 'f:' + p[1];
    const e = Q.get(key) || (Q.set(key, { key, kind: t ? (priv ? 'private' : 'teacher') : 'family', owner: p[1], usd: 0, builds: 0, refunds: 0, light: 0 }), Q.get(key));
    const x = d.data(); e.usd += +x.usd || 0; e.builds += cnt(x.builds); e.refunds += cnt(x.refunds); e.light += cnt(x.light);
  }
  const sec = await auSecret(), kOf = e => require('crypto').createHmac('sha256', sec).update(month + '|' + e.key).digest('base64url').slice(0, 24);
  const capOf = e => e.kind === 'family' ? FAMILY_CAP_USD : TEACHER_CAP_USD, hotOf = e => e.usd > 0 && e.usd >= capOf(e) * 0.8;
  const { getAuth } = require('firebase-admin/auth');
  const names = async list => { const who = new Map(), owners = [...new Set(list.map(e => e.owner))];
    for (let i = 0; i < owners.length; i += 100) {
      try { (await getAuth().getUsers(owners.slice(i, i + 100).map(uid => ({ uid })))).users.forEach(u => who.set(u.uid, { name: u.displayName || '', email: u.email || '' })); } catch (_) {}
    }
    list.forEach(e => Object.assign(e, who.get(e.owner) || { name: '', email: '' })); };
  const row = e => ({ k: kOf(e), kind: e.kind, name: e.name || '', email: e.email || '', usd: num(e.usd), builds: e.builds, refunds: e.refunds, light: e.light });
  // one quota's builds this month (a build's document stays 90 days – an older month shows none): its families only – a family →
  // families/{owner} and the parent's added families, a teacher → the groups of that world
  const [y, mo] = month.split('-').map(Number), from = Date.UTC(y, mo - 1, 1) - 2 * 864e5, to = Date.UTC(y, mo, 1) + 2 * 864e5;
  const detail = async e => {
    const fs = (await db.collection('families').where('ownerUid', '==', e.owner).select('kind', 'teach').get()).docs
      .filter(f => e.kind === 'family' ? f.data().kind !== 'class' : f.data().kind === 'class' && (f.data().teach === 'private') === (e.kind === 'private')).map(f => f.id);
    if (e.kind === 'family') fs.unshift(e.owner);
    const r = { n: 0, done: 0, failed: 0, cancelled: 0, running: 0, admin: 0, paid: 0, upd: 0, usd: 0 }, bst = {}, list = [];
    for (const f of [...new Set(fs)]) for (const d of (await db.collection(`families/${f}/builds`).where('at', '>=', from).where('at', '<', to).get()).docs) {
      const x = d.data(); if (x.month !== month) continue;
      const st = ['done', 'failed', 'cancelled', 'running'].includes(x.status) ? x.status : 'failed';
      r.n++; r[st]++; if (x.kind === 'admin') r.admin++; if (x.kind === 'paid') r.paid++; if (x.upd) r.upd++; r.usd += +x.usd || 0;
      for (const [s, v] of Object.entries(steps(x.steps))) { const t = bst[s] || (bst[s] = { usd: 0, calls: 0 }); t.usd += v.usd; t.calls += v.calls; }
      list.push({ at: +x.at || 0, status: st, kind: ['free', 'paid', 'admin', 'upd'].includes(x.kind) ? x.kind : '', ...(x.upd ? { upd: true } : {}), usd: num(x.usd), calls: cnt(x.calls), refunded: !!x.refunded, subject: String(x.subject || '').slice(0, 40) });
    }
    r.usd = num(r.usd);
    return { ...row(e), runs: r, steps: Object.fromEntries(Object.entries(bst).map(([k, v]) => [k, { usd: num(v.usd), calls: v.calls }])), list: list.sort((a, b) => b.at - a.at).slice(0, 40) };
  };
  const all = [...Q.values()];
  if (openK) {
    const e = all.find(x => kOf(x) === openK);
    if (!e) throw new HttpsError('not-found', 'gone');
    await names([e]);
    return { month, caps, fam: await detail(e) };
  }
  const SORT = { usd: (a, b) => b.usd - a.usd || b.builds - a.builds, builds: (a, b) => b.builds - a.builds || b.usd - a.usd, cap: (a, b) => b.usd / capOf(b) - a.usd / capOf(a) || b.usd - a.usd };
  if (L) {
    let hits = all;
    if (q) { await names(all); hits = all.filter(e => e.name.toLowerCase().includes(q) || e.email.toLowerCase().includes(q)); }
    const counts = { all: hits.length, hot: hits.filter(hotOf).length, teachers: hits.filter(e => e.kind !== 'family').length, refunds: hits.filter(e => e.refunds > 0).length };
    const F = { all: () => true, hot: hotOf, teachers: e => e.kind !== 'family', refunds: e => e.refunds > 0 }[filter];
    const sorted = hits.filter(F).sort(SORT[sort]), page = sorted.slice(offset, offset + limit);
    if (!q) await names(page);
    return { month, caps, list: { rows: page.map(row), total: sorted.length, offset, counts, sort, filter } };
  }
  const ids = async (pre, end = '~') => (await db.collection('meta').where(FieldPath.documentId(), '>=', pre).where(FieldPath.documentId(), '<', pre + end).select().get()).docs.map(d => d.id);
  const months = [...new Set([now, ...(await ids('ai_spend_')).map(x => x.slice(9))])].filter(x => /^\d{4}-\d{2}$/.test(x)).sort().reverse().slice(0, 24);
  const m = (await db.doc(`meta/ai_spend_${month}`).get()).data() || {};
  const app = m.app && typeof m.app === 'object' ? { usd: num(m.app.usd), calls: cnt(m.app.calls), steps: steps(m.app.steps) } : null;
  // updates of existing sets (settle's tag 'update'): a part of the month's total, kept apart
  const upd = m.upd && typeof m.upd === 'object' ? { usd: num(m.upd.usd), calls: cnt(m.upd.calls), steps: steps(m.upd.steps) } : null;
  const days = (await db.collection('meta').where(FieldPath.documentId(), '>=', `ai_day_${month}-`).where(FieldPath.documentId(), '<', `ai_day_${month}-~`).get())
    .docs.map(d => ({ day: d.id.slice(7), usd: num(d.data().usd), calls: cnt(d.data().calls), alert: !!d.data().alert80 })).sort((a, b) => a.day < b.day ? -1 : 1);
  const today = month === now ? (days.find(d => d.day === dayKey()) || { day: dayKey(), usd: 0, calls: 0, alert: false }) : null;
  const sum = all.reduce((a, e) => a + e.usd, 0);
  const famStats = { n: all.length, usd: num(sum), avg: num(all.length ? sum / all.length : 0), hot: all.filter(hotOf).length,
    teachers: all.filter(e => e.kind !== 'family').length, refunds: all.filter(e => e.refunds > 0).length };
  const top5 = all.slice().sort(SORT.usd).slice(0, 5); await names(top5);
  const top = await Promise.all(top5.map(detail));
  return { month, months, now: month === now, caps,
    total: { usd: num(m.usd), calls: cnt(m.calls), fallbacks: cnt(m.fallbacks), held: num(liveRes(m).sum) },
    steps: steps(m.steps), app, upd, today, days, famStats, top };
});

/* ---------- backups (app admins only) ----------
   Three layers: Firestore's own point-in-time recovery (any minute of the last 7 days) and its managed backups (daily,
   kept 14 days; weekly, kept 12 weeks) – both set up once with gcloud – plus a weekly export of Firestore AND of the
   sign-in accounts (Firestore backups don't hold them) to the bucket <project>-backups (another EU region; its files are
   deleted after 90 days – the privacy policy says so). Each export is a document in backups/{id} (only app admins read
   it); a failure → serverLog (the red dot on ☰).
   adminBackup (☰ → 🗄️ גיבויים): the setup as it really is (read from Google, nothing assumed), the exports, "back up
   now", and restoring ONE family's content as it was at a minute of the last 7 days. */
const BACKUP_EVERY_DAYS = 7;
const projectId = () => process.env.GCLOUD_PROJECT || JSON.parse(process.env.FIREBASE_CONFIG || '{}').projectId;
const backupBucket = () => process.env.BACKUP_BUCKET || `${projectId()}-backups`;
const dbPath = () => `projects/${projectId()}/databases/(default)`;
let fsAdminC; const fsAdmin = () => fsAdminC || (fsAdminC = new (require('@google-cloud/firestore').v1.FirestoreAdminClient)());
const tsMs = t => t ? Number(t.seconds || 0) * 1000 + Math.round((t.nanos || 0) / 1e6) : 0;
const errMsg = e => String((e && e.message) || e).slice(0, 300);
const stampOf = (t = new Date()) => t.toISOString().replace(/[:.]/g, '-').slice(0, 19);      // 2026-11-27T01-30-00

// one export: the whole Firestore (runs on in the background – refreshBackups follows it) + the sign-in accounts (a file)
async function runBackup(kind, by) {
  const id = stampOf(), ref = db.doc(`backups/${id}`), bucket = backupBucket(), out = {};
  await ref.set({ at: Date.now(), kind, by: by || '', state: 'running', bucket });
  try {
    const [op] = await fsAdmin().exportDocuments({ name: dbPath(), outputUriPrefix: `gs://${bucket}/firestore/${id}`, collectionIds: [] });
    out.op = op.name;
  } catch (e) { out.fsErr = errMsg(e); }
  try {
    const { getAuth } = require('firebase-admin/auth'), users = []; let token;
    do {
      const page = await getAuth().listUsers(1000, token); token = page.pageToken;
      for (const u of page.users) users.push({ uid: u.uid, email: u.email || null, emailVerified: !!u.emailVerified, displayName: u.displayName || null,
        disabled: !!u.disabled, providers: u.providerData.map(p => ({ providerId: p.providerId, uid: p.uid, email: p.email || null, displayName: p.displayName || null })),
        created: u.metadata.creationTime, lastSignIn: u.metadata.lastSignInTime, claims: u.customClaims || null });
    } while (token);
    const body = require('zlib').gzipSync(JSON.stringify({ at: Date.now(), project: projectId(), users }));
    await require('firebase-admin/storage').getStorage().bucket(bucket).file(`auth/${id}.json.gz`).save(body, { contentType: 'application/gzip', resumable: false });
    out.authUsers = users.length; out.authBytes = body.length;
  } catch (e) { out.authErr = errMsg(e); }
  out.state = out.fsErr ? 'failed' : 'running';                     // the Firestore export finishes later (refreshBackups)
  await ref.set(out, { merge: true });
  if (out.fsErr || out.authErr) await serverLog({ fn: 'backup', kind: 'error', code: out.fsErr ? 'firestore_export' : 'auth_export', msg: out.fsErr || out.authErr, ms: 0 });
  return { id, ...out };
}
// follows the exports still running: done / failed (→ serverLog); one not done after 12 hours is failed
async function refreshBackups() {
  const q = await db.collection('backups').where('state', '==', 'running').limit(20).get();
  for (const d of q.docs) {
    const b = d.data(), upd = {};
    try {
      if (!b.op) { if (Date.now() - (b.at || 0) > 600e3) Object.assign(upd, { state: 'failed', fsErr: 'no export was started' }); }
      else {
        const op = await fsAdmin().checkExportDocumentsProgress(b.op), m = op.metadata || {};
        if (op.done) {
          upd.end = tsMs(m.endTime) || Date.now();
          upd.docs = Number((m.progressDocuments || {}).completedWork || 0); upd.bytes = Number((m.progressBytes || {}).completedWork || 0);
          if (op.error) upd.fsErr = errMsg(op.error.message || JSON.stringify(op.error));
          upd.state = (upd.fsErr || b.authErr) ? 'failed' : 'done';
        } else if (Date.now() - (b.at || 0) > 12 * 36e5) Object.assign(upd, { state: 'failed', fsErr: 'the export did not finish in 12 hours' });
      }
    } catch (e) { if (Date.now() - (b.at || 0) > 12 * 36e5) Object.assign(upd, { state: 'failed', fsErr: errMsg(e) }); }
    if (!upd.state) continue;
    await d.ref.set(upd, { merge: true });
    if (upd.state === 'failed' && upd.fsErr) await serverLog({ fn: 'backup', kind: 'error', code: 'firestore_export', msg: upd.fsErr, ms: 0 });
  }
}
// every night (Israel time, after dailyClean at 03:17): follow the running exports; a new export when the last good one is
// BACKUP_EVERY_DAYS old; the records of exports whose files are gone (90 days in the bucket) go too
exports.backupData = require('firebase-functions/v2/scheduler').onSchedule(
  { schedule: '20 4 * * *', timeZone: 'Asia/Jerusalem', region: 'europe-west1', retryCount: 0, timeoutSeconds: 540, memory: '512MiB' },
  async () => {
    await refreshBackups();
    const last = (await db.collection('backups').orderBy('at', 'desc').limit(20).get()).docs.map(d => d.data()).find(b => b.state !== 'failed');
    if (!last || Date.now() - (last.at || 0) > (BACKUP_EVERY_DAYS - 0.5) * 864e5) await runBackup('auto');
    const old = await db.collection('backups').where('at', '<', Date.now() - 100 * 864e5).limit(100).get();
    await Promise.all(old.docs.map(d => d.ref.delete()));
  });

// the setup as Google reports it: point-in-time recovery, delete protection, the managed backup schedules and backups, the bucket
async function backupSetup() {
  const s = {}, c = fsAdmin();
  try { const [g] = await c.getDatabase({ name: dbPath() });
    Object.assign(s, { location: g.locationId, pitr: g.pointInTimeRecoveryEnablement === 'POINT_IN_TIME_RECOVERY_ENABLED', earliest: tsMs(g.earliestVersionTime),
      deleteProtection: g.deleteProtectionState === 'DELETE_PROTECTION_ENABLED' }); } catch (e) { s.dbErr = errMsg(e); }
  try { const [list] = await c.listBackupSchedules({ parent: dbPath() });
    s.schedules = list.map(x => ({ daily: !!x.dailyRecurrence, weekday: x.weeklyRecurrence ? x.weeklyRecurrence.day : null,
      days: Math.round(Number((x.retention || {}).seconds || 0) / 86400) })); } catch (e) { s.schedErr = errMsg(e); }
  try { const [list] = await c.listBackups({ parent: `projects/${projectId()}/locations/-` });
    s.backups = list.filter(x => /\/databases\/\(default\)$/.test(x.database || '')).map(x => ({ state: x.state, snapshot: tsMs(x.snapshotTime), expire: tsMs(x.expireTime) }))
      .sort((a, b) => b.snapshot - a.snapshot).slice(0, 10); } catch (e) { s.backupsErr = errMsg(e); }
  try { const b = require('firebase-admin/storage').getStorage().bucket(backupBucket()), [m] = await b.getMetadata();
    const del = ((m.lifecycle || {}).rule || []).find(r => r.action && r.action.type === 'Delete' && r.condition && r.condition.age);
    s.bucket = { name: m.name, location: m.location, deleteAfterDays: del ? Number(del.condition.age) : 0,
      publicBlocked: (m.iamConfiguration || {}).publicAccessPrevention === 'enforced' }; } catch (e) { s.bucketErr = errMsg(e); }
  return s;
}

// Restoring one family (its owner's email or its id) as it was at a minute of the last 7 days (point-in-time recovery).
// A parent's family only – never a teacher's group (below). Only the content: the family document, fam (the kids: fam/kids), sets, progress. Never who has access – members, devices,
// invitations, tutorView and the kid phones (devices) stay as they are now, so a removed adult or a disconnected phone
// never comes back – and never usage, billing or builds. A deleted account is never restored (the privacy policy).
// Then fam/restore is marked: every open app of the family drops the copy it keeps on the phone and loads the restored
// data (an app merges into its own copy otherwise, and would write the old data back). Undo: restore again to `undoAt`.
const RESTORE_SUBS = ['fam', 'sets', 'progress'];
const RESTORE_KEEP = [];
async function restoreFamily(d, by) {
  const { getAuth } = require('firebase-admin/auth');
  let famId = String(d.fam || '').trim();
  if (famId.includes('@')) { try { famId = (await getAuth().getUserByEmail(famId)).uid; } catch (_) { throw new HttpsError('not-found', 'no_account', { reason: 'no_account' }); } }
  if (!/^[A-Za-z0-9_-]{6,128}$/.test(famId)) throw new HttpsError('invalid-argument', 'bad_family', { reason: 'bad_family' });
  // a teacher's group is never restored: its students are other families' kids, there by a parent's consent that may since
  // have been withdrawn, and they go at the end of the school year (the privacy policy) – a restore must not bring them back
  const cur = await db.doc(`families/${famId}`).get();
  if (cur.exists && cur.data().kind === 'class') throw new HttpsError('failed-precondition', 'is_class', { reason: 'is_class' });
  try { await getAuth().getUser(famId); } catch (_) { throw new HttpsError('failed-precondition', 'account_deleted', { reason: 'account_deleted' }); }
  const at = Math.floor(Number(d.at) / 60000) * 60000;               // older than an hour, the past is read at whole minutes
  if (!(at > Date.now() - 7 * 864e5 + 10 * 60000 && at <= Date.now() - 60000)) throw new HttpsError('invalid-argument', 'out_of_window', { reason: 'out_of_window' });
  const fam = db.doc(`families/${famId}`), mark = db.doc(`families/${famId}/fam/restore`);   // the mark: every open app of the family drops its own copy
  const readAll = async get => { const out = new Map(), f = await get(fam); if (f.exists) out.set(fam.path, f.data());
    for (const s of RESTORE_SUBS) (await get(fam.collection(s))).docs.forEach(x => { if (x.ref.path !== mark.path) out.set(x.ref.path, x.data()); }); return out; };
  const { Timestamp } = require('firebase-admin/firestore');
  const then = await db.runTransaction(t => readAll(r => t.get(r)), { readOnly: true, readTime: Timestamp.fromMillis(at) });
  if (!then.has(fam.path)) throw new HttpsError('failed-precondition', 'no_family_then', { reason: 'no_family_then' });
  if (then.get(fam.path).kind === 'class') throw new HttpsError('failed-precondition', 'is_class', { reason: 'is_class' });
  const start = Date.now(), now = await readAll(r => r.get());
  const same = (a, b) => JSON.stringify(a, Object.keys(a || {}).sort()) === JSON.stringify(b, Object.keys(b || {}).sort());
  const count = m => ({ kids: ((m.get(`${fam.path}/fam/kids`) || {}).list || []).length, sets: [...m.keys()].filter(p => p.includes('/sets/')).length,
    progress: [...m.keys()].filter(p => p.includes('/progress/')).length });
  const famThen = { ...then.get(fam.path) }, famNow = now.get(fam.path) || {};
  for (const k of RESTORE_KEEP) { if (k in famNow) famThen[k] = famNow[k]; else delete famThen[k]; }
  then.set(fam.path, famThen);
  const write = [...then.keys()].filter(p => !now.has(p) || !same(then.get(p), now.get(p))), del = [...now.keys()].filter(p => !then.has(p));
  const res = { famId, at, then: count(then), now: count(now), write: write.length, del: del.length };
  if (!d.confirm) return res;
  const bw = db.bulkWriter(); let failed = 0; bw.onWriteError(e => { if (e.failedAttempts < 3) return true; failed++; return false; });
  write.forEach(p => bw.set(db.doc(p), then.get(p)));
  del.forEach(p => bw.delete(db.doc(p)));
  await bw.close();
  await mark.set({ at: Date.now(), to: at });                          // the apps (parents' and kids' phones) take the restored data, never push their old copy back
  await serverLog({ fn: 'adminBackup', kind: 'restore', code: failed ? 'partial' : 'ok',
    msg: `family …${famId.slice(-4)} restored to ${new Date(at).toISOString().slice(0, 16)}Z by ${by}: ${write.length} written, ${del.length} deleted${failed ? `, ${failed} failed` : ''}`, ms: Date.now() - start });
  return { ...res, done: true, failed, undoAt: Math.floor(start / 60000) * 60000 };
}

exports.adminBackup = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 2, timeoutSeconds: 540, memory: '512MiB' }, async function adminBackup(request) {
  const auth = parentOnly(request);
  if (!isAdminUser(auth)) throw new HttpsError('permission-denied', 'Admins only.');
  const d = request.data || {};
  if (d.action === 'status') {
    try { await refreshBackups(); } catch (_) {}
    const runs = (await db.collection('backups').orderBy('at', 'desc').limit(15).get()).docs.map(x => ({ id: x.id, ...x.data() }));
    return { setup: await backupSetup(), runs, everyDays: BACKUP_EVERY_DAYS };
  }
  if (d.action === 'now') {
    const last = (await db.collection('backups').orderBy('at', 'desc').limit(1).get()).docs[0];
    if (last && last.data().state === 'running' && Date.now() - (last.data().at || 0) < 15 * 60000) throw new HttpsError('failed-precondition', 'running', { reason: 'running' });
    return runBackup('manual', auth.token.email);
  }
  if (d.action === 'restore') return restoreFamily(d, auth.token.email);
  throw new HttpsError('invalid-argument', 'Unknown action.');
});

// For the payment webhook (not exposed yet): add paid practice sets to a family.
async function grantCredits(famId, n, ref) {
  await db.runTransaction(async (tx) => {
    const pay = db.doc(`families/${famId}/billing/main/payments/${ref}`);
    if ((await tx.get(pay)).exists) return;                       // the same payment twice → once
    tx.set(pay, { n, at: Date.now() });
    tx.set(db.doc(`families/${famId}/billing/main`), { credits: FieldValue.increment(n) }, { merge: true });
  });
}
void grantCredits;   // called by the payment webhook once payments open

const MAX_IMAGES = 6;
const MAX_IMAGE_B64 = 5 * 1024 * 1024; // ~3.7 MB per image after base64
const MAX_PDF_B64 = 8.2 * 1024 * 1024;  // a 6 MB PDF after base64 (callable requests are limited to 10 MB)
const MAX_PDF_PAGES = 20;               // pages in all the PDFs of one call
const pdfPages = b64 => (Buffer.from(b64, 'base64').toString('latin1').match(/\/Type\s*\/Page(?![s\w])/g) || []).length;

function extractJson(text) {
  const t = String(text || '').replace(/```(?:json)?/gi, '').trim();
  try { return JSON.parse(t); } catch (e) { /* fall through */ }
  const start = t.search(/[\[{]/);
  const end = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (start >= 0 && end > start) {
    try { return JSON.parse(t.slice(start, end + 1)); } catch (e) { /* fall through */ }
  }
  throw new HttpsError('internal', 'The model did not return valid JSON.');
}

// Tests only (the Firebase emulator, and only when the test asks): a stand-in for Claude that answers every step in its
// schema, so the whole build can be tested without a key and without spending. Never reachable in production.
const FAKE_OK = () => process.env.FUNCTIONS_EMULATOR === 'true';
function fakeAnswer(step, d) {
  const ctx = d.ctx || {}, topics = (ctx.topics || []).map(String);
  const q = (topic, k, tag) => ({ topic, question: `${tag} ${k + 1}`, options: [`נכון ${k + 1}`, `לא ${k + 1}א`, `לא ${k + 1}ב`, `לא ${k + 1}ג`], answer: 0,
    explanation: 'כי זה נכון', core: false, emoji: '🍎', scene: [{ e: '🍎', x: 50, y: 50, s: 30 }] });
  if (step === 'scan') { const det = topics.length ? topics.concat(/!more/.test(d.text || '') ? ['נושא נוסף מהדפים'] : []) : ['חיבור עד 100', 'חיסור עד 100'];
    return { detected_topics: det, styles: 'שאלות בחירה קצרות', difficulty: 'רגיל', missing_from_parent_list: det.filter(t => !topics.includes(t)),
      scope: det.slice(0, 3).map(t => ({ topic: t, what: 'מספרים שלמים עד 100', not_in: 'אין עשרוניים', examples: ['12 + 7'] })),
      // "!vocab w1=t1, w2=t2…" in the pasted text: a word list
      ...(/!vocab/.test(d.text || '') ? { kind: 'vocab', lang: 'ערבית', items: String(d.text).replace(/^.*!vocab/s, '').split(',').map(x => x.split('=')).filter(x => x[0] && x[0].trim()).map(([w, t]) => ({ w: w.trim(), t: String(t || '').trim() })) }
        : { kind: 'exercises', lang: '', items: [] }) }; }
  // a vocabulary chapter: two questions a word (the meaning, the word) – a word marked "*" is left out unless the build asks to fill
  // (the right option ends with "✓" – the fake solve's mark of it)
  if (step === 'gen' && Array.isArray(d.words) && d.words.length) { const out = [], tp = (d.chapter && d.chapter.topics && d.chapter.topics[0]) || topics[0] || 'מילים';
    const mk = (question, a, wrong) => ({ topic: tp, question, options: [a + ' ✓', ...wrong].slice(0, 4), answer: 0, explanation: 'כך כתוב ברשימה', core: false, emoji: '📖', scene: [{ e: '📖', x: 50, y: 50, s: 30 }] });
    for (const x of d.words) { if (/\*/.test(x.w) && !d.fill) continue;
      const others = d.words.filter(y => y !== x), w3 = [0, 1, 2].map(j => (others[j] || { w: `מילה ${j}`, t: `פירוש ${j}` }));
      out.push(mk(`מה פירוש ${x.w}?`, x.t || 'פירוש', w3.map(y => y.t || 'אחר')), mk(`איך אומרים "${x.t}"?`, x.w, w3.map(y => y.w))); }
    return { title: '', set_name: d.chapter && d.chapter.i === 0 ? String(topics[0] || '').slice(0, 24) : '', questions: out }; }
  if (step === 'gen') { const out = []; let k = Number(d.seed) || 0;
    const sc = (ctx.scope || []).length ? ' · בחומר' : '';
    const fr = ctx.subject && !/^(אנגלית|מתמטיקה|עברית \/ לשון|מדעים|היסטוריה|אחר)$/.test(ctx.subject) ? ' · מקצוע: ' + ctx.subject : '';   // "אחר": the named subject reached the AI

    for (const [t, n] of Object.entries(d.quota || {})) for (let j = 0; j < n; j++, k++) { const x = q(t, k, `${String(t).slice(0, 20)} · שאלה`); x.explanation += sc + fr; out.push(x); }
    // set_name (chapter 1): a topic of the set – or, with a "!badname" topic, a real place that is not in it (the code drops it)
    const ch0 = d.chapter && d.chapter.i === 0 && !d.nameIt, bn = topics.some(t => /!badname/.test(t));
    // a part of one topic (11.12): part 1 and 4 get a name, part 2 none, part 3 part 1's name again (both → "· חלק K"); the parts mark the explanation
    const pt = d.chapter && d.chapter.part, pn = pt ? ({ 1: ' – מה עושים', 3: ' – מה עושים', 4: ' – כלי עבודה' })[pt.k] : '';
    if (pt) out.forEach(x => { x.question += ` (חלק ${pt.k} מתוך ${pt.m})`; });
    if (pt) return { title: pn ? String((d.chapter.topics || [])[0] || '') + pn : '', set_name: ch0 ? String(topics[0] || '').slice(0, 24) : '', questions: out };
    return { title: d.nameIt ? 'מדפי העבודה' : '', set_name: ch0 ? (bn ? 'ירושלים והגליל' : String(topics[0] || '').slice(0, 24)) : '', questions: out }; }
  if (step === 'pics') return { items: (d.items || []).map(x => ({ i: x.i, scene: [{ e: '🍐', x: 50, y: 50, s: 30 }], question: x.question, options: x.options, explanation: 'כי זה נכון' })) };
  if (step === 'solve') return { results: (d.questions || []).map(x => ({ i: x.i, pick: (x.options || []).findIndex(o => /^נכון/.test(o) || /✓$/.test(o)), multiple_correct: false, problem: /!bad/.test(x.question) ? 'שאלה לא ברורה' : '' })) };
  if (step === 'review') return { flags: (d.questions || []).filter(x => (/!flag/.test(x.question) || (/!beyond/.test(x.question) && (ctx.scope || []).length)) && !x.locked)
    .map(x => /!beyond/.test(x.question) ? { i: x.i, kind: 'beyond', note: 'עשרוני – לא בחומר' } : { i: x.i, kind: 'clash', note: 'התנגשות' }) };
  if (step === 'fix') return { items: (d.items || []).map((x, k) => ({ i: x.i, action: 'fix', question: { ...q(x.topic, k, 'תוקנה'), question: /^מחוץ לחומר/.test(x.why || '') ? `הוחלפה ${x.i}` : `תוקנה ${x.i}` } })) };
  if (step === 'report') return { is_error: false, feedback: d.lang === 'en' ? 'The question is correct' : 'השאלה תקינה', category: 'none', corrected: null };
  if (step === 'match') { const words = t => String(t).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2);
    return { map: (d.want || []).map(t => ({ topic: t, refs: (d.pool || []).filter(p => [p.title, ...(p.topics || [])].some(x => words(x).some(w => words(t).includes(w)))).map(p => p.ref) })) }; }
  if (step === 'select') return { picks: (d.groups || []).map(g => ({ topic: g.topic, i: (g.questions || []).map((x, k) => x.i ?? k) })) };
  // explanations: a rule + an example + a mistake per topic; a topic with "!noexp" gets a card the code refuses (no rule) – that topic has none
  if (step === 'explain') return { topics: (d.topics || []).map(x => ({ topic: x.topic, cards: /!noexp/.test(x.topic) ? [{ k: 'ex', t: '', n: '', m: '1 + 1', r: '2', ok: '', bad: '', s: [{ a: 'מחברים', b: '1 + 1' }, { a: 'יוצא', b: '2' }] }]
    : [{ k: 'rule', t: `הכלל של ${String(x.topic).slice(0, 40)} במשפט אחד`, n: 'הערה קצרה', m: '', r: '', ok: '', bad: '', s: [] },
      { k: 'ex', t: '', n: '', m: '12 + 30', r: '42', ok: '', bad: '', s: [{ a: 'מחברים עשרות', b: '10 + 30 = 40' }, { a: 'ועוד היחידות', b: '40 + 2 = 42' }] },
      { k: 'ex', t: '', n: '', m: (x.questions && x.questions[0] && x.questions[0].q) || 'x', r: '1', ok: '', bad: '', s: [{ a: 'דוגמה שהיא שאלה', b: '1' }, { a: 'נמחקת', b: '1' }] },
      { k: 'warn', t: 'טעות נפוצה: שוכחים את היחידות', n: '', m: '12 + 30', r: '', ok: '42', bad: '40', s: [] }] })) };
  if (step === 'bank') return { drop: (d.questions || []).filter(x => /!private/.test(x.question)).map(x => ({ i: x.i, why: 'person' })) };
  return {};
}

// the files sent with a step (photos, PDFs of worksheets) → the model's content blocks; every size limit checked here
function filesContent(images, allowed) {
  if (!Array.isArray(images) || images.length > MAX_IMAGES || (images.length && !allowed)) {
    throw new HttpsError('invalid-argument', allowed ? `Up to ${MAX_IMAGES} files.` : 'This step takes no files.');
  }
  const content = []; let pages = 0;
  for (const img of images) {
    if (!img || typeof img.data !== 'string' || img.data.length > (img.type === 'application/pdf' ? MAX_PDF_B64 : MAX_IMAGE_B64)) {
      throw new HttpsError('invalid-argument', 'Image too large.');
    }
    if (img.type === 'application/pdf') {                         // a worksheet or a class presentation as a PDF
      pages += pdfPages(img.data);
      if (pages > MAX_PDF_PAGES) throw new HttpsError('invalid-argument', 'pdf_pages', { reason: 'pdf_pages', max: MAX_PDF_PAGES });
      content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: img.data } });
      continue;
    }
    const media = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(img.type) ? img.type : 'image/jpeg';
    content.push({ type: 'image', source: { type: 'base64', media_type: media, data: img.data } });
  }
  return { content, pages };
}

/* ---------- the pages a parent uploaded for a set (the owner's decision 18.12: kept "as long as the set exists") ----------
   A new build / an update with pages: the phone sends the files once more with the build (`keep` – the same files it sent to
   the scan step, the same limits; or the build's own `images`). They wait in Cloud Storage beside the build
   (families/{f}/builds/{b}/pages/{k} – cleanBuild deletes them), and when the set is written they move to the set
   (families/{f}/sets/{s}/pages/{n}) and the set gets a small list, set.pages = [{n, type, w?, h?, p?}] (p: a PDF's pages) – never
   an address. Never for a group's set. Read only through setPage (an owner / admin of the family – fullAdult; never a helper, a
   tutor, a kid's phone or a stranger): the Storage bucket has no client access at all (storage.rules: closed), so no rules
   mirror firestore.rules and no signed address can leak. Deleted with the set: setDeleted (any delete – the phone's "מחיקה
   לצמיתות", removing a kid, cleanBin), and by prefix in cleanBin / deleteFamily / deleteAccount. Backups do not hold them. */
const PAGES_ON = true;
// the default bucket (the emulator: only with the Storage emulator running – never a real bucket from a test)
const pagesOk = () => PAGES_ON && (!FAKE_OK() || !!process.env.FIREBASE_STORAGE_EMULATOR_HOST);
const pagesBucket = () => require('firebase-admin/storage').getStorage().bucket();
const PAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'];
// a picture's size from its header (JPEG / PNG – the phone sends JPEG); null when unknown
function imgSize(buf, type) {
  try {
    if (type === 'image/png' && buf.length > 24 && buf.readUInt32BE(12) === 0x49484452) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
    if (type === 'image/jpeg' && buf[0] === 0xFF && buf[1] === 0xD8) {
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xFF) { i++; continue; }
        const m = buf[i + 1], len = buf.readUInt16BE(i + 2);
        if (m >= 0xC0 && m <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(m)) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
        i += 2 + len;
      }
    }
  } catch (_) {}
  return null;
}
async function delPrefix(prefix) {
  if (!pagesOk()) return 0;
  try { const [files] = await pagesBucket().getFiles({ prefix }); await Promise.all(files.map(f => f.delete().catch(() => {}))); return files.length; }
  catch (e) { console.warn('delPrefix', e.message); return 0; }
}
// the build's pages, kept beside it until the set is written (a failure never stops the build – logged, the set has none)
async function keepPages(buildPath, files) {
  if (!pagesOk() || !Array.isArray(files) || !files.length) return 0;
  filesContent(files, true);                                       // the same limits as the scan's files
  try {
    const b = pagesBucket();
    await Promise.all(files.map((f, k) => { const type = PAGE_TYPES.includes(f.type) ? f.type : 'image/jpeg', buf = Buffer.from(f.data, 'base64'), sz = imgSize(buf, type);
      return b.file(`${buildPath}/pages/${k}`).save(buf, { contentType: type, resumable: false,
        metadata: { metadata: { k: String(k), ...(sz ? { w: String(sz.w), h: String(sz.h) } : {}), ...(type === 'application/pdf' ? { p: String(pdfPages(f.data)) } : {}) } } }); }));
    return files.length;
  } catch (e) { await serverLog({ fn: 'keepPages', kind: 'error', code: 'storage', msg: String(e.message || e).slice(0, 200) }); return 0; }
}
// at the end of a build: the build's pages → the set's (numbered from `from`); their list for set.pages
async function movePages(famId, buildId, setId, from = 0) {
  if (!pagesOk()) return [];
  try {
    const b = pagesBucket(), [files] = await b.getFiles({ prefix: `families/${famId}/builds/${buildId}/pages/` }), out = [];
    files.sort((x, y) => (+x.name.split('/').pop()) - (+y.name.split('/').pop()));
    for (const f of files) {
      const [m] = await f.getMetadata(), x = (m && m.metadata) || {}, n = from + out.length, type = PAGE_TYPES.includes(m.contentType) ? m.contentType : 'image/jpeg';
      await f.copy(b.file(`families/${famId}/sets/${setId}/pages/${n}`));
      out.push({ n, type, ...(+x.w > 0 && +x.h > 0 ? { w: +x.w, h: +x.h } : {}), ...(+x.p > 0 ? { p: +x.p } : {}) });
    }
    return out;
  } catch (e) { await serverLog({ fn: 'movePages', kind: 'error', code: 'storage', msg: String(e.message || e).slice(0, 200) }); return []; }
}
const setPagesOf = set => (Array.isArray(set && set.pages) ? set.pages : []).filter(x => x && Number.isInteger(x.n) && x.n >= 0 && x.n < 1000);

// the most one call of a step can cost: input (system + data + files, estimated high) and max_tokens, at the dearest model it may run on
function stepMaxUsd(name, textLen, nImages = 0, pages = 0) {
  const model = STEPS[name].model, dear = [model, ...(FALLBACK_TO[model] || [])].map(priceOf).reduce((a, p) => p[1] > a[1] ? p : a);
  const inTok = (SYSTEM.length + textLen) / 2 + nImages * 1800 + pages * 3000 + 500;
  return (inTok * 1.25 * dear[0] + STEPS[name].max_tokens * dear[1]) / 1e6;
}
// One AI step: the step's checks, its most possible cost reserved, the call (or the emulator's fake), the real cost settled.
// admin: no family limits · uid: the parent asking (null when the server's build runner asks – the build was checked when sent)
async function runStep({ admin, uid, famId, buildId, name, data = {}, images = [], fake = false, tag = '' }) {
  const step = Object.prototype.hasOwnProperty.call(STEPS, name) ? STEPS[name] : null;
  if (!step) throw new HttpsError('invalid-argument', 'Unknown step.');
  if (!data || typeof data !== 'object') throw new HttpsError('invalid-argument', 'Missing data.');
  if (!admin && uid) await checkFamily(uid, famId);              // whose family / group first – before anything about the data
  const { content, pages } = filesContent(images, step.images);
  let text;
  try { text = step.build(data, { images: images.length }); }
  catch (e) { if (e instanceof Bad) throw new HttpsError('invalid-argument', 'bad_input: ' + e.message, { reason: 'bad_input', field: e.message }); throw e; }
  content.push({ type: 'text', text });

  // the most this call can cost: input (system + data + files, estimated high) and max_tokens, at the dearest model it may run on
  const model = step.model, maxUsd = stepMaxUsd(name, text.length, images.filter(i => i.type !== 'application/pdf').length, pages);
  const callId = db.collection('_').doc().id;
  await reserve(admin, famId, maxUsd, callId);                     // over a cap → refused before anything is counted
  try { await claimCall(admin, uid, famId, buildId); } catch (e) { await settle(famId, callId, name, null, 0, false, tag); throw e; }

  let msg;
  try {
    if (fake && FAKE_OK()) msg = { model, stop_reason: 'end_turn', usage: { input_tokens: 2000, output_tokens: 800 }, content: [{ type: 'text', text: JSON.stringify(fakeAnswer(name, data)) }] };
    else {
      // the SDK's own limit (10 minutes, 2 retries by default) is longer than the 9-minute callable – then a slow call was
      // killed with no error and no log. AI_TIMEOUT_MS, no retry: a slow call ends here as an error, logged.
      const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY.value().trim(), timeout: AI_TIMEOUT_MS, maxRetries: 0 });
      const params = {
        model,
        max_tokens: step.max_tokens,
        // the rules: one fixed system prompt, cached (every step of a build reuses it on the same model)
        system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content }],
        output_config: { effort: step.effort, format: { type: 'json_schema', schema: step.schema } }
      };
      // fallbacks: if the model declines a request, the API re-runs it on a fallback model in the same call (Haiku has none)
      if (FALLBACK_TO[model]) { params.betas = ['server-side-fallback-2026-07-01']; params.fallbacks = 'default'; }
      // the whole answer, streamed, within AI_TIMEOUT_MS (the SDK's timeout alone may cover only the start of a stream)
      const ac = new AbortController(), tm = setTimeout(() => ac.abort(), AI_TIMEOUT_MS);
      try { msg = await client.beta.messages.stream(params, { signal: ac.signal }).finalMessage(); }
      catch (e) { if (ac.signal.aborted) { const t = new Error('ai_slow'); t.aiSlow = true; throw t; } throw e; }
      finally { clearTimeout(tm); }
    }
  } catch (e) {
    // an API error before an answer is not billed; a request stopped for slowness may have been – counted at its most
    if (e && e.aiSlow) await settle(famId, callId, name, buildId, maxUsd, true, tag); else await settle(famId, callId, name, buildId, 0, false, tag);
    if (e && e.aiSlow || e instanceof Anthropic.APIConnectionTimeoutError) { console.error('Anthropic timeout', name); throw new HttpsError('deadline-exceeded', 'ai_slow', { reason: 'ai_slow', step: name }); }
    if (e instanceof Anthropic.RateLimitError) throw new HttpsError('resource-exhausted', 'rate_limited');
    if (e instanceof Anthropic.AuthenticationError) { console.error('Anthropic key rejected'); throw new HttpsError('internal', 'AI request failed (401).'); }
    if (e instanceof Anthropic.APIError) { console.error('Anthropic API error', e.status, String(e.message).slice(0, 300)); throw new HttpsError('internal', `AI request failed (${e.status}).`); }
    throw e;
  }
  await settle(famId, callId, name, buildId, costOf(model, msg), true, tag);
  { const u = msg.usage || {}; console.log(`ask ${name} ${msg.model || model} in=${u.input_tokens || 0} out=${u.output_tokens || 0} cw=${u.cache_creation_input_tokens || 0} cr=${u.cache_read_input_tokens || 0} usd=${costOf(model, msg).toFixed(4)} ${msg.stop_reason}`); }
  if (msg.model && msg.model !== model) {   // the API answered on a fallback model
    await db.doc(`meta/ai_spend_${monthKey()}`).set({ fallbacks: FieldValue.increment(1) }, { merge: true }).catch(() => {});
    await serverLog({ fn: 'ask', kind: 'fallback', code: String(msg.model).slice(0, 60), msg: `${name}: asked ${model}, answered by ${msg.model}`, ms: 0 });
  }
  if (msg.stop_reason === 'refusal') throw new HttpsError('failed-precondition', 'refusal', { reason: 'refusal' });
  if (msg.stop_reason === 'max_tokens') throw new HttpsError('resource-exhausted', 'too_long', { reason: 'too_long' });
  const out = (msg.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  return extractJson(out);
}

exports.ask = onCall(
  {
    region: 'europe-west1',
    invoker: 'public',            // callable from the app (who may call is checked inside: signed-in parent, family, quota)
    secrets: [ANTHROPIC_API_KEY],
    timeoutSeconds: 540,
    memory: '512MiB',
    maxInstances: 10
  },
  async function ask(request) {
    // Only signed-in parents (Google or a verified email link) may spend AI credit; kid devices are anonymous.
    const auth = parentOnly(request);
    // the app's reachability check after a network failure (logFail): answers at once, not an error, nothing logged
    if (request.data && request.data.ping === true) return { json: { pong: true } };
    const { step: name, data = {}, images = [], famId, buildId } = request.data || {};
    if (typeof name === 'string' && Object.prototype.hasOwnProperty.call(STEPS, name) && STEPS[name].server) throw new HttpsError('invalid-argument', 'Unknown step.');   // the server's own steps
    const json = await runStep({ admin: isAdminUser(auth), uid: auth.uid, famId, buildId, name, data, images, fake: request.data.fake === true });
    return { json };
  }
);

/* ---------- a new practice set, built on the server ----------
   The phone sends the parent's form and the files once (submitBuild); the files are read right then (the scan step) and
   never kept. The rest runs here, in a task queue (runBuild), one AI step after another, with the same code the app uses
   (public/build-core.js: buildSet) – the parent may close the phone, even turn the screen off. Every answer goes into the
   build's log (builds/{id}/log/{n}); a task that runs out of time hands over to the next one, and a failed task is tried
   again (Cloud Tasks) – both replay the log, so nothing done is asked (or paid for) twice. The phone shows the build's
   progress (builds/{id}.prog), and the finished set is written to the family (families/{f}/sets), with the progress
   of the build, the log and the form deleted. A build that still fails can go on from its log (resumeBuild). */
const core = (() => { try { return require('../public/build-core.js'); } catch (_) { return require('./build-core.js'); } })();
const { onTaskDispatched } = require('firebase-functions/v2/tasks');
// notifications from the server (functions/push.js): the parent hears that a build is ready / stopped; the emulator writes them
// to families/{f}/pushTest instead of sending them
let PUSH_ = null;
const PUSH = () => PUSH_ || (PUSH_ = require('./push')({ db, core, fake: FAKE_OK(), site: SITE_URL.value().replace(/\/$/, ''), log: serverLog }));
const SITE_URL = defineString('SITE_URL', { default: 'https://study-for-fun-7b03c.web.app' });   // the catalog (ready practice sets)
const RUN_QUEUE = 'locations/europe-west1/functions/runBuild';
const RUN_ATTEMPTS = 4;                 // a task that fails is tried this many times (backoff 30 s → 5 min), then the build stops
const YIELD_MS = 17 * 60 * 1000;
const MAX_RUNS = BUILD_CALLS + 10;      // at least one new step per task – a build can never hand over for ever        // a task makes no new AI call after this – the next task goes on (tasks live 30 minutes)
// errors that come back the same for the same data: written into the log (a replay gives the same answer), never retried by itself
const SAME_AGAIN = new Set(['bad_input', 'refusal', 'too_long']);
// errors that stop the build at once (no automatic retry); the parent may still try to go on unless it is closed for good
const STOP_NOW = new Set(['budget', 'family_budget', 'build_calls', 'build_closed', 'replay_mismatch', 'bad_input', 'refusal', 'too_long', 'set_gone', 'too_big']);
const NOT_RESUMABLE = new Set(['build_calls', 'build_closed', 'replay_mismatch', 'bad_input', 'set_gone', 'too_big']);   // set_gone / too_big: an update whose set was deleted / would pass 1 MB
const reasonOf = e => String((e && e.details && e.details.reason) || (e && /^[a-z_]{3,30}$/.test(e.message || '') ? e.message : (e && e.code) || 'error'));
const ctl = (code, e) => Object.assign(new Error((e && e.message) || code), { code, ctl: true });   // not swallowed by buildSet
const buildRef = (famId, buildId) => db.doc(`families/${famId}/builds/${buildId}`);
const idOk = id => typeof id === 'string' && /^[A-Za-z0-9]{1,40}$/.test(id);

// the parent's form, checked and cut to its limits (the same limits the wizard has)
function cleanInput(x) {
  const bad = f => { throw new HttpsError('invalid-argument', 'bad_input: ' + f, { reason: 'bad_input', field: f }); };
  if (!x || typeof x !== 'object') bad('input');
  const str = (v, n, f, need) => { if (v == null || v === '') { if (need) bad(f); return ''; } if (typeof v !== 'string') bad(f); const t = v.trim().slice(0, n); if (need && !t) bad(f); return t; };
  const int = (v, lo, hi, f) => { v = +v; if (!Number.isInteger(v) || v < lo || v > hi) bad(f); return v; };
  const list = (v, max, n, f) => { if (v == null) return []; if (!Array.isArray(v)) bad(f); return v.filter(t => typeof t === 'string' && t.length <= n).slice(-max); };
  if (!Array.isArray(x.topics)) bad('topics');
  const topics = [...new Set(x.topics.map(t => str(t, 120, 'topics')).filter(Boolean))];
  if (!topics.length || topics.length > 30) bad('topics');
  if (!Array.isArray(x.chapters) || !x.chapters.length || x.chapters.length > 10) bad('chapters');
  const chapters = x.chapters.map(c => { if (!c || typeof c !== 'object' || !Array.isArray(c.topics)) bad('chapters');
    const tp = c.topics.map(t => str(t, 120, 'chapters')).filter(Boolean).slice(0, 30); if (!tp.length) bad('chapters');
    // a vocabulary chapter: the words the parent confirmed (the scan found them) – each one is practised (build-core: cover)
    const items = c.items == null ? [] : !Array.isArray(c.items) || c.items.length > 12 ? bad('chapters')
      : c.items.map(i => (i && typeof i === 'object' ? { w: str(i.w, 60, 'chapters'), t: str(i.t, 80, 'chapters') } : bad('chapters'))).filter(i => i.w);
    return { title: str(c.title, 80, 'chapters'), topics: tp, count: int(c.count, 5, 20, 'chapters'), ...(items.length ? { items } : {}) }; });
  const kidId = str(x.kidId, 40, 'kidId', true); if (!/^[A-Za-z0-9_-]+$/.test(kidId)) bad('kidId');
  const examDate = str(x.examDate, 10, 'examDate'); if (examDate && !/^\d{4}-\d{2}-\d{2}$/.test(examDate)) bad('examDate');
  const sk = x.skip && typeof x.skip === 'object' ? x.skip : {};
  return { name: str(x.name, 40, 'name') || 'הילד/ה', reinf: str(x.reinf, 60, 'reinf') || null, sname: str(x.sname, 40, 'sname').replace(/[<>]/g, ''), gi: core.gradeIx(int(x.gi, 0, 11, 'gi')),   // grades 1–8 only: an old form's higher grade is built as ח'
    subject: str(x.subject, 60, 'subject', true), other: core.otherName(str(x.other, 60, 'other')),   // "אחר": the subject the parent named
    topics, perRound: int(x.perRound, 5, 20, 'perRound'), kidId, chapters, text: str(x.text, 8000, 'text'), link: str(x.link, 300, 'link'),
    pages: str(x.pages, 200, 'pages'), examDate, dailyGoal: int(x.dailyGoal, 1, 10, 'dailyGoal'),
    // a focused build (reinf): the source set's own questions of the weak topics – the only words / facts it may ask about
    mat: list(x.mat, 150, 200, 'mat'),
    // what the pool must not give this kid (the phone knows: its ready sets, the ready questions it got, what it answered correctly)
    skip: { have: list(sk.have, 200, 60, 'skip'), used: list(sk.used, 4000, 80, 'skip'), solved: list(sk.solved, 6000, 16, 'skip') },
    // the pages already read on the phone (the scan step, before the summary – it found the topics): not read again here
    scan: x.scan == null ? null : (typeof x.scan !== 'object' || Array.isArray(x.scan)) ? bad('scan')
      : { detected_topics: list(x.scan.detected_topics, 30, 120, 'scan'), styles: str(x.scan.styles, 400, 'scan'), difficulty: str(x.scan.difficulty, 200, 'scan'),
        scope: core.cleanScope(x.scan.scope), files: int(x.scan.files == null ? 0 : x.scan.files, 0, MAX_IMAGES, 'scan') },
    // a focused build of a set built with material: the source set's scope (what its pages held – never the pages)
    scope: core.cleanScope(x.scope),
    // explanations (הסברים): the box in the wizard's summary – the app sends true / false; an older app sends nothing (none)
    expl: x.expl === true,
    // vocabulary (with chapters[].items): the direction and the words' language
    vocab: x.vocab == null ? null : (typeof x.vocab !== 'object' || Array.isArray(x.vocab)) ? bad('vocab')
      : { dir: ['from', 'to', 'both'].includes(x.vocab.dir) ? x.vocab.dir : 'both', lang: str(x.vocab.lang, 30, 'vocab') } };
}

// a new build: one of this month's free builds, or one paid credit (startBuild – the older app – and submitBuild)
async function openBuild(auth, famId, subject, extra = {}) {
  const month = monthKey(), adminUser = isAdminUser(auth), sc = await scopeOf(famId);
  const usageRef = sc.usage(month), billRef = sc.cls ? null : db.doc(`families/${sc.quotaFam || famId}/billing/main`);
  const tRef = sc.cls ? db.doc(`teachers/${sc.owner}`) : null;
  // a teacher: one build to try with no students; from the second on, at least MIN_STUDENTS approved students in their groups
  const students = sc.cls && !adminUser ? await approvedStudents(sc.owner, sc.priv) : 0;
  const EVER = sc.priv ? 'buildsPriv' : 'builds';                     /* the first build to try: once in each world */
  const ref = db.collection(`families/${famId}/builds`).doc();
  return db.runTransaction(async (tx) => {
    const [u, b, t] = await Promise.all([tx.get(usageRef), billRef ? tx.get(billRef) : null, tRef ? tx.get(tRef) : null]);
    const used = u.data()?.builds || 0, credits = (b && b.data()?.credits) || 0, ever = (t && t.data()?.[EVER]) || 0;
    let kind;
    if (adminUser) kind = 'admin';
    else if (sc.cls && ever >= 1 && students < MIN_STUDENTS) throw new HttpsError('failed-precondition', 'need_students', { reason: 'need_students', min: MIN_STUDENTS, students });
    else if (used < sc.free) kind = 'free';
    else if (credits > 0) kind = 'paid';
    else throw new HttpsError('resource-exhausted', 'quota', { reason: 'quota', used, free: sc.free, credits, price: PRICE_ILS, ...(sc.cls ? { teacher: true } : {}) });
    tx.set(usageRef, { builds: FieldValue.increment(kind === 'admin' ? 0 : 1), month }, { merge: true });
    if (tRef && kind !== 'admin') tx.set(tRef, { [EVER]: FieldValue.increment(1) }, { merge: true });
    if (kind === 'paid') tx.set(billRef, { credits: FieldValue.increment(-1) }, { merge: true });
    tx.set(ref, { by: auth.uid, at: Date.now(), kind, calls: 0, status: 'running', subject: String(subject).slice(0, 60), month, ...extra });
    return { buildId: ref.id, kind, used: used + (kind === 'admin' ? 0 : 1), free: sc.free, credits: credits - (kind === 'paid' ? 1 : 0), price: PRICE_ILS, ...(sc.cls ? { teacher: true } : {}) };
  });
}
// a teacher's approved students, in all their groups (a parent signed, the teacher approved)
async function approvedStudents(owner, priv) {      /* in the same world only (the school's classes / the private groups) */
  const t = await db.doc(`teachers/${owner}`).get(), all = (t.exists && Array.isArray(t.data().classes)) ? t.data().classes : [];
  const ids = (await Promise.all(all.map(c => scopeOf(c).then(x => x && x.cls && !!x.priv === !!priv ? c : null).catch(() => null)))).filter(Boolean);
  const n = await Promise.all(ids.map(c => db.collection(`families/${c}/consents`).where('status', '==', 'digital').count().get().then(r => r.data().count).catch(() => 0)));
  return n.reduce((a, b) => a + b, 0);
}
// End a running build (done / failed / cancelled). One that ended before it really started (≤ 3 AI calls, not done) gives its
// free build / credit back – at most REFUNDS_PER_MONTH times a month, so "start, call, fail on purpose" cannot repeat for free.
async function closeBuild(famId, buildId, status, extra = {}) {
  const ref = buildRef(famId, buildId);
  return db.runTransaction(async (tx) => {
    const bd = await tx.get(ref);
    if (!bd.exists || bd.data().status !== 'running') return { refunded: false, closed: false };
    const d = bd.data(), sc = await scopeOf(famId), usageRef = sc.usage(d.month);
    if (d.upd) {          // an update: never a build to give back – a failed / cancelled one is not counted among the set's updates
      tx.update(ref, { status, endedAt: Date.now(), prog: bareProg(d.prog), ...extra });
      if (status !== 'done' && d.upd.counted && setIdOk(d.upd.setId)) tx.set(db.doc(`families/${famId}/usage/${d.month}`), { updates: { [d.upd.setId]: FieldValue.increment(-1) } }, { merge: true });
      return { refunded: false, closed: true, d };
    }
    const refunds = (await tx.get(usageRef)).data()?.refunds || 0;
    const refund = status !== 'done' && d.calls <= 3 && d.kind !== 'admin' && refunds < REFUNDS_PER_MONTH;
    tx.update(ref, { status, endedAt: Date.now(), refunded: refund, prog: bareProg(d.prog), ...extra, ...(refund ? { resumable: false } : {}) });
    if (refund) tx.set(usageRef, { refunds: FieldValue.increment(1), ...(d.kind === 'free' ? { builds: FieldValue.increment(-1) } : {}) }, { merge: true });
    if (refund && sc.cls && d.kind === 'free') tx.set(db.doc(`teachers/${sc.owner}`), { [sc.priv ? 'buildsPriv' : 'builds']: FieldValue.increment(-1) }, { merge: true });
    if (refund && d.kind === 'paid') tx.set(db.doc(`families/${sc.quotaFam || famId}/billing/main`), { credits: FieldValue.increment(1) }, { merge: true });
    return { refunded: refund, closed: true, d };
  }).then(async r => {
    // a build on the server: its adults hear it is ready / stopped (a phone's own build is watched on that phone – no message)
    if (r.closed && r.d.srv) {
      try { await PUSH().afterBuild(famId, r.d, status, extra.setId, (r.d.fake && r.d.test && Number.isFinite(r.d.test.now) && FAKE_OK()) ? r.d.test.now : Date.now()); }
      catch (e) { await serverLog({ fn: 'push', kind: 'error', code: 'afterBuild', msg: String(e.message || e).slice(0, 200), ms: 0 }); }
    }
    delete r.d; return r;
  });
}
// a build that is over keeps of its progress only each step's state – not the details (the scan describes the material)
const bareProg = p => Object.fromEntries(Object.entries(p && typeof p === 'object' ? p : {}).map(([k, v]) => [k, { s: (v && v.s) || '' }]));
// the form and the log of a build that is over (they hold the parent's pasted text and the questions on their way)
async function cleanBuild(ref) {
  await delPrefix(`${ref.path}/pages/`);                 // the pages that waited beside the build (moved to the set already, or not needed)
  await ref.get().then(b => b.exists && b.data().status !== 'running' && b.data().prog ? ref.update({ prog: bareProg(b.data().prog) }) : null).catch(() => {});
  for (const sub of ['log', 'state']) {
    const docs = (await ref.collection(sub).listDocuments().catch(() => []));
    for (let k = 0; k < docs.length; k += 400) { const b = db.batch(); docs.slice(k, k + 400).forEach(d => b.delete(d)); await b.commit().catch(() => {}); }
  }
}
const logSet = (ref, n, step, v, err) => ref.collection('log').doc(String(n).padStart(4, '0')).set(err ? { n, step, err } : { n, step, v: JSON.stringify(v) });
async function runQueue(famId, buildId, run) {
  const emu = process.env.CLOUD_TASKS_EMULATOR_HOST;
  if (FAKE_OK() && emu) {                  // the emulator: straight to its Cloud Tasks (the Admin SDK wants Google credentials even there)
    const proj = process.env.GCLOUD_PROJECT || JSON.parse(process.env.FIREBASE_CONFIG || '{}').projectId;
    const r = await fetch(`http://${emu}/projects/${proj}/locations/europe-west1/queues/runBuild/tasks`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: { httpRequest: { url: '', oidcToken: { serviceAccountEmail: 'emulated@example.com' }, headers: { 'Content-Type': 'application/json' },
        body: Buffer.from(JSON.stringify({ data: { famId, buildId, run } })).toString('base64') } } }) });
    if (!r.ok) throw new Error('enqueue ' + r.status + ' ' + (await r.text()).slice(0, 200));
    return;
  }
  const { getFunctions } = require('firebase-admin/functions');
  await getFunctions().taskQueue(RUN_QUEUE).enqueue({ famId, buildId, run }, { dispatchDeadlineSeconds: 1800 });
}
// a line in the family's failure log (the parent's ☰ → דיווחים, and the app admins) – no prompt text
async function famErr(famId, where, code, msg) {
  try { await db.collection(`families/${famId}/errlog`).add({ at: Date.now(), where, code: String(code).slice(0, 60), msg: noPaths(msg).slice(0, 300), subject: '', ver: 'server', by: '' }); } catch (_) {}
}

// Start a new practice set (the older app, which runs the build itself): uses one of this month's free builds, or one paid credit.
exports.startBuild = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 10 }, async function startBuild(request) {
  const auth = parentOnly(request);
  const { famId, subject = '' } = request.data || {};
  await checkFamily(auth.uid, famId);
  await checkBudget();
  await checkFamilyBudget(auth, famId);
  return openBuild(auth, famId, subject);
});

// End a build: ok / failed (the older app), cancel (the parent cancelled), dismiss (a stopped build off the kid's card).
exports.endBuild = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 10 }, async function endBuild(request) {
  const auth = parentOnly(request);
  const { famId, buildId, ok, cancel, dismiss } = request.data || {};
  await checkFamily(auth.uid, famId);
  if (!idOk(buildId)) throw new HttpsError('invalid-argument', 'Missing build.');
  const ref = buildRef(famId, buildId), d = (await ref.get()).data();
  if (!d) return { refunded: false };
  if (dismiss) { if (d.status !== 'running') { await ref.update({ hidden: true }); if (d.srv) await cleanBuild(ref); } return { refunded: false }; }
  const r = await closeBuild(famId, buildId, cancel ? 'cancelled' : ok ? 'done' : 'failed');
  if (d.srv && cancel) await cleanBuild(ref);
  return { refunded: r.refunded };
});

// The phone sends a new build: the form and the files. The files are read now (the scan step) – the rest runs in runBuild.
exports.submitBuild = onCall({ region: 'europe-west1', invoker: 'public', secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 540, memory: '512MiB', maxInstances: 10 },
  async function submitBuild(request) {
    const auth = parentOnly(request);
    const { famId, input, images = [], keep = [], fake, test } = request.data || {};
    await checkFamily(auth.uid, famId);
    const I = cleanInput(input);
    if (auth.uid !== famId && !isAdminUser(auth)) {                 // a tutor builds only for the kids of its invitation
      const m = (await db.doc(`families/${famId}/members/${auth.uid}`).get()).data() || {};
      if (m.role === 'tutor' && !(Array.isArray(m.kids) && m.kids.includes(I.kidId))) throw new HttpsError('permission-denied', 'Not this tutor\'s kid.');
    }
    filesContent(images, true);                                      // the files' limits, before anything is counted
    if (!Array.isArray(keep) || (keep.length && images.length)) throw new HttpsError('invalid-argument', 'bad_input: keep', { reason: 'bad_input', field: 'keep' });
    filesContent(keep, true);
    await checkBudget();
    await checkFamilyBudget(auth, famId);
    const isFake = FAKE_OK() && fake === true;
    // the pages were read on the phone already (I.scan): their answer goes into the log as the scan step – not asked again
    const scanned = I.scan; delete I.scan;
    if (scanned && images.length) throw new HttpsError('invalid-argument', 'bad_input: scan', { reason: 'bad_input', field: 'scan' });
    I.files = scanned ? Math.max(scanned.files, I.text ? 0 : 1) : images.length;
    const t = await openBuild(auth, famId, I.subject, { srv: true, kidId: I.kidId, run: 1, prog: {},
      ...(isFake ? { fake: true, test: test && typeof test === 'object' ? JSON.parse(JSON.stringify(test)) : null } : {}) });
    const ref = buildRef(famId, t.buildId);
    try {
      await ref.collection('state').doc('input').set({ I: JSON.stringify(I) });
      if (!I.reinf && !(await scopeOf(famId)).cls) await keepPages(ref.path, images.length ? images : keep);   // the pages – kept with the set (never a group's or a focused set's)
      if (scanned) {
        const { files, ...v } = scanned;
        await logSet(ref, 0, 'scan', { ...v, missing_from_parent_list: v.detected_topics.filter(t => !I.topics.includes(t)) });
      } else if (I.text || images.length) {
        const v = await runStep({ admin: t.kind === 'admin', uid: null, famId, buildId: t.buildId, name: 'scan', images, fake: isFake,
          data: { ctx: core.aiCtx(I.gi, I.subject, I.topics, { pages: I.pages, link: I.link }), text: I.text } });
        await logSet(ref, 0, 'scan', v);
      }
      await runQueue(famId, t.buildId, 1);
    } catch (e) {
      await closeBuild(famId, t.buildId, 'failed', { err: reasonOf(e), resumable: false });
      await cleanBuild(ref);
      throw e;
    }
    return { ...t, prog: { scan: { s: 'run', d: '' } } };
  });

// A build that stopped goes on from its log (the parent: "▶ להמשיך"), on the same build – within its 3 hours.
exports.resumeBuild = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 10 }, async function resumeBuild(request) {
  const auth = parentOnly(request);
  const { famId, buildId } = request.data || {};
  await checkFamily(auth.uid, famId);
  if (!idOk(buildId)) throw new HttpsError('invalid-argument', 'Missing build.');
  const ref = buildRef(famId, buildId);
  const run = await db.runTransaction(async tx => {
    const d = (await tx.get(ref)).data();
    if (!d || !d.srv || d.status !== 'failed' || !d.resumable || d.refunded || Date.now() - d.at > buildHours(d) * 36e5 - 10 * 60e3) {
      throw new HttpsError('failed-precondition', 'build_closed', { reason: 'build_closed' });
    }
    // an update given back when it stopped (not counted) counts again when it goes on – within the month's limit
    if (d.upd && d.upd.counted && setIdOk(d.upd.setId)) {
      const uRef = db.doc(`families/${famId}/usage/${d.month}`), used = +(((await tx.get(uRef)).data() || {}).updates || {})[d.upd.setId] || 0;
      if (used >= UPD_PER_MONTH) throw updErr('update_limit', { max: UPD_PER_MONTH }, 'resource-exhausted');
      tx.set(uRef, { updates: { [d.upd.setId]: FieldValue.increment(1) } }, { merge: true });
    }
    tx.update(ref, { status: 'running', run: (d.run || 1) + 1, err: FieldValue.delete(), resumable: FieldValue.delete(), endedAt: FieldValue.delete() });
    return (d.run || 1) + 1;
  });
  // the step that stopped the build is asked again (an answer that "came back the same" may come back fine this time)
  const last = await ref.collection('log').orderBy('n', 'desc').limit(1).get();
  if (!last.empty && last.docs[0].data().err) await last.docs[0].ref.delete();
  await runQueue(famId, buildId, run);
  return { ok: true };
});

/* ---------- an update of an existing practice set, built on the server (the owner's decisions 13.12) ----------
   The parent collects every change in one screen and sends it once (submitUpdate): new topics (a new chapter each, at the END of
   the road – existing chapter numbers never move), more questions for chapters (+6 / +12 / +18), chapters to remove, the test date,
   and the pages already read on the phone (input.scan – the same scan as a new build; the files never come here). It runs as a
   build of kind 'update' on the same machinery: runBuild (Cloud Tasks), the build's log (nothing asked twice, a failed task tried
   again, a hand-over after YIELD_MS, "▶ להמשיך" – resumeBuild), builds/{id}.prog. The server reads the set itself – a copy taken
   when the update is sent (builds/{id}/state/base) is what the AI sees; the questions a phone sends are never used.
   At the end ONE transaction re-reads the set and merges onto it (writeUpdate) – a question the parent deleted or reported
   meanwhile does not come back. A failed / cancelled update leaves the set exactly as it was and is not counted.
   Not a build: never one of the month's builds or a credit; at most UPD_PER_MONTH updates a month for each set
   (families/{f}/usage/{month}.updates.{setId} – counted when sent, given back when it fails or is cancelled). The money: the same
   reserve / settle, the family's $8 a month and the app's $100 a day; recorded per step on the build and on the month apart
   (meta/ai_spend_<month>.upd). Stopped by a cap: whatever was finished goes in (it counts as an update), the rest is in
   builds/{id}.res.left, and the parent may keep it for later – families/{f}/setPend/{setId} (savePend / cancelPend), continued by
   submitUpdate {cont: true} without counting again. */
const UPD_PER_MONTH = 2;
const UPD_MORE = [6, 12, 18];                 // more questions for a chapter: the counts the parent may pick
const PEND_DAYS = 60;                         // a request kept for later (with what was read from the pages) – at most this long
// a stopped update's leftovers are kept even when the parent never chose (saved: false = not chosen yet – the phone still offers
// "לשמור לחודש הבא" / "לא צריך"; closing the app without choosing keeps it, the owner's decision 13.12)
const PAY_ON = false;                         // "להוסיף עכשיו בתשלום" – not built yet: payUpdate refuses while this is off
const UPD_CALL_USD = 0.1, UPD_MARGIN = 1.5;   // a unit is started only when the money left covers its calls (×margin) + one call at its most
// Firestore's limit is 1,048,576 bytes a document. A catalog question is 270–680 bytes (median ~485, science sets ~670);
// UPD_Q_BYTES is a new AI question's estimate – an update that would pass SET_MAX_BYTES is refused before it starts.
const SET_MAX_BYTES = 950000, UPD_Q_BYTES = 700;
// the owner's decision (13.12): new chapters go before a set's general review chapter, which gets review questions on them
const UPD_REV_ON = true, UPD_REV_MAX = 12;
// what the parent asked that needs no AI (removing chapters, the test's date) – sent back when nothing of the AI went in, for the
// phone to do at once (the owner's decision 13.12, "b": the removals / date never wait for the money)
const askNoAi = (U, base) => (U.del && U.del.length) || U.examDate !== undefined ? { ask: { del: (U.del || []).map(i => ({ i, title: chTitle(base.chapters[i]) })), ...(U.examDate !== undefined ? { examDate: U.examDate } : {}) } } : {};
const pendRef = (famId, setId) => db.doc(`families/${famId}/setPend/${setId}`);
const setIdOk = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(id);
const updErr = (reason, extra = {}, code = 'failed-precondition') => new HttpsError(code, reason, { reason, ...extra });

// an owner / admin of the family (never a helper, a tutor, a kid's phone or a stranger)
async function fullAdult(auth, famId) {
  await checkFamily(auth.uid, famId);
  if (auth.uid === famId) return;
  const f = await db.doc(`families/${famId}`).get();
  if (f.exists && f.data().ownerUid === auth.uid && f.data().kind !== 'class') return;
  const m = await db.doc(`families/${famId}/members/${auth.uid}`).get();
  if (m.exists && m.data().role === 'admin') return;
  throw updErr('not_admin', {}, 'permission-denied');
}
// only a family's own set: never the demo, a focused set, one in the bin, a group's / teacher's set or an assignment
async function updatable(famId, set) {
  if (!set || !Array.isArray(set.questions)) throw updErr('set_gone', {}, 'not-found');
  if (set.demo) throw updErr('demo');
  if (set.reinf) throw updErr('focused');
  if (set.binAt) throw updErr('in_bin');
  if (set.to || set.ass || set.grp || (await scopeOf(famId)).cls) throw updErr('group');
}
// the set's chapters as the app shows them (getChapters): its own list, or – a set from before chapters – rounds of perRound
// questions (the same numbering the kid's history already has)
function ensureChapters(set) {
  const QS = set.questions.filter(q => q && q.lvl !== 2);
  if (Array.isArray(set.chapters) && set.chapters.length && QS.some(q => q.ch != null)) return set;
  const per = set.perRound || 10, n = Math.max(1, Math.ceil(QS.length / per)), C = [];
  for (let i = 0; i < n; i++) { const part = QS.slice(i * per, (i + 1) * per), tp = [...new Set(part.map(q => q.topic))];
    part.forEach(q => { q.ch = i; }); C.push({ title: tp.join(' + '), topics: tp, count: part.length }); }
  set.chapters = C; return set;
}
const chTitle = c => String((c && c.title) || '').slice(0, 80);
// the base's chapter numbers → the set's now (the parent may have removed a chapter on the phone meanwhile): the same place
// when every title is still there in order, else by title; null = gone
function chapterMap(baseC, liveC) {
  if (baseC.length === liveC.length && baseC.every((c, i) => chTitle(c) === chTitle(liveC[i]))) return baseC.map((_, i) => i);
  const used = new Set();
  return baseC.map(c => { const j = liveC.findIndex((x, k) => !used.has(k) && chTitle(x) === chTitle(c)); if (j < 0) return null; used.add(j); return j; });
}
// the AI calls one unit may make (a new chapter, or more questions of one chapter) – the same counting as BUILD_CALLS: write 1,
// pictures ≤ 2 rounds of 12, blind solve, review with the chapter (its questions in 40s), fix 1, re-solve, re-review
const unitCalls = (n, ctxN = 0) => 1 + 2 * Math.ceil(n / 12) + Math.ceil(n / 40) + Math.ceil((n + ctxN) / 40) + 1 + Math.ceil(n / 40) + Math.ceil((n + ctxN) / 40);
function updBudget(U, base) {
  const ctxN = ch => base.questions.filter(q => q && q.lvl !== 2 && (q.ch ?? 0) === ch).length;
  const units = core.updUnits(U), calls = units.reduce((a, u) => a + unitCalls(u.n, u.kind !== 'new' ? ctxN(u.ch) : 0), 0) + 10;
  return { units: units.length, maxCalls: calls, hours: Math.max(BUILD_HOURS, Math.ceil(calls / 40)), questions: units.reduce((a, u) => a + u.n, 0) };
}
const setBytes = set => Buffer.byteLength(JSON.stringify({ set }));

// the parent's request, checked against the set (its chapters as they are now)
function cleanUpdate(x, base) {
  const bad = f => { throw new HttpsError('invalid-argument', 'bad_input: ' + f, { reason: 'bad_input', field: f }); };
  if (!x || typeof x !== 'object') bad('input');
  const C = base.chapters, int = v => Number.isInteger(v) ? v : NaN;
  const topics = x.topics == null ? [] : Array.isArray(x.topics) ? [...new Set(x.topics.map(t => typeof t === 'string' ? t.trim().slice(0, 120) : bad('topics')).filter(Boolean))] : bad('topics');
  if (topics.length > 50) bad('topics');
  const more = x.more == null ? [] : Array.isArray(x.more) ? x.more.map(m => { if (!m || typeof m !== 'object') bad('more'); const ch = int(m.ch), n = int(m.n);
    if (!(ch >= 0 && ch < C.length) || !UPD_MORE.includes(n)) bad('more'); return { ch, n }; }) : bad('more');
  if (new Set(more.map(m => m.ch)).size !== more.length) bad('more');
  const del = x.del == null ? [] : Array.isArray(x.del) ? [...new Set(x.del.map(c => { c = int(c); if (!(c >= 0 && c < C.length)) bad('del'); return c; }))] : bad('del');
  if (del.some(c => more.some(m => m.ch === c))) bad('del');
  if (del.length >= C.length && !topics.length) bad('del');                  // never a set with no chapter left
  if (!topics.length && !more.length) bad('nothing');                        // removing / the date alone: done on the phone (no AI)
  let examDate;
  if (x.examDate !== undefined) { if (x.examDate === null || x.examDate === '') examDate = ''; else if (typeof x.examDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.examDate)) examDate = x.examDate; else bad('examDate'); }
  const s = x.scan;
  const scan = s == null ? null : (typeof s !== 'object' || Array.isArray(s)) ? bad('scan')
    : { detected_topics: (Array.isArray(s.detected_topics) ? s.detected_topics : []).filter(t => typeof t === 'string' && t.length <= 120).slice(0, 30),
      styles: typeof s.styles === 'string' ? s.styles.trim().slice(0, 400) : '', difficulty: typeof s.difficulty === 'string' ? s.difficulty.trim().slice(0, 200) : '',
      scope: core.cleanScope(s.scope), files: Number.isInteger(s.files) && s.files >= 0 && s.files <= MAX_IMAGES ? s.files : 0 };
  return { topics, more, del, ...(examDate !== undefined ? { examDate } : {}), scan };
}

// is the money left enough for this unit? (logged by the caller – a replay asks nothing)
async function affordUnit(famId, ref, admin, u, ctxN) {
  const sc = await scopeOf(famId), [us, day, bd] = await Promise.all([sc.usage().get(), db.doc(`meta/ai_day_${dayKey()}`).get(), ref.get()]);
  const b = bd.data() || {}, per = b.calls >= 3 && b.usd > 0 ? b.usd / b.calls : UPD_CALL_USD;
  const need = unitCalls(u.n, ctxN) * per * UPD_MARGIN + stepMaxUsd('fix', 40000);
  const left = (d, cap) => cap - ((d && d.usd) || 0) - liveRes(d).sum;
  return left(day.data(), await dailyCap()) >= need && (admin || left(us.data(), sc.cap) >= need);
}

// open an update: the checks, the month's count (unless it continues a kept request), the build doc, its form and the set's copy
async function openUpdate(auth, famId, setId, U, base, o) {
  const adminUser = isAdminUser(auth), month = o.month || monthKey(), ref = db.collection(`families/${famId}/builds`).doc();
  const setRef = db.doc(`families/${famId}/sets/${setId}`), usageRef = db.doc(`families/${famId}/usage/${month}`);
  const B = updBudget(U, base), count = !o.cont && !adminUser;
  // only one update of a set at a time
  const running = (await db.collection(`families/${famId}/builds`).where('status', '==', 'running').get()).docs.some(d => d.data().upd && d.data().upd.setId === setId);
  if (running) throw updErr('update_running');
  const t = await db.runTransaction(async tx => {
    const [s, u] = await Promise.all([tx.get(setRef), tx.get(usageRef)]);
    await updatable(famId, s.exists ? s.data().set : null);
    const used = +((u.data() || {}).updates || {})[setId] || 0;
    if (count && used >= UPD_PER_MONTH) throw updErr('update_limit', { max: UPD_PER_MONTH }, 'resource-exhausted');
    if (count) tx.set(usageRef, { updates: { [setId]: FieldValue.increment(1) } }, { merge: true });
    tx.set(ref, { by: auth.uid, at: Date.now(), kind: adminUser ? 'admin' : o.paid ? 'paid' : 'upd', calls: 0, status: 'running', subject: String(base.subject || '').slice(0, 60), month,
      srv: true, kidId: typeof base.kidId === 'string' ? base.kidId : '', run: 1, prog: {}, upd: { setId, ...(o.cont ? { cont: true } : {}), ...(count ? { counted: true } : {}) },
      maxCalls: B.maxCalls, hours: B.hours, units: B.units, ...(o.extra || {}) });
    return { buildId: ref.id, used: used + (count ? 1 : 0), max: UPD_PER_MONTH };
  });
  try {
    await ref.collection('state').doc('input').set({ I: JSON.stringify(U) });
    await ref.collection('state').doc('base').set({ S: JSON.stringify(base) });
    await keepPages(ref.path, o.keep);
    if (U.files) await logSet(ref, 0, 'scan', { ...o.scan, missing_from_parent_list: [] });
    await runQueue(famId, t.buildId, 1);
  } catch (e) {
    await closeBuild(famId, t.buildId, 'failed', { err: reasonOf(e), resumable: false });
    await cleanBuild(ref);
    throw e;
  }
  return t;
}
// what the parent asked, in names: topics as written, chapters as titled in the set
const leftNames = (U, base) => ({ topics: U.topics.slice(), more: U.more.map(m => ({ ch: chTitle(base.chapters[m.ch]), i: m.ch, n: m.n })) });
// what was read from the pages, kept with a request for later (never the files)
const scanKeep = s => s ? { detected_topics: s.detected_topics || [], styles: s.styles || '', difficulty: s.difficulty || '', scope: core.cleanScope(s.scope) } : null;

// The phone sends an update of a set (or continues a kept request: cont)
exports.submitUpdate = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 10 }, async function submitUpdate(request) {
  const auth = parentOnly(request);
  const { famId, setId, input, cont, fake, test, keep = [] } = request.data || {};
  await fullAdult(auth, famId);
  if (!setIdOk(setId)) throw new HttpsError('invalid-argument', 'bad_input: setId', { reason: 'bad_input', field: 'setId' });
  if (!Array.isArray(keep) || (keep.length && (cont === true || !(input && input.scan)))) throw new HttpsError('invalid-argument', 'bad_input: keep', { reason: 'bad_input', field: 'keep' });
  filesContent(keep, true);
  return startUpdate(auth, famId, setId, cont === true ? null : input, { cont: cont === true, fake, test, keep });
});
// "להוסיף עכשיו בתשלום": continues a stopped update from where it stopped (only what is missing) with one paid credit – off for now
exports.payUpdate = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 5 }, async function payUpdate(request) {
  const auth = parentOnly(request);
  const { famId, setId } = request.data || {};
  await fullAdult(auth, famId);
  if (!PAY_ON) throw updErr('pay_off');
  if (!setIdOk(setId)) throw new HttpsError('invalid-argument', 'bad_input: setId', { reason: 'bad_input', field: 'setId' });
  const billRef = db.doc(`families/${(await scopeOf(famId)).quotaFam || famId}/billing/main`);
  await db.runTransaction(async tx => { const b = await tx.get(billRef); if (!((b.data() || {}).credits > 0)) throw updErr('no_credits', {}, 'resource-exhausted');
    tx.set(billRef, { credits: FieldValue.increment(-1) }, { merge: true }); });
  return startUpdate(auth, famId, setId, null, { cont: true, paid: true });
});
async function startUpdate(auth, famId, setId, input, o) {
  const isFake = FAKE_OK() && o.fake === true, test = isFake && o.test && typeof o.test === 'object' ? JSON.parse(JSON.stringify(o.test)) : null;
  const month = test && /^\d{4}-\d{2}$/.test(test.month || '') ? test.month : monthKey();
  const snap = await db.doc(`families/${famId}/sets/${setId}`).get(), live = snap.exists ? snap.data().set : null;
  await updatable(famId, live);
  const base = ensureChapters(JSON.parse(JSON.stringify(live)));
  let U, scan;
  if (o.cont) {                                                          // a kept request: only what is still missing
    const p = (await pendRef(famId, setId).get()).data();
    if (!p) throw updErr('no_pending');
    const more = (p.more || []).map(m => { let ch = Number.isInteger(m.ch) && base.chapters[m.ch] && chTitle(base.chapters[m.ch]) === m.title ? m.ch : base.chapters.findIndex(c => chTitle(c) === m.title);
      return ch >= 0 && UPD_MORE.includes(m.n) ? { ch, n: m.n } : null; }).filter(Boolean);
    const topics = (p.topics || []).filter(t => typeof t === 'string' && t.trim());
    if (!topics.length && !more.length) { await pendRef(famId, setId).delete(); throw updErr('no_pending'); }
    scan = p.scan ? { ...p.scan, files: 1 } : null;
    U = { topics, more: more.filter((m, i, a) => a.findIndex(x => x.ch === m.ch) === i), del: [], scan };
  } else U = cleanUpdate(input, base);
  scan = U.scan; delete U.scan;
  U.kind = 'update'; U.setId = setId; U.files = scan ? Math.max(1, scan.files || 0) : 0;
  U.perRound = Math.max(5, Math.min(20, Number.isInteger(base.perRound) && base.perRound > 0 ? base.perRound : 10));
  // a set with a general review chapter: review questions on the new topics too (a few each – core.revPer – at most UPD_REV_MAX)
  const ri = core.revChapter(base);
  if (UPD_REV_ON && ri >= 0 && U.topics.length && !U.del.includes(ri)) U.rev = { ch: ri, n: Math.min(UPD_REV_MAX, core.revPer(base) * U.topics.length) };
  // Firestore's 1 MB a document: refused before anything is spent when the grown set could not be written
  const B = updBudget(U, base), now = setBytes(live), grow = B.questions * UPD_Q_BYTES;
  if (now + grow > SET_MAX_BYTES) throw updErr('too_big', { bytes: now, max: Math.max(0, Math.floor((SET_MAX_BYTES - now) / UPD_Q_BYTES)) });
  const extra = isFake ? { fake: true, test } : {};
  // the money: the app's day, and the family's month – reached already → nothing starts; everything is "left" (and may be kept)
  const adminUser = isAdminUser(auth);
  let capped = null;
  try { await checkBudget(); if (!adminUser) await checkFamilyBudget(auth, famId); } catch (e) { if (e.code === 'resource-exhausted') capped = reasonOf(e); else throw e; }
  if (capped) {
    const ref = db.collection(`families/${famId}/builds`).doc(), res = { added: [], moreDone: [], removed: [], left: leftNames(U, base), reason: 'cap', ...askNoAi(U, base) };
    await ref.set({ by: auth.uid, at: Date.now(), endedAt: Date.now(), kind: adminUser ? 'admin' : 'upd', calls: 0, status: 'failed', err: capped, resumable: false,
      subject: String(base.subject || '').slice(0, 60), month, srv: true, kidId: typeof base.kidId === 'string' ? base.kidId : '', prog: {}, upd: { setId, ...(o.cont ? { cont: true } : {}) }, res, ...extra });
    await keepLeft(famId, setId, ref.id, res.left, base.chapters.map((_, i) => i), scan, o.cont);
    return { buildId: ref.id, status: 'failed', err: capped, res };
  }
  const t = await openUpdate(auth, famId, setId, U, base, { cont: o.cont, paid: o.paid, month, scan: scanKeep(scan), extra, keep: scan ? o.keep : null });
  return { ...t, prog: { scan: { s: 'run', d: '' } } };
}
// what an update could not build (a cap stopped it), kept as a request for later – one per set (a newer one replaces it);
// fin: a base chapter number → its number in the set after the update (removed chapters: null)
async function keepLeft(famId, setId, buildId, left, fin, scan, cont) {
  const ref = pendRef(famId, setId), old = (await ref.get()).data();
  const more = left.more.map(m => fin[m.i] == null ? null : { ch: fin[m.i], n: m.n, title: m.ch }).filter(Boolean);
  if (!left.topics.length && !more.length) return;
  await ref.set({ topics: left.topics, more, ...(scan ? { scan: scanKeep(scan), scanAt: (cont && old && +old.scanAt) || Date.now() } : (cont && old && old.scanDropped) ? { scanDropped: true } : {}), at: Date.now(), from: buildId, saved: !!(cont && old && old.saved) });
}
// "לשמור לחודש הבא": the leftovers of a stopped update are kept (up to PEND_DAYS); "ביטול": gone, with what was read from the pages
exports.savePend = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 5 }, async function savePend(request) {
  const auth = parentOnly(request), { famId, setId } = request.data || {};
  await fullAdult(auth, famId);
  if (!setIdOk(setId)) throw new HttpsError('invalid-argument', 'bad_input: setId', { reason: 'bad_input', field: 'setId' });
  const ref = pendRef(famId, setId);
  await db.runTransaction(async tx => { const p = await tx.get(ref); if (!p.exists) throw updErr('no_pending'); tx.update(ref, { saved: true }); });
  return { ok: true };
});
// "למחוק עכשיו" (the owner, 13.12: the parent decides): what was read from the pages leaves the kept request at once; the topics /
// more questions stay, and going on later works without the pages (the questions follow the set's own scope)
exports.dropPendScan = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 5 }, async function dropPendScan(request) {
  const auth = parentOnly(request), { famId, setId } = request.data || {};
  await fullAdult(auth, famId);
  if (!setIdOk(setId)) throw new HttpsError('invalid-argument', 'bad_input: setId', { reason: 'bad_input', field: 'setId' });
  const ref = pendRef(famId, setId);
  await db.runTransaction(async tx => { const p = await tx.get(ref); if (!p.exists) throw updErr('no_pending');
    if (p.data().scan) tx.update(ref, { scan: FieldValue.delete(), scanDropped: true }); });
  return { ok: true };
});
exports.cancelPend = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 5 }, async function cancelPend(request) {
  const auth = parentOnly(request), { famId, setId } = request.data || {};
  await fullAdult(auth, famId);
  if (!setIdOk(setId)) throw new HttpsError('invalid-argument', 'bad_input: setId', { reason: 'bad_input', field: 'setId' });
  await pendRef(famId, setId).delete();
  return { ok: true };
});
/* ---------- a short link for sharing a practice set (the owner, 18.12: a set built with AI was shared as a long SFF1: code) ----------
   shareSet keeps a COPY of the set's share payload (what setPayload sends: questions, chapters, name, explanations, scope – never
   a kid's id or name, history, mem, the family, the pages) in shares/{random id} for SHARE_DAYS; the link is /?add=s-<id>.
   getShare gives back only that payload (any signed-in phone that has the link – the id is 20 random hex characters), so `by` /
   `fam` (kept for deleteAccount / deleteFamily) never reach a phone. Rules: shares is closed to every phone; dailyClean deletes
   expired ones. The same set shared again unchanged gets the same link back. */
const SHARE_DAYS = 30, SHARE_PER_HOUR = 30, SHARE_READS_PER_HOUR = 120;
const shareIdOk = id => typeof id === 'string' && /^[a-f0-9]{20}$/.test(id);
const SHARE_Q = ['topic', 'question', 'options', 'answer', 'explanation', 'emoji', 'scene', 'ch', 'lvl', 'en'];
const SHARE_TOP = ['v', 'src', 'words', 'sname', 'grade', 'subject', 'other', 'topics', 'dailyGoal', 'perRound', 'chapters', 'listen', 'enrich', 'explain', 'scope', 'questions', 'qa'];
// only the fields of a share payload (a whitelist – anything else the phone sent is dropped), questions field by field
function sharePayload(p) {
  if (!p || typeof p !== 'object' || !Array.isArray(p.questions) || !p.questions.length || p.questions.length > 3000) throw new HttpsError('invalid-argument', 'bad_input', { reason: 'bad_input' });
  const out = {};
  for (const k of SHARE_TOP) if (p[k] !== undefined && p[k] !== null) out[k] = p[k];
  out.questions = p.questions.filter(q => q && typeof q === 'object').map(q => Object.fromEntries(SHARE_Q.filter(k => q[k] !== undefined).map(k => [k, q[k]])));
  if (out.qa && typeof out.qa === 'object') out.qa = Object.fromEntries(['checked', 'passed', 'fixed', 'dropped'].map(k => [k, +out.qa[k] || 0]));
  out.name = ''; out.examDate = '';
  for (const k of ['sname', 'subject', 'other', 'src']) if (out[k] !== undefined) out[k] = String(out[k]).replace(/[<>]/g, '').slice(0, k === 'src' ? 60 : 80);
  return out;
}
async function shareLimit(uid, kind, max) {
  const ref = db.doc(`shareLimits/${uid}_${kind}`);
  await db.runTransaction(async tx => { const l = await tx.get(ref), now = Date.now(), t = ((l.exists && l.data().t) || []).filter(x => now - x < 36e5);
    if (t.length >= max) throw new HttpsError('resource-exhausted', 'too_many', { reason: 'too_many' });
    tx.set(ref, { t: [...t, now] }); });
}
exports.shareSet = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 5 }, async function shareSet(request) {
  const auth = parentOnly(request), { famId, setId, payload } = request.data || {};
  await fullAdult(auth, famId);
  if (!setIdOk(setId)) throw new HttpsError('invalid-argument', 'bad_input', { reason: 'bad_input' });
  const P = sharePayload(payload), json = JSON.stringify(P);
  if (Buffer.byteLength(json) > SET_MAX_BYTES) throw new HttpsError('invalid-argument', 'too_big', { reason: 'too_big' });
  const key = sha(`${famId}|${setId}|${sha(json)}`), now = Date.now();
  const same = (await db.collection('shares').where('key', '==', key).limit(5).get()).docs.find(d => (+d.data().exp || 0) > now + 7 * 864e5);
  if (same) return { id: same.id, exp: same.data().exp };          // the same set, unchanged: the same link (a week or more still to go)
  await shareLimit(auth.uid, 'share', SHARE_PER_HOUR);
  const id = hex(10), exp = now + SHARE_DAYS * 864e5;
  await db.doc(`shares/${id}`).set({ p: json, key, by: auth.uid, fam: famId, at: now, exp });
  return { id, exp };
});
exports.getShare = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 10 }, async function getShare(request) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'sign_in', { reason: 'sign_in' });
  const { id } = request.data || {};
  if (!shareIdOk(id)) throw new HttpsError('not-found', 'share_gone', { reason: 'share_gone' });
  await shareLimit(request.auth.uid, 'read', SHARE_READS_PER_HOUR);
  const d = await db.doc(`shares/${id}`).get();
  if (!d.exists || !((+d.data().exp || 0) > Date.now())) throw new HttpsError('not-found', 'share_gone', { reason: 'share_gone' });
  return { p: d.data().p };
});
// every night: shares past their date, and the hour limits that are over
async function cleanShares(now) {
  let n = 0;
  for (;;) { const q = await db.collection('shares').where('exp', '<', now).limit(300).get(); if (q.empty) break;
    const b = db.batch(); q.docs.forEach(d => b.delete(d.ref)); await b.commit(); n += q.size; if (q.size < 300) break; }
  const lim = await db.collection('shareLimits').get(), b = db.batch(); let k = 0;
  lim.docs.forEach(d => { if (!((d.data().t || []).some(x => now - x < 36e5))) { b.delete(d.ref); k++; } }); if (k) await b.commit();
  return n;
}

// one page of a set (its picture / PDF as base64): an owner / admin of the family only (fullAdult); never a group's set
exports.setPage = onCall({ region: 'europe-west1', invoker: 'public', maxInstances: 10, memory: '512MiB' }, async function setPage(request) {
  const auth = parentOnly(request), { famId, setId, n } = request.data || {};
  await fullAdult(auth, famId);
  if (!setIdOk(setId) || !Number.isInteger(n) || n < 0) throw new HttpsError('invalid-argument', 'bad_input', { reason: 'bad_input' });
  const s = (await db.doc(`families/${famId}/sets/${setId}`).get()).data(), set = s && s.set;
  if (!set || set.grp || set.to || set.ass || !setPagesOf(set).some(x => x.n === n) || !pagesOk()) throw new HttpsError('not-found', 'page_gone', { reason: 'page_gone' });
  try {
    const f = pagesBucket().file(`families/${famId}/sets/${setId}/pages/${n}`), [m] = await f.getMetadata(), [buf] = await f.download();
    return { type: PAGE_TYPES.includes(m.contentType) ? m.contentType : 'image/jpeg', data: buf.toString('base64') };
  } catch (e) { if (e && (e.code === 404 || /No such object/i.test(e.message || ''))) throw new HttpsError('not-found', 'page_gone', { reason: 'page_gone' }); throw e; }
});
// a set deleted (the phone, the bin's purge, removing a kid, anything) takes its kept request and its pages with it
exports.setDeleted = require('firebase-functions/v2/firestore').onDocumentDeleted({ document: 'families/{famId}/sets/{setId}', region: 'europe-west1', maxInstances: 5, retry: false },
  async ev => { await pendRef(ev.params.famId, ev.params.setId).delete().catch(() => {}); await delPrefix(`families/${ev.params.famId}/sets/${ev.params.setId}/pages/`); });
// every night: a kept request older than PEND_DAYS, and one whose set is gone
async function cleanPend(now) {
  let n = 0, last = null;
  for (;;) {
    let q = db.collectionGroup('setPend').orderBy(FieldPath.documentId()).limit(300); if (last) q = q.startAfter(last);
    const s = await q.get(); if (s.empty) break; last = s.docs[s.docs.length - 1];
    for (const d of s.docs) {
      const m = /^families\/([^/]+)\/setPend\/([^/]+)$/.exec(d.ref.path); if (!m) continue;
      const x = d.data(), age = now - (+x.at || 0);
      const gone = age > PEND_DAYS * 864e5 || !(await db.doc(`families/${m[1]}/sets/${m[2]}`).get()).exists;
      if (gone) { await d.ref.delete(); n++; }
      // the privacy policy: what was read from the pages is kept 60 days at most – also when a continued update was kept again
      else if (x.scan && now - (+x.scanAt || +x.at || 0) > PEND_DAYS * 864e5) { await d.ref.update({ scan: FieldValue.delete(), scanAt: FieldValue.delete(), scanDropped: true }); n++; }
    }
    if (s.size < 300) break;
  }
  return n;
}

// The end of an update: ONE transaction – the set as it is NOW (re-read), the update merged onto it, and the kid's progress
// when chapters go (their games' chapter numbers, the per-question memory of the removed questions)
async function writeUpdate(famId, buildId, U, base, r, pages = []) {
  const setRef = db.doc(`families/${famId}/sets/${U.setId}`);
  const res = { added: [], moreDone: [], removed: [], left: { topics: r.left.topics.slice(), more: r.left.more.map(m => ({ ch: chTitle(base.chapters[m.ch]), i: m.ch, n: m.n })) }, reason: r.stopped || null };
  let fin = base.chapters.map((_, i) => i);
  if (!(r.units.length)) return { res, fin };
  await db.runTransaction(async tx => {
    const snap = await tx.get(setRef), cur = snap.exists ? snap.data().set : null;
    if (!cur || cur.binAt || cur.demo || cur.reinf) throw ctl('set_gone');
    const kid = typeof cur.kidId === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(cur.kidId) ? cur.kidId : null;
    const pRef = kid ? db.doc(`families/${famId}/progress/${kid}`) : null, pSnap = pRef ? await tx.get(pRef) : null;
    const set = ensureChapters(JSON.parse(JSON.stringify(cur))), map = chapterMap(base.chapters, set.chapters);
    const live = new Set(set.questions.map(q => core.tkey(q.question)));
    const fresh = qs => qs.filter(q => { const k = core.tkey(q.question); if (live.has(k)) return false; live.add(k); return true; });
    const qa = set.qa && typeof set.qa === 'object' ? set.qa : (set.qa = { checked: 0, passed: 0, fixed: 0, dropped: 0, log: [] });
    const addQa = x => ['checked', 'passed', 'fixed', 'dropped'].forEach(k => { qa[k] = (+qa[k] || 0) + (+x[k] || 0); });
    // 1. more questions (and the review chapter's questions on the new topics), each into its chapter as it is now (one the
    //    parent removed meanwhile: its questions are not added)
    for (const u of r.units.filter(u => u.kind === 'more' || u.kind === 'rev')) {
      const li = map[u.ch], name = chTitle(base.chapters[u.ch]);
      if (li == null) { if (u.kind === 'more') res.left.more.push({ ch: name, i: u.ch, n: u.n, gone: true }); continue; }
      const qs = fresh(u.qs).map(q => ({ ...q, ch: li }));
      set.questions.push(...qs); set.chapters[li].count = (+set.chapters[li].count || 0) + qs.length; addQa(u.qa);
      if (u.kind === 'more') res.moreDone.push({ ch: name, n: qs.length, asked: u.n }); else res.revAdded = qs.length;
    }
    // 2. chapters removed and new chapters (only when something of the update went in) – one change of the chapters
    //    (core.chapterChange): new chapters before the general review chapter, set.chMap, the kid's games moved (core.chRemap)
    const at = Math.max(Date.now(), (+cur.updated || 0) + 1), drop = U.del.map(c => map[c]).filter(x => x != null);
    const add = [];
    for (const u of r.units.filter(u => u.kind === 'new')) {
      const qs = fresh(u.qs); res.added.push({ topic: u.topic, n: qs.length }); if (!qs.length) continue;
      add.push({ title: u.topic, topics: [u.topic], qs });
      set.coverage = { ...(set.coverage && typeof set.coverage === 'object' ? set.coverage : {}), [u.topic]: qs.length };
      addQa(u.qa);
    }
    let cmap = set.chapters.map((_, i) => i);
    if (r.units.length && (drop.length || add.length)) {
      const before = set.chMap ? set.chMap.length : 0, ch = core.chapterChange(set, { del: drop, add, at });
      cmap = ch.map; res.removed = ch.removed.map(t => String(t).slice(0, 80));
      if (pSnap && pSnap.exists && (set.chMap || []).length > before) {
        const P = pSnap.data() || {}, up = {};
        if (Array.isArray(P.history) && P.history.some(h => h && h.setId === U.setId && Number.isInteger(h.ch) && h.ch >= 0)) {
          let moved = false; const H = P.history.map(h => { if (!h || h.setId !== U.setId) return h; const c = { ...h }; if (core.chRemap(c, set)) moved = true; return c; });
          if (moved) up.history = H; }
        const S = P.mem && P.mem.s && P.mem.s[U.setId];
        if (S && ch.gone.length) { const keys = new Set(ch.gone.map(q => core.tkey(q.question))); if (Object.keys(S).some(k => keys.has(k))) {
          up.mem = { ...P.mem, s: { ...P.mem.s, [U.setId]: Object.fromEntries(Object.entries(S).filter(([k]) => !keys.has(k))) } }; } }
        if (Object.keys(up).length) tx.update(pRef, up);
      }
    }
    fin = base.chapters.map((_, i) => { const x = map[i] == null ? null : cmap[map[i]]; return x == null || x < 0 ? null : x; });
    if (r.units.length) {
      if (U.examDate !== undefined) { set.examDate = U.examDate; res.examDate = U.examDate; }
      if (r.scope && r.scope.length) set.scope = r.scope;
      if (pages.length) set.pages = [...setPagesOf(cur), ...pages].slice(0, 60);
      set.edited = true; set.updated = at; set.uv = (+cur.uv || 0) + 1; set.uat = at;   // uv: an older copy on a phone is never pushed over it (rules)
      if (setBytes(set) > SET_MAX_BYTES + 90000) throw ctl('too_big');          // Firestore's own limit is 1,048,576 bytes
      tx.set(setRef, { set: JSON.parse(JSON.stringify(set)) });
    }
  });
  return { res, fin };
}

// the ready chapters of the catalog that may fill a chapter of this build (public/share – the same files the app reads)
async function readyChapters(I, gi, subject) {
  const site = SITE_URL.value().replace(/\/$/, '');
  let L = [];
  try { const r = await fetch(`${site}/share/catalog.json`); L = r.ok ? ((await r.json()).sets || []) : []; } catch (_) { return []; }
  const base = String(subject).replace(/^🎯\s*/, ''), have = new Set(I.skip.have), used = new Set(I.skip.used), solved = new Set(I.skip.solved), out = [];
  for (const x of L.filter(x => x.status === 'ready' && x.grade === gi && x.subject === base && !have.has(x.id)).slice(0, 4)) {
    let p;
    try { const r = await fetch(`${site}/share/${encodeURIComponent(x.id)}.txt`); const raw = r.ok ? (await r.text()).trim() : '';
      if (!raw.startsWith('SFF1:')) continue;
      p = JSON.parse(Buffer.from(raw.slice(5), 'base64').toString('utf8'));
      p.qs = core.clean((p.questions || []).filter(q => !q || q.lvl !== 2), p.topics); if (!p.qs.length) continue; }   // never a test-level question (lvl 2) in a regular chapter
    catch (_) { continue; }
    (p.chapters || []).forEach((c, ci) => { if (c && typeof c.text === 'string' && c.text.trim()) return;          // reading passages need their text
      const qs = p.qs.filter(q => q.ch === ci).map(q => ({ ...q, srcq: x.id + ':' + core.tkey(q.question) })).filter(q => !used.has(q.srcq) && !solved.has(core.tkey(q.question)));
      if (qs.length >= 2) out.push({ ref: x.id + '#' + ci, title: String(c.title || '').slice(0, 120), topics: (c.topics || []).slice(0, 20), qs }); });
  }
  let r = out.slice(0, 150);
  while (r.length && JSON.stringify(r).length > 800e3) r = r.slice(0, Math.floor(r.length * 0.8));   // one log entry < 1 MB
  return r;
}
// the same random choices every time a build is replayed
function seeded(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return () => { h = (h + 0x6D2B79F5) >>> 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// what the build screen shows: the four steps (state + a short detail), written at most every 1.5 s, in order
function progressWriter(ref, start) {
  let prog = { ...(start || {}) }, last = 0, chain = Promise.resolve(), dirty = false;
  const write = () => { if (!dirty) return chain; dirty = false; last = Date.now(); const p = prog; chain = chain.then(() => ref.update({ prog: p })).catch(() => {}); return chain; };
  const f = (id, s, d) => { prog = { ...prog, [id]: { s, d: d ? String(d).slice(0, 200) : '' } }; dirty = true; if (Date.now() - last > 1500) write(); };
  f.flush = () => { dirty = true; return write(); };
  return f;
}
// the kid now has these ready questions (the pool never gives them again – also after the set is deleted)
async function rememberPool(famId, kidId, qs) {
  const add = qs.map(q => q.srcq).filter(Boolean); if (!add.length) return;
  const ref = db.doc(`families/${famId}/fam/kids`);
  await db.runTransaction(async tx => { const d = (await tx.get(ref)).data(); if (!d || !Array.isArray(d.list)) return;
    const list = d.list.map(k => k && k.id === kidId ? { ...k, cq: [...new Set([...(Array.isArray(k.cq) ? k.cq : []), ...add])].slice(-3000) } : k);
    tx.update(ref, { list }); }).catch(e => console.warn('rememberPool', e.message));
}

/* ---------- the question bank (stage 1: filled and measured – no build takes questions from it yet) ----------
   After every server build that ended well:
   1. bankMeasure – how much the bank could have given this build: the build's topics matched (Haiku) against the bank's topic
      index of the same grade and subject; per chapter at most BANK_SHARE of its questions; the money is the build's own cost of
      writing and checking (gen, pics, solve, review, fix) per question × those questions. Only in meta/qbank_<month>
      (server and app admins; never on the build, which the family's phones read). Measured before this build's own questions go in.
   2. bankAdd – the build's own questions that passed the checks go in, unless they are tied to the family: a ready catalog
      question (srcq), a reported one, one with a name of the family's kids, or one the bank step (Haiku) leaves out (a real
      person or place, the family's own material). A bank question keeps no family, kid, build or set id.
   bankWatch: a question the parent later changes or deletes in the set it came from (or that a report replaced) leaves the bank.
   Only the server reads or writes qbank / qbankIdx (firestore.rules: nobody else). The AI steps here are the app's cost, not
   the family's (they never count on the family's budget or build calls). */
const BANK_SHARE = I => (I.text || I.files || (Array.isArray(I.mat) && I.mat.length)) ? 0.5 : 0.7;
const BANK_COST_STEPS = ['gen', 'pics', 'solve', 'review', 'fix'];
const bankSubject = s => String(s || '').replace(/^🎯\s*/, '').trim().slice(0, 60);
const bankTopicKey = t => core.tkey(String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim());
const bankId = (gi, subject, question) => sha(`${gi}|${bankSubject(subject)}|${String(question).replace(/\s+/g, ' ').trim()}`).slice(0, 32);
const bankIdx = (gi, subject) => db.doc(`qbankIdx/${gi}_${core.tkey(bankSubject(subject))}`);
const bankMonth = () => db.doc(`meta/qbank_${monthKey()}`);
const bankAsk = (name, data, fake) => runStep({ admin: true, uid: null, famId: null, buildId: null, name, data, fake });

async function bankMeasure(I, set, b, fake) {
  const ctx = core.aiCtx(set.grade, set.subject, I.topics);
  const idx = (await bankIdx(set.grade, set.subject).get()).data() || {};
  const T = Object.entries(idx.topics || {}).filter(([, v]) => v && v.n > 0).sort((x, y) => y[1].n - x[1].n).slice(0, 150);
  const own = set.questions.filter(q => !core.isPool(q)), share = BANK_SHARE(I);
  let could = 0;
  if (T.length && own.length) {
    const want = [...new Set(I.chapters.flatMap(c => c.topics))].slice(0, 40);
    const m = await bankAsk('match', { ctx, want, pool: T.map(([k, v]) => ({ ref: k, title: String(v.t || '').slice(0, 120), topics: [String(v.t || '').slice(0, 120)] })) }, fake);
    const refs = t => (((m && m.map) || []).find(x => x.topic === t) || {}).refs || [];
    I.chapters.forEach((ch, ci) => {
      const keys = new Set(ch.topics.flatMap(refs).filter(k => idx.topics[k]));
      const have = [...keys].reduce((a, k) => a + (+idx.topics[k].n || 0), 0);
      const inCh = set.questions.filter(q => (q.ch ?? 0) === ci), ready = inCh.filter(core.isPool).length;
      could += Math.max(0, Math.min(have, Math.floor(inCh.length * share) - ready, inCh.length - ready));
    });
  }
  const usd = BANK_COST_STEPS.reduce((a, s) => a + (+(b.steps && b.steps[s] && b.steps[s].usd) || 0), 0);
  const saved = own.length ? Math.round(usd * could / own.length * 1e4) / 1e4 : 0;
  return { could, of: own.length, usd: saved, cost: Math.round(usd * 1e4) / 1e4 };
}

async function bankAdd(famId, I, set, fake) {
  const words = t => ' ' + String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';
  let names = [];
  try { names = ((await db.doc(`families/${famId}/fam/kids`).get()).data()?.list || []).map(k => String((k && k.name) || '').trim().toLowerCase()).filter(n => n.length > 1); } catch (_) {}
  if (set.name) names.push(String(set.name).trim().toLowerCase());
  // a kid's name in the question – or in its topic (the topic goes into the bank and its index too)
  const named = q => { const w = words([q.topic, q.question, ...(q.options || []), q.explanation].join(' ')); return names.some(n => w.includes(' ' + n.replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ')); };
  const cand = set.questions.filter(q => !core.isPool(q) && !q.reported && Array.isArray(q.options) && q.options.length === 4 && !named(q));
  const skipped0 = set.questions.filter(q => !core.isPool(q)).length - cand.length;
  const ctx = core.aiCtx(set.grade, set.subject, I.topics), drop = new Set();
  for (let k = 0; k < cand.length; k += 40) {
    const part = cand.slice(k, k + 40), r = await bankAsk('bank', { ctx, questions: part.map((q, j) => core.qSend(q, k + j)) }, fake);
    ((r && r.drop) || []).forEach(x => { const i = +x.i; if (Number.isInteger(i) && i >= k && i < k + part.length) drop.add(i); });
  }
  const keep = cand.filter((_, i) => !drop.has(i)), subject = bankSubject(set.subject), idxRef = bankIdx(set.grade, set.subject);
  let added = 0;
  for (let k = 0; k < keep.length; k += 100) {
    const part = keep.slice(k, k + 100), refs = part.map(q => db.doc(`qbank/${bankId(set.grade, subject, q.question)}`));
    await db.runTransaction(async tx => {
      const snaps = await tx.getAll(...refs), idxAdd = {}; let n = 0;
      snaps.forEach((s, j) => {
        const q = part[j], tk = bankTopicKey(q.topic);
        if (s.exists) { if (s.data().live) tx.update(refs[j], { seen: FieldValue.increment(1), last: Date.now() }); return; }   // known (or once taken out: stays out)
        tx.set(refs[j], { gi: set.grade, subject, topic: String(q.topic || '').slice(0, 120), tk, live: true, at: Date.now(), seen: 1, fixed: !!q.fixed,
          q: JSON.parse(JSON.stringify({ topic: q.topic, question: q.question, options: q.options, answer: q.answer, explanation: q.explanation || '', emoji: q.emoji || '', scene: q.scene || null, ...(q.core ? { core: true } : {}) })) });
        const e = idxAdd[tk] || (idxAdd[tk] = { t: String(q.topic || '').slice(0, 120), n: 0 }); e.n++; n++;
      });
      if (n) tx.set(idxRef, { gi: set.grade, subject, topics: Object.fromEntries(Object.entries(idxAdd).map(([tk, e]) => [tk, { t: e.t, n: FieldValue.increment(e.n) }])) }, { merge: true });
      added += n;
    });
  }
  return { added, skipped: skipped0 + drop.size };
}

// after a build that ended well – never fails the build (its set is already with the family)
// a question the parent changed (text, options, answer or explanation) or deleted in a set – or that a confirmed report
// replaced – leaves the bank if it is there (and the count of its topic). A whole set deleted is not a sign. (No mark on the
// set: a phone writes its own copy of a set back, so a mark could be lost – the bank is looked up by the question itself.)
exports.bankWatch = require('firebase-functions/v2/firestore').onDocumentUpdated({ document: 'families/{famId}/sets/{setId}', region: 'europe-west1', maxInstances: 5, retry: false },
  async ev => {
    const a = ev.data.before.data()?.set, b = ev.data.after.data()?.set;
    if (!a || !b || !Array.isArray(a.questions) || !Array.isArray(b.questions)) return;
    const sig = q => JSON.stringify([q.options, q.answer, q.explanation || '']);
    const now = new Map(b.questions.filter(q => q && q.question).map(q => [q.question, sig(q)]));
    const gone = [...new Set(a.questions.filter(q => q && q.question && !core.isPool(q) && now.get(q.question) !== sig(q)).map(q => q.question))].slice(0, 200);
    if (!gone.length) return;
    const refs = gone.map(t => db.doc(`qbank/${bankId(a.grade, a.subject, t)}`)), idxRef = bankIdx(a.grade, a.subject);
    let out = 0;
    for (let k = 0; k < refs.length; k += 100) {
      const part = refs.slice(k, k + 100);
      await db.runTransaction(async tx => {
        const snaps = await tx.getAll(...part), dec = {}; let n = 0;
        snaps.forEach((s, j) => { if (!s.exists || !s.data().live) return; const tk = s.data().tk;
          tx.update(part[j], { live: false, out: 'edited', outAt: Date.now() }); if (tk) dec[tk] = (dec[tk] || 0) + 1; n++; });
        if (Object.keys(dec).length) tx.set(idxRef, { topics: Object.fromEntries(Object.entries(dec).map(([tk, d]) => [tk, { n: FieldValue.increment(-d) }])) }, { merge: true });
        out += n;
      });
    }
    if (out) await bankMonth().set({ out: FieldValue.increment(out) }, { merge: true });
  });

async function bankAfterBuild(famId, buildId, I, set, fake) {
  try {
    const b = (await buildRef(famId, buildId).get()).data() || {};
    let m = { could: 0, of: 0, usd: 0, cost: 0 }, measured = true;
    try { m = await bankMeasure(I, set, b, fake); } catch (e) { measured = false; console.warn(`bank measure ${buildId}: ${e.message}`); }   // the questions still go in
    const a = await bankAdd(famId, I, set, fake);
    const inc = FieldValue.increment;
    await bankMonth().set({ builds: inc(measured ? 1 : 0), qs: inc(m.of), could: inc(m.could), usd: inc(m.usd), cost: inc(m.cost), added: inc(a.added), skipped: inc(a.skipped) }, { merge: true });
  } catch (e) {
    console.warn(`bank ${buildId}: ${e.message}`);
    await serverLog({ fn: 'bank', kind: 'error', code: reasonOf(e).slice(0, 60), msg: String(e.message || e).slice(0, 300) }).catch(() => {});
  }
}

// One run of a build: the log is replayed, new steps are asked until the set is done or this task's time is up.
exports.runBuild = onTaskDispatched({ region: 'europe-west1', secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 1800, memory: '512MiB', maxInstances: 20,
  retryConfig: { maxAttempts: RUN_ATTEMPTS, minBackoffSeconds: 30, maxBackoffSeconds: 300 }, rateLimits: { maxConcurrentDispatches: 20 } },
  async function runBuild(req) {
    const { famId, buildId, run } = req.data || {};
    if (!famOk(famId) || !idOk(buildId)) return;
    const ref = buildRef(famId, buildId), b = (await ref.get()).data();
    if (!b || !b.srv) return;
    if (b.status === 'cancelled') { await cleanBuild(ref); return; }
    if (b.status !== 'running' || b.run !== run) return;          // done, stopped, or an older task of this build
    if (run > (b.maxCalls ? b.maxCalls + (b.units || 0) + 10 : MAX_RUNS)) { await closeBuild(famId, buildId, 'failed', { err: 'build_calls', resumable: false }); return; }
    const t0 = Date.now(), lastTry = (req.retryCount || 0) >= RUN_ATTEMPTS - 1;
    const test = (b.fake && FAKE_OK() && b.test) || {};
    const yieldMs = test.yieldMs || YIELD_MS;
    const progress = progressWriter(ref, b.prog);
    try {
      const input = (await ref.collection('state').doc('input').get()).data();
      if (!input) throw ctl('replay_mismatch');
      const I = JSON.parse(input.I);
      const log = (await ref.collection('log').orderBy('n').get()).docs.map(d => d.data());
      let n = 0, made = 0;
      // one entry of the log: given back as it was (a replay), or made now and written
      const next = async (step, make) => {
        const k = n++;
        if (k < log.length) { const e = log[k]; if (e.step !== step) throw ctl('replay_mismatch'); if (e.err) throw Object.assign(new Error(e.err), { code: e.err }); return JSON.parse(e.v); }
        if (made && Date.now() - t0 > yieldMs) throw ctl('yield');           // every task makes at least one new step
        made++;
        let v;
        try { v = await make(); }
        catch (e) { const code = reasonOf(e);
          // an update stopped by a cap goes on to write what it finished – kept in the log, so a replay stops at the same place
          if (SAME_AGAIN.has(code) || (b.upd && core.UPD_CAP.has(code))) { await logSet(ref, k, step, null, code); throw Object.assign(new Error(code), { code }); }
          // the explanations (the build's last step) never stop a build: a cap / refusal / the last try is logged – the set is saved
          // without them (a replay gives the same); anything else (a network error) is tried again with the task, like any step
          if (step === 'explain' && (lastTry || STOP_NOW.has(code))) { await logSet(ref, k, step, null, code); throw Object.assign(new Error(code), { code }); }
          throw ctl(code, e); }
        await logSet(ref, k, step, v);
        return v;
      };
      const askB = (step, data) => next(step, async () => {
        // tests only (the emulator's fake AI): a step that fails once – a network error, or one that stops the build
        if (test.failAt === step && !b.testFailed) { b.testFailed = true; await ref.update({ testFailed: true }); throw new HttpsError('internal', 'test: network'); }
        if (test.stopAt === step && !b.testStopped) { b.testStopped = true; await ref.update({ testStopped: true }); throw new HttpsError('failed-precondition', 'refusal', { reason: 'refusal' }); }
        // tests only: the family's month reaches its cap in the middle of a unit of an update (test.spendAt {unit, step})
        if (b.upd && test.spendAt && test.spendAt.step === step && test.spendAt.unit === curUnit && !b.testSpent) await testSpend();
        return runStep({ admin: b.kind === 'admin', uid: null, famId, buildId, name: step, data, fake: !!b.fake, tag: b.upd ? 'update' : '' });
      });
      let curUnit = -1;
      const testSpend = async () => { b.testSpent = true; await ref.update({ testSpent: true }); const sc = await scopeOf(famId); await sc.usage().set({ usd: sc.cap }, { merge: true }); };
      if (I.kind === 'update') {
        const bs = (await ref.collection('state').doc('base').get()).data();
        if (!bs) throw ctl('replay_mismatch');
        const base = JSON.parse(bs.S);
        const ctxN = u => u.kind !== 'new' ? base.questions.filter(q => q && q.lvl !== 2 && (q.ch ?? 0) === u.ch).length : 0;
        const r = await core.updateSet(I, base, askB, { progress, afford: (k, u) => { curUnit = k; return next('~budget', async () => {
          if (test.spendAt && test.spendAt.step == null && test.spendAt.unit === k && !b.testSpent) await testSpend();
          return affordUnit(famId, ref, b.kind === 'admin', u, ctxN(u)); }); } });
        await progress.flush();
        if ((await ref.get()).data()?.status !== 'running') { await cleanBuild(ref); return; }     // cancelled at the last moment
        const scan = I.files ? (log.find(e => e.step === 'scan' && e.v) || {}).v : null, scanV = scan ? JSON.parse(scan) : null;
        if (!r.units.length) {                     // stopped before anything was finished: the set stays as it was, not counted
          const res = { added: [], moreDone: [], removed: [], left: { topics: r.left.topics, more: r.left.more.map(m => ({ ch: chTitle(base.chapters[m.ch]), i: m.ch, n: m.n })) }, reason: r.stopped || 'cap', ...askNoAi(I, base) };
          await keepLeft(famId, I.setId, buildId, res.left, base.chapters.map((_, i) => i), scanV, !!b.upd.cont);
          await closeBuild(famId, buildId, 'failed', { err: 'family_budget', resumable: false, res, setId: I.setId });
          await cleanBuild(ref);
          return;
        }
        // the update's pages go on after the set's own (numbered after the highest), written with the update
        const live = (await db.doc(`families/${famId}/sets/${I.setId}`).get()).data(), had = setPagesOf(live && live.set);
        const pg = await movePages(famId, buildId, I.setId, had.reduce((a, x) => Math.max(a, x.n + 1), 0));
        let w; try { w = await writeUpdate(famId, buildId, I, base, r, pg); }
        catch (e) { for (const x of pg) await pagesBucket().file(`families/${famId}/sets/${I.setId}/pages/${x.n}`).delete().catch(() => {}); throw e; }
        if (r.stopped) await keepLeft(famId, I.setId, buildId, w.res.left, w.fin, scanV, !!b.upd.cont);
        else await pendRef(famId, I.setId).delete();     // all of it went in: a request kept from before is done too (the phone's form held it)
        await closeBuild(famId, buildId, 'done', { setId: I.setId, res: JSON.parse(JSON.stringify(w.res)) });
        await cleanBuild(ref);
        return;
      }
      const set = await core.buildSet(I, askB, { progress, rand: seeded(buildId), warn: (code, msg) => serverLog({ fn: 'runBuild', kind: 'error', code, msg: String(msg).slice(0, 300), ms: 0 }), pool: (kidId, gi, subject) => next('~pool', () => readyChapters(I, gi, subject)) });
      await progress.flush();
      if ((await ref.get()).data()?.status !== 'running') { await cleanBuild(ref); return; }     // cancelled at the last moment
      const setId = 's' + b.at;
      if ((await scopeOf(famId)).cls) { delete set.kidId; delete set.name; set.grp = 1; }   // a group's: one shared set, given out as an assignment
      else { const pg = await movePages(famId, buildId, setId); if (pg.length) set.pages = pg; }   // the uploaded pages, now the set's
      await db.doc(`families/${famId}/sets/${setId}`).set({ set: JSON.parse(JSON.stringify({ id: setId, ...set, created: Date.now() })) });
      await rememberPool(famId, I.kidId, set.questions);
      await closeBuild(famId, buildId, 'done', { setId });
      await cleanBuild(ref);
      await bankAfterBuild(famId, buildId, I, set, !!b.fake);
    } catch (e) {
      await progress.flush();
      if (e.code === 'yield') { await ref.update({ run: run + 1 }); await runQueue(famId, buildId, run + 1); return; }
      const now = (await ref.get()).data() || {};
      if (now.status !== 'running') { if (now.status === 'cancelled') await cleanBuild(ref); return; }     // cancelled meanwhile
      const code = reasonOf(e);
      if (!STOP_NOW.has(code) && !lastTry) { console.warn(`runBuild ${buildId} try ${(req.retryCount || 0) + 1}: ${code} ${e.message}`); throw e; }   // tried again
      console.warn(`runBuild ${buildId} stopped: ${code} ${e.message}`);
      await serverLog({ fn: 'runBuild', kind: 'error', code: code.slice(0, 60), msg: String(e.message || e).slice(0, 300), ms: Date.now() - t0 });
      await famErr(famId, 'server:build', code, e.message);
      await closeBuild(famId, buildId, 'failed', { err: code, resumable: !NOT_RESUMABLE.has(code) });
    }
  });

// Every 6 hours: the form and the log of a build that is over are deleted (a stopped build the parent never went back to,
// or one past its 3 hours); a build still "running" after its 3 hours (its task chain was lost) is stopped.
// the builds' forms and logs (families/{f}/builds/{id}/state), page after page – never only the same first page
async function cleanBuildLeftovers(now, page = 300) {
  let last = null, n = 0; const seen = new Set();
  for (;;) {
    let q = db.collectionGroup('state').orderBy(FieldPath.documentId()).limit(page); if (last) q = q.startAfter(last);
    const s = await q.get(); if (s.empty) break; last = s.docs[s.docs.length - 1];
    for (const d of s.docs) {
      const ref = d.ref.parent.parent;                                // only families/{f}/builds/{id}/state – never anything else
      if (!ref || ref.parent.id !== 'builds' || !/^families\/[^/]+\/builds\/[^/]+$/.test(ref.path) || seen.has(ref.path)) continue; seen.add(ref.path);
      const b = (await ref.get()).data(), famId = ref.parent.parent && ref.parent.parent.id;
      const old = !b || now - (b.at || 0) > buildHours(b) * 36e5;
      if (b && b.status === 'running' && !old) continue;
      if (b && b.status === 'running' && famId) await closeBuild(famId, ref.id, 'failed', { err: 'build_closed', resumable: false });
      if (!b || b.status !== 'failed' || old) { await cleanBuild(ref); n++; }
    }
    if (s.size < page) break;
  }
  return n;
}
exports.cleanBuilds = require('firebase-functions/v2/scheduler').onSchedule({ schedule: 'every 6 hours', region: 'europe-west1', retryCount: 0, timeoutSeconds: 540 },
  async () => { await cleanBuildLeftovers(Date.now()); });

/* ---------- once a day: what is kept no longer than the privacy policy says ----------
   dailyClean runs every cleaner below with today's time; testClean (the emulator only) runs them with a made-up time, so the
   tests can check them. Each cleaner pages through all of it (never one fixed first page) and returns how many it removed;
   the server log gets the numbers only. */
// every document of a collection group older than `before` (by `field`), page after page
async function* olderThan(group, field, before, page = 300) {
  let last = null;
  for (;;) {
    let q = db.collectionGroup(group).where(field, '<', before).orderBy(field).limit(page);
    if (last) q = q.startAfter(last);
    const s = await q.get(); if (s.empty) return;
    yield s.docs; last = s.docs[s.docs.length - 1];
    if (s.size < page) return;
  }
}
// join requests: one nobody handled goes after JOINREQ_PENDING_DAYS (its signature with it), one that is over after JOINREQ_DONE_DAYS
async function cleanJoinReqs(now) {
  let n = 0;
  for await (const docs of olderThan('joinReqs', 'at', now - JOINREQ_PENDING_DAYS * 864e5)) {
    const b = db.batch(); let k = 0;
    for (const d of docs) { if (!/^families\/[^/]+\/joinReqs\/[^/]+$/.test(d.ref.path)) continue; const r = d.data();
      if (r.status === 'pending' || (r.doneAt || r.at || 0) < now - JOINREQ_DONE_DAYS * 864e5) { b.delete(d.ref); k++; } }
    if (k) await b.commit(); n += k;
  }
  return n;
}
/* The end of the school year: a group keeps its students only until the end of ITS school year – the privacy policy's promise
   ("until the end of the school year, until the teacher closes the group or the consent is withdrawn – whichever is first").
   Every group has a school year (yearEnds: the year whose SCHOOL_YEAR_END deletes its students), chosen when it opens – this
   school year or the next; from YEAR_OPENED_BEFORE (1.7) the default is the next, so a group opened in the summer for the coming
   year is not emptied on 1.9. From YEAR_NOTICE of that year the teacher sees it coming (the group's yearEnd – "on 1.9 the
   students and their progress will be deleted – print a report before"); on its SCHOOL_YEAR_END the students go (wipeStudents)
   and the group, with its own practice sets, goes on into the next school year. Nobody has to approve it. The dates: here only. */
const SCHOOL_YEAR_END = '09-01', YEAR_NOTICE = '08-01', YEAR_OPENED_BEFORE = '07-01';
const ilDay = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));   // "2026-09-01"
const ilMidnight = (y, md) => { const t = Date.parse(`${y}-${md}T00:00:00Z`), off = (new Date(t).getTime() - Date.parse(new Date(t).toLocaleString('en-US', { timeZone: 'Asia/Jerusalem' }) + ' UTC')); return t + off; };
// a group's students and all about them go; the group, its link and its shared practice sets stay (no student in them)
async function wipeStudents(classId, extra = {}) {
  const ref = db.doc(`families/${classId}`), phones = await deviceUids(ref.path);
  for (const sub of ['kidpub', 'consents', 'progress', 'devices', 'notes', 'sched', 'joinReqs', 'errlog']) await db.recursiveDelete(db.collection(`${ref.path}/${sub}`));
  const sets = await db.collection(`${ref.path}/sets`).get(), b = db.batch();
  sets.docs.forEach(d => { const x = (d.data() || {}).set || {};
    if (x.kidId) b.delete(d.ref);                                                        // an old per-student set (it has the name)
    else if (Array.isArray(x.to) || x.toMap) b.update(d.ref, { 'set.to': Array.isArray(x.to) ? [] : x.to || 'all', 'set.toMap': {} }); });
  b.set(db.doc(`${ref.path}/fam/kids`), { list: [] });
  if (Object.keys(extra).length) b.update(ref, extra);
  await b.commit();
  await deleteAuthUsers(phones);
}
// the school year at a time: its end (the year of its 1.9), the two a new group may choose, and the default
function schoolYearsAt(t) {
  const [y, m, d] = ilDay(t).split('-'), md = `${m}-${d}`, cur = md >= SCHOOL_YEAR_END ? +y + 1 : +y;
  return { cur, choices: [cur, cur + 1], def: md >= YEAR_OPENED_BEFORE && md < SCHOOL_YEAR_END ? cur + 1 : cur };
}
// a group's school year: its own (yearEnds, chosen when it opened), or – a group from before that – the default at its opening
const groupYear = G => Number.isInteger(G.yearEnds) ? G.yearEnds : schoolYearsAt(G.createdAt || 0).def;
async function cleanSchoolYear(now) {
  let n = 0, last = null;
  for (;;) {
    let q = db.collection('families').where('kind', '==', 'class').orderBy(FieldPath.documentId()).limit(200); if (last) q = q.startAfter(last);
    const s = await q.get(); if (s.empty) break; last = s.docs[s.docs.length - 1];
    for (const g of s.docs) { const G = g.data(), end = groupYear(G), endAt = ilMidnight(end, SCHOOL_YEAR_END);
      // on its 1.9: the students go, and the group goes on into the next school year
      if (now >= endAt) { await wipeStudents(g.id, { yearEnds: end + 1, yearEnd: FieldValue.delete(), yearWiped: end }); n++; }
      else if (now >= ilMidnight(end, YEAR_NOTICE) && G.yearEnd !== endAt) await g.ref.update({ yearEnd: endAt });   // the teacher is told
    }
    if (s.size < 200) break;
  }
  return n;
}
// a build's own document goes BUILD_KEEP_DAYS after it started (the quota and the refunds are counted in usage/, not here)
const BUILD_KEEP_DAYS = 90;
async function cleanOldBuilds(now) {
  let n = 0;
  for await (const docs of olderThan('builds', 'at', now - BUILD_KEEP_DAYS * 864e5)) {
    for (const d of docs) { if (!/^families\/[^/]+\/builds\/[^/]+$/.test(d.ref.path) || d.data().status === 'running') continue; await db.recursiveDelete(d.ref); n++; }
  }
  return n;
}
// the recycle bin: a family's practice set deleted (set.binAt) more than BIN_DAYS ago goes for good – the set, and its progress in
// the cloud (its games in the kid's history and its per-question memory). Runs whether or not anyone opens the app.
const BIN_DAYS = 30;
async function cleanBin(now) {
  let n = 0;
  for await (const docs of olderThan('sets', 'set.binAt', now - BIN_DAYS * 864e5)) {
    for (const d of docs) {
      const m = /^families\/([^/]+)\/sets\/([^/]+)$/.exec(d.ref.path); if (!m) continue;
      const setId = m[2], kid = (d.data().set || {}).kidId, pRef = typeof kid === 'string' && kid ? db.doc(`families/${m[1]}/progress/${kid}`) : null;
      await db.runTransaction(async tx => {
        const cur = await tx.get(d.ref); if (!cur.exists || !((cur.data().set || {}).binAt < now - BIN_DAYS * 864e5)) return;   // restored meanwhile
        const p = pRef ? await tx.get(pRef) : null;
        if (p && p.exists) { const P = p.data() || {}, up = {};
          if (Array.isArray(P.history) && P.history.some(h => h && h.setId === setId)) up.history = P.history.filter(h => !(h && h.setId === setId));
          if (P.mem && P.mem.s && P.mem.s[setId]) { const { [setId]: _, ...rest } = P.mem.s; up.mem = { ...P.mem, s: rest }; }
          if (Object.keys(up).length) tx.update(pRef, up); }
        tx.delete(d.ref);
        tx.delete(pendRef(m[1], setId));                         // a request kept for later goes with its set
      });
      if (!(await d.ref.get()).exists) await delPrefix(`families/${m[1]}/sets/${setId}/pages/`);   // its pages (setDeleted too)
      n++;
    }
  }
  return n;
}
// bug reports after BUGREPORT_DAYS, the server log after SERVERLOG_DAYS
const BUGREPORT_DAYS = 180, SERVERLOG_DAYS = 90;
async function deleteOlder(col, days, now) {
  let n = 0;
  for (;;) { const q = await db.collection(col).where('at', '<', now - days * 864e5).limit(300).get(); if (q.empty) return n;
    const b = db.batch(); q.docs.forEach(d => b.delete(d.ref)); await b.commit(); n += q.size; if (q.size < 300) return n; }
}
const CLEANERS = { bugReports: now => deleteOlder('bugReports', BUGREPORT_DAYS, now), serverLog: now => deleteOlder('serverLog', SERVERLOG_DAYS, now), joinReqs: cleanJoinReqs, pairing: cleanPairing, schoolYear: cleanSchoolYear, builds: cleanOldBuilds, bin: cleanBin, pend: cleanPend, shares: cleanShares, buildLeftovers: (now, o) => cleanBuildLeftovers(now, o.page), push: now => PUSH().clean(now) };
async function cleanAll(now, only, o = {}) {
  const out = {};
  for (const [k, f] of Object.entries(CLEANERS)) { if (only && !only.includes(k)) continue;
    try { out[k] = await f(now, o); } catch (e) { out[k] = 'error'; await serverLog({ fn: 'dailyClean', kind: 'error', code: k, msg: String(e.message || e).replace(/families\/[^\s'"]+/g, 'families/…').slice(0, 200) }); } }
  return out;
}
exports.dailyClean = require('firebase-functions/v2/scheduler').onSchedule({ schedule: '17 3 * * *', timeZone: 'Asia/Jerusalem', region: 'europe-west1', retryCount: 0, timeoutSeconds: 540 },
  async () => { const r = await cleanAll(Date.now()); await serverLog({ fn: 'dailyClean', kind: 'info', code: 'ok', msg: Object.entries(r).map(([k, v]) => `${k} ${v}`).join(' · ') }); });
// the tests only (the emulator): the same cleaning, with a made-up time
exports.testClean = onCall({ region: 'europe-west1', invoker: 'public' }, async function testClean(request) {
  if (!FAKE_OK()) throw new HttpsError('permission-denied', 'emulator only');
  const d = request.data || {};
  return cleanAll(Number.isFinite(d.now) ? d.now : Date.now(), Array.isArray(d.only) ? d.only : null, { page: Number.isInteger(d.page) && d.page > 0 ? d.page : undefined });
});

// the messages that waited for the morning (quiet hours, Shabbat, a holiday) – every 30 minutes; nothing goes while it is quiet
exports.pushFlush = require('firebase-functions/v2/scheduler').onSchedule({ schedule: 'every 30 minutes', timeZone: 'Asia/Jerusalem', region: 'europe-west1', retryCount: 0, timeoutSeconds: 300 },
  async () => { await PUSH().flush(Date.now()); });
// the tests only (the emulator): the same, with a made-up time
exports.testPush = onCall({ region: 'europe-west1', invoker: 'public' }, async function testPush(request) {
  if (!FAKE_OK()) throw new HttpsError('permission-denied', 'emulator only');
  const d = request.data || {}, now = Number.isFinite(d.now) ? d.now : Date.now();
  if (d.what === 'quiet') return { quiet: core.pushQuiet(now, d.who === 'kid' ? 'kid' : 'adult'), next: core.pushNextOpen(now, d.who === 'kid' ? 'kid' : 'adult') };
  return { sent: await PUSH().flush(now) };
});

/* ---------- a user's bug report / idea → an email to the D-WAY team ----------
   The addresses live in adminConfig/main (only the app admins can read or write it, from the admin screen in the app);
   the Gmail app password is a secret (GMAIL_APP_PASSWORD in Secret Manager) – never in the code or in Firestore.
   The email is plain text, at most 60 a day; a report is marked so it is never mailed twice. */
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const MAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/i;
// Off until the mailbox and the GMAIL_APP_PASSWORD secret exist: then add ENABLE_BUG_MAIL=1 to functions/.env and deploy.
// the secret is declared only when on – otherwise deploys would ask for a password that does not exist yet
const GMAIL_APP_PASSWORD = process.env.ENABLE_BUG_MAIL === '1' ? defineSecret('GMAIL_APP_PASSWORD') : null;
if (GMAIL_APP_PASSWORD) exports.mailBugReport = onDocumentCreated({ document: 'bugReports/{id}', region: 'europe-west1', secrets: [GMAIL_APP_PASSWORD], maxInstances: 2, retry: false },
  async (event) => {
    const snap = event.data; if (!snap) return;
    const r = snap.data() || {};
    const cfg = (await db.doc('adminConfig/main').get()).data() || {};
    const to = String(cfg.reportMail || '').trim(), from = String(cfg.senderMail || to).trim();
    if (!MAIL_RE.test(to) || !MAIL_RE.test(from)) { console.log('mailBugReport: no address set'); return; }
    const day = new Date().toISOString().slice(0, 10), cnt = db.doc(`meta/bugmail_${day}`);
    const ok = await db.runTransaction(async t => { const c = await t.get(cnt), n = (c.exists && c.data().n) || 0; if (n >= 60) return false; t.set(cnt, { n: n + 1 }, { merge: true }); return true; });
    if (!ok) { console.log('mailBugReport: daily limit'); return; }
    const clean = (v, n) => String(v || '').replace(/[\r\n]+/g, ' ').slice(0, n);
    const kind = { bug: 'תקלה', idea: 'רעיון', q: 'שאלה' }[r.kind] || 'דיווח';
    const nodemailer = require('nodemailer');
    const tr = nodemailer.createTransport({ service: 'gmail', auth: { user: from, pass: GMAIL_APP_PASSWORD.value().replace(/\s+/g, '') } });
    await tr.sendMail({ from: `Study for fun <${from}>`, to,
      subject: `Study for fun – ${kind}`,                                       // (no name in the subject line)
      text: `${String(r.text || '').slice(0, 3000)}\n\n—\nסוג: ${kind}\nמסך: ${clean(r.where, 120)}\nגרסה: ${clean(r.ver, 20)}\nתפקיד: ${clean(r.role, 20)}\nמכשיר: ${clean(r.ua, 160)}\nזמן: ${new Date(r.at || Date.now()).toISOString()}` });
    await snap.ref.update({ mailed: Date.now() });
    console.log('mailBugReport: sent');
  });

/* ---------- unusual events → at most one email an hour to the app admins ----------
   Every hour: anything new in the server log (errors, slow calls, model fallbacks, AI spend past 80%) goes out as one
   plain-text email – a count per kind and the lines themselves (function, code, short message: the log never holds
   prompt text or personal data). Nothing new → no email. Same mailbox and switch (ENABLE_BUG_MAIL) as the bug reports. */
if (GMAIL_APP_PASSWORD) exports.mailServerAlerts = require('firebase-functions/v2/scheduler').onSchedule(
  { schedule: 'every 60 minutes', region: 'europe-west1', secrets: [GMAIL_APP_PASSWORD], retryCount: 0 },
  async () => {
    const mark = db.doc('meta/alertmail'), since = ((await mark.get()).data() || {}).last || (Date.now() - 3600e3);
    const q = await db.collection('serverLog').where('at', '>', since).orderBy('at').limit(200).get();
    if (q.empty) return;
    const rows = q.docs.map(d => d.data()), last = rows[rows.length - 1].at;
    const cfg = (await db.doc('adminConfig/main').get()).data() || {};
    const to = String(cfg.reportMail || '').trim(), from = String(cfg.senderMail || to).trim();
    if (!MAIL_RE.test(to) || !MAIL_RE.test(from)) { console.log('mailServerAlerts: no address set'); return; }
    const clean = (v, n) => String(v || '').replace(/[\r\n]+/g, ' ').slice(0, n);
    const name = { error: 'תקלות', slow: 'קריאות איטיות', fallback: 'מודל חלופי', budget: 'הוצאות AI', restore: 'שחזור משפחה' };
    const count = {}; rows.forEach(r => { count[r.kind] = (count[r.kind] || 0) + 1; });
    const lines = rows.slice(-60).map(r => `${new Date(r.at).toISOString().slice(0, 16).replace('T', ' ')}  ${clean(r.kind, 10)}  ${clean(r.fn, 20)}  ${clean(r.code, 40)}  ${clean(r.msg, 200)}`);
    const nodemailer = require('nodemailer');
    const tr = nodemailer.createTransport({ service: 'gmail', auth: { user: from, pass: GMAIL_APP_PASSWORD.value().replace(/\s+/g, '') } });
    await tr.sendMail({ from: `Study for fun <${from}>`, to,
      subject: `Study for fun – ${rows.length} אירועים ביומן השרת`,
      text: Object.entries(count).map(([k, n]) => `${name[k] || k}: ${n}`).join('\n')
        + `\n\n${lines.join('\n')}\n\n—\nהיומן המלא באפליקציה: ☰ ← יומן שרת (השעות ב-UTC)` });
    await mark.set({ last }, { merge: true });
    console.log('mailServerAlerts: sent', rows.length);
  });
