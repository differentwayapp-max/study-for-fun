// Notifications from the server (docs/notifications-plan.md – stage 1: the parent hears when a practice set built on the
// server is ready, or when its build stopped).
//   families/{f}/push/{hash}  one phone of an adult: {token, kind:'adult', uid, platform, lang, at, last} – written by that adult's
//                             phone (rules), read only here. A token Google says is gone is deleted at once.
//   pushQueue/{id}            a message that waits for the morning (quiet hours, Shabbat, a holiday): only what it is about
//                             ({famId, kind, kidId, subject, setId, due}) – never its text; deleted once sent.
// The text is written when it is sent, in each phone's language, with the kid's name (only to the adults of that kid's family).
// In the emulator nothing goes to Google: each message is written to families/{f}/pushTest instead (the tests read it).
const SUBJ_EN = { 'מתמטיקה': 'Math', 'אנגלית': 'English', 'עברית / לשון': 'Hebrew', 'מדעים': 'Science', 'עברית': 'Hebrew', 'לשון': 'Hebrew',
  'היסטוריה': 'History', 'גיאוגרפיה': 'Geography', 'תנ"ך': 'Bible', 'תנ״ך': 'Bible', 'מולדת': 'Homeland studies' };
const DEAD = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument']);
const PUSH_DAYS = 60;          // a phone not seen for 60 days – its token is deleted (dailyClean)

module.exports = function makePush({ db, core, fake, site, log }) {
  const subjOf = (s, en) => { const b = String(s || '').replace(/^🎯\s*/, '').trim(); return en ? (SUBJ_EN[b] || b) : b; };
  // the text of one message, in one language (the kid's name only as the parent typed it – never translated)
  function text(kind, lang, kidName, subject) {
    const en = lang === 'en', s = subjOf(subject, en), k = String(kidName || '').slice(0, 30);
    // an update of an existing set (index.html: openUpd): updated, or stopped (by the month's cap – what went in stays)
    if (kind === 'updated') return en
      ? { title: 'The practice was updated ✓', body: k ? `${k}'s ${s ? s + ' ' : ''}practice was updated – the new material is on the road` : `The ${s ? s + ' ' : ''}practice was updated` }
      : { title: 'התרגול עודכן ✓', body: k ? `התרגול${s ? ' ב' + s : ''} של ${k} עודכן – החומר החדש כבר במסלול` : `התרגול${s ? ' ב' + s : ''} עודכן` };
    if (kind === 'upd_stopped') return en
      ? { title: 'The update stopped', body: k ? `Updating ${k}'s practice stopped – see what's left in the app` : 'Updating the practice stopped – see what\'s left in the app' }
      : { title: 'עדכון התרגול נעצר', body: k ? `עדכון התרגול של ${k} נעצר – אפשר לראות באפליקציה מה נשאר` : 'עדכון התרגול נעצר – אפשר לראות באפליקציה מה נשאר' };
    if (kind === 'ready') return en
      ? { title: 'The practice is ready ✓', body: k ? `${k}'s ${s ? s + ' ' : ''}practice is ready – open it to start` : `The ${s ? s + ' ' : ''}practice is ready` }
      : { title: 'התרגול מוכן ✓', body: k ? `התרגול${s ? ' ב' + s : ''} ל${k} מוכן – אפשר להתחיל` : `התרגול${s ? ' ב' + s : ''} מוכן` };
    return en
      ? { title: 'The build stopped', body: k ? `Building ${k}'s practice stopped – you can continue it in the app` : 'Building the practice stopped – you can continue it in the app' }
      : { title: 'הבנייה נעצרה', body: k ? `הבנייה של התרגול ל${k} נעצרה – אפשר להמשיך מהאפליקציה` : 'הבנייה של התרגול נעצרה – אפשר להמשיך מהאפליקציה' };
  }
  const linkOf = (kind, setId) => (kind === 'ready' || kind === 'updated' || kind === 'upd_stopped') && setId ? `/?go=set&id=${encodeURIComponent(setId)}` : '/?go=builds';

  async function kidName(famId, kidId) {
    if (!kidId) return '';
    const d = (await db.doc(`families/${famId}/fam/kids`).get()).data() || {};
    return ((d.list || []).find(k => k && k.id === kidId) || {}).name || '';
  }
  // one message to one phone (its push doc); 'ok' | 'dead' (deleted) | 'fail' (logged)
  async function deliver(d, T, link, kind, famId, now) {
    const t = d.data();
    try {
      if (fake) {
        if (/^fake-dead/.test(t.token)) throw Object.assign(new Error('gone'), { code: 'messaging/registration-token-not-registered' });
        if (/^fake-fail/.test(t.token)) throw Object.assign(new Error('unavailable'), { code: 'messaging/internal-error' });
        await db.collection(`families/${famId}/pushTest`).add({ to: d.id, kind, lang: t.lang || 'he', title: T.title, body: T.body, link, at: now || Date.now() });
      } else {
        await require('firebase-admin/messaging').getMessaging().send({
          token: t.token, notification: T, data: { link, kind },
          android: { priority: 'high', notification: { channelId: 'builds', icon: 'ic_notification', color: '#2F6BFF' } },
          webpush: { notification: { icon: site + '/icons/icon-192.png', badge: site + '/icons/icon-192.png', lang: t.lang === 'en' ? 'en' : 'he', dir: t.lang === 'en' ? 'ltr' : 'rtl' },
            fcmOptions: { link: site + link } },
          apns: { payload: { aps: { sound: 'default' } } } });
      }
      return 'ok';
    } catch (e) {
      const code = (e && (e.code || (e.errorInfo && e.errorInfo.code))) || '';
      if (DEAD.has(code)) { await d.ref.delete().catch(() => {}); return 'dead'; }
      if (log) await log({ fn: 'push', kind: 'error', code: String(code || 'send').slice(0, 60), msg: String(e.message || e).slice(0, 200), ms: 0 });
      return 'fail';
    }
  }
  // one message to every adult's phone of the family
  async function send(famId, m) {
    const toks = (await db.collection(`families/${famId}/push`).get()).docs.filter(d => d.data().kind === 'adult' && typeof d.data().token === 'string');
    if (!toks.length) return 0;
    const name = await kidName(famId, m.kidId), link = linkOf(m.kind, m.setId);
    let n = 0;
    for (const d of toks) {
      const T = text(m.kind, d.data().lang === 'en' ? 'en' : 'he', name, m.subject);
      if (await deliver(d, T, link, m.kind, famId, m.now) === 'ok') n++;
    }
    return n;
  }

  /* ---------- the app admins hear about the server log (adminAlerts in index.js, every hour) ----------
     Who: the addresses in ADMIN_EMAILS → their uids → their phones' push docs (the same docs a parent's phone writes – any of
     their families). What: one line counted by kind ("יומן שרת: 2 תקלות · הוצאות AI 80%") in each phone's language – never a
     path, an id, a name or AI text. When: AI spend (80%) and a family restore at once, at any hour; the rest (error / slow /
     fallback) as at most one message an hour from 07:30 to 22:00 Israel time – a night's lines become one message in the
     morning. No Shabbat / holiday rule (admins). Marks in meta/alertpush (apart from the mail's meta/alertmail):
     last = every line up to it was told (or had nobody to tell); urgent = the urgent lines up to it were told.
     A failed send moves no mark (the lines are told next hour); a line is never told twice. */
  const ALERT_KINDS = ['error', 'slow', 'fallback', 'budget', 'restore'], URGENT = ['budget', 'restore'];
  const ADMIN_WIN = [7 * 60 + 30, 22 * 60];
  const AK = { he: { error: n => n === 1 ? 'תקלה אחת' : `${n} תקלות`, slow: n => n === 1 ? 'קריאה איטית אחת' : `${n} קריאות איטיות`, fallback: n => n === 1 ? 'מודל חלופי פעם אחת' : `מודל חלופי ${n} פעמים`,
      budget: () => 'הוצאות AI 80%', credit: () => 'נגמר הקרדיט ב-Anthropic', restore: n => n === 1 ? 'שחזור משפחה' : `${n} שחזורי משפחה` },
    en: { error: n => n === 1 ? '1 error' : `${n} errors`, slow: n => n === 1 ? '1 slow call' : `${n} slow calls`, fallback: n => n === 1 ? '1 model fallback' : `${n} model fallbacks`,
      budget: () => 'AI spend 80%', credit: () => 'Anthropic credit ran out', restore: n => n === 1 ? 'a family restore' : `${n} family restores` } };
  // the line of one message: a count per kind, nothing else from the log
  function adminText(count, lang) {
    const L = lang === 'en' ? 'en' : 'he', parts = ['credit', ...ALERT_KINDS].filter(k => count[k]).map(k => AK[L][k](count[k]));
    return { title: L === 'en' ? 'Server log' : 'יומן שרת', body: (L === 'en' ? 'Server log: ' : 'יומן שרת: ') + parts.join(' · ') };
  }
  // the server log's lines after `since` (oldest first; at most 200 a time) – shared with the hourly mail (mailServerAlerts)
  async function readAlerts(since, until = Date.now(), kinds = ALERT_KINDS) {
    const q = await db.collection('serverLog').where('at', '>', since).where('at', '<=', until).orderBy('at').limit(200).get();
    const all = q.docs.map(d => d.data()), rows = all.filter(r => kinds.includes(r.kind));
    const count = {}; rows.forEach(r => { count[r.kind] = (count[r.kind] || 0) + 1; });
    return { rows, count, last: all.length ? all[all.length - 1].at : since, more: all.length === 200 };
  }
  // the admins' phones: every push doc of an ADMIN_EMAILS account (one per token)
  async function adminPhones(emails) {
    const out = [], seen = new Set();
    for (const e of emails) {
      let uid = null; try { uid = (await require('firebase-admin/auth').getAuth().getUserByEmail(e)).uid; } catch (_) {}
      if (!uid) continue;
      const q = await db.collectionGroup('push').where('uid', '==', uid).get().catch(() => ({ docs: [] }));
      for (const d of q.docs) { const t = d.data(); if (typeof t.token !== 'string' || seen.has(t.token) || !d.ref.parent.parent) continue; seen.add(t.token); out.push({ d, uid, famId: d.ref.parent.parent.id }); }
    }
    return out;
  }
  async function tellAdmins(phones, count, now) {
    let ok = 0, fail = 0;
    for (const p of phones) { const r = await deliver(p.d, adminText(count, p.d.data().lang), '/?go=serverlog', 'admin', p.famId, now); if (r === 'ok') ok++; else if (r === 'fail') fail++; }
    return { ok, fail };
  }
  async function adminAlerts(now = Date.now(), emails = []) {
    const mark = db.doc('meta/alertpush'), M = (await mark.get()).data() || {};
    const last = Number(M.last) || (now - 3600e3), urgentMark = Math.max(Number(M.urgent) || 0, last);
    // a line already pushed to the admins by the code that wrote it (`pushed: true` – e.g. the spend steps that tell the admins at
    // once, claude/modest-brown spendNotify) stays in the log and the mail but is not pushed a second time here
    const { rows: all, last: readTo } = await readAlerts(last, now), rows = all.filter(r => r.pushed !== true);
    const a = core.ilAt(now), day = a.min >= ADMIN_WIN[0] && a.min < ADMIN_WIN[1];
    const fresh = r => !(URGENT.includes(r.kind) && r.at <= urgentMark);          // an urgent line already told is not told again
    const pick = day ? rows.filter(fresh) : rows.filter(r => URGENT.includes(r.kind) && r.at > urgentMark);
    // the Anthropic account out of credit (index.js noCreditLog) is told apart from the spend steps
    const count = {}; pick.forEach(r => { const k = r.kind === 'budget' && r.code === 'credit' ? 'credit' : r.kind; count[k] = (count[k] || 0) + 1; });
    const nextMark = day ? { last: readTo, urgent: Math.max(urgentMark, readTo) }
      : { urgent: pick.length ? pick[pick.length - 1].at : urgentMark };       // the night: only the urgent mark moves
    if (!pick.length) { if (day) await mark.set(nextMark, { merge: true }); return { sent: 0, why: 'nothing' }; }
    const list = emails.map(x => String(x).trim().toLowerCase()).filter(Boolean);
    const phones = list.length ? await adminPhones(list) : [];
    if (!phones.length) { await mark.set(nextMark, { merge: true }); return { sent: 0, why: 'no_phone' }; }   // nobody to tell – the red dot on ☰ still shows
    const r = await tellAdmins(phones, count, now);
    if (!r.ok && r.fail) return { sent: 0, why: 'failed' };                       // nothing went – the same lines next hour
    await mark.set({ ...nextMark, sentAt: now, sentTo: r.ok }, { merge: true });
    return { sent: r.ok, count };
  }
  // ☰ → יומן שרת: how many admin phones hear the alerts, and when the last went
  async function adminStatus(emails, uid) {
    const list = emails.map(x => String(x).trim().toLowerCase()).filter(Boolean);
    const phones = list.length ? await adminPhones(list) : [], M = (await db.doc('meta/alertpush').get()).data() || {};
    return { phones: phones.map(p => p.d.data().platform || 'web'), mine: phones.filter(p => p.uid === uid).map(p => p.d.id), sentAt: Number(M.sentAt) || 0 };
  }
  // a build on the server is over: ready (done) or stopped (failed) – now, or in the morning when it is quiet now
  async function afterBuild(famId, b, status, setId, now = Date.now()) {
    if (!b || !b.srv || (status !== 'done' && status !== 'failed')) return 'skip';
    const up = !!b.upd, m = { famId, kind: up ? (status === 'done' ? 'updated' : 'upd_stopped') : status === 'done' ? 'ready' : 'stopped', kidId: b.kidId || '', subject: b.subject || '', setId: setId || (up && b.upd.setId) || '' };
    if (!(await db.collection(`families/${famId}/push`).limit(1).get()).size) return 'none';
    const due = core.pushNextOpen(now, 'adult');
    if (due > now) { await db.collection('pushQueue').add({ ...m, due, at: now }); return 'queued'; }
    await send(famId, { ...m, now });
    return 'sent';
  }
  // the morning: what waited goes out (every 30 minutes; nothing goes while it is still quiet)
  async function flush(now = Date.now()) {
    if (core.pushQuiet(now, 'adult')) return 0;
    const q = await db.collection('pushQueue').where('due', '<=', now).limit(300).get();
    let n = 0;
    for (const d of q.docs) { const m = d.data(); await d.ref.delete(); if (m.famId) { await send(m.famId, { ...m, now }); n++; } }
    return n;
  }
  // dailyClean: a phone not seen for PUSH_DAYS days; a message that waited over 3 days (its family is gone, the queue stuck)
  async function clean(now = Date.now()) {
    let n = 0;
    const old = await db.collectionGroup('push').where('last', '<', now - PUSH_DAYS * 864e5).limit(500).get();
    for (const d of old.docs) { if (d.ref.parent.parent && d.ref.parent.parent.parent.id === 'families') { await d.ref.delete(); n++; } }
    const stale = await db.collection('pushQueue').where('due', '<', now - 3 * 864e5).limit(500).get();
    for (const d of stale.docs) { await d.ref.delete(); n++; }
    return n;
  }
  // deleteAccount: the family's phones, and this adult's phones in other families (an adult of more than one);
  // deleteFamily: uid null – only that family's
  async function forget(uid, famIds) {
    for (const f of famIds) {
      const docs = await db.collection(`families/${f}/push`).listDocuments().catch(() => []);
      for (const r of docs) await r.delete().catch(() => {});
      for (const sub of ['pushTest']) { const t = await db.collection(`families/${f}/${sub}`).listDocuments().catch(() => []); for (const r of t) await r.delete().catch(() => {}); }
    }
    const mine = uid ? await db.collectionGroup('push').where('uid', '==', uid).get().catch(() => ({ docs: [] })) : { docs: [] };
    for (const d of mine.docs) await d.ref.delete().catch(() => {});
    for (const f of famIds) { const q = await db.collection('pushQueue').where('famId', '==', f).get().catch(() => ({ docs: [] })); for (const d of q.docs) await d.ref.delete().catch(() => {}); }
  }
  return { text, afterBuild, flush, clean, forget, send, PUSH_DAYS, adminText, readAlerts, adminAlerts, adminStatus, ALERT_KINDS };
};
