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
  // one message to every adult's phone of the family
  async function send(famId, m) {
    const toks = (await db.collection(`families/${famId}/push`).get()).docs.filter(d => d.data().kind === 'adult' && typeof d.data().token === 'string');
    if (!toks.length) return 0;
    const name = await kidName(famId, m.kidId), link = linkOf(m.kind, m.setId);
    let n = 0;
    for (const d of toks) {
      const t = d.data(), T = text(m.kind, t.lang === 'en' ? 'en' : 'he', name, m.subject);
      try {
        if (fake) {
          if (/^fake-dead/.test(t.token)) throw Object.assign(new Error('gone'), { code: 'messaging/registration-token-not-registered' });
          await db.collection(`families/${famId}/pushTest`).add({ to: d.id, kind: m.kind, lang: t.lang || 'he', title: T.title, body: T.body, link, at: m.now || Date.now() });
        } else {
          await require('firebase-admin/messaging').getMessaging().send({
            token: t.token, notification: T, data: { link, kind: m.kind },
            android: { priority: 'high', notification: { channelId: 'builds', icon: 'ic_notification', color: '#2F6BFF' } },
            webpush: { notification: { icon: site + '/icons/icon-192.png', badge: site + '/icons/icon-192.png', lang: t.lang === 'en' ? 'en' : 'he', dir: t.lang === 'en' ? 'ltr' : 'rtl' },
              fcmOptions: { link: site + link } },
            apns: { payload: { aps: { sound: 'default' } } } });
        }
        n++;
      } catch (e) {
        const code = (e && (e.code || (e.errorInfo && e.errorInfo.code))) || '';
        if (DEAD.has(code)) await d.ref.delete().catch(() => {});
        else if (log) await log({ fn: 'push', kind: 'error', code: String(code || 'send').slice(0, 60), msg: String(e.message || e).slice(0, 200), ms: 0 });
      }
    }
    return n;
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
  /* the day's AI spend near the daily cap (index.js spendNotify: 50% / 80% / the cap reached) – to the app admins' own phones only
     (their push docs by uid, in whatever family they were made); sent at once, quiet hours or not: it is for a decision now.
     Only numbers – no family, no name. */
  function adminText(m, lang) {
    const en = lang === 'en', iso = x => en ? x : `\u2066${x}\u2069`, cap = iso(`$${m.cap}`), usd = iso(`$${Number(m.usd).toFixed(2)}`);
    if (m.code === '100%') return en
      ? { title: '⛔ AI daily cap reached', body: `${usd} of ${cap} – new builds wait for tomorrow. You can raise the cap in ☰ → Admin settings.` }
      : { title: '⛔ הגענו לתקרה היומית של ה-AI', body: `${usd} מתוך ${cap} – בניות חדשות ממתינות למחר. אפשר להעלות את התקרה ב-☰ ← הגדרות מנהל.` };
    return en
      ? { title: `💰 AI spend today: ${m.pct}% of the cap`, body: `${usd} of ${cap}. To avoid stopping builds, raise the cap in ☰ → Admin settings.` }
      : { title: `💰 הוצאות AI היום: ${m.pct}% מהתקרה`, body: `${usd} מתוך ${cap}. כדי שהבניות לא ייעצרו, אפשר להעלות את התקרה ב-☰ ← הגדרות מנהל.` };
  }
  async function toAdmins(uids, m) {
    uids = (uids || []).filter(u => typeof u === 'string' && u).slice(0, 10);
    if (!uids.length) return 0;
    const docs = (await db.collectionGroup('push').where('uid', 'in', uids).get()).docs
      .filter(d => d.data().kind === 'adult' && typeof d.data().token === 'string' && d.ref.parent.parent && d.ref.parent.parent.parent.id === 'families');
    let n = 0;
    for (const d of docs) {
      const t = d.data(), T = adminText(m, t.lang === 'en' ? 'en' : 'he'), link = '/?go=admincap', famId = d.ref.parent.parent.id;
      try {
        if (fake) {
          if (/^fake-dead/.test(t.token)) throw Object.assign(new Error('gone'), { code: 'messaging/registration-token-not-registered' });
          await db.collection(`families/${famId}/pushTest`).add({ to: d.id, kind: 'spend', code: m.code, lang: t.lang || 'he', title: T.title, body: T.body, link, at: Date.now() });
        } else {
          await require('firebase-admin/messaging').getMessaging().send({
            token: t.token, notification: T, data: { link, kind: 'spend' },
            android: { priority: 'high', notification: { channelId: 'builds', icon: 'ic_notification', color: '#2F6BFF' } },
            webpush: { notification: { icon: site + '/icons/icon-192.png', lang: t.lang === 'en' ? 'en' : 'he', dir: t.lang === 'en' ? 'ltr' : 'rtl' }, fcmOptions: { link: site + link } },
            apns: { payload: { aps: { sound: 'default' } } } });
        }
        n++;
      } catch (e) {
        const code = (e && (e.code || (e.errorInfo && e.errorInfo.code))) || '';
        if (DEAD.has(code)) await d.ref.delete().catch(() => {});
      }
    }
    return n;
  }
  return { text, afterBuild, flush, clean, forget, send, toAdmins, adminText, PUSH_DAYS };
};
