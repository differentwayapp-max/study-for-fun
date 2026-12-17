# App Store – מה להעתיק לטפסים

החלטות (28.11): חשבון Apple Developer **אישי** עכשיו (העסק נרשם בינואר → העברת האפליקציה לחשבון העסקי, App Transfer).
אפליקציית האייפון: `apple/` (Capacitor), נבנית בענן ב-**Codemagic** (`codemagic.yaml`: מפתח API Admin בשם `study-for-fun`, תעודה `study-for-fun-dist`, פרופיל `study-for-fun App Store`; ענף `claude/ecstatic-carson-6u7l7m` → workflow "iOS → TestFlight"). GitHub Actions (`.github/workflows/ios.yml`) – גיבוי, כשיש להם מחשבי Mac. אייפון בלבד, לאורך.
הבנייה הראשונה (build 102) עלתה ל-App Store Connect ב-2.12. **הוגש לבדיקה של אפל ב-17.12** (שחרור ידני אחרי האישור).

## לפני ההגשה – חובה
1. ✅ `GoogleService-Info.plist` ב-`apple/` (28.11).
2. ✅ Apple מופעל ב-Firebase (28.11) – הכפתור מופיע באפליקציית האייפון (אפל מחייבת אותו, סעיף 4.8). לדפדפן: Services ID + מפתח מ-Apple Developer → `APPLE_SIGNIN=true`. **צריך פריסה של המערכת לפני TestFlight.**
3. ✅ Universal Links: `public/.well-known/apple-app-site-association` (Team ID `5G3S3TQXZH`, 30.11) – קישור ילד נפתח באפליקציה; דפי הכניסה של Firebase (`/__/*`) ומסמכים (`*.html`) נשארים בדפדפן.
4. ✅ (3.12) מדיניות הפרטיות: "כניסה עם Apple" (שם ומייל, או מייל מוסתר של אפל) לצד Google.
5. ✅ (2.12, ב-Codemagic) סודות ב-GitHub (Settings → Secrets → Actions): `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` → Actions → iOS → Run workflow → upload ✓ → TestFlight.

## פרטי האפליקציה (App Store Connect → Apps → ➕ New App)
| שדה | מה לרשום |
|---|---|
| Platform | iOS |
| Name (עד 30) | Study for fun (אם תפוס: `Study for fun – תרגול למבחן`) |
| Primary language | Hebrew |
| Bundle ID | app.dway.studyforfun |
| SKU | studyforfun-ios |
| User access | Full access |
| Subtitle (עד 30) | תרגול למבחנים דרך משחק |
| Category | Education (ראשית). משנית: אין |
| Privacy Policy URL | https://study-for-fun-7b03c.web.app/privacy.html |
| Support URL | https://d-way-app.web.app/contact |
| Marketing URL | https://d-way-app.web.app/ |
| Copyright | 2026 D-WAY |
| Price | Free |
| Availability | 174 מדינות – בלי סין (China mainland דורשת רישיון ICP) |
| DSA (האיחוד האירופי) | Not a trader (17.12) – לשנות ל-Trader עם פרטי העסק כשייפתחו תשלומים / העסק יירשם |

**Made for Kids (קטגוריית ילדים): לא.** האפליקציה מתאימה לילדים, אבל קטגוריית Kids של אפל אוסרת קישורים החוצה ושיתוף (וואטסאפ, הזמנת מבוגרים) בלי "שער הורים", וההורה מנהל בה הכול. מסמנים Education ודירוג 4+.

## Promotional text (עד 170, אפשר לשנות בלי גרסה חדשה)
התרגול הסתיים? האפליקציה בונה לבד תרגול רק מהטעויות של הילד – בחינם, בלחיצה. בלי פרסומות, אף פעם.

## Description
אותו תיאור מלא כמו בגוגל פליי (`store/play-listing.md` → "תיאור מלא"), מ"Study for fun – למידה חוויתית..." עד "by D-WAY".

## Keywords (עד 100 תווים, פסיקים בלי רווחים)
אנגלית,מתמטיקה,שפה,מדעים,עברית,שיעורי בית,בית ספר,ילדים,חינוך,לימוד,הורים,מורה,מילים,כיתה,בוחן,חזרה
(99 תווים; מבחן / תרגול / משחק כבר בשם ובכותרת המשנה – 17.12)

## English (localization – optional)
- Subtitle: Test practice through games
- Promotional text: Practice done? The app builds a set from the kid's mistakes only – free, in one tap. No ads, ever.
- Keywords: test,practice,english,math,homework,school,kids,education,learning,parents,teacher,game,vocabulary
- Description: the English text in `store/play-listing.md`.

## צילומי מסך
- **iPhone 6.9"** (1320 × 2868), 5 לפי הסדר: `store/apple/iphone69_1_main.png` … `iphone69_5_family.png`. באנגלית: `store/apple/en/`.
  נוצרים מצילומי גוגל פליי (`store/play/`): אחרי `node tools/store_shots.js` מריצים `python3 -I tools/apple_shots.py`.
- **iPhone 6.3" (1206 × 2622)** – מה שאפל מבקשת עכשיו (12.26, "iPhone with Dynamic Island – medium display"): `store/apple/iphone63/` (+ `en/iphone63/`), מוקטנים מה-6.9 (RGB, בלי שקיפות).
- iPad: לא צריך (האפליקציה לאייפון בלבד).
- App icon: נכלל בתוך האפליקציה (1024, `apple/ios/App/App/Assets.xcassets/AppIcon.appiconset/`).

## Age rating (שאלון)
כל השאלות (אלימות, מין, שפה, סמים, הימורים, אימה, תוכן רפואי): **None / No**.
- Unrestricted web access: **No** (האפליקציה פותחת רק את המערכת שלנו).
- User-generated content: **No** (אין תוכן שמשתמשים מפרסמים לאחרים).
- Messaging / chat: **No**. Advertising: **No**. Gambling / contests: **No**.
- תוצאה צפויה: **4+**.

## App Privacy ("תווית התזונה")
**Data used to track you: אין.** (בלי פרסום ובלי מעקב בין אפליקציות.)
**Data linked to you:**
| סוג | מטרה |
|---|---|
| Contact Info → Name | App Functionality |
| Contact Info → Email Address | App Functionality |
| User Content → Other User Content (דיווח תקלה, הערות מורה, חתימת הסכמה) | App Functionality |
| Usage Data → Product Interaction (תוצאות משחקים) | App Functionality |
| Identifiers → User ID (מזהה החשבון) | App Functionality |
| Contact Info → Other User Contact Info (פרטי קשר בבקשת הצטרפות לקבוצה, טלפון תלמיד אצל מורה פרטי) | App Functionality |
| User Content → Customer Support (דיווחי תקלות, 180 יום) | App Functionality |
| Usage Data → Other Usage Data (יומן תקלות של המשפחה) | App Functionality |

כולם Linked to user, אף אחד לא Tracking. פורסם 17.12.

צילומי החומר והקבצים **לא** מסומנים: אצל אפל "נאסף" = נשמר מעבר לטיפול בבקשה. הם נקראים בשרת ונמחקים מיד.

## App Review Information
- Sign-in required: **Yes** – אותו חשבון Gmail לבודקים מגוגל פליי ("פרטי הכניסה"), עם ילד ותרגול מוכן.
- Notes:
```
Parents sign in with Google or Apple (the phone's own sign-in sheet). Use the Google account above ("אני הורה" = I'm a parent): the family already has a kid with a practice set – tap the kid → the map → any station to play.
Kids never sign in and have no account: on the kid's phone "אני ילד/ה" (I'm a kid) shows a barcode; the parent's phone scans it (kid → "חיבור טלפון" / Connect phone) and approves. The camera is used only for that scan and for photographing study pages for a new practice set.
Native features: Sign in with Apple / Google, the camera (above), vibration in games, and a daily practice reminder (local notification) on a kid's phone.
The interface is in Hebrew; English is available: menu ☰ → Language → English.
No purchases, no ads, no tracking. Account deletion: menu ☰ → Account → Delete account.
```
- Contact: השם, טלפון ו-differentway.app@gmail.com.

## Export compliance
כבר בקובץ (`ITSAppUsesNonExemptEncryption = NO`) – אפל לא תשאל.

⚠️ כשייפתח תשלום על תרגולים: באייפון חייבים לגבות דרך In-App Purchase של אפל (15%–30%), ולעדכן כאן ובתווית הפרטיות.
