# סקירת קוד מלאה – 18.12.2026

סקירה בלבד: לא שונתה שורת קוד. ענף: `claude/amazing-feynman-rsmz6n` (מבוסס על develop, `f91ea4a`).
היקף: `public/index.html` (1.23MB), `functions/index.js` (2343 שורות), `build-core.js`, `firestore.rules`, `i18n.js`, `kid-rest.js`, `sw.js`, `prompts.js`, `push.js`, הכלים, הבדיקות, ה-CI והתיעוד.
הממצאים המסומנים ✔ נבדקו ידנית מול הקוד; השאר אומתו בסריקה ממוכנת (acorn / grep) – ומה שמסומן "לאמת" לא שוחזר בהרצה.

## מה נמצא תקין
- כל 10 בלוקי הסקריפט ב-index.html, build-core, i18n, kid-rest, prompts – עוברים parse כ-ES2020; אין top-level await; אין lookbehind.
- אין פונקציה או משתנה שמוגדרים פעמיים באותו scope (868 הגדרות); אין התנגשות בין הגלובלים של index.html לבין build-core או 59 הגשרים `W.*`; אין גלובלים מרומזים.
- 247 שמות פונקציות ב-`onclick=` קיימים כולם; 301 מזהי id סטטיים – בלי כפילות.
- אין שאריות של מצב העריכה הישן (toggleEdit, moreQs וכו').
- `functions/build-core.js` לא נמצא בגיט (gitignore) – אין עותק מיושן.
- כל פונקציות ה-rules בשימוש; כל אוסף בשימוש מכוסה; האינדקסים תואמים לכל שאילתות ה-collection-group.
- שמות השלבים ב-prompts.js תואמים לכל קריאות `ask`.
- deploy.sh / build_app.sh עם `set -euo pipefail`; קבצי הבדיקה שמוזכרים ב-CLAUDE.md קיימים.

---

## 🔴 עדיפות גבוהה

### אבטחה – firestore.rules
| # | ממצא | מיקום | המלצה |
|---|---|---|---|
| S1 ✔ | **בעלים יכול למחוק מסמך משפחה / קבוצה ישירות מה-SDK.** תתי-האוספים (progress, devices, consents, notes, sets) נשארים יתומים; `cleanSchoolYear` מוצא קבוצות רק לפי `kind=='class'` במסמך – אז נתוני תלמידים לא נמחקים ב-1.9 (סותר את מדיניות הפרטיות); מחיקת `families/{uid}` גם עוקפת את `MAX_FAMILIES`. האפליקציה עצמה אף פעם לא מוחקת מסמך משפחה. | `firestore.rules:161` | `allow delete: if false;` – מחיקה רק דרך deleteFamily / deleteClass. |
| S2 | **מורה יכול/ה לדחות את מחיקת סוף השנה לנצח**: חוק העדכון מגן רק על `kind`, `ownerUid`, `title`. מורה (isAdmin בקבוצה) יכול לכתוב `yearEnds: 2099`, ו-`groupYear()` סומך על השדה. אפשר גם לשכתב `createdAt`, `yearWiped`, `inviteToken`. | `firestore.rules:162-165`, `functions/index.js:205` | בקבוצה: `affectedKeys().hasOnly([...])` עם השדות שהאפליקציה באמת עורכת, או `false`. במשפחה – להגן גם על `emptied`, `createdAt`. |
| S3 ✔ | **`users/{uid}` פתוח למשתמש למעט `terms`**: אפשר לרוקן `ownFams` (שהשרת סופר ב-createFamily → עקיפת מגבלת 5 משפחות), למחוק את המסמך כולו (כולל terms), לזייף `roles/classes/worlds/teach`. | `firestore.rules:150-152` | להגן על `ownFams, classes, roles, worlds, teach`; `delete: false`. |

### שרת – בניות ועדכונים
| # | ממצא | מיקום | המלצה |
|---|---|---|---|
| B1 ✔ | **מסירה (yield) שנכשלת תוקעת את הבנייה**: קודם `run: run+1` ורק אחר כך `runQueue`. אם התור נכשל – הניסיון החוזר של Cloud Tasks רואה `b.run !== run` ויוצא בשקט. הבנייה "רצה" בלי משימה עד `cleanBuilds` → `build_closed` שלא ניתן להמשיך (בנייה בתשלום אובדת). | `functions/index.js:2114`, `:2037` | לתזמן קודם ואז להעלות `run` בטרנזקציה, או שם משימה קבוע `buildId-run` והחזרת `run` אם התור נכשל. |
| B2 ✔ | **אין נעילה מול משימה כפולה**: Cloud Tasks עלול לשלוח פעמיים; הבדיקה `status/run` היא קריאה רגילה. שני עותקים משחזרים את הלוג, קוראים ל-AI פעמיים (עלות כפולה) וכותבים לאותו `log/NNNN`. | `functions/index.js:2034-2037` | lease בטרנזקציה: `lease: {run, until}`. |
| B3 ✔ | **`writeUpdate` משנה אובייקט חיצוני בתוך טרנזקציה**: `res.added.push` / `moreDone.push` / `left.more.push` – Firestore מריץ טרנזקציה שוב בהתנגשות (והטלפון של ההורה כותב לאותו מסמך), ואז הכרטיס "נוספו N פרקים" ו-`setPend` מקבלים כפילויות. אותה תבנית ב-`bankAdd` (`added += n`) וב-`pairApprove`. | `functions/index.js:1810-1880`, `:1981` | לבנות את `res` בתוך ה-callback ולהחזיר אותו מהטרנזקציה. |
| B4 | **שגיאות צפויות ממלאות את יומן השרת**: עטיפת `onCall` רושמת כל שגיאה (`link_bad`, `quota`, `bad_input`…) ל-`serverLog`, שמוגבל ל-500 ביום. `joinInfo` עם מזהה שגוי חוזר לפני `groupLimit`; הכניסה האנונימית פתוחה ו-App Check כבוי → סקריפט אחד ממלא את היומן ותקלות אמיתיות (עצירת בנייה, גיבוי, התראת 80% עלות) נעלמות. | `functions/index.js:25-45`, `:436` | לרשום רק שגיאות לא צפויות; מונה יומי לצפויות; `groupLimit` לפני בדיקת התבנית. |

### טלפון הילד
| # | ממצא | מיקום | המלצה |
|---|---|---|---|
| K1 ✔ | **תקלת שרת רגעית מנתקת טלפון ילד (מסלול REST) ומוחקת את מה ששמר**: כל תשובה לא-OK מרענון הטוקן (גם 503 / 429) → `signUp` חדש → `devices/<uid חדש>` 404 → `sffKidUnpaired()` → `sffDropData()` + "הטלפון הזה נותק". פוגע בדיוק בטלפונים שאין להם מסלול אחר (Lockdown). | `public/kid-rest.js:44-52` | ליצור חשבון חדש רק ב-400 עם `TOKEN_EXPIRED` / `USER_NOT_FOUND` / `INVALID_REFRESH_TOKEN`; כל השאר – לזרוק ולנסות אחר כך. לאמת בבדיקה עם securetoken מדומה שמחזיר 503. |

### תהליך ופריסה
| # | ממצא | מיקום | המלצה |
|---|---|---|---|
| D1 ✔ | **ברירת המחדל של `.firebaserc` היא הייצור**, וה-README (סעיף "עדכון") מורה להריץ `firebase deploy --only …` בלי `--project` → פריסה ישירה לייצור, בניגוד לכלל ב-CLAUDE.md. | `.firebaserc`, `README.md:59-66` | `default: staging` (או בלי default) ולתקן את ה-README. |
| D2 ✔ | **staging מפרס functions עם `--force` והייצור בלי**: שחרור שמסיר פונקציה יעבור ב-staging וייכשל באמצע בייצור – אחרי שה-rules כבר עלו. | `tools/staging.sh:42` מול `tools/deploy.sh:47` | אותם דגלים בשני הצדדים. |
| D3 | **שום בדיקה לא רצה ב-CI**, וגם `staging.sh` / `deploy.sh` לא מריצים בדיקות; `--tested` הוא רק דגל. | `.github/workflows/` | job ב-GitHub Actions ל-`test_all.sh local` על כל push, ו-job לילי / ידני ל-e2e עם האמולטורים. |

---

## 🟠 עדיפות בינונית

### שרת
- **M-S1. חשבון העלות נשבר בחצות / בסוף חודש**: `reserve` ו-`settle` מחשבים את מפתח היום והחודש כל אחד לחוד; קריאה שמתחילה לפני חצות ונגמרת אחריה עושה `update()` על מסמך שעוד לא קיים → נכשל, העלות לא נרשמת, וההזמנה תקועה 15 דקות (`functions/index.js:185-222`). **המלצה:** `reserve` מחזיר את ה-refs ו-`settle` משתמש בהם.
- **M-S2. מסמך חם**: `meta/ai_day_*` נכתב עד 3 פעמים לכל קריאה (reserve, settle, טרנזקציה ב-`spendAlert`). עם 20 בניות במקביל זה מתקרב לכתיבה אחת לשנייה למסמך. **המלצה:** `spendAlert` קורא בלי טרנזקציה, ופותח אחת רק מעל 80%; לשקול מונים מפוצלים.
- **M-S3. שני עדכונים של אותו תרגול**: בדיקת "עדכון אחד בכל פעם" היא שאילתה מחוץ לטרנזקציה (`:1658`). לחיצה כפולה → המכסה נספרת פעמיים, ושתי בניות משלבות שאלות כפולות. **המלצה:** נעילה בתוך הטרנזקציה של המכסה, למשל `usage.running.{setId}`.
- **M-S4. בנייה ארוכה נסגרת סופית אחרי 3 שעות** (`claimCall`, `buildHours`). לאמת עם זמני שלבים אמיתיים. **המלצה:** למדוד מהפעילות האחרונה, או חלון לפי גודל הבנייה (כמו `updBudget`).
- **M-S5. מגבלת IP ניתנת לזיוף**: האיבר הראשון של `x-forwarded-for`, שהלקוח שולט בו (`:675`) ✔. **המלצה:** `rawRequest.ip` או ה-hop האחרון ש-Google הוסיף.
- **M-S6. הניקוי הלילי – timeout אחד של 540 שניות לכל 10 המנקים ברצף**. כשהנתונים יגדלו, האחרונים יפסיקו לרוץ בשקט, ואיתם הבטחות שמירת הנתונים במדיניות הפרטיות. `cleanBuildLeftovers` גם רץ כבר כל 6 שעות. **המלצה:** פונקציה מתוזמנת לכל מנקה, או תקציב זמן + סמן.
- **M-S7. `endBuild` / `resumeBuild` בודקים רק חברות במשפחה** ✔ (`:1457`, `:1512`): מורה פרטי או עוזר יכולים לבטל או להמשיך בניות של ילדים שלא שלהם. **המלצה:** `fullAdult`, או בדיקת המורה כמו ב-submitBuild.
- **M-S8. ביטול יכול להפסיד לכתיבה הסופית**: התרגול נכתב אחרי בדיקת סטטוס רגילה (`:2107`). **המלצה:** כתיבת התרגול ו-`done` בטרנזקציה אחת.

### Rules
- **M-R1. מורה פרטי שומר שם תרגול בלי `snameOk`** – הבדיקה רק בענף המבוגר המלא (`firestore.rules:209-211`).
- **M-R2. הזמנות ותפקידים לא מאומתים**: `invites create` לא בודק שדות (תפקיד כלשהו, `exp` בלי סוף); `members update` פתוח למנהל; `isFull` = "לא tutor", אז כל מחרוזת תפקיד מומצאת מקבלת גישה מלאה. **המלצה:** רשימה סגורה `['admin','helper','tutor']`, `exp` מוגבל, `keys().hasOnly`.

### אפליקציה
- **M-A1. Service Worker – הכלל של `/share/` לעולם לא רץ** ✔: הכלל של `.js|json` תופס קודם, ולכן `catalog.json?t=<now>` ו-`version.json?t=` (כל 10 דקות ובכל חזרה לאפליקציה) נשמרים ב-Cache Storage, רשומה לכל URL ייחודי – ונמחקים רק כש-VERSION עולה. **המלצה:** להעביר את בדיקת `/share/` לפני שורה 46, ולא לשמור בקשות עם `?t=`.
- **M-A2. Offline אחרי התקנה / עדכון**: ה-SHELL נשמר בלי query, אבל הדף טוען `?v=sff-vN` – `caches.match` לא מוצא. בנוסף, `cache:'no-store'` מוריד 1.2MB + 217KB בכל פתיחה, ו-`addAll` מוריד את `/` ואת `/index.html` בנפרד. **המלצה:** `ignoreSearch: true` לקבצי קוד, `no-cache` (שמאפשר 304).
- **M-A3. אחסון מלא לא מזוהה**: אין אף בדיקה ל-`QuotaExceeded`; `sff_sets` מחזיק תרגולים מלאים (עד 441KB לאחד). כשה-localStorage מתמלא, השמירה נעצרת בשקט. **המלצה:** לתפוס את השגיאה, לרשום ל-errlog ולקצץ.
- **M-A4. 233 בלוקי `catch{}` ריקים** (מתוך 380 `try`) + 29 `.catch(()=>{})`. **המלצה:** עוזר `quiet(e, where)` שדוגם ל-errlog ב-staging.
- **M-A5. `kid-rest.js:129` – קריאת אוסף נעצרת ב-300 מסמכים** (מתעלם מ-`nextPageToken`).
- **M-A6. `toast()` מקבל HTML גולמי** (`index.html:3773`); ב-9407 `${k.name}` נכנס בלי esc – בטוח רק כי השרת מסנן `<>`. **המלצה:** `toast(text)` עם textContent, ו-`toastHtml` נפרד.
- **M-A7. CSS**: `.btn.danger` מוגדר 3 פעמים (849, 1039, 1344); השילוב נותן טקסט ‎#B4232A על רקע ‎#FF5C5C (ניגודיות ~2.2:1) בכפתור "מחיקת קבוצה". 62 סלקטורים מוגדרים מחדש באותו @media, 28 מאפיינים סותרים, 44 `!important`.
- **M-A8. i18n – 46 מפתחות כפולים, 15 עם ערך שונה** ✔: למשל `להורה` = 'Parent' (שורה 25, התווית הקצרה מ-16.12) נדרס ע"י 'For parents' (שורה 305) – אז בתפריט צר באנגלית מופיע הטקסט הארוך. עוד: `הכול`, `השמעה`, `שולט/ת`, `מחיקה לצמיתות`, `בקרוב`. **המלצה:** להסיר כפולים ולהוסיף בדיקת מפתחות כפולים לבדיקות המקומיות.

### כלים ובדיקות
- **M-T1. `build_set.py` יוצר עותק חדש של קובץ התרגול בכל בנייה** (קוד אקראי גם כשהתוכן לא השתנה): ‏692 קבצים ב-`public/share`, ‏185MB בעץ העבודה (math8 – ‏30 עותקים זהים של 432KB), וכל פריסת hosting מעלה את כולם. **המלצה:** קוד חדש רק כשהתוכן השתנה; כינויים ישנים דרך rewrite או מפה קטנה.
- **M-T2. שלוש "בדיקות" שלא בודקות כלום** (`local_memory.js`, `local_writing.js`, `local_whole_chapter.js`) – תמיד עוברות. להוסיף assertions או לשנות שם ל-`look_*`.
- **M-T3. ‏864 `waitForTimeout`** (~19 דקות המתנה קבועה) – איטי ולא יציב. להחליף ב-`waitForFunction` / `waitForSelector`.
- **M-T4. שכפול תשתית בבדיקות**: 85 קבצים מגדירים `ok`, ‏67 משכפלים את init של `SFF_REST_EMU`, ‏126 את `chromium.launch`. **המלצה:** `tools/tests/_lib.js`.
- **M-T5. אין `package.json` בשורש** – Playwright ו-firebase-tools לא מוצהרים, ולכן CI או checkout חדש לא יודעים מה להתקין.
- **M-T6. `functions/package.json` – בלי lint ובלי scripts** לקובץ של 2.3K שורות בלי טיפוסים; `firebase-admin` 12.7 (גרסה ראשית אחת מאחור). **המלצה:** ESLint (כולל כלל להבטחות שלא מטופלות) ושדרוג ל-13.

---

## 🟡 עדיפות נמוכה / ניקיון

**שרת**
- `rejectJoin` לא בטרנזקציה (מרוץ מול `approveJoin`); הספירה `MAX_PENDING` ב-requestJoin מחוץ לטרנזקציה.
- `grantCredits` כותב ל-`families/{famId}/billing`, אבל `openBuild` קורא מ-`quotaFam` – לתקן לפני שהתשלומים עולים.
- `deleteAccount` לא מסיר את המשפחות הנוספות מ-`users/{m}.fams` של שאר החברים (`deleteFamily` כן מסיר).
- `ask` מקבל `buildId` מהלקוח – הורה יכול לבזבז את תקציב הקריאות של בנייה (חסום עדיין על-ידי תקרת הבנייה).
- `testClean` / `testPush` מיוצאים גם בייצור (מסרבים לרוץ, אבל הם endpoints ציבוריים) – לייצא רק עם `FUNCTIONS_EMULATOR`.
- `push.js clean()` נעצר ב-500 מסמכים; `flush()` מוחק הודעה לפני שליחה, אז קריסה באמצע מאבדת אותה.
- ה-CSP בייצור מתיר `http://127.0.0.1:*`.
- נפילה שקטה ל-`./build-core.js` כש-`../public/build-core.js` נכשל (`:1294`) – לרשום ביומן איזה קובץ נטען.
- **מבנה:** 41 exports בקובץ אחד. הצעה לפיצול: `quota.js`, `build.js`, `update.js`, `bank.js`, `pairing.js`, `groups.js`, `admin.js`, `backup.js`, `cleaners.js`.
- **שכפולים:** 3 מגבילי קצב כמעט זהים (`pairLimit`, `groupLimit`, inline ב-requestJoin); ה-regex של מזהה משפחה כתוב 10 פעמים למרות `famOk`; ‏19 `require` בתוך פונקציות; `checkFamily` רץ פעמיים לכל שלב AI.
- **קוד מת או מטעה:** בדיקות `MONTHLY_CAP_USD = Infinity`, `PRICE_ILS`, מסלול `startBuild` הישן, הערות לא במקומן (`:86`, `:1304`).
- הודעות שגיאה מעורבות – חלקן משפטים באנגלית וחלקן קודי reason; לאחד ל-`{reason}`.

**build-core / prompts / rules**
- `genChapter` משתמש ב-`canImages` – גלובל שקיים רק ב-index.html (`build-core.js:32`). הענף מת היום, אבל בשרת היה זורק ReferenceError.
- `seed` נשלח ל-gen ולא נקרא; יחידת "עוד שאלות" לפרק 0 מבקשת `set_name` שנזרק (טוקנים מבוזבזים).
- `errlog create` מגביל רק `msg/by/where` – `at/code/subject/ver` בלי גבול. `bugReports` – uid אנונימי חדש עוקף את המגבלה.
- מורה פרטי יכול לכתוב את מסמך ה-progress כולו, כולל history ו-mem (`rules:218`) – לאמת שזה מכוון.
- `inviteToken` נכתב ולא נקרא באף מקום – שארית הקישור הישן, ומבוגרים מלאים יכולים לקרוא אותו; הערה מיושנת ב-`rules:278`.
- `const clean` מקומי ב-`index.html:2625` מסתיר את `clean()` של build-core.

**i18n**
- 10 תבניות regex מוגדרות פעמיים (הראשונה תמיד מנצחת) – למשל `^(\d+) תרגולים$`: המשמעות "rounds" אובדת.
- `keepNames` קורא `sffNames()` (שבונה Set מחדש) לכל צומת טקסט; `cache` ו-`__i18nMissing` גדלים בלי גבול; הדגל `busy` לא עושה כלום (MutationObserver אסינכרוני).
- מחרוזות הפתיחה בשורה 305 עדיין מדברות על "קישור אישי לטלפון" – מיושן מאז החיבור בברקוד (לבדוק אם הן עדיין מוצגות).

**אפליקציה**
- 11 פונקציות שאף אחד לא קורא להן: `defCount`, `defGoal`, `setRow`, `dayLabel`, `openModesScreen`, `nextRoundQs`, `makeWordDrill`, `stFocus`, `buildReinforceIdx`, `trophyCountFiltered`; `editKid` נקרא רק מבדיקות.
- `let history` מסתיר את `window.history` (14 שימושים ב-`window.history`) – לשנות שם ל-`gameHistory`.
- `sigPad` מוסיף מאזין `pointerup` ל-window בכל קריאה ולא מסיר אותו.
- הרבה לולאות "poll עד תנאי" ב-setInterval (8486–9827) – Promise או אירוע יהיו ברורים יותר.
- `SFF_VAPID` ריק בשתי הסביבות – Web Push באתר בפועל כבוי.
- תמונות base64 בתוך index.html (~127KB – splash, לוגו) שלא נשמרות בנפרד במטמון – להעביר ל-`/icons`.
- **גודל:** קובץ אחד של 1.23MB (סקריפט 748KB, CSS ‏173KB); הפונקציות הארוכות ביותר: ה-IIFE של המודול (697 שורות), `renderRoad`, `showLogin`, `cloudInit`, `renderKids`. **המלצה הדרגתית:** קודם CSS לקובץ, אחר כך המודול של Firebase, אחר כך אזור המורים. ככה כל אחד נשמר במטמון לחוד, וקל יותר לסקור שינויים.

**כלים, ריפו ותיעוד**
- **CLAUDE.md** (127KB, נטען בכל סשן): הפסקה "העולם שלי" מופיעה פעמיים (שורה 45 היא גרסה ישנה של 43); הוראות חד-פעמיות ("ביום המעבר", "rules לפני hosting") ממשיכות להופיע; כתוב ש-`qaSet`/`codeChecks` נמצאים ב-index.html, והם ב-build-core. **המלצה:** לקצר למבנה, כללים, בדיקות ופריסה, ולהעביר את הפירוט של כל פיצ'ר ל-`docs/`.
- **README.md מיושן:** מתאר את קישור הילד הישן, העלאת `VERSION` ידנית, `MODELS` שלא קיים, ו"ניתוק טלפון" כפיצ'ר שעוד לא נבנה.
- `deploy.sh:36-39` כותב שורת Co-Authored-By ו-URL של סשן ישן קבועים בכל commit של שחרור.
- `serve.py` מאזין לכל הממשקים – עדיף `127.0.0.1`.
- `build_app.sh` מוריד את Firebase SDK בלי בדיקת SHA-256.
- `test_all.sh` מזהה בדיקות functions לפי grep רחב (`5001|functions`), ומחכה לשרת עם `sleep 1` בלי לבדוק שהפורט פנוי.
- קבצים ישנים: `tools/tests/store_shots*.js`, `tools/store_frames.js`, ‏19 PNG ב-`store/raw/`, `local-version/study_for_fun.html`.
- בניית iOS קיימת פעמיים (`ios.yml` + `codemagic.yaml` עם `xcode: latest` לא מקובע).
- `staging.sh` לא תומך ב-`SFF_RULES_LAST`, אז אי אפשר לתרגל ב-staging שחרור שדורש את הסדר הזה.
- `functions/.env` מחזיק את מיילי המנהלים בגיט – סביר כל עוד הריפו פרטי; עדיף Secret Manager. מפתח ה-debug ב-repo (מכוון) – לתעד ב-staging.md שכל אחד יכול לבנות APK שמקבל deep links של staging.

---

## סדר עבודה מומלץ
1. **מיד (מסלול תיקון מ-main):** S1, S2, S3 (rules); K1 (kid-rest); D1, D2 (פריסה). שינויים קטנים עם השפעה גדולה.
2. **השבוע:** B1–B4 (אמינות הבניות והיומן); M-S3, M-S5, M-S7; M-A1 (Service Worker); M-A8 (i18n כפולים) + בדיקה אוטומטית.
3. **תשתית:** CI שמריץ `test_all.sh local`; `package.json` בשורש; ESLint ל-functions; `_lib.js` לבדיקות והחלפת ההמתנות הקבועות.
4. **ארגון מחדש הדרגתי:** פיצול `functions/index.js` למודולים; הוצאת CSS / מודול / אזור מורים מ-index.html; ניקוי קוד מת; קיצור CLAUDE.md ועדכון ה-README; תיקון `build_set.py` כדי ש-`public/share` לא ימשיך לגדול.
