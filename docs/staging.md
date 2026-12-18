# סביבת בדיקות (Staging) → ייצור (Production)

**העיקרון:** כל שינוי עולה קודם לסביבת הבדיקות. לייצור עולה רק **בדיוק** מה שרץ בבדיקות, אחרי בדיקה מלאה – כגרסה ממוספרת (`sff-vN`, עם תגית ב-GitHub).

| | בדיקות (Staging) | ייצור (Production) |
|---|---|---|
| פרויקט Firebase | `study-for-fun-staging` (נפרד) | `study-for-fun-7b03c` |
| כתובת | `https://study-for-fun-staging.web.app` | `https://study.d-way.app` |
| קוד | אותו קוד, אותם כללי Firestore, אינדקסים ו-Functions | |
| נתונים | **נפרדים לגמרי** – משפחות וילדים לבדיקה בלבד | המשתמשים האמיתיים |
| סימון | פס כתום "סביבת בדיקות · STAGING", 🧪 בכותרת, לא מופיע בגוגל | – |
| גרסה | `sff-v175-rc11291430` (הגרסה הבאה + rc + זמן) | `sff-v175` |
| מיילים (באגים / התראות) | כבויים תמיד | לפי ההגדרה |
| AI | מפתח Anthropic **נפרד** (עם תקרת הוצאה נמוכה משלו) | המפתח של הייצור |

מה **לא** זהה, בכוונה: הנתונים (אסור להעתיק נתוני ילדים אמיתיים לבדיקות – פרטיות), האפליקציה בחנות (Android TWA / iPhone מצביעות על כתובת הייצור – בודקים את סביבת הבדיקות בדפדפן בטלפון או "הוספה למסך הבית"), ואתר החברה (d-way.app).

## הקמה – פעם אחת (בעלת הפרויקט)

1. [console.firebase.google.com](https://console.firebase.google.com) ← **Add project** ← שם: `study-for-fun-staging`.
   אם Firebase נותן מזהה אחר (למשל `study-for-fun-staging-ab12c`) – שלחי לי אותו, ואעדכן בכל המקומות (`.firebaserc`, `public/firebase-config.js`, `firebase.json`, `functions/.env.staging`).
2. **שדרוג ל-Blaze** (חובה ל-Functions, Cloud Tasks ו-Scheduler – כמו בייצור). מומלץ: Budget alert של כמה דולרים בחודש.
3. **Firestore Database** ← Create ← Production mode ← **אותו אזור כמו בייצור** (בפרויקט הייצור: Firestore ← הכיתוב Location למעלה).
4. **Authentication** ← Get started ← Sign-in method: להפעיל **Google** ו-**Anonymous** (כמו בייצור; Email link – רק כשיופעל גם בייצור).
5. **Project settings ← General ← Your apps ← Web app (</>)** ← לרשום אפליקציה ← להעתיק את `apiKey`, `messagingSenderId`, `appId` – ולשלוח לי (הם לא סודיים). אכניס אותם ל-`STAGING` ב-`public/firebase-config.js`.
6. **מפתח AI:** ב-console.anthropic.com ליצור מפתח חדש לבדיקות (מומלץ ב-Workspace נפרד עם Spend limit נמוך), ואז במחשב שלך:
   ```bash
   firebase functions:secrets:set ANTHROPIC_API_KEY --project staging
   ```
   (המפתח נכנס רק ל-Secret Manager של פרויקט הבדיקות – לא לקוד, לא לצ'אט.)
7. פריסה ראשונה: `tools/staging.sh` (בפעם הראשונה Firebase מפעיל לבד את ה-APIs – Cloud Functions, Cloud Tasks, Scheduler, Secret Manager; אם הוא שואל – לאשר).
8. להיכנס ל-`https://study-for-fun-staging.web.app` עם חשבון Google של מנהלת – ולבדוק שרואים את הפס הכתום.

## העבודה השוטפת

```
ענף פיתוח (claude/… או feature/…)
   │  commit + push
   ▼
tools/staging.sh  ──►  בדיקות: tools/test_all.sh + רשימת הבדיקה למטה, בטלפון אמיתי
   │  נמצאה בעיה? מתקנים בענף ← שוב tools/staging.sh
   ▼  הכול עבר
merge לענף main  (בלי שום שינוי נוסף)
   ▼
tools/deploy.sh --tested "מה השתנה"  ──►  ייצור, גרסה sff-vN + תגית ב-GitHub
```

- **`tools/staging.sh`** – מכל ענף. דורש שהכול committed ו-pushed. מעלה **הכול**: כללים + אינדקסים, Functions, האתר. כותב בסביבת הבדיקות ב-`/version.json` איזה commit ו-tree רצים שם.
  `--hosting-only` – רק קבצי האתר (מהיר, לניסויים), אבל שחרור לייצור דורש פריסה מלאה אחרונה.
- **`tools/test_all.sh`** – כל הבדיקות האוטומטיות (local + כל e2e באמולטור משלו). `tools/test_all.sh local` – רק המהירות.
- **`tools/deploy.sh --tested "…"`** – רק מ-`main`. **מסרב** אם:
  - הקוד ב-main שונה (ולו בתו אחד) ממה שרץ עכשיו בבדיקות,
  - הפריסה האחרונה לבדיקות הייתה hosting בלבד,
  - חסר `--tested`, יש שינויים שלא נשמרו, או ש-GitHub מקדים את העותק.

  אחרת: מעלה את מספר הגרסה, commit, ופורס לייצור **לפי הסדר** – כללים ← Functions ← האתר (השרת לפני הדף שצריך אותו) – ותגית `sff-vN` ב-GitHub.
- **Claude לא מריץ `tools/deploy.sh --tested` בלי אישור מפורש שלך** שהגרסה בבדיקות נבדקה. לסביבת הבדיקות מותר לו לפרוס כשביקשת.

## שני מסלולים: תיקונים לייצור + שינויים גדולים רק בבדיקות

| ענף | מה יש בו | לאן הוא מגיע |
|---|---|---|
| `main` | מה שרץ בייצור | ייצור |
| `fix/…` (או `claude/…`) | תיקון אחד, מתחיל מ-`main` | בדיקות ← `main` ← ייצור |
| `develop` | השינויים הגדולים (כל אחד יכול לשבת בענף `big/<שם>` שמתמזג ל-develop) | בדיקות בלבד, עד שמחליטים לשחרר |

**תיקון / באג בייצור:**
1. ענף חדש מ-`main` (לא מ-develop!) ← התיקון ← `tools/staging.sh` ← בדיקה.
2. מיזוג ל-`main` ← `tools/deploy.sh --tested "…"` ← בייצור.
3. מיזוג `main` לתוך `develop` (התיקון נכנס גם לעבודה הגדולה) ← `tools/staging.sh` מ-develop ← הבדיקות חוזרות לשינויים הגדולים.

**עבודה על שינוי גדול:** רק ב-develop (או `big/<שם>`) ← `tools/staging.sh` ← בודקים בבדיקות. שום דבר לא עובר ל-main.

**שחרור שינוי גדול (כשמחליטים):** `main` מתמזג ל-develop (שיהיה עדכני) ← `tools/staging.sh` ← בדיקה מלאה ← develop מתמזג ל-`main` ← `tools/deploy.sh --tested`.

**לשים לב:**
- בסביבת הבדיקות רצה בכל רגע גרסה אחת – או תיקון שמחכה לשחרור, או develop. בזמן בדיקת תיקון השינויים הגדולים "נעלמים" לכמה דקות ואז חוזרים (שלב 3).
- אם שינוי גדול משנה את מבנה הנתונים או את כללי Firestore, נתוני הבדיקה שנוצרו בו יכולים להתנהג מוזר בגרסת התיקון – להשתמש במשפחת בדיקה נפרדת לתיקונים. אם זה מפריע – מקימים פרויקט שלישי (`study-for-fun-dev`) לשינויים הגדולים, באותם צעדים בדיוק.
- כשפותחים שיחה עם Claude – לפתוח במשפט אחד: **"תיקון לייצור"** או **"עבודה על <השינוי הגדול>"**.

## רשימת בדיקה לפני שחרור (בסביבת הבדיקות, בטלפון)

- [ ] `tools/test_all.sh` – הכול ✓.
- [ ] כניסה עם Google, האישור של התנאים (פעם אחת).
- [ ] משפחה: ילד חדש ← בטלפון אחר "אני ילד/ה" (ברקוד) ← ההורה סורק מ"חיבור טלפון" ← משחק ← ההתקדמות מגיעה להורה.
- [ ] בניית תרגול עם AI מקובץ / תמונה – עד הסוף (גם: לסגור את הטלפון באמצע ולחזור).
- [ ] הקטלוג: הוספת תרגול מוכן, מפת הדרכים, מוכנות למבחן.
- [ ] "מעקב" ותרגול ממוקד.
- [ ] אנגלית (☰ ← שפה) – המסכים שהשתנו.
- [ ] גרסה חדשה: טלפון שהיה פתוח על הגרסה הקודמת מתעדכן לבד (≤ 10 דקות / חזרה לאפליקציה).
- [ ] כל מה שהשינוי הספציפי נגע בו.

## חזרה לאחור (Rollback)

המדריך המלא – סדר, `--force`, build-core.js, מה אי אפשר להחזיר (אייפון, נתונים): [`docs/rollback.md`](rollback.md).

- **האתר:** Firebase console (ייצור) ← Hosting ← Release history ← על הגרסה הקודמת ← **Rollback**. מיידי.
- **Functions / כללים:** לפרוס מחדש את התגית הקודמת:
  ```bash
  git checkout sff-v174
  ```
  ```bash
  firebase deploy --project prod --only firestore,functions --force
  ```
  ```bash
  git checkout main
  ```
- את התיקון עצמו – שוב דרך סביבת הבדיקות.

## הערות

- הבדיקות האוטומטיות רצות על אמולטורים מקומיים עם המזהה של הייצור (`--project study-for-fun-7b03c`) – הן לא נוגעות באף סביבה אמיתית.
- `public/firebase-config.js` בוחר את הפרויקט לפי כתובת האתר: כתובת הבדיקות ← פרויקט הבדיקות; כל כתובת אחרת (כולל localhost) ← ייצור.
  יוצא מן הכלל: האפליקציה הארוזה (`app/`, `tools/build_app.sh`) רצה ב-`https://localhost`, ולכן הבנייה כותבת `window.SFF_ENV_FORCE = 'staging'` לפני הקובץ – אפליקציית הבדיקות מדברת רק עם פרויקט הבדיקות (`local_app_bundle.js` בודק).
- `functions/.env` משותף; `functions/.env.staging` גובר עליו בבדיקות (`SITE_URL`, מיילים כבויים).
- ספירת הבניות / העלויות (`meta/ai_spend_*`, המכסות) – נפרדת לכל פרויקט. בבדיקות המנהלות לא מוגבלות, כמו בייצור (`ADMIN_EMAILS`).
