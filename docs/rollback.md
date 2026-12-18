# חזרה לגרסה קודמת (Rollback)

מתי: גרסה שעלתה לייצור שוברת משהו, והתיקון לא יגיע מהר דרך סביבת הבדיקות.
הכלל: **חוזרים לתגית הקודמת (`sff-vN`) ולא מתקנים ישירות בייצור.** התיקון עצמו עובר את המסלול הרגיל (ענף מ-main ← staging ← בדיקה ← `tools/deploy.sh --tested`).

כל פעולה כאן נוגעת בייצור. רק הבעלים מחליט/ה שעושים אותה.

## 0. לפני שמתחילים (דקה)

1. מה הגרסה החיה ומה הקודמת:
   ```bash
   curl -s https://study-for-fun-7b03c.web.app/version.json
   ```
   ```bash
   git tag --sort=-creatordate | head -3
   ```
2. מה נשבר: האתר (מסך, משחק), השרת (בנייה, חיבור טלפון, התראות) או הכללים (הרשאה נדחית – `permission-denied` ביומן או בדיווחים).
3. האם הגרסה החדשה עלתה עם `SFF_RULES_LAST=1` (מעבר כללים שחותך אפליקציה ישנה)? אם כן – **לא** להחזיר את הכללים לפני שמבינים מה יקרה לטלפונים שכבר עברו.

## 1. האתר בלבד – הכי מהיר (פחות מדקה)

Firebase console (ייצור `study-for-fun-7b03c`) ← Hosting ← אתר `study-for-fun-7b03c` ← Release history ← הגרסה הקודמת ← ⋮ ← **Rollback**.

- מיידי לכל מי שפותח מעכשיו. טלפון פתוח: ה-service worker הישן שונה בתוכן ← מתעדכן ומרענן לבד (בפתיחה, בחזרה לאפליקציה, או עד 30 דק'), אף פעם לא באמצע משחק.
- אפליקציית Google Play (TWA) ואפליקציית האייפון טוענות את האתר (`server.url`) ← חוזרות יחד איתו.
- **אתר החברה (`d-way-app`) הוא אתר נפרד** – לא לגעת בו כאן.

## 2. השרת (Functions) – 3–8 דקות

```bash
git fetch --tags && git checkout sff-v<הקודמת>
```
```bash
(cd functions && npm ci)
```
```bash
firebase deploy --project prod --only functions --force
```
```bash
git checkout main
```

- `--force`: אם בגרסה החדשה נוספה פונקציה שלא קיימת בקודמת, ה-CLI ימחק אותה (בלי `--force` הוא עוצר ושואל). פונקציה מתוזמנת שנמחקת – גם התזמון שלה נמחק; היא תחזור בפריסה הבאה.
- `build-core.js` נכנס לשרת מתוך `public/build-core.js` של אותה תגית (ה-predeploy מעתיק) – כלומר השרת והאתר חייבים לחזור **יחד** אם השינוי היה ב-build-core.js (סעיף 4).
- בנייה שרצה בזמן ההחלפה: ה-task הבא שלה ירוץ על הקוד הישן וימשיך מהיומן (`builds/{id}/log`) – לא נשאל שוב שלב שכבר נענה. בנייה שנעצרה – "▶ להמשיך".
- הסודות (Secret Manager) ו-`functions/.env` לא משתנים, אלא אם התגית הישנה דורשת סוד שנמחק.

## 3. הכללים והאינדקסים – דקה

```bash
git checkout sff-v<הקודמת>
```
```bash
firebase deploy --project prod --only firestore
```
```bash
git checkout main
```

- הכללים נכנסים לתוקף תוך דקה בערך.
- אינדקס שנוסף בגרסה החדשה **לא** נמחק (בלי `--force`) – זה בסדר, הוא רק לא בשימוש.
- זהירות: כללים ישנים עלולים לדחות שדות שהאפליקציה החדשה כבר כותבת (למשל `mem` ב-progress) – לכן אם גם האתר חוזר, **האתר חוזר קודם** (סעיף 4).

## 4. הכול יחד – סדר הפוך מהפריסה

הפריסה הרגילה: כללים ← שרת ← אתר. החזרה: **אתר ← שרת ← כללים** (כך אף פעם אין אתר חדש מול כללים ישנים).
אם הגרסה עלתה עם `SFF_RULES_LAST=1` (סדר: שרת ← אתר ← כללים) – החזרה: **כללים ← אתר ← שרת**.

1. האתר – סעיף 1 (console, מיידי).
2. השרת – סעיף 2.
3. הכללים – סעיף 3.
4. לוודא: `version.json` מראה את הגרסה הקודמת, ☰ ← יומן שרת שקט, ובנייה קטנה אחת עם חשבון מנהל עוברת עד הסוף.

אחרי החזרה: `main` עדיין מכיל את הגרסה השבורה. התיקון – ענף מ-`origin/main`, staging, בדיקה, ושחרור רגיל (`deploy.sh` יעלה ל-`sff-v<N+1>`). לא מוחקים תגיות.

## 5. מה אי אפשר להחזיר

- **נתונים שנכתבו בגרסה החדשה** נשארים (שדות חדשים, מסמכים חדשים). הקוד הישן צריך להתעלם מהם – זה הכלל שלנו בכל שינוי. מחיקה / דריסה שגויה של נתונים – שחזור משפחה אחת מגיבוי (☰ ← 🗄️ גיבויים, עד 7 ימים אחורה בדקה מסוימת), או ייצוא שבועי (90 יום).
- **אפליקציית האייפון עצמה** (הקובץ שבחנות / TestFlight): אין "חזרה" אצל משתמשים. האתר חוזר (סעיף 1), אבל קוד נייטיב (תוספים, Info.plist, הרשאות) – רק בבנייה חדשה ב-Codemagic ← TestFlight ← אישור אפל (ימים). לכן שינוי נייטיב באייפון עולה תמיד כך שהאתר עובד גם עם הבנייה הקודמת (`Plugins.X` חסר ← בלי התכונה, בלי שגיאה).
- **אפליקציית Google Play (TWA)**: ה-APK לא משתנה בדרך כלל; גרסת APK חדשה שבורה – Play Console ← Release ← Halt rollout (עוצר הפצה, לא מחזיר את מי שכבר עדכן).
- **התראות שכבר נשלחו** / מיילים – נשלחו.
- **עלויות AI** שנצברו – נשארות במכסות (`meta/ai_spend_*`, `usage`); החזר בנייה – לפי הכללים הרגילים.

## 6. שחזור כל המסד (מצב חירום)

כשבאג או טעות פגעו בהרבה משפחות – לא רק באחת (לאחת: ☰ ← 🗄️ גיבויים). עושים את זה **מחשב שמחובר ל-gcloud כבעלים** (או Cloud Shell בקונסולה), עם מפתח, אחרי שעצרו את מה שגרם לנזק (סעיפים 1–3).

**לבדוק קודם שהגיבויים קיימים** (רק קריאה; ב-Cloud Shell):
```bash
P=study-for-fun-7b03c
gcloud firestore databases describe --database='(default)' --project=$P --format="yaml(locationId,pointInTimeRecoveryEnablement,earliestVersionTime,deleteProtectionState)"
gcloud firestore backups schedules list --database='(default)' --project=$P
LOC=$(gcloud firestore databases describe --database='(default)' --project=$P --format='value(locationId)')
gcloud firestore backups list --location=$LOC --project=$P
gcloud storage ls gs://$P-backups/firestore/ | tail -3
```
צריך לראות: `POINT_IN_TIME_RECOVERY_ENABLED`, `DELETE_PROTECTION_ENABLED`, שני לוחות זמנים (יומי 14 ימים, שבועי 12 שבועות), גיבויים במצב `READY`, ותיקיית ייצוא מהשבוע האחרון. אותו מידע מופיע במסך ☰ ← 🗄️ גיבויים (נקרא מ-Google בזמן אמת).

**עיקרון:** משחזרים **למסד חדש**, בודקים אותו, ורק אז מעתיקים ממנו אל `(default)`. אף פעם לא דורסים את `(default)` בעיוורון.

**א. לנקודת זמן ב-7 הימים האחרונים** (שחזור לנקודת זמן, הכי מדויק – לדקה):
```bash
T=2026-12-18T08:00:00Z                       # הזמן שלפני הנזק, ב-UTC (שעון ישראל פחות 2 בחורף)
gcloud firestore export gs://$P-backups/pitr/$(date +%s) --snapshot-time=$T --database='(default)' --project=$P
```
**ב. מגיבוי מנוהל** (יומי – 14 ימים, שבועי – 12 שבועות):
```bash
gcloud firestore databases restore --source-backup=projects/$P/locations/$LOC/backups/<BACKUP_ID> --destination-database=restore-$(date +%m%d) --project=$P
gcloud firestore export gs://$P-backups/fromrestore/$(date +%s) --database=restore-$(date +%m%d) --project=$P
```
**ג. מהייצוא השבועי** (עד 90 יום): התיקייה `gs://$P-backups/firestore/<id>` – מוכנה לייבוא כמו שהיא.

**הייבוא אל המסד החי:**
```bash
gcloud firestore import gs://$P-backups/<התיקייה מא / ב / ג> --database='(default)' --project=$P
```
- ייבוא **דורס** מסמכים עם אותו מזהה ו**לא מוחק** מסמכים שנוצרו אחרי זמן הגיבוי – הורה שהוסיף ילד אחרי הזמן הזה ישמור אותו, ומה שהוא שינה באותם מסמכים יחזור לאחור. אפשר לייבא רק חלק: `--collection-ids=sets,progress` (קבוצות אוסף לפי שם).
- אחרי ייבוא, טלפונים פתוחים עלולים לכתוב בחזרה את העותק שלהם. לשחזור של משפחה אחת יש לזה `fam/restore`; בשחזור מלא – לשחזר בשעה שקטה, ואם צריך לסמן `fam/restore` לכל משפחה שנפגעה (`restoreFamily` ב-functions/index.js עושה את זה).
- **חשבונות הכניסה** לא נמצאים בגיבויי Firestore: הייצוא השבועי שומר אותם ב-`gs://$P-backups/auth/<id>.json.gz` (בלי סיסמאות – הכניסה היא Google / מייל). שחזור חשבון שנמחק בטעות – `firebase auth:import` אחרי המרה לפורמט שלו; חשבון שנמחק בבקשת המשתמש לא משחזרים (מדיניות הפרטיות).
- המסד הזמני (`restore-…`) – למחוק אחרי הבדיקה: `gcloud firestore databases delete --database=restore-MMDD --project=$P`.

## תרגול (סטייג'ינג)

לתרגל פעם אחת על `study-for-fun-staging` (לא בזמן שבעלים בודקים שם משהו אחר): לפרוס גרסה (`tools/staging.sh`), ואז Rollback של Hosting ב-console של סביבת הבדיקות + `firebase deploy --project staging --only functions --force` מהתגית הקודמת, ולמדוד כמה זמן לקח כל שלב. לרשום כאן את הזמנים:

| שלב | זמן | תאריך |
|---|---|---|
| Hosting rollback (console) | – | – |
| Functions מהתגית הקודמת | – | – |
| Rules מהתגית הקודמת | – | – |
