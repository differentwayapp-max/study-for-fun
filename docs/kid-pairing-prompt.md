# Prompt: connect a kid's phone by a barcode the parent scans (test environment only)

> **Update 3.12 – the staging environment exists now (`docs/staging.md`). This block overrides what is written below:**
> - **Branch:** `big/kid-pairing` (made from `develop`). Merge it into `develop` at the end of each stage whose tests
>   pass – NEVER into `main`. Fixes for production reach this work through develop (`git merge origin/develop`).
> - **There are two Firebase projects now:** production `study-for-fun-7b03c` and staging `study-for-fun-staging`
>   (`https://study-for-fun-staging.web.app`). "The repo has one Firebase project" below is no longer true.
>   Work against the emulators as written. A deploy to STAGING (only `tools/staging.sh`, from this branch or develop)
>   is allowed when the owner asks – it deploys hosting, functions AND rules there, which is how this change is tried
>   on real phones. Anything toward production (`tools/deploy.sh`, `firebase deploy` without `--project staging`) –
>   forbidden, as below.
> - **The other big change, `big/full-app`** (`docs/full-app-prompt.md` on that branch: the app packed in Capacitor),
>   touches the same kid-boot code in `public/index.html` (`sff_tok`, the pre-boot script, `isKid`, deep links) and the
>   camera. THIS change goes first; full-app builds its deep links (`?pair=`) and the in-app camera on top of it. Keep
>   every new address that leaves the app or goes in the QR behind one function (e.g. `pairUrl(code)` built from
>   `location.origin` today) so full-app can switch it to its public address; do not touch `app/` if it exists.
> - **The day of the switch (report §4):** `tools/deploy.sh` deploys rules → functions → hosting. For this change the
>   new rules must go LAST (functions → hosting with the barcode screen → rules), or kid phones lose access minutes
>   before the update screen exists. Propose the change to the release order in the report; do not change deploy.sh.

> For the owner: give this to a session that may change the app. It replaces the kid's permanent link with a
> pairing like WhatsApp's "linked devices": the kid's phone shows a barcode, the parent's app scans it and approves.
> Work on a branch, against the emulators only. NO deploy of hosting, functions or rules – the repo has one
> Firebase project and it is production. Stop and report when the tests pass.
>
> The owner's decisions (3.12):
> 1. The kid's phone shows the barcode; the parent scans. No secret ever leaves the parent.
> 2. The kid installs the app from the store (Google Play today; an iPhone uses the site until there is an
>    App Store app – the same flow everywhere).
> 3. At most 4 phones per kid.
> 4. A hard switch: old links join nothing, and EVERY kid phone connected the old way is disconnected. Both show
>    "נדרש עדכון גרסה" and pair again with a barcode. Progress is kept.
> 5. An iPhone home-screen icon and a phone with no storage need a new scan (the icon once, no storage at every
>    open) – accepted, with a clear message.

---

You are working on the Study for fun repo. Read `CLAUDE.md` first.

## Why
Today a parent sends the kid a link `/?f=<family>&t=<token>&k=<kid>#kid-<kid>`. The token (`kidTokens.<kid>` in the
family doc) is permanent and reusable: anyone who gets the link joins as that kid's phone, the parent cannot see which
phones are connected, and the phone itself writes `families/{f}/devices/{uid}` (the rules only compare the token).

## The flow
1. The kid opens the app → "אני ילד/ה" → a screen with a QR and, under it, the same code in 8 characters.
   The code lives 5 minutes and is replaced by itself while the screen is open.
2. The parent: the kid's card → "חיבור טלפון" → the camera scans the QR (or the parent types the 8 characters –
   the kid reads them out when not beside the parent).
3. The parent sees "לחבר את הטלפון הזה ל<name>?" with the phone's label (e.g. "Android · Chrome") → yes.
4. The kid's phone enters by itself, with no reload by hand.

## What to build

### Server (`functions/index.js`)
- `pairOpen()` – an anonymous sign-in (the kid's phone). Makes a code: 8 characters from an alphabet with no
  look-alikes (no 0/O, 1/I/L), valid 5 minutes, single use. Keeps only its hash → that phone's uid, the expiry and
  a short device label. A new call replaces the phone's code before. Limits per phone and per IP hash.
- `pairLook({famId, code})` – a full adult of the family (owner / admin; never a tutor). Returns only the phone's
  label and how long ago it asked. `pairApprove({famId, kid, code})` – the same adult: writes
  `families/{fam}/devices/{uid} = {kid, at, ua, by, v: 2}`, ends the code. Refuse the 5th phone of a kid (only
  `v: 2` phones count). The same error for a wrong, used or expired code; limits per adult and per family (the
  pattern of `GROUP_REQ_PER_HOUR`). A group: only with a consent (`consents/{kid}` status 'digital').
- How the kid's phone learns it was approved: a doc only that phone may read (e.g. `pairWait/{uid}`, written by the
  server: `{fam, kid}` once approved), or a polled callable – choose one that also works in `kid-rest.js`.
- `unpairDevice({famId, uid})` – a full adult. Deletes the device doc and that phone's anonymous sign-in account.
- `dailyClean`: delete expired codes and waits; delete device docs with no `v: 2` (and their anonymous accounts)
  30 days after the switch.
- Remove `kidTokens` everywhere: `approveJoin`, `joinStatus` (no token returned), `createClass`, `revokeConsent`,
  `wipeStudents`, `RESTORE_KEEP`. The flows that already delete `devices` and the phones' accounts stay.
- Log every pairing and unpairing (no document paths – `noPaths`).

### Rules (`firestore.rules`)
- `devices/{uid}`: `allow create, update: if false` (the server writes it). Read and delete as today.
- `isDevice(f)`: the device doc must exist AND have `v == 2` – a phone joined the old way reads and writes nothing.
  With that, `deviceKid` is never null: drop the `null` case in the progress write.
- Remove `kidToken()`. The code collection: no read, no write. The wait doc: read by its own uid only.
- Update the comments at the top.

### The app (`public/index.html`)
- "This is a kid's phone" must no longer mean "has `sff_tok`". Use a marker that is not a secret (`sff_fam` +
  `sff_lock` + `sff_paired`). Places that read `sff_tok` today: the pre-boot script (~line 65), the address keeper
  (~1685), `isKid` / `restFallback` (~1756), the join (~1816–1869), `kidKick` (~3910), `teachSoon` (~6602).
  No token in the address; the kid device keeps a plain `/#kid-<kid>` address.
- The kid's barcode screen: "אני ילד/ה" (`fbKid`) opens it: the QR (`public/qrcode.js`), the 8 characters in big
  type, one line "ההורה סורק/ת את הברקוד מהאפליקציה שלו/ה", a quiet countdown, the code renewed by itself.
  On an iPhone in Safari (not from the home-screen icon): a hint to add the icon first and scan from it.
  `showKidNoLink` becomes this screen. The kid's phone asks for NO camera.
- "נדרש עדכון גרסה": shown (a) when an old link (`?f=&t=`) is opened and (b) on a kid phone connected the old
  way (it has `sff_tok` / it is refused by the new rules). Text: "מורידים את האפליקציה מהחנות ומתחברים עם ברקוד
  מההורה". In a browser on Android: "לחנות" + "יש לי כבר את האפליקציה" → the barcode screen. In the Google Play
  app (`html.twa`) and on an iPhone: straight to the barcode screen with that one line on top. The token is
  dropped from the address and from the phone at once. Case (b) must not go through `kidPhoneGone` → `wipeLocal`
  blindly: games played and not yet sent are kept on the phone and sent after it pairs again to the SAME kid of
  the same family; paired to anyone else, or 30 days passed → wiped. Update `showCloudErr` and the empty home.
- The parent's side: the link window (`linkDlg`, `openKidLink`, `newKidLink`, `copyKidLink`, `__sffFamily.kidLink`
  / `newKidLink`) becomes "חיבור טלפון": a store link to send to the kid, "סריקת הברקוד" (the camera) and
  "הקלדת הקוד" → the confirm step → done. Under it the kid's connected phones (label, date) with "ניתוק" each.
  Keep every entry point that opens the window today.
- A one-time notice at the parent's home for a family that had kid phones before the switch: "הטלפונים של הילדים
  צריכים חיבור מחדש" + what to do + a button to the kid's "חיבור טלפון" (seen → `users/{uid}.news.pair`,
  the pattern of `maybeFocusNew`).
- The scanner: `getUserMedia` (back camera) + `BarcodeDetector` where the browser has it, else a decoder kept in
  `public/` (e.g. jsQR, with its licence; no CDN – the CSP). The camera stops when the sheet closes or the app goes
  to the background. Camera refused or missing → the typing path, with no dead end. The header already allows
  `camera=(self)`; check `e2e_csp.js` still passes.
- The QR holds `<origin>/?pair=<code>`: a parent who scans with the phone's own camera lands in the app, signs in
  if needed and gets the same confirm step (choosing the kid first). Anyone who is not a full adult of a family
  gets nothing from it.
- Define and test: a kid's phone that is paired to another kid of the family; a phone signed in to a parent's
  Google account that taps "אני ילד/ה"; `ownerUnlock` on a kid's phone.
- The group parent's status page (`joinStatusPage`, ~6662): no kid link. Groups are off in the store version
  (`TEACH_LINKS`), so keep it minimal: the approved parent pairs the phone from that page with the same scan /
  type step (`pairApprove` accepts the request's key for its own kid). If this grows large, stop and report.
- No browser dialogs (`askSure` / `sayMsg`), the phone's back closes the new sheets (`ovOpen`), the old-Chrome CSS
  rules and the layout rules in `CLAUDE.md` apply.

### The REST fallback (`public/kid-rest.js`)
- `pairOpen` and the wait over REST instead of writing the device doc. The identity stays in `sff_rest_rt`. The
  watchdog no longer reads `sff_tok`. No storage at all → the barcode screen at every open (decision 5).

### Texts
- `public/i18n.js`: every new string; remove the link strings no longer shown.
- `tools/docs/guide-{he,en}.md` (the sign-in, "sending the link", the troubleshooting lines) → `build_docs.py`.
- `public/privacy.html` (the lines that say "connected by a link"; add the device label and the camera – used on
  the parent's phone only to scan, no picture kept or sent) and `PRIVACY_VERSION`.
- The intro / store screens that say "personal link" – change the text; do NOT rebuild the store pictures yet.
- `CLAUDE.md`: describe the new flow where the kid link is described today.
- Check `tools/docs/consent-*.md` and `store/` for mentions of the kid's link and list them in the report
  (do not change the consent letter – it is under legal review).

### Tests (`tools/tests/`)
- New `e2e_pair.js` (functions, firestore, auth): scan → confirm → the kid's phone enters by itself; the typed
  code; wrong / expired / used twice; the limits; the 5th phone refused; unpair one phone and the other keeps
  working; a tutor and a stranger cannot approve; a phone cannot write `devices` itself; the REST fallback pairs
  too; the camera refused → typing. The scan in a test: a hook that feeds the scanned text
  (`window.SFF_TEST_SCAN`), plus one run with Chromium's fake camera if it is cheap.
- The switch, in the same test: an old link joins nothing and shows the update screen (he + en; browser on
  Android / the Play app / iPhone); a phone with a device doc made the old way reads and writes nothing, shows the
  update screen, pairs again and its unsent game arrives; paired to another kid → the unsent game is gone; the
  parent's one-time notice.
- One helper that pairs a kid's phone, used by every test that calls `kidLink` or writes `devices` today (22 files;
  the heavy ones: `e2e_security.js`, `e2e_delete_account.js`, `e2e_consent.js`, `e2e_assign.js`). Tests that ran
  with `--only firestore,auth` and pair a phone now need functions – update the list in `CLAUDE.md`.
- Update `e2e_kid_sdk`, `e2e_kid_rest`, `e2e_kid_nostorage`, `e2e_kid_worst`, `e2e_kid_back_parent`,
  `e2e_local_wipe` to the new flow.
- Run: every test above, `e2e_security.js`, `e2e_layout_ios.js`, `local_old_chrome.js`, `e2e_native_feel.js`,
  `e2e_csp.js`, and the screen walk `qa_screens.js` with screenshots of the new screens (he + en).

## Rules of the work
- A branch only; commit there. No `tools/deploy.sh`, no `firebase deploy` of anything.
- Never edit `functions/build-core.js` (a copy). No practice set changes.
- Do not weaken a test to make it pass; a test that no longer fits the design is rewritten, and the report says so.

## Report at the end
1. What changed, by file. 2. Every test run and its result (failures with their output). 3. Screenshots of the new
screens. 4. What is left for going live: the day of the switch (every kid phone disconnects when the rules are
deployed – the deploy order, and how parents are told beforehand), the camera inside the Google Play app checked
on a real phone, the store pictures, the guide, and anything the owner must decide.
