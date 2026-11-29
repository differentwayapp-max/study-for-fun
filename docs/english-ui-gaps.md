# English mode – what still shows in Hebrew (survey of 29.11.2026)

> For the owner (Hebrew summary): this file lists every area of the app that still shows Hebrew in English mode, found two
> ways, and ends with a ready prompt for fixing it (§4). The practice content itself is done (the branch
> `claude/sharp-volta-jie6e7`) and is not repeated here.

## 1. How it was checked
- **Screen walk** (`tools/tests/qa_screens.js`, in the Firebase emulators, English mode, 360 px): the main screens of the family app
  and the teachers' app – the home, ☰, tracking, family, catalog, a practice set (view / more / edit), the builder, admin
  screens, the kid's home / map / "what I know", every game. It reports any Hebrew left on screen.
- **Code scan**: every Hebrew text in `public/index.html` (string literals, with a sample value put into each `${…}` and HTML tags
  removed) run through the app's own `i18n.js` translate() – what still comes out Hebrew. This also covers screens the walk
  does not reach (building with AI, sound check, WhatsApp messages, the private tutor's screens, deleting the account…).
  Code that is not text (letter lists, regexes, comments) was removed by hand.
- **Other files**: the policy / guide / terms / consent pages (have English – fine), the manifests, `kid-rest.js`, `sw.js`,
  the server (`functions/`).

## 2. Findings

### 2a. A bug in the translation layer (found by the screen walk – affects many screens)
`i18n.js` translates "A · B" part by part, but **gives up on the whole line if any part stays Hebrew**. A kid's Hebrew name is
such a part, so in English mode:
- the practice set's header shows "מתמטיקה · בן" (the subject not translated),
- the builder shows "בן · ז'" / "בן · כיתה ז'" (the grade not translated).
Fix: in `translate()` (the `' · '` branch), join the translated parts even when a part is a name (keep the Hebrew part as it is).

### 2b. Areas with no English (code scan; each line = a text that stays Hebrew; ~115 texts)
| Area (function in index.html) | Examples | Who sees it |
|---|---|---|
| **Building a set with AI** – progress, errors, quota (`quotaHtml`, `showQuotaErr`, `buildErrMsg`, `build`, `wizSummary`, `STEPS`, `defGoal`, `defGoalCh`, `renderThumbs`) | "🎁 נשארו לכם 3 מתוך 3 תרגולים חינם החודש", "יותר מדי בקשות ברצף. חכו דקה ונסו שוב.", "צריך להזין לפחות נושא אחד.", "📷 סריקה", "כל 7 הפרקים + חזרה", "הסר" | parents, teachers |
| **Editing a set with AI** – adding chapters / questions / pictures from worksheets (`sheetToNewChapter`, `moreQs`, `addChapter`, `fixPictures`, `editImgs`, `delChapter`, `renderReview`) | "✨ כותבים 6 שאלות חדשות…", "נוסף הפרק "…" עם 6 שאלות", "לא הצלחנו להוסיף שאלות. נסו שוב מאוחר יותר.", "📷 3 דפים · לאן להוסיף?" | parents |
| **Sound check** (`openSoundCheck`) – 7 lines | "הדפדפן לא מפעיל צלילים. באייפון: הגדרות ← צלילים…", "קולות באנגלית: 3" | parents |
| **The kid's road map** (`renderRoad`, `chRange`, `dayLabel`) | "המבחן מחר ·", "עוד 3 ימים ·", "הפרק הבא: 4", "פרק 3 ופרק 4", "פרקים 3 עד 5" | kids |
| **Games** (`MODES`, `choicePick`, `riddleCheck`, `endGame`, `rdPaint`) | game descriptions "בוחרים את התשובה הנכונה מתוך 4…", "3 ברצף!", "פתרת! (עם 2 רמזים)", "3 משחקים היום", "עצירה" | kids |
| **Messages sent by WhatsApp / share** (`openKidLink`, `newKidLink`, `fillReminders`, `makeInvite`, `openPracticeShare`, `thUpdText`) | "דנה, זה הקישור שלך לתרגול 🎮…", "הזמנה להצטרף ל-Study for fun…", "שלום 👋 עדכון קצר על…" | the receiver (kid / adult / parent) |
| **The private tutor's screens** (`thPrivate`, `thMist`, `schedEditor`, `tAttach`, `tStudent`, `dueTxt`, `asgRender`, `asgSave`, `tMistakes`, `trName`) | "כדאי לעבוד היום על …", "· שיעור 3", "מאז השיעור הקודם", "שעה", "עד יום 3", "חזרה על העובדות המרכזיות", "כללי" | teachers |
| **Focused practice – "new" notices** (`maybeFocusNew`, `focusLater`, `openFocusIn`, `focusUnit`) | "חדש: תרגול ממוקד", "N מילים לחזק", "מילה" | parents |
| **Competition / leaderboard** (`leaderboard`, `renderCompCards`) | sample names "יואב (דוגמה)", the points rules paragraph | parents, kids |
| **Account and family** (`openDelAcc`, `deleteAccount`, `openMenu`, `famLabel`, `renderKidEdit`, `askSure`) | "יימחקו לצמיתות: הילדים, התרגולים…", "👨‍👩‍👧 מחובר/ת למשפחה של", "גרסה", "אישור", "🗑 מחיקת …" | parents |
| **Kids' home cards** (`renderKids`, `renderKidSets`) | "עוד 3 ימים", "מוסיפים תרגול מהקטלוג 📚", "עוד אין תרגול ל…" | parents, kids |
| **Reports and bugs** (`sendReport`, `sendBug`, `renderMistakes`) | "הדיווח הועבר למנהל המערכת.", "תקלה" / "רעיון", "עוד אין" | parents |
| **Groups' school year** (`yearDelTxt`, `classWord`) | "בהתאם למדיניות הפרטיות שלנו, כל נתוני התלמידים בקבוצה זו יימחקו ב-1.9…" | teachers |
| **Catalog suggestions – admin only** (`previewSuggestion`, `approveSuggestion`) | "👁 תצוגה לבדיקה בלבד", "✓ נוסף לקטלוג" | app admins |
| **Others** | "עוברים משפחה…", "חדש" (a badge), "Study for fun · מורים" (the teachers' app title), the parent's intro example "· מבחן ב-…", "ההורה: … · חתם/ה" (consent sample), the demo set's explanations ("3 ספרים = רבים ← are") | all |

### 2c. Outside index.html
- **The installed apps' names**: `public/teach.webmanifest` – name "Study for fun – מורים", short name "SFF מורים", and both
  manifests' descriptions are Hebrew. A manifest has one language; decide: English, or both ("Study for fun – Teachers").
- **AI output is always Hebrew** (except English sets): a set built with AI, questions added to a chapter, the verdict on a
  reported question (`report` step "feedback: Hebrew"), the worksheet scan summary – in `functions/prompts.js` the language
  is fixed. An English-mode parent gets Hebrew. (This is a product decision: the questions follow the school's language; the
  messages to the parent – the report feedback – could follow the parent's language.)
- **Fine as they are**: guide / terms / privacy / consent pages (have English), the store listing (`store/play/en/`), emails to
  the app's admins (internal), kids' and teachers' names (user data), the catalog's Hebrew subject icon "אב".

## 3. Not checked by machine (look by hand in English mode)
Dialogs that need a real state: the join / consent pages (`/?join=`, `/?req=`), the build progress card while a build runs,
quota errors from the server, the email sign-in screen, the kid phone's "link not valid" screens, the intro series
(`e2e_intro.js` covers he/en).

## 4. Prompt for the fix (give to a session that may change the app)

You are working on the Study for fun repo (read `CLAUDE.md` first). In English mode some of the app still shows Hebrew – the list
is `docs/english-ui-gaps.md` §2. Make every item show proper English, without changing Hebrew mode.
1. **Fix 2a first** (`public/i18n.js`, `translate()`, the `' · '` branch): translate each part; keep a part that stays Hebrew (a
   name) as it is, and join – instead of giving up the whole line. Then the header "Math · בן" and "בן · Grade 7" read right.
2. **The texts of 2b**: for each function listed, either add the string to `i18n.js` (`T` for a fixed text, `P` for a pattern with
   numbers / names – e.g. `/^עוד (\d+) ימים$/ → "${n} days left"`, `/^פרק (\d+) ופרק (\d+)$/ → "chapters ${a} and ${b}"`), or – where
   a sentence is built from pieces – build it with `EN()` in index.html (as `readyCard` already does). Professional, natural
   American English, the app's existing terms (see the existing `T` entries: "practice set", "focused practice", "station"…).
3. **Messages sent to others** (WhatsApp, share, the tutor's update): in English mode write them in English (`EN()`), since the
   sender chose English. Kids' links: the kid's own phone may be in Hebrew – keep the link, translate the words.
4. **The teachers' manifest** (2c): the owner decides the name; then update `teach.webmanifest` and the app title
   ("Study for fun · מורים" in index.html).
5. **AI output** (2c): out of scope unless the owner decides; if yes – the `report` step's `feedback` in the parent's language
   (`functions/prompts.js`, pass the UI language in the call), needs a functions deploy.
6. Checks: `OUT=/tmp/qa node tools/tests/qa_screens.js` in the emulators (with functions) → no "Hebrew left in English" except
   names and user text; re-run the code scan (the method of §1) → only code / names left; `node tools/tests/e2e_intro.js`
   (he/en); the local tests; look by hand at §3. Hebrew mode must not change.
7. Commit, push, and deploy **only after the owner approves** (hosting; functions only if step 5 is done).
