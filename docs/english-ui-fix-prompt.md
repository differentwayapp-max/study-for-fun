# Prompt: English for every part of the app that still shows Hebrew

> For the owner: give this file to a session that may change the app. It fixes every area in `docs/english-ui-gaps.md`.
> Names typed into the app (kids, students, families, groups, parents, topics a parent typed) are NOT translated – the owner's
> decision (29.11). The teachers' app is named "SFF Teachers"; the AI's verdict on a reported question is written in the
> parent's language (both the owner's decisions, 29.11). Hebrew mode must not change. Deploy only after the owner approves.

---

You are working on the Study for fun repo (read `CLAUDE.md` first – the `i18n.js` layer: `T` = fixed strings, `P` = patterns;
`sffT()` / `fT()` in index.html; `EN()` for code that builds a sentence). Make every item below show natural, professional
American English in English mode, using the app's existing terms (look at `T`: "practice set", "focused practice",
"chapter", "station", "trophy", "builds"…). Keep Hebrew mode byte-for-byte the same.

**How to fix (pick per item):** a fixed string → an entry in `T`; a string with numbers / names / dates → a pattern in `P`
(the name / topic captured and kept as it is); a sentence glued from pieces in code → build it with `EN()` in index.html, as
`quotaHtml` and `readyCard` already do. Texts in `aria-label`, `title`, `alt`, `placeholder` are translated by the same layer.
**Names are never translated:** a captured name / topic / group / family stays exactly as typed (Hebrew or not).

## 0. The bug first – a line with a Hebrew name is not translated at all
`public/i18n.js`, `translate()`, the `' · '` branch: it translates each part and gives up on the whole line if one part is still
Hebrew. A kid's Hebrew name is such a part → "מתמטיקה · בן" (practice header) and "בן · כיתה ז'" (builder) stay Hebrew.
Fix: join the parts anyway, keeping an untranslated part (a name) as it is → "Math · בן", "בן · Grade 7". Then the same for
the edge logic (emoji / numbers around the Hebrew core) if a test shows it needed.

## 1. The texts (line numbers in `public/index.html` as of commit a9f06f3 – search by the Hebrew text)
`N`, `M`, `X` = numbers; `<name>`, `<topic>`, `<date>` = kept as they are.

### 1a. Building a practice set with AI
| Line · function | Hebrew | English |
|---|---|---|
| 2273 `defGoal` | המבחן היום/מחר – כל החומר (N מקצים) ועוד מקצה חזרה | The test is today / tomorrow – all the material (N rounds) plus a review round |
| 2382 `showQuotaErr` | בניית תרגולים חדשים עצרה להיום. אפשר להוסיף תרגול מוכן מהקטלוג, או לנסות שוב מחר. | Building new practice sets is paused for today. You can add a ready set from the catalog, or try again tomorrow. |
| 2382 | בניית תרגולים חדשים עצרה לחודש הזה. אפשר להוסיף תרגול מוכן מהקטלוג. | Building new practice sets is paused for this month. You can add a ready set from the catalog. |
| 2382 | לא הצלחנו להתחיל את הבנייה: … | We couldn't start the build: … |
| 2465 `defGoalCh` | כל N הפרקים + חזרה | All N chapters + review |
| 2467 | N פרקים עד <date> + חזרה ביום שלפני | N chapters by <date> + review the day before |
| 2484 `wizSummary` | N פרקים · M שאלות | N chapters · M questions |
| 2616 `renderThumbs` | דף דוגמה N (alt) · הסר (aria-label) | Sample page N · Remove |
| 2632 `STEPS` | 📷 סריקה | 📷 Scan |
| 2680 `buildErrMsg` | יותר מדי בקשות ברצף. חכו דקה ונסו שוב. | Too many requests in a row. Wait a minute and try again. |
| 2681 | לא ניתן אישור לשימוש ב-Claude מהדף הזה. | Claude can't be used from this page. |
| 2684 | משהו השתבש בבנייה: … | Something went wrong with the build: … |
| 2700 `build` | הילד/ה (default name sent to the server) | keep Hebrew (server-side placeholder, never shown in English mode) – check |
| 2706 | צריך להזין לפחות נושא אחד. | Enter at least one topic. |

### 1b. Editing a set with AI (more questions, a chapter from worksheets, pictures)
| Line · function | Hebrew | English |
|---|---|---|
| 2810 `renderReview` | להוסיף | Add |
| 2844 `editImgs` | 📷 N דפים · לאן להוסיף? | 📷 N pages · where to add them? |
| 2849 `sheetToNewChapter` | ✨ קוראים את N הקבצים ובונים פרק חדש… | ✨ Reading the N files and building a new chapter… |
| 2851 | מדפי העבודה (default chapter name) | From the worksheets (keep the Hebrew title in the data; show English via `lbl` only if no title) |
| 2854 | נוסף הפרק "<name>" עם N שאלות מדפי העבודה | Added the chapter "<name>" with N questions from the worksheets |
| 2855 | לא הצלחנו לקרוא את הדפים. נסו צילום חד יותר, או נסו שוב מאוחר יותר. | We couldn't read the pages. Try a sharper photo, or try again later. |
| 2861 `delChapter` | "<name>" וכל N השאלות שבו יוסרו מהתרגול. | "<name>" and all N of its questions will be removed from the practice set. |
| 2881 `moreQs` | ✨ קוראים את N הדפים וכותבים 6 שאלות… / ✨ כותבים 6 שאלות חדשות… | ✨ Reading the N pages and writing 6 questions… / ✨ Writing 6 new questions… |
| 2884 | נוספו N שאלות לפרק[ מדפי העבודה] | Added N questions to the chapter[ from the worksheets] |
| 2885 | לא הצלחנו להוסיף שאלות. נסו שוב מאוחר יותר. | We couldn't add questions. Try again later. |
| 2889 `addChapter` | ✨ בונים פרק חדש: <name>… | ✨ Building a new chapter: <name>… |
| 2894 | נוסף הפרק "<name>" עם N שאלות | Added the chapter "<name>" with N questions |
| 2895 | לא הצלחנו לבנות את הפרק. נסו שוב מאוחר יותר. | We couldn't build the chapter. Try again later. |
| 2912 `fixPictures` | 🖼️ מוסיפים תמונות לשאלות… / N שאלות · אפשר להמשיך באפליקציה | 🖼️ Adding pictures to the questions… / N questions · you can keep using the app |
| 2915 | 🖼️ N שאלות קיבלו תמונה[ · M עוד בלי] | 🖼️ N questions got a picture[ · M still without] |
| 3128 `sendReport` | תודה! זו אכן שגיאה. … השאלה תוקנה, והדיווח הועבר למנהל המערכת. / הדיווח הועבר למנהל המערכת. | Thank you! This is indeed a mistake. … The question was fixed and the report was sent to the app's admin. / The report was sent to the app's admin. |

### 1c. The kids' home cards and the road map
| Line · function | Hebrew | English |
|---|---|---|
| 3386 `renderKids` | מבחן ב-<date> · עוד N ימים / מחר / היום | Test on <date> · N days left / tomorrow / today |
| 3386 | היום <chapters> / היעד של היום הושג | Today: <chapters> / Today's goal is done |
| 3393 | 🎉 כל התרגולים הסתיימו – מוסיפים תרגול מהקטלוג 📚 | 🎉 All practice sets are done – add one from the catalog 📚 |
| 3434 `renderKidEdit` | ✎ עריכה · <name> / 🗑 מחיקת <name> | ✎ Edit · <name> / 🗑 Delete <name> (patterns exist – check they match with the emoji) |
| 3571 `renderKidSets` | 🎲 דוגמה – עוד אין תרגול ל<name> / עוד אין תרגול | 🎲 Example – no practice set for <name> yet / No practice set yet |
| 3647 `chRange` | פרק N / פרק N ופרק M / פרקים N עד M | chapter N / chapters N and M / chapters N to M |
| 3663 `dayLabel` | היום / אתמול / מחר / יום <weekday> | today / yesterday / tomorrow / <Weekday> |
| 3671 `renderRoad` | המבחן עבר · / המבחן היום · / המבחן מחר · / עוד N ימים · | The test is over · / The test is today · / The test is tomorrow · / N days left · |
| 3686 | ✓ היעד של היום הושלם / הפרק הבא: <chapters> / אפשר להמשיך: <chapters> | ✓ Today's goal is done / Next: <chapters> / You can go on: <chapters> |

### 1d. Games
| Line · function | Hebrew | English |
|---|---|---|
| 3802 `MODES` (the mode names are already in `T`; only these descriptions) | בוחרים את התשובה הנכונה מתוך 4 ומתקדמים במסלול | Pick the right answer out of 4 and move along the road |
| 3804 | מותחים קו בין כל שאלה לתשובה הנכונה | Draw a line from each question to its answer |
| 3805 | מרכיבים את התשובה מאותיות – עם רמזים | Build the answer from letters – with hints |
| 3806 | שומעים את המילה ומסדרים את האותיות | Hear the word and put the letters in order |
| 3823 `rdPaint` | עצירה / הקראה / ▶️ המשך / 🔊 הקראה | Pause / Read aloud / ▶️ Continue / 🔊 Read aloud |
| 4052 `choicePick` | N ברצף! / כמעט! התשובה: <answer> | N in a row! / Almost! The answer: <answer> |
| 4215 `riddleCheck` | פתרת! (עם N רמז/רמזים) | Solved! (with N hint / hints) |
| 4246 `endGame` | קיבלת את הגביע של היום! · N משחקים היום | You got today's trophy! · N games today |

### 1e. Sound check (`openSoundCheck`, 4317–4322)
| Hebrew | English |
|---|---|
| בטלפון הזה הצליל כבוי באפליקציה: לוחצים 🔇 במסך המשחק כדי להפעיל | Sound is off in the app on this phone: tap 🔇 on the game screen to turn it on |
| הדפדפן לא מפעיל צלילים. באייפון: הגדרות ← צלילים, ולוודא שהטלפון לא על שקט | The browser doesn't play sounds. On iPhone: Settings → Sounds, and make sure the phone isn't on silent |
| הטלפון לא התחיל להקריא | The phone didn't start reading aloud |
| · אין בטלפון קול באנגלית: הגדרות ← נגישות ← תוכן מוקרא ← קולות ← English | · The phone has no English voice: Settings → Accessibility → Spoken Content → Voices → English |
| קולות באנגלית: N / קולות בעברית: N | English voices: N / Hebrew voices: N |
| הטלפון במצב נעילה (Lockdown) – הוא חוסם חלק מהצלילים. ב-Safari: aA ← הגדרות אתר ← לכבות מצב נעילה | The phone is in Lockdown Mode – it blocks some sounds. In Safari: aA → Website Settings → turn off Lockdown Mode |

### 1f. Messages sent to others (WhatsApp / share) – in English mode write them in English (`EN()`)
| Line · function | Hebrew | English |
|---|---|---|
| 4744 `fillReminders` | <name>, לא תרגלת כבר N ימים / עוד לא התחלת לתרגל 🙂 המבחן <when>. הנה הקישור שלך לתרגול 🎮 | <name>, you haven't practiced for N days / you haven't started practicing yet 🙂 The test is <when>. Here's your practice link 🎮 |
| 5185 `makeInvite` | <name>, הזמנה לעקוב אחרי התרגול של <kids> באפליקציה למורים של Study for fun 🧑‍🏫 | <name>, an invitation to follow <kids>'s practice in the Study for fun teachers' app 🧑‍🏫 |
| 5185 | <name>, הזמנה להצטרף ל-Study for fun ולעקוב אחרי התרגול של הילדים 💛 | <name>, an invitation to join Study for fun and follow the kids' practice 💛 |
| 5211 `openPracticeShare` | היי 😊 אנחנו משתמשים ב-Study for fun – אפליקציה שבה הילדים מתרגלים דרך משחק, וההורים רואים את ההתקדמות. מזמינים אתכם לנסות! מצרפים תרגול מוכן: <subject> לכיתה <grade> 🎁 / קוד התרגול: | Hi 😊 We use Study for fun – an app where kids practice through games and parents see the progress. Come try it! Here's a ready practice set: <subject> for grade <grade> 🎁 / Practice code: |
| 6173 `thUpdText` | שלום 👋 עדכון קצר על <name> החודש: תרגל/ה N פעמים – <topics>. חזק/ה ב: … כדאי לחזק: … נמשיך כך 💪 | Hi 👋 A short update on <name> this month: practiced N times – <topics>. Strong in: … Worth strengthening: … Let's keep it up 💪 |
| 6347 `openKidLink` / 6354 `newKidLink` | <name>, זה הקישור (החדש) שלך לתרגול 🎮 | <name>, here's your (new) practice link 🎮 |
| 6355 | ✓ קישור חדש. שלחו אותו שוב לטלפון של <name> | ✓ A new link. Send it again to <name>'s phone (pattern exists – check) |

### 1g. The teacher's screens (private tutor, assignments, groups)
| Line · function | Hebrew | English |
|---|---|---|
| 3324 `classWord` | התלמידים שלי / הכיתה | My students / The class |
| 3331 `hebYear` / `yearLabel` | the Hebrew year letters (תשפ״ז) | in English show only the civil years: "2026–2027" |
| 3338 `yearDelTxt` | בהתאם למדיניות הפרטיות שלנו, כל נתוני התלמידים בקבוצה זו יימחקו ב-1.9.<year>. | Under our privacy policy, all the students' data in this group will be deleted on September 1, <year>. |
| 5798 `tAttach` | 🔗 לאיזה תלמיד/ה? · ההסכמה של <name> תצורף לתלמיד/ה (למשל הורה שני). | 🔗 Which student? · <name>'s consent will be added to the student (e.g. a second parent). (part exists in `P` – check) |
| 5804 `tStudent` | חתימה (alt) · עוד אין הסכמה. | Signature · No consent yet. |
| 5828 `trName` | כללי | General |
| 5987 `dueTxt` | התאריך עבר / עד היום / עד מחר / עד יום <weekday> / עד <date> | Past due / Due today / Due tomorrow / Due <Weekday> / Due <date> |
| 6128 `thPrivate` | כיתה <g> · <subject> · שיעור N | Grade <g> · <subject> · Lesson N (check `fT` covers it) |
| 6130 | כדאי לעבוד היום על <topic> – טעה/תה ב-N מתוך M. שולט/ת כבר ב<topic>. / הכול יושב – אפשר להתקדם לחומר חדש. / עוד לא תרגל/ה מאז השיעור הקודם. | Work on <topic> today – N mistakes out of M. Already strong in <topic>. / Everything is solid – time to move on to new material. / Hasn't practiced since the last lesson. |
| 6139 | עוד לא תרגל/ה / לא תרגל/ה N ימים / תרגל/ה היום/אתמול · <topic> | Hasn't practiced yet / Hasn't practiced for N days / Practiced today / yesterday · <topic> |
| 6149 `thMist` | הטעויות לשיעור · <name> · מאז השיעור הקודם (<date>) · N שאלות | Mistakes for the lesson · <name> · since the last lesson (<date>) · N questions |
| 6160 `schedEditor` | 🗓 שיעור קבוע · יום <weekday> · <time> · עוד לא נקבע · הסרה | 🗓 Regular lesson · <Weekday> · <time> · Not set yet · Remove |
| 6226 `asgRender` | 📚 משימה חדשה · מה התלמידים יתרגלו? · מצלמים דף או מעלים PDF | 📚 New assignment · What will the students practice? · Take a photo of a page or upload a PDF |
| 6273 `asgSave` | חזרה על העובדות המרכזיות (chapter title of the review assignment) | Key facts review (as a label: `lbl` / `EN()` at display, the data stays Hebrew) |
| 6286 `tMistakes` | ✓ נשלח ל<name>: N שאלות מהטעויות | ✓ Sent to <name>: N questions from the mistakes |

### 1h. Focused practice, competition, mistakes, reports
| Line · function | Hebrew | English |
|---|---|---|
| 4597 `focusUnit` | מילה / מילים / שאלה / שאלות | word / words / question / questions |
| 4690 `maybeFocusNew` | חדש: תרגול ממוקד (aria-label) · חדש! | New: focused practice · New! |
| 4694 | לחיצה אחת – ותרגול רק על המילים/השאלות האלה מחכה ל<name> ראשון | One tap – and practice on just these words / questions is waiting for <name>, first thing (a `P` pattern with the name: `fT` translates the whole sentence) |
| 4384 `leaderboard` | יואב / מאיה / אורי (דוגמה) – sample names made by the app | Yoav / Maya / Ori (example) |
| 4404 `renderCompCards` | נקודות: N לכל תרגול שהושלם (עד N ביום, כדי לעודד תרגול בריא ולא מרתון), ו-N לכל גביע יומי. תרגול בלי אף תשובה נכונה או עם פחות מ-N% הצלחה לא מזכה בנקודות – ולא מוצג. | Points: N for each completed practice (up to N a day, to encourage healthy practice, not a marathon), and N for each daily trophy. A practice with no right answer or under N% success earns no points – and isn't shown. |
| 4501 `renderMistakes` | 🌟 אין טעויות פתוחות / עוד אין | 🌟 No open mistakes / None yet |
| 4519 `sendBug` | תקלה / רעיון / שאלה (the kind – sent to the admins; shown?) | Bug / Idea / Question if shown in the dialog |

### 1i. Account, family, menu, admin, misc
| Line · function | Hebrew | English |
|---|---|---|
| 1838 | עוברים משפחה… | Switching family… |
| 1271 (☰ admin) | חדש (aria-label of the red dot) | New |
| 4897 `openMenu` | 🏠 המשפחה שלי / 👨‍👩‍👧 מחובר/ת למשפחה של <family> | 🏠 My family / 👨‍👩‍👧 Connected to <family>'s family |
| 5124 `famLabel` | 🧑‍🏫 התלמידים ממשפחת <family> / 🏠 המשפחה שלי / 👨‍👩‍👧 המשפחה של <family> | 🧑‍🏫 Students from the <family> family / 🏠 My family / 👨‍👩‍👧 <family>'s family |
| 5106 `openDelAcc` | יימחקו לצמיתות: הילדים, התרגולים, ההתקדמות והפידבק – גם מהטלפונים של הילדים, וגם הקבוצות שלך כמורה. אי אפשר לשחזר. | Permanently deleted: the kids, practice sets, progress and feedback – also from the kids' phones, and your groups as a teacher. This can't be undone. |
| 5114 `deleteAccount` | צריך להתחבר שוב ואז למחוק / המחיקה לא הושלמה – החשבון עדיין קיים. נסו שוב | Sign in again, then delete / The deletion didn't finish – the account still exists. Try again |
| 5194 `askSure` | אישור / ביטול (defaults) | OK / Cancel |
| 2426–2434 (admin) | בדיקה · 👁 תצוגה לבדיקה בלבד · כותרת לקטלוג (למשל: שברים · כיתה ה) · ✓ נוסף לקטלוג | Review · 👁 Preview only · Catalog title (e.g. Fractions · Grade 5) · ✓ Added to the catalog |
| 5373, 5430 `iFeat` (intro samples) | · מבחן ב-<date> · ההורה: <name> · חתם/ה | · Test on <date> · Parent: <name> · signed |
| 2241–2244 `DEMO` (the demo set's explanations) | החתול למעלה, על הכיסא ← on / הכדור למטה, מתחת למיטה ← under / 3 ספרים = רבים ← are / כלב 1 = יחיד ← is | The cat is up, on the chair → on / The ball is down, under the bed → under / 3 books = plural → are / 1 dog = singular → is (in English mode only; give the demo questions `en`, like the catalog sets) |
| 62 + `public/teach.webmanifest` | Study for fun · מורים (page title) / name "Study for fun – מורים", short name "SFF מורים", Hebrew descriptions in both manifests | **The owner's decision (29.11): "SFF Teachers".** In English mode the page title `SFF Teachers`. A manifest has one language: set the teachers' manifest `name` and `short_name` to "SFF Teachers" (the installed app's name for everyone – the owner chose it), and write both manifests' `description` in English too (e.g. "Practice for tests through games – by D-WAY", "Tracking and practice for a class, a group and private students – by D-WAY") – or keep the Hebrew descriptions and ask the owner. |

## 2. AI output – the verdict on a reported question in the parent's language (the owner's decision, 29.11)
AI-built questions keep following the set's language (unchanged). The verdict on a reported question is a message to the parent,
so it goes in the parent's language:
- `public/index.html`, `sendReport` (line ~3120): `ask('report', {ctx:setAiCtx(set), question:qSend(q,0), note, lang: EN()?'en':'he'})`.
  Also send what the parent saw when the question has English (`shown: qv(q)` – question, options, explanation), so the verdict
  can refer to it; the check itself stays on the Hebrew source question.
- `functions/prompts.js`, step `report`: read `d.lang` (allow only 'he' | 'en'; default 'he') and write
  `"feedback": ${lang === 'en' ? 'English' : 'Hebrew'}, 1-3 sentences, addressed to the reporter…`. `corrected` stays as it is (the
  question's own language rules) – it fixes the Hebrew source; that question's English view then falls back to Hebrew until it
  is re-translated (`q.en.k` no longer matches – by design).
- The fake AI (`functions/index.js` ~line 622, `step === 'report'`): return `feedback: d.lang === 'en' ? 'The question is correct' : 'השאלה תקינה'`.
- The dialog around the verdict (`sendReport`: "תודה! זו אכן שגיאה." / "הדיווח הועבר למנהל המערכת.") – in §1b.
- Needs a **functions deploy** as well as hosting (`firebase deploy --only functions` – `ask` only; build-core.js is not touched).
- Test: report a question in English mode with the fake AI → the verdict text in English; in Hebrew mode → Hebrew.

## 3. Checks
1. After each group of fixes, the code scan: every Hebrew string literal in `public/index.html`, `${…}` → a sample value, HTML
   tags removed, run through `sffT()` – what still comes out Hebrew must be only code, comments or names. (The method of
   `docs/english-ui-gaps.md` §1.)
2. In the emulators (with functions): `OUT=/tmp/qa node tools/tests/qa_screens.js` → no "Hebrew left in English" except names;
   `node tools/tests/e2e_intro.js`, `e2e_stats.js`, `e2e_focus.js`, `e2e_assign.js`, `e2e_teacher_app.js`.
3. `for t in tools/tests/local_*.js; do node $t; done` (`local_games`, `local_round2` already failed before – check the same way on main).
4. By hand, English mode: the builder (a build to the end with the fake AI), adding questions / a chapter from a photo, the sound check,
   a kid's map, each game's end, the WhatsApp links (open the wa.me text), the private tutor's screens, deleting an account (cancel
   at the last step), the competition card. Then Hebrew mode: nothing changed.
5. Commit and push; deploy hosting **and** functions (for §2) **only after the owner approves**.
