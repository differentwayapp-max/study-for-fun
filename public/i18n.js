/* Study for fun – interface language (Hebrew / English).
   The app is written in Hebrew. In English mode this layer translates the interface text on screen
   (text, placeholder, aria-label, title, alt) as it appears. Learning content – questions, answers,
   explanations, reading passages, word lists – is never translated: those elements are listed in SKIP.
   Unknown strings stay as they are and are collected in window.__i18nMissing (for checking). */
(function () {
  const W = window, D = document, HE = /[֐-׿]/;
  let lang = null;
  try { lang = localStorage.getItem('sff_lang'); } catch (e) {}
  if (lang !== 'he' && lang !== 'en') lang = /^he\b/i.test(navigator.language || '') || !navigator.language ? 'he' : 'en';

  const GR = { "א'": 1, "ב'": 2, "ג'": 3, "ד'": 4, "ה'": 5, "ו'": 6, "ז'": 7, "ח'": 8, "ט'": 9, "י'": 10, 'י"א': 11, 'י"ב': 12 };
  const GRX = `(י"א|י"ב|[א-ט]'|י')`;

  // exact interface strings (the Hebrew "core": first to last Hebrew letter)
  const T = {
    'הורה': 'Parent', 'רגע…': 'One moment…', 'ילד/ה': 'Kid', 'מנהל': 'Admin', 'ילדים': 'Kids', 'פידבק': 'Feedback', 'מעקב התקדמות': 'Progress',
    'גביעים': 'Trophies', 'ימים ברצף': 'Day streak', 'שם': 'Name', 'כיתה': 'Grade', 'שמירה': 'Save',
    'מדיניות פרטיות': 'Privacy policy', 'מדריך למשתמש': 'User guide', '💡 למה?': '💡 Why?', 'בדיקת צליל': 'Sound check', '🔊 בדיקת צליל': '🔊 Sound check', 'עכשיו אמור להישמע צליל קצר ואחריו "Hello! Study for fun".': 'You should now hear a short tone and then "Hello! Study for fun".', 'הצליל באפליקציה פתוח': 'Sound is on in the app', 'צלילי משחק (טון בתשובה)': 'Game sounds (answer tone)', 'הקראה באנגלית': 'English read-aloud', 'מצב רגיל של הדפדפן': 'Browser in normal mode', '▶ להמשיך מאיפה שנעצר': '▶ Continue where it stopped', '▶ להמשיך': '▶ Continue', 'מה שכבר נבנה נשמר.': 'What was built so far is saved.', '📱 המסך כבה – ממשיכים מאיפה שנעצר…': '📱 The screen went off – continuing where it stopped…', '⏳ עבר יותר מדי זמן – בונים מחדש': '⏳ Too much time has passed – build it again', '⏳ בודקים… אמור להישמע צליל קצר ואחריו "Hello! Study for fun".': '⏳ Checking… you should hear a short tone and then "Hello! Study for fun".', 'אמור היה להישמע צליל קצר ואחריו "Hello! Study for fun". באייפון: מגבירים את הווליום ומוודאים שמתג השקט בצד הטלפון לא על שקט.': 'You should have heard a short tone and then "Hello! Study for fun". On iPhone: turn the volume up and make sure the silent switch on the side is not on silent.', '🔁 לבדוק שוב': '🔁 Check again', 'יומן שרת': 'Server log', 'רק פרטי החשבון: שם, אימייל, תאריכים ומועד אישור התנאים. בלי ילדים, תרגולים או התקדמות.': 'Account details only: name, email, dates and when the terms were approved. No kids, practice sets or progress.', '⚠️ לא אושר': '⚠️ Not approved', 'גרסה ישנה – יאושר שוב בכניסה הבאה': 'Old version – approved again at the next sign-in', 'גרסה': 'Version', 'פרטיות': 'Privacy', '⚠️ בלי אישור': '⚠️ Not approved', 'חיפוש לפי מייל או שם': 'Search by email or name', 'אישור תנאים:': 'Terms approved:', 'האחרון:': 'Latest:', 'מורים': 'Teachers', 'אין אישורים ביומן': 'No approvals in the log', 'הסברים: נראו': 'Intro: seen', 'הסברים: לא נראו': 'Intro: not seen', 'אין תוצאות': 'No results', 'אישור תנאים': 'Terms approved', 'גרסת התנאים': 'Terms version', 'גרסת הפרטיות': 'Privacy version', 'אישורים ביומן': 'Approvals in the log', 'אישור ראשון': 'First approval', 'אישור אחרון': 'Latest approval', 'מסכי ההסברים': 'Intro screens', 'נראו': 'Seen', 'לא נראו': 'Not seen', 'גרסה ישנה': 'Old version', 'גיבויים': 'Backups', '🗄️ גיבויים': '🗄️ Backups', '⏳ בודקים את ההגדרות…': '⏳ Checking the setup…', 'רק מנהלי האפליקציה רואים את המסך הזה. ההגדרות נקראות ישירות מ-Google.': 'Only the app admins see this screen. The setup is read straight from Google.', '⚙️ ההגדרה': '⚙️ Setup', 'שחזור לכל דקה ב-7 הימים האחרונים': 'Restore to any minute of the last 7 days', 'נעילה נגד מחיקת מסד הנתונים': 'Database delete protection', 'גיבוי יומי': 'Daily backup', 'גיבוי שבועי': 'Weekly backup', 'גיבויים מוכנים': 'Ready backups', 'מקום לייצוא השבועי': 'Storage for the weekly export', 'כבוי': 'Off', 'כבויה': 'Off', 'פעילה': 'On', 'לא מוגדר': 'Not set', 'עוד אין (הראשון נוצר יום אחרי ההפעלה)': 'None yet (the first one is made a day after turning it on)', '💾 ייצוא שבועי (מסד הנתונים + חשבונות הכניסה)': '💾 Weekly export (database + sign-in accounts)', 'עוד לא היה ייצוא': 'No export yet', '💾 לגבות עכשיו': '💾 Back up now', '♻️ שחזור משפחה': '♻️ Restore a family', 'מחזיר את הילדים, התרגולים וההתקדמות של משפחה אחת למצב שהיה ברגע שבוחרים. מי שיש לו גישה (מבוגרים, קישורי ילדים, מכשירים) לא משתנה. קודם מוצגת בדיקה, ורק אחר כך משחזרים.': "Brings one family's kids, practice sets and progress back to how they were at the moment you choose. Who has access (adults, kid links, devices) does not change. A check is shown first, and only then you restore.", 'המייל של ההורה שפתח את המשפחה': "Email of the parent who started the family", '🔍 בדיקה': '🔍 Check', '♻️ לשחזר': '♻️ Restore', 'לשחזר': 'Restore', 'לשחזר את המשפחה?': 'Restore the family?', '✍️ ממלאים מייל ותאריך': '✍️ Fill in an email and a date', '⏳ קוראים את המצב של אז ושל עכשיו…': '⏳ Reading then and now…', 'אין הבדל – אין מה לשחזר': 'No difference – nothing to restore', 'עכשיו:': 'Now:', 'טלפון של ילד שהיה בלי רשת עלול להחזיר התקדמות ישנה כשיתחבר.': "A kid's phone that was offline may bring back old progress when it reconnects.", '⚠️ אין חשבון עם המייל הזה': '⚠️ No account with this email', '⚠️ מייל או מזהה משפחה לא תקינים': '⚠️ Invalid email or family id', '⚠️ החשבון נמחק – לא משחזרים חשבון שנמחק': '⚠️ The account was deleted – a deleted account is never restored', '⚠️ אפשר לשחזר רק לרגע מ-7 הימים האחרונים': '⚠️ You can only restore to a moment of the last 7 days', '⚠️ המשפחה לא הייתה קיימת ברגע הזה': "⚠️ The family didn't exist at that moment", '⚠️ זו קבוצה של מורה – קבוצות לא משחזרים (התלמידים בה הם ילדים של משפחות אחרות, לפי הסכמה)': "⚠️ This is a teacher's group – groups are never restored (its students are other families' kids, there by consent)", '⏳ גיבוי כבר רץ – נסו שוב בעוד כמה דקות': '⏳ A backup is already running – try again in a few minutes', '✅ התחיל – מתעדכן כאן תוך כמה דקות': '✅ Started – updates here within a few minutes', 'מעדכנים…': 'Updating…', "📄 יש דפי עבודה או מבחן לדוגמה? אפשר להשאיר ריק – בשלב הבא מעלים אותם, ונזהה מהם את הנושאים.": "📄 Have worksheets or a sample test? You can leave this empty – upload them in the next step and we'll find the topics in them.", "כתבו לפחות נושא אחד בשלב הקודם, או העלו דפי דוגמה – ונזהה מהם את הנושאים.": "Write at least one topic in the previous step, or upload sample pages – and we'll find the topics in them.", "🔎 קוראים את הדפים…": "🔎 Reading the pages…", "לא מצאנו נושאים בדפים – כתבו אותם בשלב הקודם.": "We found no topics in the pages – write them in the previous step.", "אי אפשר לקרוא את הדפים החודש – כתבו את הנושאים בשלב הקודם.": "The pages can't be read this month – write the topics in the previous step.", "לא הצלחנו לקרוא את הדפים – נסו שוב, או כתבו את הנושאים בשלב הקודם.": "We couldn't read the pages – try again, or write the topics in the previous step.", "כתבו לפחות נושא אחד בשלב הקודם.": "Write at least one topic in the previous step.", "🔎 הנושאים שזיהינו בדפים": "🔎 The topics we found in the pages", "מהם נבנים הפרקים. אפשר להסיר נושא, או לתקן ולהוסיף.": "The chapters are built from them. You can remove a topic, or edit and add.", "✎ עריכת הנושאים": "✎ Edit the topics", "🔎 בדפים מצאנו גם": "🔎 The pages also have", "נושאים שלא ברשימה שלכם – להוסיף?": "Topics that are not on your list – add them?", 'ניקוי לילי': 'Nightly clean-up', '🗑 לנקות את היומן': '🗑 Clear the log', 'אין רשומות 🎉': 'No entries 🎉', '⏳ אפשר לשלוח דיווח נוסף בעוד דקה': '⏳ You can send another report in a minute', 'למה?': 'Why?', 'משפחה ותרגולים': 'Family & practice', 'עזרה ושירות': 'Help & support', 'הגדרות': 'Settings', 'ניהול האפליקציה': 'App management', 'חשבון ופרטיות': 'Account & privacy', 'רגע לפני שממשיכים': 'One moment before you continue', 'עדכנו את תנאי השימוש ואת מדיניות הפרטיות. כדי להמשיך להשתמש באפליקציה צריך לאשר אותם פעם אחת.': 'We updated the terms of use and the privacy policy. To keep using the app, please approve them once.', 'המשך ←': 'Continue →', 'תנאי שימוש': 'Terms of use', 'קראתי ואני מסכימ/ה ל': 'I have read and agree to the ', 'כדי להשתמש באפליקציה צריך לאשר את תנאי השימוש ואת מדיניות הפרטיות – פעם אחת בלבד.': 'To use the app, please approve the terms of use and the privacy policy – just once.', 'בכניסה הראשונה תתבקשו לאשר את': 'The first time you sign in, you will be asked to approve the', 'ואת': 'and the', '– פעם אחת.': '– just once.', 'תנאי השימוש': 'terms of use', 'ול': ' and the ', 'כדי להמשיך, סמנו שקראתם ואתם מסכימים לתנאי השימוש': 'To continue, tick that you have read and agree to the terms of use', 'מחיקת חשבון': 'Delete account', 'יציאה': 'Sign out', 'מצב הורה': 'Parent mode',
    'הקודם': 'Previous', 'הבא': 'Next', 'לינק לילד': 'Kid link', 'עריכה': 'Edit', 'נועה': 'Emma', 'צבע': 'Colour',
    'שם הילד/ה': "Kid's name", 'למשל: עמודים 12–14, תרגילים 3–8': 'e.g. pages 12–14, exercises 3–8',
    'אפשר להעתיק לכאן שאלות מדף עבודה או מאתר': 'Paste questions from a worksheet or a website',
    'למשל: גם תשובה 2 נכונה / יש שגיאת כתיב / ההסבר לא נכון': 'e.g. answer 2 is also right / a spelling mistake / the explanation is wrong',
    'סגירה': 'Close', 'למסך הבית – הבנייה ממשיכה': 'Home – building continues', 'מחיקת התרגול': 'Delete practice set',
    'השם שלי': 'My name', 'חזרה': 'Back', 'צליל': 'Sound', 'ביטול': 'Cancel', 'למי': 'Who', 'נושאים': 'Topics',
    'חומר': 'Material', 'סיכום': 'Summary', 'למי ובאיזה מקצוע': 'Who and which subject', 'ילד/ה חדש/ה': 'New kid',
    'מקצוע': 'Subject', 'אנגלית': 'English', 'מתמטיקה': 'Math', 'עברית / לשון': 'Hebrew', 'עברית': 'Hebrew', 'מדעים': 'Science',
    'היסטוריה': 'History', '14 ימים אחרונים · הצלחה בכל יום': 'Last 14 days · success each day', 'לפני שבועיים': 'Two weeks ago', 'התאמה': 'Matching', 'תנ"ך': 'Bible', 'אחר': 'Other', 'תאריך המבחן': 'Test date', 'קוד שיתוף': 'Share code',
    'מילוי דוגמה': 'Fill in an example', 'המשך': 'Continue', 'הוספה': 'Add', 'ייבוא': 'Import',
    'נושאים למבחן': 'Test topics', 'נושא בכל שורה': 'One topic per line', 'דפי דוגמה': 'Sample pages', 'דף דוגמה': 'Sample page',
    'לא חובה': 'Optional', 'צילום': 'Camera', 'תמונות': 'Photos', 'קישור': 'Link', 'טקסט': 'Text',
    'באילו עמודים יש שאלות מתאימות': 'Which pages have suitable questions', 'טקסט של שאלות לדוגמה': 'Sample questions (text)',
    'מוכן': 'Ready', 'מבחן': 'Test', 'לא הוזן': 'Not set', 'בלי דפי דוגמה': 'No sample pages', 'הגדרות': 'Settings',
    'שאלות במקצה': 'Questions per round', 'פרקים ביום': 'Chapters a day', 'אין תאריך מבחן': 'No test date', 'פרקים': 'Chapters',
    'חזרה כללית': 'General review', 'בנו את התרגול': 'Build the practice set', 'פחות': 'Less', 'יותר': 'More',
    'טקסט מודבק': 'pasted text', 'נקבע ידנית': 'Set manually', 'ילד/ה (דוגמה)': 'Kid (example)',
    'איפוס התקדמות': 'Reset progress', 'למחוק': 'Delete', 'לאפס את כל ההתקדמות': 'Reset all progress',
    'העתקה': 'Copy', 'הועתק': 'Copied', 'מילים מהדף': 'Words from the worksheet', 'לשחק': 'Play', 'שיתוף': 'Share',
    'תחרות': 'Competition', 'לינק לתרגול': 'Practice set link', 'העתקת לינק': 'Copy link',
    'הורה אחר: פותח → כניסה עם Google → בוחר ילד/ה → ייבוא': 'Another parent: opens it → Sign in with Google → picks a kid → Import',
    'השאלות': 'Questions', 'דוח QA': 'QA report', 'דיווח': 'Report', 'מחיקה': 'Delete', 'מחיקת החשבון': 'Delete account',
    'יימחקו לצמיתות: הילדים, התרגולים, ההתקדמות והפידבק – גם מהטלפונים של הילדים. אי אפשר לשחזר.':
      "Permanently deleted: kids, practice sets, progress and feedback – from the kids' phones too. This can't be undone.",
    'כדי לאשר, כתבו': 'To confirm, type', 'מחיקה לצמיתות': 'Delete permanently', 'נמחק': 'Deleted',
    'לא הצליח – נסו שוב': "Didn't work – try again",
    'מה לא נכון': "What's wrong", 'שליחה לבדיקה': 'Send for checking', 'כתבו בקצרה מה לא נכון.': "Briefly write what's wrong.",
    'בודק את הדיווח': 'Checking the report', 'בדקנו – השאלה תקינה.': 'Checked – the question is fine.', 'תודה! זו אכן שגיאה.': "Thanks! That's indeed a mistake.",
    'תרגולים שהושלמו': 'Rounds completed', 'שאלות שנענו': 'Questions answered', 'הצלחה כללית': 'Overall success', 'ימים עם תרגול': 'Days with practice',
    'מילים לחיזוק': 'Words to practise', 'טעות': 'Mistake', 'טעות אחת': 'One mistake', 'היום': 'Today', 'אתמול': 'Yesterday',
    'ענתה במקום': 'Answered instead', 'יושבות טוב': 'Known well', 'עוד לא תורגלו': 'Not practised yet',
    'לחיצה על מילה = פירוט': 'Tap a word for details', 'אין טעויות': 'No mistakes', 'אין טעויות עדיין': 'No mistakes yet',
    'הכול': 'All', 'אוצר מילים': 'Vocabulary', 'דקדוק': 'Grammar',
    'לקראת המבחנים': 'Upcoming tests', 'תאריך': 'Date', 'כדאי לחזק': 'Worth strengthening',
    
    'נושא נחשב "לחזק" מתחת ל-60% הצלחה, ו"כמעט שם" בין 60% ל-80%, כשיש לפחות 3 שאלות בנושא.':
      'A topic is "to strengthen" below 60% success and "almost there" between 60% and 80%, with at least 3 questions in the topic.',
    'נושאים שכבר יושבים טוב': 'Topics already solid',
    'עדיין אין נושא עם 80% הצלחה ומעלה (ולפחות 3 שאלות). זה יופיע כאן כשיגיע.': 'No topic at 80% success or more yet (with at least 3 questions). It will show up here.',
    '80% הצלחה ומעלה, על בסיס לפחות 3 שאלות. כדאי לחזור עליהם מדי פעם כדי לשמור על הידע.': '80% success or more, based on at least 3 questions. Review them now and then to keep them fresh.',
    'אין נושא שדורש חיזוק כרגע': 'No topic needs strengthening right now',
    'בחלק מהנושאים יש עדיין מעט שאלות – עוד כמה תרגולים יתנו תמונה ברורה יותר.': 'Some topics still have few questions – a few more rounds will give a clearer picture.',
    'כל הנושאים מעל 80%. אפשר לעבור לחומר חדש.': 'All topics above 80%. Time for new material.',
    'הצלחה לפי נושא': 'Success by topic', 'נושא': 'Topic', 'שאלות': 'Questions', 'הצלחה': 'Success', 'מגמה': 'Trend',
    'כמעט שם': 'Almost there', 'יציב': 'Steady', 'משתפר': 'Improving', 'ירידה': 'Dropping', 'לחזק': 'Strengthen',
    'שולט/ת': 'Mastered', 'מעט נתונים': 'Little data', 'תרגולים אחרונים': 'Recent rounds', 'מתי': 'When', 'תרגול': 'Practice',
    'תוצאה': 'Result', 'השמעה': 'Play', 'כל הילדים': 'All kids', 'כל המקצועות': 'All subjects', 'ימים אחרונים': 'last days',
    'מאז ומעולם': 'All time', 'חזרה על טעויות': 'mistakes review',
    'דיווחים': 'Reports', 'אומתו כשגיאה': 'Confirmed as mistakes', 'נדחו (השאלה תקינה)': 'Rejected (question is fine)',
    'אין דיווחים עדיין.': 'No reports yet.', 'שאלה': 'Question', 'הדיווח': 'Report', 'שגיאה אומתה': 'Mistake confirmed', 'תקין': 'Fine',
    'בחירה מתשובות': 'Multiple choice', 'משחק הזיכרון': 'Memory', 'התאמה בקו': 'Match the lines', 'חידות': 'Riddles',
    'איות': 'Spelling', 'קטע קריאה': 'Reading passage', 'מיקס': 'Mix', 'א': 'A', 'ב': 'B', 'ג': 'C', 'ד': 'D',
    'הקראה': 'Read aloud', 'למה': 'Why', 'הסבר': 'Explanation', 'דיווח על טעות': 'Report a mistake', 'השאלה הקודמת': 'Previous question',
    'וואו': 'Wow', 'כל הכבוד': 'Well done', 'מעולה': 'Great', 'בדיוק': 'Exactly', 'יופי': 'Nice', 'אלופים': 'Champion',
    'לסיכום': 'Summary', 'כל הקווים נכונים מהניסיון הראשון': 'All lines right on the first try', 'הסברים': 'Explanations',
    'לסיבוב הבא': 'Next round', 'רמז': 'Hint', 'ניקוי': 'Clear', 'השמעת המילה': 'Play the word', 'הקראת הקטע': 'Read the passage aloud',
    'התחלה טובה – ממשיכים': 'Good start – keep going', 'עבודה טובה': 'Good job', 'מושלם': 'Perfect', 'הטעויות': 'Mistakes', 'עוד': 'More',
    'חזרה לשאלה': 'Back to question', 'סיום': 'Finish',
    'תרגול מוכן': 'Ready practice set', 'לשלוח לילד': 'Send to kid', 'פתיחה': 'Open', 'דוגמה': 'Example', 'שותף איתך': 'Shared with you',
    'מתמיד/ה השבוע': 'Most consistent this week', 'קיבלת את הגביע של היום': "You won today's trophy",
    'הגביע של היום כבר שלך – וממשיכים': "Today's trophy is already yours – keep going", 'הגביע של היום הושג': "Today's trophy won",
    'התרגול יהיה מוכן בעוד כ-15 דקות': 'The practice set will be ready in about 15 minutes', 'הטעינה נתקעה': 'Loading got stuck', 'זה קורה לפעמים בטלפון. לוחצים, ונטען שוב.': 'This sometimes happens on a phone. Tap, and we will load again.', '🔄 לנסות שוב': '🔄 Try again', 'לנסות שוב': 'Try again',
    'כניסה עם': 'Sign in with', 'מההורה': 'from a parent', 'בכניסה את/ה מאשר/ת את': 'By signing in you accept the', 'מדיניות הפרטיות': 'privacy policy',
    'סמנו והעתיקו ידנית': 'Select and copy manually', 'לחצו לחיצה ארוכה על הקישור כדי להעתיק': 'Long-press the link to copy it', 'לחצו לחיצה ארוכה על הקוד כדי להעתיק': 'Long-press the code to copy it', 'סמנו את הקוד והעתיקו ידנית': 'Select the code and copy it manually',
    'בחרו קודם ילד/ה': 'Pick a kid first', 'בחרו ילד/ה': 'Pick a kid', 'הוסיפו ילד/ה': 'Add a kid',
    'הקוד לא תקין – בדקו שהועתק במלואו': "The code isn't valid – check it was copied in full", 'הלינק לתרגול לא תקין': "The practice link isn't valid",
    'ההתקדמות נשמרה': 'progress kept', 'כיסוי': 'Coverage', 'מוכן ✨': 'Ready ✨',
    'לא הוזן תאריך מבחן – ברירת מחדל של 2 מקצים ביום': 'No test date – default of 2 rounds a day',
    'לוח האלופים': 'Leaderboard', 'תחרות ידידותית': 'Friendly competition', 'נקודות': 'Points', 'עוד אין תרגולים בקבוצה.': 'No practice in the group yet.',
    'כל תרגול = 10 נקודות, כל גביע יומי = עוד 5. מתאמנים, צוברים, מצליחים ביחד!': 'Each round = 10 points, each daily trophy = 5 more. Practise, collect, succeed together!',
    'ממשיכים להתאמן – התרגול הבא יזכה בנקודות ללוח האלופים': 'Keep practising – the next round earns leaderboard points',
    'להפוך לשאלות תמונה': 'Turn into picture questions', 'לכל התרגולים': 'for all practice sets', 'הוסר': 'Remove',
    'מנוע הבינה המלאכותית לא זמין בתצוגה הזו.': "The AI engine isn't available here.", 'האימות האוטומטי לא זמין בתצוגה הזו.': "Automatic checking isn't available here.",
    'יותר מדי בקשות. נסו שוב בעוד דקה.': 'Too many requests. Try again in a minute.', 'הבדיקה נכשלה. נסו שוב.': 'The check failed. Try again.',
    'בחרו מקצוע.': 'Pick a subject.', 'כתבו לפחות נושא אחד למבחן.': 'Write at least one test topic.', 'בחרו ילד/ה בשלב הראשון.': 'Pick a kid in the first step.',
    'בחרו לאיזה ילד התרגול (או הוסיפו ילד חדש).': 'Pick which kid the practice set is for (or add a new kid).',
    'גוששים': 'Explorers', 'חוקרים': 'Researchers', 'משימות': 'Missions', 'מאסטר': 'Master',
    'מבחן: ': 'Test: ', 'חזרה ביום שלפני': 'review the day before', 'בונה ובודק': 'Building and checking',
    'בניית תרגול חדש עם AI תיפתח בקרוב': 'Building a new practice set with AI is coming soon',
    'בינתיים אפשר להוסיף תרגול מוכן עם 🔗 קוד שיתוף (בשלב הראשון)': 'Meanwhile you can add a ready practice set with a 🔗 share code (in step 1)',
    'בקרוב': 'Coming soon',
    'הדרך למבחן': 'Road to the test', 'אותיות': 'Letters', 'מחפשים את התרגולים שלך…': 'Looking for your practice sets…', 'עוד אין כאן תרגול': 'No practice set here yet', 'רגע אחד': 'One moment',
    'הטלפון עוד לא מחובר לילד/ה – פתחו את הלינק מההורה': 'This phone is not connected to a kid yet – open the link from your parent', 'משפחה': 'Family', 'הילדים': 'Kids', 'המבוגרים': 'Adults', 'קישור אישי לטלפון של כל ילד': "Each kid's own phone link",
    'כניסה עם Google': 'Sign in with Google', 'הזמנת מבוגר': 'Invite an adult', 'מה יוכל/תוכל לעשות?': 'What can they do?', 'שם (למשל: סבתא רותי)': 'Name (e.g. Grandma Ruth)',
    'לאילו ילדים?': 'Which kids?', 'יצירת הזמנה': 'Create invitation', 'שליחה בוואטסאפ': 'Send on WhatsApp', 'העתקה': 'Copy',
    'לאדם אחד · בתוקף 7 ימים · כניסה עם Google': 'For one person · valid 7 days · sign in with Google', 'תרגול למשפחה אחרת': 'Practice set for another family',
    'יקבלו עותק לילדים שלהם · לא יראו את הילדים שלך': "They get a copy for their kids · they won't see your kids", 'לשלוח להורה אחר': 'Send to another parent',
    'קישור לילד': 'Kid link', 'הקישור הזה מיועד ל:': 'This link is for:', 'מנהל/ת': 'Manager', 'מלווה': 'Helper', 'מורה': 'Tutor',
    'לראות התקדמות ולהוסיף תרגולים': 'See progress, add practice sets', 'רק הילדים שנבחרו': 'Only the chosen kids', 'הכול': 'Everything',
    'המשפחה שלי': 'My family', 'יציאה מהמשפחה': 'Leave the family', 'פתח/ה את המשפחה': 'Started the family', 'כל הילדים': 'All kids',
    'ניהול מבוגרים זמין אחרי כניסה עם Google': 'Managing adults is available after signing in with Google', 'משחק/ת': 'Playing', 'עוד לא התחיל/ה': 'Not started yet',
    'להסיר?': 'Remove?', 'מבוגר/ת': 'Adult', 'ההזמנה כבר נוצלה או שפג תוקפה – בקשו הזמנה חדשה': 'This invitation was already used or has expired – ask for a new one', 'הלינק הזה לא פעיל. בקשו מההורה לשלוח שוב את הלינק מהכרטיס שלכם.': 'This link is not active. Ask your parent to send the link from your card again.',
    'לא הצלחנו להתחבר בדפדפן הזה': "We couldn't connect in this browser", 'ילד/ה? פתחו את הלינק שההורה שלח לכם': 'Kid? Open the link your parent sent you', 'הורה? נסו דפדפן אחר או מחשב': 'Parent? Try another browser or a computer', 'אין חיבור לתרגולים שלך': "Can't reach your practice sets",
    'באייפון מופעל "מצב נעילה" (Lockdown). ב-Safari: aA ← הגדרות אתר ← לכבות מצב נעילה לאתר הזה.': 'Lockdown Mode is on on this iPhone. In Safari: aA → Website Settings → turn off Lockdown Mode for this site.',
    'בדקו שיש אינטרנט ונסו שוב.': 'Check the internet connection and try again.', 'למפה': 'To the map', 'עצרת באמצע': 'You stopped in the middle', 'להמשיך מאיפה שעצרתי': 'Continue where I stopped', 'עוד אין משחקים בטווח הזה': 'No games in this period yet', 'כשהילד/ה ישחקו – יופיעו כאן מה הם יודעים ומה כדאי לתרגל שוב.': 'Once your kid plays, you will see here what they know and what to practise again.', 'תרגולים מוכנים': 'Ready practice sets', 'כל הכיתות': 'All grades', 'כיתות אחרות': 'Other grades', 'קטע קריאה': 'Reading passage',
    'בנייה מהחומר שלכם': 'Build from your own material', 'חסר תרגול': 'Missing a practice set', 'בנייה עם AI מהחומר שלכם – בקרוב': 'Building with AI from your material – coming soon',
    'תאריך המבחן': 'Test date', '(לא חובה)': '(optional)', 'מה אני יודע': 'What I know', 'עברתי': 'Passed', 'לנסות שוב': 'Try again', 'פרקים לנסות שוב': 'Chapters to try again', 'לתרגל שוב': 'Practise again',
    'לתרגל אותן עכשיו': 'Practise them now', 'אני יודע': 'I know', 'אין מה לתרגל שוב – כל הכבוד': 'Nothing to practise again – well done', 'עוד לא שיחקת – מתחילים': "You haven't played yet – let's start",
    'מוכנות': 'Readiness', 'השמעה': 'Listen', 'לחצו על מה ששמעתם': 'Tap what you heard', 'העשרה': 'Enrichment', 'לא חומר מבחן – משחקי שמיעה: הילד שומע מילה באנגלית ולוחץ על התמונה': 'Not test material – listening games: the kid hears an English word and taps the picture', '✔️ סמנו נושאים לתרגול': '✔️ Choose topics to practise', '· מוכנות למבחן': '· Test readiness', 'ממשיכים': 'Continue', 'לתרגל': 'Practise', 'לחזק:': 'Strengthen:', 'איך מחשבים?': 'How is it counted?', 'לכל פרק – כמה תשובות נכונות ב-10 האחרונות שלו. פרק שעוד לא תורגל נחשב 0. המוכנות היא הממוצע של כל הפרקים.': 'For each chapter – how many of its last 10 answers were right. A chapter not practised yet counts as 0. Readiness is the average of all the chapters.', 'המבחן מחר': 'Test tomorrow', 'המבחן עבר': 'Test passed', 'חידה': 'Riddle', 'שלב מבחן': 'Test stage', '⭐ שלב מבחן – שאלות ברמת מבחן': '⭐ Test stage – test-level questions', '⭐ שלב מבחן – שאלות ברמת מבחן בתחנה שעברת': '⭐ Test stage – test-level questions at a station you passed', '⭐ עברת את שלב המבחן!': '⭐ You passed the test stage!', '⭐ שלב המבחן – עוד קצת, ואפשר לנסות שוב': '⭐ Test stage – a little more, you can try again', 'לאפליקציה ›': 'To the app ›', 'ההצטרפות לקבוצות של מורים תיפתח בקרוב': 'Joining a teacher\'s group opens soon', 'בינתיים אפשר לתרגל עם המשפחה: הורה פותח את האפליקציה, מוסיף ילד/ה ושולח קישור לטלפון של הילד/ה.': 'Meanwhile, practise as a family: a parent opens the app, adds a kid and sends a link to the kid\'s phone.', 'כדאי להאיץ': 'Speed up a bit', 'מוכנים ✓': 'Ready ✓', 'מוכנות למבחן': 'Test readiness', 'מוכנות למבחן:': 'Test readiness:', 'יוצאים': "Let's go", '✓ היעד של היום הושלם': "✓ Today's goal done", '🌟 סיימת הכול!': '🌟 All done!', 'התקדמות': 'Progress', 'מוכנים': 'Ready', 'עוד עבודה': 'More work', 'איפה כדאי להיות היום': 'Where to be by today', 'המבחן היום': 'Test today', 'היעד של היום: פרק': "Today's goal: chapter", 'היעד של היום': "Today's goal", 'היעד של היום הושג': "Today's goal reached", 'ממשיכים קדימה': 'Keep going', 'סיימת הכול': 'All done', 'מקדים': 'Ahead', 'המבחן': 'Test', 'בזמן': 'On time', 'מילים': 'Words', 'קריאה': 'Reading', 'חזרה למבחן': 'Review', 'קדימה': "Let's go",
  'לוחצים על הרמקול, ואז על התמונה המתאימה': 'Tap the speaker, then the matching picture',
  'בוחרים שאלה, ואז את התשובה שלה': 'Pick a question, then its answer', 'בוחרים מילה, ואז את התרגום שלה': 'Pick a word, then its translation', 'הכול נכון מהניסיון הראשון!': 'All right on the first try!', 'תשובה:': 'Answer:',
  'כותרת לקטלוג (למשל: שברים · כיתה ה)': 'Catalog title (e.g. Fractions · grade 5)', 'לדחות את הבקשה?': 'Refuse the request?', 'אישור': 'OK',
  'לחצו על הרמקול, ואז על התמונה המתאימה': 'Tap the speaker, then the matching picture',
    'חזרה על הטעויות': 'Mistakes review', 'יום המבחן': 'Test day', 'מחר': 'Tomorrow',
    'יום ראשון': 'Sunday', 'יום שני': 'Monday', 'יום שלישי': 'Tuesday', 'יום רביעי': 'Wednesday', 'יום חמישי': 'Thursday', 'יום שישי': 'Friday', 'יום שבת': 'Saturday',
    'צריך את הלינק מההורה': 'You need the link from your parent', 'בקשו מההורה לשלוח שוב את הלינק, ופתחו אותו בטלפון הזה': 'Ask your parent to send the link again, and open it on this phone',
    'ביום': 'a day', 'אב עברית / לשון': 'אב Hebrew', 'אב Hebrew': 'אב Hebrew', '🛡️ דוח QA': '🛡️ QA report', '🛡️🖼️ QA לכל התרגולים': '🛡️🖼️ QA for all practice sets', '✅ בדיקת התשובות': '✅ Answer check', '✅ בדיקת התשובות בכל התרגולים': '✅ Check answers in all practice sets', 'לוחצים על פרק כדי לראות את השאלות שלו · ⭐ = עבר/ה את הפרק (70% ומעלה)': 'Tap a chapter to see its questions · ⭐ = passed the chapter (70%+)', 'הפרק הבא ‹': 'Next chapter ‹', '› הפרק הקודם': '› Previous chapter',   /* ‹ › are swapped for English after translating */ 'סגירה ▴': 'Close ▴', '⚠️ רק ההורה שפתח את המשפחה יכול ליצור קישור': '⚠️ Only the parent who started the family can make this link', '📚 קטלוג תרגולים': '📚 Practice catalog', 'דיווח על תקלה או רעיון': 'Report a problem or an idea', 'דיווחים מהמשתמשים': 'User reports', 'הגדרות מנהל': 'Admin settings', '⚙️ הגדרות מנהל': '⚙️ Admin settings', 'רק מנהלי האפליקציה רואים את המסך הזה. הכתובות נשמרות בשרת ולא מוצגות למשתמשים.': 'Only the app admins see this screen. The addresses are kept on the server and never shown to users.', '📥 לאן לשלוח דיווחים על תקלות': '📥 Where to email bug reports', '📤 חשבון Gmail ששולח את המיילים': '📤 Gmail account that sends the emails', 'החשבון שבו יצרת "סיסמת אפליקציה". אם ריק – נשלח מהכתובת שלמעלה.': 'The account where you created the "app password". If empty – sent from the address above.', '💾 שמירה': '💾 Save', '✅ נשמר': '✅ Saved', '⚠️ בדקו את כתובת המייל': '⚠️ Check the email address', '⚠️ לא נשמר – אין הרשאה': '⚠️ Not saved – no permission', '⚠️ אין הרשאה': '⚠️ No permission', '🐞 דיווח לצוות D-WAY': '🐞 Report to the D-WAY team', '🐞 תקלה': '🐞 Bug', '💡 רעיון': '💡 Idea', '❓ שאלה': '❓ Question', 'מה קרה? מה ציפית שיקרה?': 'What happened? What did you expect?', 'מה היה עוזר לך?': 'What would help you?', 'מה תרצו לשאול?': 'What would you like to ask?', 'יצורפו אוטומטית: גרסת האפליקציה, המסך והמכשיר – בלי פרטים על הילדים.': 'Added automatically: app version, screen and device – nothing about the kids.', '📧 שליחה': '📧 Send', '✍️ כתבו כמה מילים': '✍️ Write a few words', '✅ נשלח לצוות D-WAY. תודה! 🙏': '✅ Sent to the D-WAY team. Thank you! 🙏', '⚠️ לא הצלחנו לשלוח – נסו שוב': '⚠️ Could not send – try again', 'אין דיווחים 🎉': 'No reports 🎉', '🗑 סגירה': '🗑 Close', '🎮 סוגי המשחקים במסלול': '🎮 Game types on the road', 'האפליקציה בוחרת לכל תחנה משחק מתאים. אפשר להוריד סוגים שלא מתאימים לילד/ה:': 'The app picks a suitable game for each station. You can remove types that don\'t suit your kid:', '✅ בחירה מתשובות (תמיד)': '✅ Multiple choice (always)', '🔗 התאמה בקו': '🔗 Match with a line', '🧩 חידות': '🧩 Riddles', '🔤 סידור אותיות': '🔤 Letter order', '🎁 זיכרון (בונוס)': '🎁 Memory (bonus)', 'להזמין חברים לאפליקציה': 'Invite friends to the app', '📋 העתקת ההזמנה': '📋 Copy the invitation', '💌 להזמין חברים עם התרגול הזה': '💌 Invite friends with this practice set', '💌 הזמנה ל-Study for fun': '💌 Invite to Study for fun', 'החברים נכנסים לאפליקציה והתרגול כבר מחכה לילדים שלהם · הם לא רואים את הילדים שלך': "Your friends join the app and the practice set is waiting for their kids · they don't see your kids", '🏁 המבחן עבר': '🏁 Test is over', '⭐ הושלם': '⭐ Completed', 'ממוקד': 'Focused', 'תרגול ממוקד': 'Focused practice', 'סיימת את כל התרגולים!': 'You finished all the practice sets!', 'אפשר לשחק שוב למטה ב"סיימתי"': 'You can play again below in "Done"', 'מוסיפים תרגול מהקטלוג 📚': 'Add a practice set from the catalog 📚', 'מילאנו את הנושאים לחיזוק. אפשר גם לצרף תמונה של שאלות לדוגמה ולהמשיך.': 'We filled in the topics to strengthen. You can also attach a photo of sample questions and continue.', '🌟 אין טעויות פתוחות': '🌟 No open mistakes', '✗ ענה/תה:': '✗ Answered:', '✓ התשובה:': '✓ Answer:', '✗ טעות': '✗ Mistake', '🎁 בונוס: משחק הזיכרון': '🎁 Bonus: memory game', '🎁 כל הכבוד על משחק הבונוס!': '🎁 Well done on the bonus game!', '🎁 משחק הזיכרון (בונוס)': '🎁 Memory game (bonus)', 'הופכים קלפים ומוצאים כל שאלה עם התשובה שלה · בונוס – לא נספר בהתקדמות': 'Flip cards and match each question with its answer · bonus – not counted in progress', '🔊 הקראה': '🔊 Read aloud', '▶️ המשך': '▶️ Continue', 'בוחרים מקצוע': 'Choose a subject', 'תרגול מוכן': 'Ready practice set', '‹ כל המקצועות': '‹ All subjects', '✔️ סמנו את הנושאים שבמבחן': '✔️ Tick the topics in the test', 'בחירת הכול': 'Select all', '👆 סמנו לפחות נושא אחד': '👆 Tick at least one topic', 'תרגולים מוכנים לפי תוכנית משרד החינוך': 'Ready practice sets by the national curriculum', 'למי?': 'For whom?', 'לא נלמד כמקצוע': 'Not taught as a subject', 'בקרוב': 'Soon', '✨ לבנות תרגול לפי הנושאים האלה': '✨ Build a practice set on these topics', 'עוד אין תרגולים מוכנים': 'No ready practice sets yet', '📋 הנושאים מתוכנית הלימודים נוספו – אפשר לערוך': '📋 The curriculum topics were added – you can edit them', 'תרגולים שהורים הציעו. בודקים, ומאשרים כדי שיופיעו בקטלוג לכולם.': 'Practice sets parents suggested. Review them and approve to show them in the catalog for everyone.', '📷 להוסיף שאלות מדפי עבודה': '📷 Add questions from worksheets', '📷 להוסיף שאלות מדפי עבודה או מצגת': '📷 Add questions from worksheets or slides', '⏳ עדיין כותבים את השאלות הקודמות – זה לוקח 2–5 דקות. אפשר להמשיך באפליקציה.': '⏳ Still writing the previous questions – it takes 2–5 minutes. You can keep using the app.', '2–5 דקות – אפשר להמשיך באפליקציה': '2–5 minutes – you can keep using the app', '⚠️ הקובץ גדול מדי (עד 6MB). אפשר לשמור חלק מהעמודים כ-PDF נפרד או לצלם את הדפים.': '⚠️ The file is too big (up to 6MB). Save some of the pages as a separate PDF, or take photos of the pages.', 'פרק חדש לפי הדפים': 'New chapter from the worksheets', '⏳ בונים את התרגול…': '⏳ Building the practice set…', 'זה לוקח בערך 5–15 דקות. אפשר לסגור את האפליקציה ולכבות את המסך – הבנייה ממשיכה, והתרגול יופיע בכרטיס של הילד כשיהיה מוכן.': 'This takes about 5–15 minutes. You can close the app and turn the screen off – the build goes on, and the practice set will appear on the kid\'s card when it is ready.', '⏳ שולחים את החומר…': '⏳ Sending the material…', 'רגע – לא לסגור את האפליקציה עד שהחומר נשלח.': 'One moment – please keep the app open until the material is sent.', '✓ התרגול מוכן': '✓ The practice set is ready', 'החיבור נקטע בזמן השליחה. אם הבנייה כבר התחילה, היא ממשיכה בשרת והתרגול יופיע בכרטיס של הילד.': 'The connection dropped while sending. If the build already started, it goes on on the server and the practice set will appear on the kid\'s card.', '✓ לסגור ולהמשיך באפליקציה': '✓ Close and keep using the app', '✕ לבטל את הבנייה': '✕ Cancel the build', 'לבטל את הבנייה?': 'Cancel the build?', 'התרגול לא ייבנה, ומה שכבר נכתב יימחק.': 'The practice set will not be built, and what was written so far is discarded.', 'ביטול הבנייה': 'Cancel build', 'להמשיך לבנות': 'Keep building', '⚠️ הבנייה נעצרה': '⚠️ The build stopped', '🏠 למסך הבית': '🏠 Home', 'להציע לקטלוג': 'Suggest for the catalog', 'הצעות לקטלוג': 'Catalog suggestions', '📤 הצעות לקטלוג': '📤 Catalog suggestions', 'להציע את התרגול לקטלוג?': 'Suggest this practice set for the catalog?', 'נבדוק אותו, ואם יתאים הוא יופיע בקטלוג לכל ההורים. בלי שם הילד ובלי פרטים אישיים.': 'We will check it, and if it fits it will appear in the catalog for all parents – without the kid\'s name or personal details.', 'שליחה': 'Send', '📤 נשלח לבדיקה – תודה!': '📤 Sent for review – thank you!', '👁 לבדוק': '👁 Review', '✓ לאשר לקטלוג': '✓ Approve', '✕ לדחות': '✕ Reject', 'אין הצעות חדשות': 'No new suggestions', 'לדחות את ההצעה?': 'Reject the suggestion?', 'דחייה': 'Reject', '📷 דפי עבודה': '📷 Worksheets', 'לא חובה: השאלות שיתווספו ייבנו לפי הדפים': 'Optional: new questions will follow the worksheets', 'ניקוי': 'Clear', 'משתמשים רשומים': 'Registered users', '👥 משתמשים רשומים': '👥 Registered users', 'רק פרטי החשבון: שם, אימייל ותאריכים. בלי ילדים, תרגולים או התקדמות.': 'Account details only: name, email and dates. No kids, practice sets or progress.', 'הורים רשומים': 'Registered parents', 'חדשים השבוע': 'New this week', 'פעילים השבוע': 'Active this week', 'טלפונים של ילדים': 'Kid phones', '🗃️ מאגר השאלות': '🗃️ Question bank', 'שאלות במאגר': 'Questions in the bank', 'נוספו החודש': 'Added this month', 'לא נכנסו (קשורות למשפחה)': 'Left out (tied to a family)', 'יצאו (ההורה שינה או מחק)': 'Taken out (the parent changed or deleted it)', 'הצטרפות': 'Joined', 'כניסה אחרונה': 'Last sign-in', 'תרגולים החודש': 'Sets this month', 'עריכת התרגול': 'Edit practice set', '✏️ מצב עריכה': '✏️ Editing', '✓ סיום עריכה': '✓ Done editing', '➕ עוד 6 שאלות': '➕ 6 more questions', '🗑 להסיר את הפרק': '🗑 Remove chapter', '➕ פרק לנושא חדש': '➕ Chapter for a new topic', 'למשל נושא שנוסף למבחן': 'e.g. a topic added to the test', 'שם הנושא': 'Topic name', 'הוספה': 'Add', 'להסיר את הפרק?': 'Remove the chapter?', 'הסרה': 'Remove', '✏️ פותחים פרק כדי לערוך': '✏️ Open a chapter to edit it', '👩 למסך ההורה': '👩 Parent screen', '🏠 המשפחה שלי': '🏠 My family', 'יומן תקלות': 'Error log', '🧾 יומן תקלות': '🧾 Error log', 'אין תקלות 🎉': 'No errors 🎉', 'המשפחה והמבוגרים': 'Family & adults', 'קטלוג תרגולים': 'Practice catalog', 'שפה': 'Language', 'חזרה למצב הורה': 'Back to parent mode', 'מדיניות פרטיות': 'Privacy policy', 'התנתקות': 'Sign out', 'יציאה מהמשפחה': 'Leave the family', 'אפשרויות לתרגול': 'Practice options', 'לשלוח להורה אחר': 'Send to another parent', 'תחרות בין הילדים': 'Competition between the kids', 'בדיקת התשובות': 'Answer check', 'מחיקת התרגול': 'Delete the practice set', 'שינוי שם': 'Rename', 'השם שיופיע לילד/ה ולכם': 'The name you and your kid will see', 'שם התרגול': 'Practice name', '✓ השם נשמר': '✓ Name saved', 'למחוק את התרגול?': 'Delete the practice set?', 'התרגול וההתקדמות בו יימחקו מהאפליקציה.': 'The practice set and its progress will be deleted from the app.', 'מחיקה': 'Delete', '➕ ילד/ה': '➕ Kid', 'תפריט': 'Menu', 'אפשרויות': 'Options', 'מי נכנס/ת?': 'Who is it?', 'אני ילד/ה': "I'm a kid", 'נכנסים עם הקישור מההורה': 'Use the link from your parent', 'אני הורה': "I'm a parent", 'כניסה עם Google': 'Sign in with Google', '🔗 צריך את הקישור האישי שלך': '🔗 You need your personal link', 'ההורה שולח/ת אותו בוואטסאפ מהאפליקציה. לוחצים עליו, ומשחקים. בלי סיסמה ובלי Google.': 'Your parent sends it from the app on WhatsApp. Tap it and play – no password, no Google.', '🎁 כשהבנייה תיפתח: 3 תרגולים חדשים בחודש לכל משפחה בחינם, וכל תרגול נוסף 5 ₪.': '🎁 When building opens: 3 new practice sets a month per family for free, and 5 ₪ for each extra one.', 'בניית תרגולים חדשים עצרה לחודש הזה. אפשר להוסיף תרגול מוכן מהקטלוג.': 'Building new practice sets is paused for this month. You can add a ready practice set from the catalog.', 'בניית תרגולים חדשים עצרה לחודש הזה. נסו שוב בחודש הבא.': 'Building new practice sets is paused for this month. Try again next month.', 'בניית תרגולים חדשים עצרה להיום. אפשר להוסיף תרגול מוכן מהקטלוג, או לנסות שוב מחר.': 'Building new practice sets is paused for today. You can add a ready practice set from the catalog, or try again tomorrow.', 'בניית תרגולים חדשים עצרה להיום. נסו שוב מחר.': 'Building new practice sets is paused for today. Try again tomorrow.', 'הבנייה ארוכה מהרגיל ונעצרה. אפשר לנסות שוב עם פחות פרקים.': 'The build took too long and stopped. Try again with fewer chapters.', '🎯 נושאים': '🎯 Topics', '❓ שאלות לחזרה': '❓ Questions to review', '🔤 מילים לחיזוק': '🔤 Words to strengthen', 'לחזק': 'Strengthen', 'כמעט שם': 'Almost there', 'שולט/ת': 'Got it', 'מעט נתונים': 'Little data', '🎯 לחזק = פחות מ-60% · כמעט שם = עד 80% · שולט/ת = 80% ומעלה': '🎯 Strengthen = under 60% · Almost there = up to 80% · Got it = 80% and up', 'בטוח שברצונך להתנתק?': 'Are you sure you want to sign out?', 'כדי לחזור צריך להתחבר שוב עם Google. הנתונים נשמרים.': 'To come back, sign in again with Google. Your data is saved.', 'התנתקות': 'Sign out', 'לצאת מהמשפחה הזו?': 'Leave this family?', 'לא תראו יותר את הילדים והתרגולים של המשפחה. אפשר לחזור רק עם הזמנה חדשה.': 'You will no longer see this family\'s kids and practice sets. You can only come back with a new invitation.', 'לצאת': 'Leave', '🚩 דיווח': '🚩 Report', '🗑 מחיקה': '🗑 Delete', 'מה השתנה:': 'What changed:', '✏️ תוקנה': '✏️ Fixed', '🗑 הוסרה': '🗑 Removed',
    /* one family each (4.12): opening another family only on purpose; the new parent's hint to ask for an invitation */
    'לפתוח משפחה נוספת': 'Open another family', 'לפתוח משפחה נוספת?': 'Open another family?', 'איך לקרוא למשפחה החדשה?': 'What should the new family be called?', 'משפחה נפרדת, עם ילדים, תרגולים והתקדמות משלה. השם יופיע ב-☰, כדי לעבור בין המשפחות.': 'A separate family, with its own kids, practice sets and progress. The name shows in ☰, to switch between the families.', 'לפתוח': 'Open', 'למשפחה של סבתא': "Grandma's family", 'צריך שם למשפחה': 'The family needs a name', 'אפשר עד 5 משפחות': 'Up to 5 families', 'זו משפחה נפרדת, עם ילדים, תרגולים והתקדמות משלה – הילדים של המשפחה שאתם מחוברים אליה לא יופיעו בה. בשביל הילדים שכבר כאן לא צריך משפחה נוספת. עוברים בין המשפחות מ-☰.': "This is a separate family, with its own kids, practice sets and progress – the kids of the family you are connected to won't appear in it. You don't need another family for the kids who are already here. Switch between families from ☰.", 'בן/בת הזוג כבר משתמשים באפליקציה? בקשו מהם הזמנה במקום לפתוח משפחה חדשה.': 'Does your partner already use the app? Ask them for an invitation instead of opening a new family.',
    'ניהול משפחות': 'Manage families', 'בבעלותי': 'Mine', 'הוזמנתי': 'Invited', 'ילד אחד': 'One kid', 'תרגול אחד וכל ההתקדמות': 'One practice set and all the progress', 'טלפון אחד של ילד יתנתק': "One kid's phone will be disconnected", 'מבוגר אחד יאבד גישה': 'One adult will lose access', 'מכסת הבנייה החודשית לא משתנה. אי אפשר לבטל.': "The monthly build quota does not change. This can't be undone.", 'שם המשפחה': "The family's name", 'צריך להתחבר שוב': 'Sign in again', 'כדי למחוק משפחה עם ילדים או תרגולים צריך להתחבר שוב, ואז למחוק.': 'To delete a family with kids or practice sets, sign in again, then delete.', 'ניהול משפחות ›': 'Manage families ‹', 'המשפחות שלי': 'My families', 'לכל משפחה ילדים, תרגולים והתקדמות משלה.': 'Each family has its own kids, practice sets and progress.', 'הוזמנתי למשפחה': 'Invited to this family', 'פתוחה עכשיו': 'Open now', '＋ לפתוח משפחה נוספת': '＋ Open another family', 'למי שמתרגל עם ילדים משני בתים': 'For practising with kids from two homes', 'שינוי שם': 'Rename', 'מחיקת המשפחה': 'Delete the family', 'לצאת מהמשפחה': 'Leave the family', 'המשפחה לא נמחקת – רק אתם יוצאים ממנה.': 'The family is not deleted – only you leave it.', 'שם חדש למשפחה': 'A new name for the family', 'השם מופיע ב-☰ ובמסך המשפחות, לכל המבוגרים במשפחה.': 'The name shows in ☰ and on the families screen, for all the adults in the family.', '✓ השם נשמר': '✓ Name saved', 'יצאת מהמשפחה': 'You left the family', 'זו המשפחה היחידה שלכם': 'This is your only family', 'אי אפשר למחוק אותה כאן. כדי למחוק הכול – מוחקים את החשבון.': "It can't be deleted here. To delete everything, delete the account.", 'למחיקת החשבון': 'To delete the account', 'למחוק את המשפחה הריקה?': 'Delete the empty family?', 'אין בה ילדים, תרגולים או מבוגרים נוספים.': 'It has no kids, practice sets or other adults.', 'למחוק את המשפחה?': 'Delete the family?', 'השם לא תואם': "The name doesn't match", 'המשפחה לא נמחקה.': 'The family was not deleted.', 'המשפחה לא נמחקה': 'The family was not deleted', '✓ המשפחה נמחקה': '✓ The family was deleted',
    'העלאת תמונות לא זמינה כאן – הדביקו את הטקסט של הדפים.': "Photo upload isn't available here – paste the text of the pages.",
    'בגרסה המלאה האפליקציה תקרא רק את העמודים שציינתם. באב-הטיפוס היא לא יכולה לפתוח קישורים – צלמו את העמודים או הדביקו את השאלות.':
      "The app reads only the pages you list. It can't open links here – take photos of the pages or paste the questions.",
    'נקודות: 10 לכל תרגול שהושלם (עד 5 ביום, כדי לעודד תרגול בריא ולא מרתון), ו-5 לכל גביע יומי. תרגול בלי אף תשובה נכונה או עם פחות מ-30% הצלחה לא מזכה בנקודות – ולא מוצג.':
      'Points: 10 per completed round (up to 5 a day, to encourage healthy practice rather than a marathon), and 5 per daily trophy. A round with no right answers or under 30% success earns no points – and is not shown.',
    'הצגת ילדים לדוגמה (לראות איך הטבלה נראית עם קבוצה)': 'Show example kids (to see the table with a group)',
    'כשהורים נוספים שקיבלו את התרגול יפעילו תחרות, הילדים שלהם יופיעו כאן (בגרסה המלאה, דרך השרת).': 'When other parents who got this practice set turn on competition, their kids will show up here.',
    // first-run welcome screens
    "שלחנו קישור ל": "We sent a link to",
    "📧 אין לי Google – כניסה עם מייל": "📧 No Google? Sign in with email", "כניסה עם Apple": "Sign in with Apple", "חזרה למצב הורה": "Back to parent mode", "כניסה כהורה בטלפון הזה?": "Sign in as a parent on this phone?", "הקישור של הילד יוסר מהטלפון הזה (ההתקדמות שלו נשמרת). כדי שהילד ישחק כאן שוב – פותחים שוב את הקישור שלו.": "The kid's link will be removed from this phone (their progress is kept). For the kid to play here again, open their link again.", "כניסה כהורה": "Sign in as a parent", "הגיע הזמן לתרגל! 🌟 תחנה חדשה מחכה לך במפה": "Time to practise! 🌟 A new station is waiting on your map", "לקבל תזכורת לתרגל כל יום?": "A reminder to practise every day?", "תזכורת קטנה כל יום ב-17:00, כדי לא לפספס תחנה.": "A small reminder every day at 5 pm, so you never miss a station.", "כן, תזכירו לי": "Yes, remind me", "לא עכשיו": "Not now", "המייל שלך": "Your email", "שליחת קישור כניסה": "Send a sign-in link", "נשלח קישור למייל. לוחצים עליו – ונכנסים. בלי סיסמה.": "We email you a link. Tap it and you're in. No password.", "צריך כתובת מייל תקינה": "A valid email address is needed", "לאיזה מייל נשלח הקישור?": "Which email was the link sent to?", "פותחים את המייל": "Open the email", "בטלפון הזה": "on this phone", "ולוחצים על הקישור. לא הגיע? בודקים בספאם.": "and tap the link. Not there? Check spam.",
    "👆 לוחצים על מילה כדי לראות מאיזו שאלה היא": "👆 Tap a word to see the question it came from",
    "אין משחקים בטווח הזה": "No games in this range", "עוד אין תרגולים": "No practice sets yet", "＋ תרגול": "＋ Practice set",
    "אפשר לבחור כמה ילדים": "You can choose several kids",
    "מעקב": "Progress", "תרגול חדש": "New practice set", "משתמשים": "Users", "הבית שלי": "My home", "למסך ההורה": "Parent screen", "ניהול": "Admin", "בונים תרגול": "Building", "הדמות שלי": "My character", "‹ חזרה": "‹ Back", "⋯ עוד": "⋯ More", "✎ עריכת פרטי הילד": "✎ Edit the kid's details", "👦 תצוגת ילד": "👦 Kid's view", "ניווט": "Navigation",
    "פעולות נוספות": "More actions", "↺ איפוס ההתקדמות": "↺ Reset progress", "איפוס": "Reset", "צריך שם": "A name is needed", "התרגולים נשארים, אבל ההתקדמות, הגביעים והטעויות יתחילו מחדש.": "The practice sets stay, but progress, trophies and mistakes start over.", "הילד/ה, התרגולים וכל ההתקדמות יימחקו. אי אפשר לבטל.": "The kid, the practice sets and all the progress will be deleted. This cannot be undone.",
    "חזרה על הכול": "Review everything", "כמעט מושלם!": "Almost perfect!", "לוחצים על שאלה, ואז על התשובה שלה": "Tap a question, then its answer", "הצליל כבוי – לוחצים על 🔇 כדי להדליק": "Sound is off – tap 🔇 to turn it on", "הצליל כבוי – לוחצים על 📳 עד שמופיע 🔊": "Sound is off – tap 📳 until 🔊 shows", "צליל ורטט": "Sound and vibration", "רטט בלבד": "Vibration only", "שקט": "Silent", "למבוגרים: כמה זה": "For grown-ups: what is", "ועוד": "and", "תוקנו": "fixed",
    "מזמינים מבוגרים נוספים": "Invite other adults too",
    "שאלת חזרה": "Review question",
    "ניתן לבחור מקטלוג התרגולים הקיים בהתאם לכיתה, המקצוע הרלוונטי והחומר הספציפי שתרצו לתרגל": "Pick from the ready practice catalog by grade, subject and the specific material you want to practise", "התרגולים שלנו בנויים על בסיס החומר המפורסם של משרד החינוך": "Our practice sets are based on the material published by the Ministry of Education", "ניתן לבנות תרגול ממוקד: מצלמים דף עבודה ואנחנו בונים ממנו תרגול": "You can build a focused set: take a photo of a worksheet and we build a practice set from it", "אפשר לשתף גם גורמים נוספים למעקב – סבא וסבתא, מורה או מלווה – בקישור הזמנה משלהם": "You can also invite others to follow along – grandparents, a teacher or a helper – each with their own invitation link", "📍 ☰ ← 👨‍👩‍👧 המשפחה והמבוגרים ← ＋ הזמנת מבוגר": "📍 ☰ → 👨‍👩‍👧 Family & adults → ＋ Invite an adult",
    "ברוכים הבאים": "Welcome", "כאן הילדים מתרגלים דרך משחקים, ואתם רואים איך הם מתקדמים": "Here kids practise through games, and you see how they are doing", "מוסיפים ילד ובוחרים תרגול": "Add a kid and pick a practice set", "בוחרים כיתה ונושא מקטלוג התרגולים המוכנים, או מצלמים דף עבודה, ואנחנו בונים ממנו תרגול": "Pick a grade and topic from the ready practice catalog, or take a photo of a worksheet and we build a practice set from it", "📍 ☰ ← 📚 קטלוג תרגולים ← בוחרים כיתה ומסמנים נושאים ✔": "📍 ☰ → 📚 Practice catalog → pick a grade and tick topics ✔", "שולחים לילד קישור": "Send your kid a link", "לכל ילד יש קישור אישי לטלפון, בלי סיסמה. הילד מתקדם במסלול של תחנות ומשחקים": "Each kid has a personal phone link, no password. The kid moves along a road of stations and games", "📍 ☰ ← 👨‍👩‍👧 המשפחה והמבוגרים ← 🔗 לשלוח ל…": "📍 ☰ → 👨‍👩‍👧 Family & adults → 🔗 Send to…", "עוקבים ומחזקים": "Follow up and strengthen", "רואים מה הילד יודע ואיפה טעה. בלחיצה אחת בונים תרגול חיזוק ממוקד": "See what your kid knows and where they went wrong. One tap builds focused practice", "אחר כך": "Later", "אחר כך – להציג שוב בכניסה הבאה": "Later – show again next time", "את כל ההסברים אפשר למצוא בכל זמן במדריך למשתמש: ☰ ← 📖 מדריך למשתמש": "You can find all of this any time in the user guide: ☰ → 📖 User guide", "יאללה, מתחילים": "Let's start",
    /* a build: a lost connection, a slow answer */
    "החיבור נקטע – הטלפון ננעל או שהאפליקציה עברה לרקע. אפשר להמשיך מאותה נקודה.": "The connection was cut – the phone locked or the app went to the background. You can go on from the same point.", "ה-AI לא ענה בזמן. אפשר להמשיך מאותה נקודה.": "The AI didn't answer in time. You can go on from the same point.",
    /* the teacher area (stage 2): parents' consent */
    "הורה חתם/ה": "Parent signed", "לאשר": "Approve", "רוצים לעקוב אחרי ההתקדמות? (בקרוב": "Want to follow the progress? (soon", "הוספת תלמיד/ה (טופס מודפס": "Add a student (paper form", "הקישור פתוח": "The link is open", "הרשימה וההסכמות בלשונית התלמידים": "the list and the consents are in the Students tab", "מזמין/ה את ילדכם להצטרף לקבוצה. קראו את המכתב, מלאו את הפרטים וחתמו למטה.": "invites your child to join the group. Read the letter, fill in the details and sign below.", "שם ההורה": "Parent's name", "טלפון או מייל": "Phone or email", "רשות": "optional", "נועה כ": "Noa K", "שם פרטי + אות ראשונה של שם המשפחה": "First name + first letter of the family name", "קראתי, ואני מסכימ/ה שילדי/ילדתי יצטרף/תצטרף לקבוצה לפי מה שכתוב במכתב.": "I have read this, and I agree that my child will join the group as described in the letter.", "חתימה": "Signature", "באצבע, בתוך המסגרת": "with your finger, inside the frame", "ניקוי החתימה": "Clear the signature", "שליחה למורה": "Send to the teacher", "אחרי השליחה תקבלו קישור אישי לבדיקת הסטטוס. המורה יאשר/תאשר את הבקשה, ואז יופיע הקישור של הילד/ה.": "After sending you'll get a personal link to check the status. The teacher approves the request, and then your child's link appears.", "צריך את שם ההורה.": "The parent's name is needed.", "צריך את שם הילד/ה.": "The child's name is needed.", "צריך לסמן שקראתם ואתם מסכימים.": "Please tick that you have read and agree.", "צריך לחתום בתוך המסגרת.": "Please sign inside the frame.", "צריך למלא את השמות ולסמן שקראתם.": "Please fill in the names and tick that you have read the letter.", "המורה סגר/ה את הקישור הזה. בקשו מהמורה קישור חדש.": "The teacher closed this link. Ask the teacher for a new one.", "תוקף הקישור הזה הסתיים. בקשו מהמורה קישור חדש.": "This link has expired. Ask the teacher for a new one.", "הקישור הזה לא תקין או שהוחלף. בקשו מהמורה את הקישור העדכני.": "This link is not valid or was replaced. Ask the teacher for the current link.", "נשלחו יותר מדי בקשות מהטלפון הזה. נסו שוב בעוד שעה.": "Too many requests were sent from this phone. Try again in an hour.", "יש כרגע יותר מדי בקשות שממתינות למורה. נסו שוב מאוחר יותר.": "Too many requests are waiting for the teacher right now. Try again later.", "הקישור הזה לא נמצא.": "This link was not found.", "משהו השתבש. נסו שוב.": "Something went wrong. Try again.", "שמרו את הקישור האישי הזה": "Keep this personal link", "בו תראו מתי המורה אישר/ה, ומשם אפשר לבטל.": "It shows when the teacher approved, and you can withdraw from there.", "לשלוח לעצמי בוואטסאפ": "Send it to myself on WhatsApp", "ממתין לאישור המורה": "Waiting for the teacher's approval", "בדיקה שוב": "Check again", "ביטול הבקשה": "Withdraw the request", "המורה אישר/ה": "The teacher approved", "שליחה לילד/ה בוואטסאפ": "Send to your child on WhatsApp", "רוצים לעקוב אחרי ההתקדמות? (בקרוב)": "Want to follow the progress? (soon)", "ביטול ההסכמה": "Withdraw consent", "המורה לא אישר/ה את הבקשה": "The teacher didn't approve the request", "אפשר לפנות למורה ישירות.": "You can contact the teacher directly.", "הבקשה בוטלה": "The request was withdrawn", "ההסכמה בוטלה": "The consent was withdrawn", "הקישור של הילד/ה כבר לא פעיל, וההתקדמות בקבוצה נמחקה.": "Your child's link no longer works, and the progress in the group was deleted.", "לבטל את הבקשה?": "Withdraw the request?", "לבטל את ההסכמה?": "Withdraw consent?", "הבקשה תימחק, והחתימה לא תישמר.": "The request will be deleted, and the signature not kept.", "הקישור של הילד/ה יפסיק לעבוד, וההתקדמות בקבוצה תימחק.": "Your child's link will stop working, and the progress in the group will be deleted.", "חיבור לתלמיד/ה קיים/ת": "Attach to a student", "דיגיטלי": "Digital", "נייר": "Paper", "ממתין": "Waiting", "הוספת תלמיד/ה (טופס מודפס)": "Add a student (paper form)", "לאיזה תלמיד/ה?": "Which student?", "הוצאה מהקבוצה": "Take out of the group", "עוד אין הסכמה.": "No consent yet.", "סימון: התקבל טופס חתום": "Mark: signed form received", "טופס חתום": "Signed form", "גרסת מכתב": "letter v", "הקישור של התלמיד/ה יפסיק לעבוד, וההתקדמות בקבוצה תימחק.": "The student's link will stop working, and the progress in the group will be deleted.", "הוצאה": "Take out", "התקבל טופס חתום": "Signed form received", "שם ההורה שחתם/ה": "Name of the parent who signed", "תאריך החתימה": "Date signed", "תלמיד/ה חדש/ה": "New student", "שם התלמיד/ה": "Student's name", "התקבל טופס הסכמה חתום": "A signed consent form was received", "בלי טופס חתום התלמיד/ה ממתין/ה, ואין לו/ה קישור.": "Without a signed form the student is waiting, and has no link.", "שם ההורה ותאריך": "The parent's name and the date", "אפשר עד 40 תלמידים בקבוצה": "Up to 40 students in a group", "הבקשה כבר טופלה": "The request was already handled", "קישור אחד לכל ההורים בקבוצה. כל הורה קורא את מכתב ההסכמה, חותם/ת, ואתם מאשרים כל בקשה.": "One link for all the parents in the group. Each parent reads the consent letter and signs, and you approve each request.", "הקישור סגור – הורים לא יכולים לשלוח בקשות": "The link is closed – parents can't send requests", "שליחה לקבוצת ההורים": "Send to the parents' group", "קישור חדש": "New link", "סגירת הקישור": "Close the link", "פתיחת הקישור": "Open the link", "טופס להדפסה": "Printable form", "ליצור קישור חדש?": "Make a new link?", "הקישור הקודם יפסיק לעבוד. בקשות שכבר נשלחו נשארות.": "The old link will stop working. Requests already sent stay.", "סיבה (לא חובה) – ההורה יראה אותה:": "A reason (optional) – the parent will see it:", "בניית AI למורים – בקרוב": "AI building for teachers – soon", "בניית AI למורים – בקרוב.": "AI building for teachers – soon.",
    /* the teacher area (stage 1) */
    "אני מורה": "I'm a teacher", "איך תשתמשו באפליקציה?": "How will you use the app?", "מורה לכיתה": "Class teacher", "כיתה שלמה, עד 40 תלמידים": "A whole class, up to 40 students", "מורה פרטי/ת": "Private tutor", "התלמידים הפרטיים שלי": "My private students", "אותם מסכים לשניהם. אפשר לפתוח כמה קבוצות.": "The same screens for both. You can open several groups.", "🏫 קבוצה חדשה": "🏫 New group", "🧑‍🏫 קבוצה חדשה": "🧑‍🏫 New group", "שם הקבוצה": "Group name", "ד'2 – חשבון": "Grade 4, class 2 – Math", "התלמידים שלי": "My students", "מקצוע": "Subject", "✓ פתיחת הקבוצה": "✓ Open the group", "פתיחת הקבוצה": "Open the group", "› חזרה": "› Back", "צריך שם לקבוצה": "The group needs a name", "לא הצלחנו לפתוח את הקבוצה": "We couldn't open the group", "עוד אין תלמידים": "No students yet", "שולחים להורים קישור אחד, הם מאשרים את ההשתתפות של הילד/ה, ואתם מאשרים כל בקשה. רק אחרי האישור נפתח לתלמיד/ה קישור אישי.": "You send the parents one link, they agree to their child taking part, and you approve each request. Only then does the student get a personal link.", "📨 הזמנת תלמידים": "📨 Invite students", "🔜 בקרוב: קישור הסכמה להורים": "🔜 Coming soon: a consent link for parents", "הקבוצה": "The group", "תלמידים": "Students", "קבוצה": "Group", "🧒 התלמידים": "🧒 Students", "עוד אין תלמידים. הזמנת התלמידים (עם הסכמת ההורים) תגיע בקרוב.": "No students yet. Inviting students (with the parents' consent) is coming soon.", "＋ קבוצה חדשה": "＋ New group", "הקבוצות והמשפחות": "Groups and families", "המשפחות": "Families", "קבוצה חדשה": "New group", "משפחה משלי (גם הורה)": "My own family (I'm a parent too)", "⚠️ אפשר עד 10 קבוצות": "⚠️ Up to 10 groups",
    /* a kid's new link · a tutor waiting for the parent */
    "🔄 החלפת קישור": "🔄 New link", "להחליף": "Replace", "עוד רגע תראו את הילדים": "You'll see the kids soon", "ההורה צריך/ה לפתוח את האפליקציה פעם אחת – ואז הילדים שהוזמנתם אליהם יופיעו כאן.": "The parent needs to open the app once – then the kids you were invited for will show up here.",
    /* the intro screens (☰ → איך זה עובד) and the store pictures */
    "לומדים למבחן": "Study for the test", "כמו במשחק": "like a game", "תרגול לפי החומר של המבחן, עד יום המבחן – והילד פשוט נהנה": "Practice on the test material, right up to test day – and your kid simply enjoys it", "משחק כיפי": "Fun games", "תחנה = משחק אחר": "New game each stop", "החומר שלכם": "Your material", "מצלמים דף – יש תרגול": "Snap it, practise it", "מעקב להורה": "Parent tracking", "מה יודע, מה לחזק": "Strong & weak spots", "כל המשפחה": "Whole family", "אחים, סבתא, מורה": "Grandma, tutor too", "המפה של נועה": "Emma's map", "עוד 5 ימים": "5 days to go", "לילד": "For kids", "כל תחנה –": "Every station –", "משחק אחר": "a new game", "שאלות עם תמונות, זיכרון, התאמה וסידור אותיות – עם הקראה באנגלית": "Picture questions, memory, matching and spelling – with English read aloud", "זיכרון": "Memory", "התאמה": "Matching", "תחנה 3 · 6/10": "Station 3 · 6/10", "מעולה! 3 ברצף": "Great! 3 in a row", "להורה": "For parents", "מצלמים את החומר": "Snap the material", "מקבלים תרגול": "get a practice set", "דף מהמחברת, צילום של דף העבודה או PDF מהמורה – והתרגול נבנה בדיוק על מה שיהיה במבחן": "A notebook page, a photo of a worksheet or the teacher's PDF – and the practice is built on exactly what's in the test", "1. מצלמים": "1. Snap", "\"מבחן בחלוקה – עמודים 42–47\"": "\"Division test – pages 42–47\"", "2. התרגול נבנה": "2. The practice is built", "5 פרקים · 45 שאלות · בדיקה כפולה": "5 chapters · 45 questions · checked twice", "3. הילד כבר משחק": "3. Your kid is already playing", "נשלח בקישור אישי לטלפון שלו": "Sent as a personal link to their phone", "או בוחרים מוכן מהקטלוג": "Or pick a ready one from the catalog", "לשון": "Hebrew", "מגיעים מוכנים": "Ready", "ליום המבחן": "for test day", "בוחרים תאריך – והפרקים מתחלקים לבד, קצת בכל יום. בלי לחץ של הרגע האחרון": "Pick the date – the chapters spread out by themselves, a little every day. No last-minute stress", "מבחן באנגלית": "English test", "יום ה׳ · 26.11": "Thu · 26.11", "א׳": "Sun", "ב׳": "Mon", "ד׳": "Wed", "ה׳": "Thu", "ו׳": "Fri", "פרק 1": "Ch. 1", "פרק 2": "Ch. 2", "פרק 3": "Ch. 3", "פרק 4": "Ch. 4", "גביע על כל יום שעומדים ביעד": "A trophy for every day the goal is met", "ומעלה = כוכב. פחות? נשאר פתוח לתרגול": "and up = a star. Less? It stays open to practise", "שאלות מפרקים קודמים חוזרות בהמשך – כדי שהחומר לא יישכח": "Questions from earlier chapters come back later – so nothing is forgotten", "יודעים בדיוק": "Know exactly", "מה כבר יושב": "what's already solid", "נועה · כיתה ד׳": "Emma · Grade 4", "תרגלה היום · 4 ימים ברצף": "Practised today · 4-day streak", "אוצר מילים – בית": "Vocabulary – home", "מילות שאלה": "Question words", "בין האחים": "Between siblings", "שמדרבנת לתרגל": "to practise more", "לוח אלופים לאחים שמתרגלים את אותו תרגול – כל תרגול שמסיימים מוסיף נקודות. ההורה מפעיל ומכבה": "A leaderboard for siblings on the same practice set – every finished round adds points. The parent turns it on and off", "לוח אלופים לאחים שמתרגלים את אותו תרגול – כל תרגול שמסיימים מוסיף נקודות": "A leaderboard for siblings on the same practice set – every finished round adds points", "יואב": "Yoav", "תמר": "Tamar", "140 נקודות": "140 points", "110 נקודות": "110 points", "90 נקודות": "90 points", "גביע יומי = עוד 5 נקודות": "Daily trophy = 5 more points", "כולם צוברים – אף אחד לא \"מפסיד\"": "Everyone scores – nobody \"loses\"", "כל מי שמלווה": "All the helpers", "באותו מקום": "in one place", "מזמינים בקישור את בן/בת הזוג, סבא וסבתא או מורה פרטי – וכולם רואים מה לחזק": "Invite your partner, the grandparents or a private tutor with a link – and everyone sees what to strengthen", "שירה (אמא)": "Shira (Mom)", "בונה תרגולים": "Builds practice sets", "מנהלת": "Admin", "אבא": "Dad", "רואה התקדמות ומוסיף תרגולים": "Sees progress, adds practice sets", "סבתא רותי": "Grandma Ruth", "רואה את ההתקדמות": "Sees the progress", "דנה – מורה פרטית": "Dana – private tutor", "רואה רק את הילדים שנבחרו": "Sees only the kids chosen", "הזמנה בקישור – בוואטסאפ": "Invite with a link – on WhatsApp", "המורה רואה רק את התלמידים שלו – לא את שאר המשפחה": "The tutor sees only their own students – not the rest of the family", "שקט נפשי": "Peace of mind", "להורים": "for parents", "נבנה בשביל ילדים – בלי שום דבר שמסיח אותם מהלמידה": "Built for kids – nothing that distracts them from learning", "אפס פרסומות": "Zero ads", "אף פעם, לאף ילד": "Never, for any kid", "הילד לא יכול לקנות כלום": "Kids can't buy anything", "אין רכישות בטלפון של הילד": "No purchases on the kid's phone", "כניסה בקישור אישי": "A personal link to sign in", "בלי אימייל ובלי סיסמה לילד": "No email and no password for kids", "עברית ואנגלית": "Hebrew and English", "ממשק בשתי השפות": "The app in both languages", "מתחילים בחינם": "Start for free", "תרגול לפי החומר שלכם, עד יום המבחן – עם מעקב להורים": "Practice on your material, up to test day – with tracking for parents", "משחק": "Games", "ההתקדמות של נועה": "Emma's progress", "עוד 5 ימים למבחן": "5 days to the test", "דלג": "Skip", "מתחילים": "Let's start", "יאללה למפה": "To the map!", "איך זה עובד": "How it works",
  };

  /* a group's teacher: the report by topic, who needs attention, a student's card */
  Object.entries({
    'דוח הפנמה לפי נושא': 'Mastery report by topic', 'הדפסה': 'Print', 'כל המקצועות': 'All subjects', 'תקופה': 'Period', 'מאז ומעולם': 'All time',
    'רשימת נושאים': 'Topic list', 'מפה: תלמידים × נושאים': 'Map: students × topics', 'ממוצע הפנמה בקבוצה': 'Group mastery average',
    'תלמידים תרגלו בתקופה': 'students practised in this period', 'נושאים שצריכים חיזוק': 'topics to strengthen',
    'תלמידים מתקשים ביותר מנושא אחד': 'students struggling in more than one topic',
    'שולטים (80%+)': 'Mastered (80%+)', 'בדרך (60–79%)': 'On the way (60–79%)', 'מתקשים (מתחת ל־60%)': 'Struggling (under 60%)', 'עוד לא תרגלו': 'Not practised yet',
    'שולטים': 'mastered', 'בדרך': 'On the way', 'מתקשים': 'struggling', 'לא תרגלו': 'not practised', 'יציב': 'steady',
    'עוד אין תלמידים בקבוצה': 'No students in the group yet',
    'כשתלמידים יצטרפו ויתרגלו – יופיע כאן איך החומר נקלט, נושא אחרי נושא.': 'When students join and practise, you will see here how the material sank in, topic by topic.',
    'עוד אין משחקים בתקופה הזו': 'No games in this period yet',
    'כשהתלמידים יתרגלו – יופיע כאן מה כבר יושב ומה כדאי ללמד שוב.': 'When the students practise, you will see here what has sunk in and what to teach again.',
    '→ כל הנושאים': '← All topics', 'ממוצע': 'Average', 'מי צריך עזרה': 'Who needs help', 'כל מי שתרגל את הנושא כבר שולט בו 🎉': 'Everyone who practised this topic has mastered it 🎉',
    'השאלות הקשות': 'The hardest questions', 'צדקו': 'right', 'הטעות הנפוצה': 'Most common wrong answer', 'עוד אין מספיק תשובות כדי לדעת.': 'Not enough answers yet to tell.',
    'שליחת תרגול חיזוק למתקשים – עם המשימות לקבוצה': 'Sending a practice set to the strugglers – coming with group assignments',
    'תלמיד/ה': 'Student', 'ממוצע הקבוצה': 'Group average', 'ממוין לפי הממוצע, מהנמוך. לחיצה על שם פותחת את כרטיס התלמיד.': "Sorted by the average, lowest first. Tap a name to open the student's card.",
    'תרגלו': 'practised', 'ממוצע הפנמה': 'Average mastery', 'נושא': 'Topic',
    'מה דורש תשומת לב': 'What needs attention', 'נתקעו': 'Stuck', 'לא תרגלו השבוע': "Didn't practise this week", 'מתקדמים יפה': 'Doing well', 'אין': 'None',
    'לדוח לפי נושא': 'To the report by topic', 'תרגל/ה לאחרונה': 'Last practised', 'משחקים השבוע': 'games this week', 'עוד לא תרגל/ה.': "Hasn't practised yet.",
    'טעויות אחרונות': 'Recent mistakes', 'ענה/תה': 'Answered', 'התשובה': 'the answer', 'הערה פרטית (רק את/ה רואה': 'Private note (only you see it',
    'שמירת ההערה': 'Save the note', 'נשמר': 'Saved'
  }).forEach(([k, v]) => { if (!(k in T)) T[k] = v; });

  /* the teachers' intro screens (a tutor, a class teacher, a private teacher) */
  Object.entries({
    'למורה הפרטי': 'For the private teacher', 'למורה בבית הספר': 'For the school teacher',
    'השיעור ממשיך': 'The lesson goes on', 'גם אחרי שהלכתם': 'even after you leave',
    'המשפחה הזמינה אותך. מעכשיו רואים יחד מה התלמידים שלך יודעים, ונותנים תרגול כיפי עד השיעור הבא': 'The family invited you. From now on you see together what your students know, and give them fun practice until the next lesson',
    'הוזמנת כמורה': 'You were invited as a teacher', 'התלמידים שלך כאן': 'Your students are here',
    'רואים רק את התלמידים שההורה בחר': 'You see only the students the parent chose', 'אפשר להוסיף ולשנות תרגולים בעצמך': 'You can add and change practice sets yourself',
    'מגיעים לשיעור': 'Come to the lesson', 'כשכבר יודעים מה לחזק': 'already knowing what to strengthen',
    'דקה לפני השיעור רואים מה התלמיד תרגל, איפה הצליח ובאיזה נושא הוא עדיין נתקע': 'A minute before the lesson, see what the student practised, where they did well and which topic still trips them up',
    'מאז השיעור הקודם: 3 תחנות': 'Since the last lesson: 3 stations', 'נתקעת ב:': 'Stuck on:', 'נתקע/ה ב:': 'Stuck on:', 'השבוע של התלמיד/ה': "The student's week", 'התלמיד/ה': 'The student', 'כבר יושב:': 'Already solid:',
    'כך השיעור מתחיל ישר מהנקודה הנכונה': 'So the lesson starts right at the right point',
    'החומר מהשיעור': "The lesson's material", 'הופך לשיעורי בית כיפיים': 'becomes fun homework',
    'מצלמים את הדף שעבדתם עליו או מעלים PDF – והתלמיד מקבל אותו כמשחק': 'Take a photo of the page you worked on or upload a PDF – and the student gets it as a game',
    'מה לתרגל?': 'What to practise?', 'מילות שאלה + 20 מילים מעמ׳ 42': 'Question words + 20 words from p. 42', 'בשביל': 'For',
    'לבנות תרגול': 'Build a practice set', 'כל שאלה נבדקת לפני שהיא מגיעה לתלמיד': 'Every question is checked before it reaches the student',
    'התלמיד מתרגל': 'The student practises', 'גם בין השיעורים': 'between lessons too',
    'התרגול מתחלק עד יום המבחן. ההורה, את/ה והתלמיד רואים אותה התקדמות': 'The practice is spread out until the test day. The parent, you and the student see the same progress',
    'השבוע של נועה': "Emma's week", 'א׳': 'Sun', 'ב׳': 'Mon', 'ג׳': 'Tue', 'ד׳': 'Wed', 'מילות שאלה': 'Question words', 'אוצר מילים': 'Vocabulary',
    'התרגול שלך מהשיעור': 'Your practice set from the lesson', 'פחות "לא הספקתי"': 'Fewer "I didn\'t get to it"', 'יודעים אם התרגול נעשה': 'You know whether it was done',
    'ההורים רואים': 'Parents see', 'את ההשקעה שלך': 'your effort', 'ב-3 צעדים': 'in 3 steps',
    'לוקח פחות מדקה, ואפשר לחזור לכאן תמיד מהתפריט ☰': 'Takes less than a minute, and you can always come back here from the ☰ menu',
    'נכנסת מקישור ההזמנה': 'You came in from the invitation link', 'עם חשבון Google – זהו, את/ה בפנים': "With a Google account – that's it, you're in",
    'פותחים את כרטיס התלמיד': "Open the student's card", 'פותחים את כרטיסי התלמידים': "Open the students' cards", 'רואים מה כבר יושב ומה לחזק': 'See what is solid and what to strengthen',
    'מוסיפים תרגול': 'Add a practice set', 'מהקטלוג, או מצלמים את חומר השיעור': "From the catalog, or take a photo of the lesson's material",
    'לתלמידים שלי': 'To my students', 'אחר כך': 'Later', 'לפתוח קבוצה': 'Open a group',
    'כל הכיתה מתרגלת': 'The whole class practises', 'כל התלמידים שלך מתרגלים': 'All your students practise', 'ואת/ה רואה הכול': 'and you see it all',
    'פותחים קבוצה לכל כיתה ומקצוע, משתפים קישור – וההורים מצרפים את הילדים בעצמם': 'Open a group for each class and subject, share a link – and the parents add their kids themselves',
    'פותחים קבוצה לתלמידים שלך, שולחים קישור לכל הורה – וההורים מצרפים את הילדים בעצמם': 'Open a group for your students, send a link to each parent – and the parents add their kids themselves',
    'הקבוצות שלי': 'My groups', 'הקבוצות והתלמידים שלי': 'My groups and students', '👩‍🏫 תלמידים פרטיים': '👩‍🏫 Private students', '🏫 בית הספר': '🏫 School', 'קבוצה פרטית חדשה': 'New private group', '＋ קבוצה פרטית חדשה': '＋ New private group', '＋ כיתה חדשה': '＋ New class', 'עוד אין תלמידים': 'No students yet', '‹ הקבוצות': '‹ Groups', "שאלות": "questions", "משחקים": "games", "נכונות": "right", "מול שבוע שעבר": "vs last week", "תרגלו": "practised", "מה לעשות היום": "What to do today", "הכיתה במבט אחד": "The class at a glance", "דוח מלא ›": "Full report ›", "המשימה הפעילה": "The active assignment", "איפה הכיתה עומדת": "Where the class stands", "לדוח ›": "To the report ›", "הכול מסודר להיום": "All set for today", "אפשר לתת משימה חדשה": "You can give a new assignment", "משימה חדשה": "New assignment", "לאשר את הבקשות": "Approve the requests", "תזכורת להורים בוואטסאפ": "Remind the parents on WhatsApp", "לרשימה": "To the list", "משימה הבאה": "Next assignment", "שליחת תרגול ממוקד": "Send focused practice", "בקשת הצטרפות אחת מחכה": "1 join request waiting", "תלמיד/ה אחד/ת לא תרגל/ה השבוע": "1 student didn't practise this week", "שולט/ת": "Masters", "כמעט": "Almost", "צריך/ה עזרה": "Needs help", "לא תרגל/ה": "Didn't practise", "כולם בדרך הנכונה.": "Everyone is on track.", "היום אחרון": "Last day today", "נשאר יום אחד": "1 day left", "עוד משימה אחת ›": "1 more assignment ›", "מתי השיעורים?": "When are the lessons?", "קובעים לכל תלמיד/ה שיעור קבוע – ואז כאן יופיע השיעור הבא, ומה כדאי לעבוד עליו בו.": "Set a fixed lesson for each student – then the next lesson shows here, with what to work on.", "קביעת שיעור קבוע": "Set a fixed lesson", "הטעויות לשיעור": "Mistakes for the lesson", "הערה לשיעור": "Note for the lesson", "השבוע שלי": "My week", "שיעורים ›": "Lessons ›", "הזמנת תלמיד/ה ›": "Invite a student ›", "משתפר/ת": "Improving", "נתקע/ה": "Stuck", "יציב/ה": "Steady", "עוד לא תרגל/ה": "Hasn't practised yet", "הורה אחד עוד לא קיבל/ה עדכון החודש": "1 parent hasn't had an update this month", "עדכון קצר מוכן – עורכים ושולחים בוואטסאפ": "A short update is ready – edit and send on WhatsApp", "לעדכונים": "To the updates", "הכול יושב – אפשר להתקדם לחומר חדש.": "It's all solid – time for new material.", "עוד לא תרגל/ה מאז השיעור הקודם.": "Hasn't practised since the last lesson.", "עוד 2 צעדים והכיתה מתרגלת": "2 more steps and the class is practising", "עוד צעד אחד והכיתה מתרגלת": "1 more step and the class is practising", "הכול מוכן": "All ready", "פתחת את הקבוצה": "You opened the group", "מזמינים את ההורים": "Invite the parents", "ההורה קורא/ת את המכתב": "The parent reads the letter", "ממלא/ת וחותמ/ת": "Fills in and signs", "את/ה מאשר/ת – והילד/ה מקבל/ת קישור": "You approve – and the kid gets a link", "שליחה בוואטסאפ": "Send on WhatsApp", "שיתוף": "Share", "תזכורת": "Reminder", "שליחה לילד/ה": "Send to your child", "לשלוח לעצמי": "Send it to myself", "הזמנה בקישור": "Invite with a link", "תזכורת להורים": "Remind the parents", "העתקת הקישור": "Copy the link", "הקישור פתוח 30 יום · אפשר לסגור או להחליף אותו בכל רגע": "The link is open for 30 days · you can close or replace it any time", "ניהול הקישור ›": "Manage the link ›", "משימה ראשונה – מוכנה עוד לפני שהתלמידים מצטרפים": "A first assignment – ready even before the students join", "בנייה מהחומר שלכם – ניסיון אחד חינם": "Build from your material – one free try", "מה יופיע כאן בקרוב": "What will show here soon", "כל בוקר: מי נתקע, מי לא תרגל ומי התקדם – ומה כדאי לעשות היום, בלחיצה אחת.": "Every morning: who's stuck, who didn't practise and who moved ahead – and what to do today, in one tap.", "היום": "Today", "תלמידים": "Students", "משימות": "Assignments", "דוחות": "Reports", "שיעורים": "Lessons", "＋ משימה חדשה": "＋ New assignment", "＋ תרגול לתלמיד/ה": "＋ Practice for a student", "החלפת קבוצה": "Switch group", "אין בקשות ממתינות": "No waiting requests", "⚙️ הגדרות הקבוצה": "⚙️ Group settings", "משימות שנסגרו": "Closed assignments", "נסגרה": "Closed", "🗓 שיעור קבוע": "🗓 Fixed lesson", "עוד לא נקבע": "Not set yet", "＋ הוספה": "＋ Add", "השיעורים הקבועים": "The fixed lessons", "✓ היה שיעור היום": "✓ There was a lesson today", "💬 עדכון להורים": "💬 Update for the parents", "עורכים ושולחים. נשמר מתי נשלח – כדי לדעת למי עוד לא.": "Edit and send. When it was sent is kept – to know who hasn't had one.", "רק את/ה רואה": "Only you see it", "שמירה": "Save", "💤 לא תרגלו השבוע": "💤 Didn't practise this week", "השיעור הבא": "Next lesson", "תרגל/ה היום": "Practised today", "תרגל/ה אתמול": "Practised yesterday", "התלמידים": "Students", "בוקר טוב": "Good morning", "צהריים טובים": "Good afternoon", "ערב טוב": "Good evening", "בעוד שעה": "in an hour", "בעוד שעתיים": "in 2 hours", "מחר": "tomorrow", "אין טעויות מאז השיעור הקודם 🎉": "No mistakes since the last lesson 🎉", "✓ נשמר": "✓ Saved", "✓ הועתק": "✓ Copied", "קבוצה פרטית": "Private group", "כיתה": "Class", "בהזמנת המשפחה": "Invited by the family", "מורה? יש לנו אפליקציה בשבילך": "A teacher? We have an app for you", "תרגול חוויתי במקום שיעורי בית – לכיתה או לתלמידים פרטיים. רואים מי תרגל, מי נתקע ומה כדאי לעשות היום.": "Engaging practice instead of homework – for a class or private students. See who practised, who is stuck and what to do today.", "לאפליקציה למורים ›": "To the teachers' app ›", "עברית": "Hebrew", "‹ היום": "‹ Today", "המשימות": "Assignments", "יום אחד ברצף": "1 day in a row", "כל הכיתה": "The whole class", 'האפליקציה למשפחות': 'The families app', 'כאן הורים מנהלים את התרגול של הילדים שלהם. הכיתות והתלמידים שלך נמצאים באפליקציה למורים.': 'Here parents manage their kids\' practice. Your classes and students are in the teachers\' app.', 'הכיתות והתלמידים שלי': 'My classes and students', 'לפתוח משפחה': 'Open a family', 'יש לי ילדים שמתרגלים': 'I have kids who practise', '› חזרה': '› Back', '‹ חזרה': '‹ Back', 'באיזו קבוצה עובדים עכשיו?': 'Which group are you working with now?', 'שלום': 'Hello', 'תלמיד/ה אחד/ת': '1 student', '＋ להוסיף גם תלמידים פרטיים': '＋ Add private students too', '＋ להוסיף גם כיתות בבית ספר': '＋ Add school classes too', 'כיתה חדשה': 'New class', 'להוסיף גם תלמידים פרטיים': 'Add private students too', 'להוסיף גם כיתות בבית ספר': 'Add school classes too', 'מורה פרטי/ת': 'Private tutor', 'מורה בבית ספר': 'School teacher', 'קבוצה פרטית': 'Private group', 'בהזמנת המשפחה': 'Invited by the family', 'כיתות שלמות, עד 40 תלמידים': 'Whole classes, up to 40 students', 'אפשר להוסיף את השני מאוחר יותר, מהתפריט.': 'You can add the other one later, from the menu.', 'תלמידים פרטיים': 'Private students', 'מורה פרטי למשפחה': 'Private tutor for a family', 'חשבון מורה': 'Teacher account', 'קבוצה אחת': '1 group', 'מורה פרטי למשפחה אחת': 'private tutor for 1 family', 'עזרה': 'Help', 'חשבון': 'Account', 'יימחקו לצמיתות: הקבוצות שלך, התלמידים, המשימות וההתקדמות שלהם – וגם המשפחה שלך באפליקציה למשפחות, אם יש. אי אפשר לשחזר.': 'Deleted for good: your groups, the students, their assignments and progress – and your family in the families app, if there is one. This cannot be undone.', 'יימחקו לצמיתות: הילדים, התרגולים, ההתקדמות והפידבק – גם מהטלפונים של הילדים, וגם הקבוצות שלך כמורה. אי אפשר לשחזר.': "Deleted for good: the kids, the practice sets, the progress and the feedback – from the kids' phones too, and your groups as a teacher. This cannot be undone.", 'למורים ולמורים פרטיים': 'For teachers and private tutors', 'ד׳2 – אנגלית': 'Grade 4, class 2 – English', 'ד׳3 – אנגלית': 'Grade 4, class 3 – English', 'ה׳1 – מדעים': 'Grade 5, class 1 – Science',
    'ד׳2': '4-2', 'ד׳3': '4-3', 'ה׳1': '5-1', 'מת׳': 'Ma', 'התלמידים שלי – אנגלית': 'My students – English', 'התלמידים שלי – מתמטיקה': 'My students – Math',
    'קישור אחד לכיתה': 'One link for the class', 'קישור אחד לכל התלמידים': 'One link for all your students', 'וההורים עושים את השאר': 'and the parents do the rest',
    'מפרסמים בקבוצת ההורים או תולים ברקוד בכיתה. כל הורה מצרף את הילד שלו וחותם באצבע – בלי להירשם': "Post it in the parents' group or hang a QR code in class. Each parent adds their own kid and signs with a finger – no sign-up",
    'שולחים את הקישור לכל הורה בוואטסאפ. כל הורה מצרף את הילד שלו וחותם באצבע – בלי להירשם': 'Send the link to each parent on WhatsApp. Each parent adds their own kid and signs with a finger – no sign-up',
    'הדפסת ברקוד': 'Print the QR code', 'שליחה בוואטסאפ': 'Send on WhatsApp', 'בקשות ממתינות': 'Waiting requests', 'אושרו': 'approved',
    'איתן ש.': 'Ethan S.', 'נגה ל.': 'Noga L.', 'ההורה: רונית ש.': 'Parent: Ronit S.', 'ההורה: דוד ל.': 'Parent: David L.', 'חתם/ה': 'signed',
    'התלמיד מתחיל לשחק רק אחרי האישור שלך': 'The student starts playing only after you approve',
    'רואים בלייב': 'See live', 'איך החומר נקלט': 'how the material sinks in',
    'הצלחות וטעויות של כל הכיתה, שאלה אחרי שאלה – ויודעים מה ללמד שוב כבר בשיעור הבא': "The whole class's successes and mistakes, question by question – so you know what to teach again in the very next lesson",
    'הצלחות וטעויות של כל התלמידים, שאלה אחרי שאלה – ויודעים מה לחזק כבר בשיעור הבא': "All your students' successes and mistakes, question by question – so you know what to strengthen in the very next lesson",
    'בלייב': 'Live', 'הצליחו בשאלה': 'Got the question right', 'מתקדמים': 'Doing well', 'התלמידים שלי': 'My students',
    'ההורים בתמונה': 'Parents in the picture', 'הפרטיות שמורה': 'privacy kept',
    'כל הורה חותם/ת על הסכמה, מקבל/ת קישור אישי לילד ויכול/ה לבטל אותה בכל רגע': "Each parent signs a consent, gets the kid's personal link and can withdraw it at any moment",
    'תלמידים לא רואים זה את זה': "Students don't see each other", 'הורה רואה רק את הילד שלו': 'A parent sees only their own kid',
    'שם פרטי ואות – בלי אימייל ובלי תמונות': 'First name and an initial – no email, no photos', 'בלי פרסומות ובלי רכישות': 'No ads, no purchases',
    'הכיתה הראשונה': 'Your first class', 'הקבוצה הראשונה': 'Your first group',
    'אפשר לעצור בכל שלב ולהמשיך אחר כך. המסך הזה תמיד זמין מהתפריט ☰': 'You can stop at any step and go on later. This screen is always in the ☰ menu',
    'פותחים קבוצה': 'Open a group', 'שם, שכבה ומקצוע – למשל "ד׳2 – אנגלית"': 'Name, grade and subject – e.g. "Grade 4, class 2 – English"',
    'שם, שכבה ומקצוע – למשל "התלמידים שלי – אנגלית"': 'Name, grade and subject – e.g. "My students – English"',
    'משתפים קישור או ברקוד': 'Share a link or a QR code', 'בקבוצת ההורים – כל הורה מצרף את הילד שלו, את/ה מאשר/ת': "In the parents' group – each parent adds their own kid, you approve",
    'שולחים קישור להורים': 'Send a link to the parents', 'כל הורה מצרף את הילד שלו, את/ה מאשר/ת': 'Each parent adds their own kid, you approve',
    'מוסיפים תרגול ראשון': 'Add a first practice set', 'שולחים שיעורי בית ראשונים': 'Send the first homework',
    'על מה שלמדתם השבוע – מהקטלוג': 'On what you learned this week – from the catalog', 'על מה שלמדתם השבוע – מהקטלוג או מהחומר שלכם': 'On what you learned this week – from the catalog or your own material',
    'שיעורי בית': 'Homework', 'שבאמת עושים': 'that really gets done', 'תרגול חוויתי': 'Engaging practice', 'במקום שיעורי בית': 'instead of homework', 'מה?': 'What?', 'למי?': 'Who?', 'מתי?': 'When?', 'מהקטלוג': 'From the catalog', 'מצילום החומר': 'From a photo of the material',
    'תרגול קיים': 'An existing set', 'כל הכיתה': 'The whole class', 'כל התלמידים': 'All students', 'קבוצת חיזוק': 'A support group', 'בחירה': 'Pick',
    'עד השיעור הבא': 'By the next lesson', 'השבוע': 'This week', 'סוף היחידה': 'End of the unit', 'לפני מבחן': 'Before a test',
    'דוח קצר להורה נכתב לבד מהנתונים – עורכים ושולחים בוואטסאפ': 'A short report for the parent writes itself from the data – edit and send on WhatsApp'
  }).forEach(([k, v]) => { if (!(k in T)) T[k] = v; });

  /* a group's assignments (stage 4) and the teacher's builds */
  Object.entries({
    'משימות': 'Assignments', 'עוד אין משימות פתוחות.': 'No open assignments yet.', 'תרגול חדש שנבנה': 'a new practice set was built', 'לתת כמשימה': 'Give as an assignment',
    'משימה חדשה': 'New assignment', 'התאריך עבר': 'Past the date', 'עד היום': 'Due today', 'עד מחר': 'Due tomorrow', 'סיימו': 'Finished', 'באמצע': 'In the middle',
    'אישי': 'personal', 'קבוצה נבחרת': 'chosen students', 'עוד לא התחילו': 'Not started yet', 'סגירת המשימה': 'Close the assignment',
    'סגירה: המשימה יורדת מראש המסך של התלמידים, והתרגול נשאר להם. מחיקה: התרגול יורד מכולם.': "Close: the assignment leaves the top of the students' screen, and they keep the practice set. Delete: the set is removed from everyone.",
    'המשימה נסגרה': 'The assignment was closed', 'למחוק את המשימה?': 'Delete the assignment?', 'התרגול יורד מכל התלמידים. ההתקדמות שלהם נשמרת בדוח.': "The set is removed from all students. Their progress stays in the report.",
    'מה': 'What', 'עד מתי': 'By when', 'מה התלמידים יתרגלו?': 'What will the students practise?', 'תרגולים מוכנים לפי כיתה ומקצוע': 'Ready practice sets by grade and subject',
    'בנייה מהחומר שלך': 'Build from your own material', 'מצלמים דף או מעלים PDF': 'Take a photo of a page or upload a PDF', 'תרגול שכבר בקבוצה': 'A set already in the group',
    'כל הקבוצה': 'The whole group', 'בחירת תלמידים': 'Choose students', 'מי שצריך חיזוק': 'Those who need strengthening', 'תלמיד/ה אחד/ת': 'One student',
    'בחרו לפחות תלמיד/ה אחד/ת': 'Choose at least one student', 'בעוד יומיים': 'In 2 days', 'עד יום שישי': 'By Friday', 'בעוד שבוע': 'In a week', 'בעוד שבועיים': 'In 2 weeks',
    'תאריך אחר': 'Another date', 'תאריך יעד': 'Due date', 'לתת את המשימה': 'Give the assignment', 'בחרו תאריך יעד': 'Choose a due date', 'המשימה נשלחה': 'The assignment was sent',
    'בחרו תרגול – הוא יינתן כמשימה': 'Pick a practice set – it will be given as an assignment', 'לא הצלחנו לפתוח את התרגול': "We couldn't open the practice set",
    'תרגול מהטעויות – משימה אישית': 'Practice from the mistakes – a personal assignment', 'עוד אין טעויות לתרגל 🎉': 'No mistakes to practise yet 🎉', 'תרגול מהטעויות': 'Practice from the mistakes',
    'מהמורה': 'From your teacher', 'חזרה': 'Review', 'כניסה למורים': 'Teachers sign in', '👨‍👩‍👧 הורה? לאפליקציה למשפחות ›': '👨‍👩‍👧 A parent? To the families app ›', '🧑‍🏫 מורה? לאפליקציה למורים ›': '🧑‍🏫 A teacher? To the teachers app ›', 'כיתה, קבוצה או תלמידים פרטיים – וגם מורה פרטי/ת שמשפחה הזמינה': 'A class, a group or private students – or a private tutor a family invited', 'הקבוצות שלי': 'My groups', 'לאפליקציה למשפחות': 'To the families app', 'לאפליקציה למורים': 'To the teachers app', 'כדאי לחזק': 'Worth strengthening', 'סיימו את התרגיל בהצלחה': 'Finished the practice set successfully', 'סיימו בהצלחה': 'Finished successfully', 'נבחרו': 'chosen', 'קבוצה': 'Group',
    'שולחים תרגול על מה שלמדתם היום בכיתה – כמשחק – ורואים מי עשה': 'Send practice on what you learned in class today – as a game – and see who did it',
    'שולחים תרגול על מה שלמדתם היום בשיעור – כמשחק – ורואים מי עשה': 'Send practice on what you learned in the lesson today – as a game – and see who did it',
    'אנגלית ד׳': 'English, grade 4',
    'בניית תרגולים חדשים עצרה לחודש הזה. אפשר לתת משימה מהקטלוג.': 'Building new practice sets has stopped for this month. You can give an assignment from the catalog.',
    'בניית תרגולים חדשים עצרה לחודש הזה.': 'Building new practice sets has stopped for this month.',
    'ראשון': 'Sunday', 'שני': 'Monday', 'שלישי': 'Tuesday', 'רביעי': 'Wednesday', 'חמישי': 'Thursday', 'שישי': 'Friday', 'שבת': 'Saturday'
  }).forEach(([k, v]) => { if (!(k in T)) T[k] = v; });

  /* תרגול ממוקד – focused practice: the button, the kid's card at home, "New!", the intro screen */
  Object.entries({
    'תרגול ממוקד': 'Focused practice', 'מזהים בדיוק באילו נושאים נדרש חיזוק. בלחיצת כפתור, האפליקציה בונה תרגול ייעודי שמתאים במיוחד לנושאים האלה.': 'See exactly which topics need strengthening. One tap, and the app builds a dedicated practice made just for those topics.', 'האפליקציה בונה לבד תרגול רק מהטעויות של הילד – בחינם, בלחיצה': "The app builds a practice set from your kid's mistakes only – free, in one tap",
    'תרגול ממוקד לנושאים': 'Focused practice for the topics', 'מהטעויות · מיידי, בחינם': 'From the mistakes · instant, free', 'שאלות חדשות בנושא · בנייה אחת מהמכסה': 'New questions on the topic · one build from the quota',
    'בחינם, לא מוריד בנייה מהמכסה': "Free – doesn't use a build from the quota", 'התרגול המלא נשאר': 'The full practice stays', 'ליצור': 'Create',
    'לחיצה על נושא – השאלות שבהן טעה/תה': 'Tap a topic – the questions with mistakes', 'בנייה לפי הנושאים לחיזוק': 'Built for the topics to strengthen', 'עבר לתרגול ממוקד': 'moved to focused practice',
    'נבנה לבד מהטעויות – רק מה שעוד לא יושב': "Built from the mistakes – only what isn't solid yet",
    'ההורה רואה את ההתקדמות של כל ילד. הילד רואה מה לחזק – ומתרגל את זה בלחיצה': 'The parent sees each kid\'s progress. The kid sees what to strengthen – and practises it in one tap',
    'לחיזוק': 'To strengthen', 'תרגול ממוקד · רק את אלה': 'Focused practice · just these', 'התרגול הסתיים?': 'Practice set done?', 'עכשיו מחזקים בדיוק': 'now strengthen exactly', 'את מה שחסר': "what's missing",
    'במסך המעקב רואים מה כבר יושב ומה עוד לא – ובלחיצה אחת בונים תרגול ממוקד רק על זה, בקצב של הילד': "The progress screen shows what's solid and what isn't yet – and one tap builds focused practice on just that, at your kid's pace",
    'הושלם': 'Done', 'שולטת': 'mastered', 'מוכן מיד, ולא מנצל בנייה חודשית': "Ready at once – doesn't use a monthly build", 'מתרגלים': 'Practise', 'עוקבים': 'Follow', 'ממקדים': 'Focus', 'שוב': 'Again',
    'התרגול הסתיים!': 'Practice set done!', 'המבחן עבר!': 'The test is over!', 'לראות את ההתקדמות': 'See the progress', 'אחר כך': 'Later', '🌟 הכול יושב!': '🌟 All solid!', 'לתרגול חדש מהקטלוג': 'A new set from the catalog',
    'עד יום המבחן': 'right up to test day', 'מצלמים את דף החומר ובוחרים תאריך – והתרגול מתחלק לבד, קצת בכל יום': 'snap the material, pick the test date – and the practice spreads itself out, a little each day',
    'אנגלית · ': 'English · ', '5 פרקים · נבנה מהצילום': '5 chapters · built from the photo', 'מבחן · יום ה׳': 'Test · Thu', 'או בוחרים תרגול מוכן מהקטלוג – בלי לחכות': 'Or pick a ready practice set from the catalog – no waiting', 'תרגול שנבנה בדיוק לפי הצרכים שלכם:': 'Practice built exactly around your needs:', 'או תרגול מוכן מהקטלוג': 'Or a ready set from the catalog', 'לכל כיתה · נבנה ונבדק על ידי הצוות שלנו': 'Every grade · built and checked by our team', 'מוסיפים בלחיצה – והילד מתחיל לשחק מיד': 'Add it in one tap – and your kid starts playing right away', 'לשון': 'Hebrew', '30 הימים האחרונים': 'The last 30 days', 'הכי חשוב עכשיו:': 'Most important now:', 'תזכורת בוואטסאפ': 'WhatsApp reminder', 'פירוט ›': 'Details ›', 'עוד אין תרגולים': 'No practice sets yet', '🌟 הכול יושב – כל הכבוד': '🌟 All is well – great job', 'תרגול חדש מהקטלוג': 'A new set from the catalog', '🏅 לוח האלופים': '🏅 Leaderboard', 'הסתיימו': 'Finished', 'תרגול ממוקד לנושאים': 'Focused practice for the topics', 'מהטעויות · מיידי, בחינם': 'From the mistakes · instant, free', 'שאלות חדשות בנושא · בנייה אחת מהמכסה': 'New questions on the topic · one build from the quota',
    'בחינם, לא מוריד בנייה מהמכסה': "Free – doesn't use a build from the quota", 'התרגול המלא נשאר': 'The full practice stays', 'ליצור': 'Create',
    'לחיצה על נושא – השאלות שבהן טעה/תה': 'Tap a topic – the questions with mistakes', 'מה לחזק': 'What to strengthen', 'מה הצבעים אומרים': 'What the colours mean', 'לחזק = מתחת ל-60% · כמעט שם = עד 80% · יושב טוב = 80% ומעלה': 'Strengthen = under 60% · almost there = up to 80% · sits well = 80% and up', '🌟 אין נושאים לחזק': '🌟 No topics to strengthen', 'לחיצה על מילה – באיזה משחק טעה/תה ומה ענה/תה': 'Tap a word – in which game it was missed and what was answered', 'יושב טוב': 'Sits well', 'לראות את הטעויות': 'See the mistakes', 'ענה/תה במקום:': 'Answered instead:', 'משחק': 'Game', '(חזרה על טעויות)': '(going over mistakes)', 'עוד אין משחקים': 'No games yet', '‹ מעקב': '‹ Progress', 'עוד אין ילדים': 'No kids yet', 'טווח': 'Range', 'באפשרותך להדפיס דוח התקדמות בכל עת – בלשונית הדוחות או בהגדרות הקבוצה.': 'You can print a progress report at any time – in the reports tab or in the group\'s settings.', '🖨 הדפסת דוח התקדמות': '🖨 Print a progress report', 'הקבוצה נפתחה': 'The group is open', 'שנת הלימודים': 'School year', 'פחות מ-3': 'fewer than 3', '🔒 החומר נשלח לעיבוד אצל Anthropic. כסו שמות, תמונות פנים וציונים לפני הצילום.': '🔒 The material is sent to Anthropic for processing. Cover names, faces and grades before you take the photo.', '🗑 מחיקת הקבוצה': '🗑 Delete the group', 'כדאי להדפיס קודם דוח – אחר כך אי אפשר לשחזר.': 'Print a report first – it cannot be restored afterwards.', '🖨 הדפסת דוח לפני': '🖨 Print a report first', '🗑 למחוק את הקבוצה': '🗑 Delete the group', 'למחוק את הקבוצה לצמיתות?': 'Delete the group for good?', 'אי אפשר לשחזר.': 'It cannot be restored.', 'למחוק': 'Delete', '✓ הקבוצה נמחקה': '✓ The group was deleted', '⚠️ לא הצלחנו למחוק – נסו שוב': '⚠️ Could not delete – please try again', 'כך מובטח להורים במדיניות הפרטיות. אפשר להדפיס דוח לפני.': 'This is what the privacy policy promises the parents. You can print a report before.', '🖨 הדפסת דוח': '🖨 Print a report', '🗑 למחוק עכשיו': '🗑 Delete now', 'הטלפונים של התלמידים יתנתקו.': 'The students\' phones will be disconnected.', 'צריך להתחבר שוב ואז למחוק': 'Please sign in again, then delete',
    'רואים מה יושב': "See what's solid", 'ומחזקים בלחיצה': 'and strengthen it in a tap', '84% הצלחה': '84% success', 'תרגול ממוקד · 3 מילים': 'Focused practice · 3 words', 'אחר כך תראו מה תוקן ✓': "Later you'll see what got fixed ✓",
    'פחות מ-2 דקות, והילד כבר משחק': 'Under 2 minutes, and your kid is already playing', 'מוסיפים ילד': 'Add a kid', 'שם וכיתה – זהו': "Name and grade – that's it", 'בוחרים תרגול': 'Pick a practice set',
    'מוכן מהקטלוג, או מצלמים את החומר': 'Ready from the catalog, or snap the material', 'בוואטסאפ – והוא נכנס בלי סיסמה': 'On WhatsApp – they get in with no password',
    'בלי פרסומות': 'No ads', 'בלי רכישות לילד': 'No purchases for the kid', 'אפשר לצרף את בן/בת הזוג, סבתא או מורה': 'Add your partner, grandma or a tutor', 'אפשר לצרף את בן/בת הזוג, סבא או סבתא': 'Add your partner or the grandparents', 'אחים, סבא וסבתא': 'Siblings, grandparents', 'אחים מתחרים בכיף על כוכבים – וסבתא, סבא ובן/בת הזוג רואים את ההתקדמות': 'Siblings compete for stars, just for fun – and grandma, grandpa and your partner see the progress', 'סבא משה': 'Grandpa Moshe', 'משה': 'Moshe', 'עוד למטה': 'More below',
    "המפה של נועה · אנגלית": "Emma's map · English", 'עוד 3 ימים למבחן': '3 days to the test', 'פרק 1': 'Ch. 1', 'פרק 2': 'Ch. 2', 'פרק 4': 'Ch. 4',
    'כל תחנה – משחק אחר · כוכב = עברה את הפרק': 'Every stop is a different game · a star = chapter passed',
    'מתרגלת יחד': 'practises together', 'אחים מתחרים בכיף על כוכבים – וסבתא, בן/בת הזוג או המורה הפרטי רואים את ההתקדמות': 'Siblings compete for stars, just for fun – and grandma, your partner or the tutor see the progress',
    'לוח האלופים · אנגלית': 'Leaderboard · English', 'עוקבים ומעודדים': 'Following and cheering', 'אמא': 'Mom', 'דנה, מורה': 'Dana, tutor', 'שירה': 'Shira', 'רותי': 'Ruth', 'דנה': 'Dana',
    'מזמינים בקישור – בוואטסאפ': 'Invite with a link – on WhatsApp', 'בלי רכישות': 'No purchases', 'בלי אימייל לילד': 'No email for the kid',
    'חדש!': 'New!', 'רק מהטעויות של הילד': "from your kid's mistakes only", 'רואים מה תוקן – ומה עוד לחזק': "See what's fixed – and what's left to strengthen",
    'הילד משחק, והאפליקציה זוכרת כל מילה ושאלה שטעה בה': 'Your kid plays, and the app remembers every word and question they got wrong',
    'רואים מה ייכנס, לוחצים "ליצור" – ותרגול רק על הטעויות מחכה לו ראשון': 'See what goes in, tap "Create" – and practice on just the mistakes waits for them first', 'הבנתי': 'Got it', 'תוקנו': 'Fixed',
    'מילים לחיזוק': 'Words to strengthen',
    'האפליקציה בונה לבד תרגול קצר רק מהטעויות של הילד – בחינם, והתרגול המלא נשאר.': "The app builds a short practice set from your kid's mistakes only – free, and the full set stays."
  }).forEach(([k, v]) => { if (!(k in T)) T[k] = v; });

  // English for the rest of the app (docs/english-ui-fix-prompt.md, 30.11) – these replace any older entry
  Object.assign(T, {
    'המבחן עבר': 'The test is over',
    'חדש': 'New', 'עוברים משפחה…': 'Switching family…', 'בדיקה': 'Review', 'תצוגה לבדיקה בלבד': 'Preview only', 'נוסף לקטלוג': 'Added to the catalog',
    'הסר': 'Remove', 'סריקה': 'Scan', 'להוסיף': 'Add', 'מדפי העבודה': 'From the worksheets',
    'יותר מדי בקשות ברצף. חכו דקה ונסו שוב.': 'Too many requests in a row. Wait a minute and try again.',
    'אין אינטרנט – התרגול ממשיך, השמירה תושלם כשהחיבור יחזור': 'No internet – practice goes on, it will be saved when the connection is back',
    'צריך אינטרנט בשביל זה': 'This needs the internet',
    'אין חיבור כרגע. התרגול ממשיך גם בלי אינטרנט – נסו שוב כשהחיבור יחזור.': 'No connection right now. Practice goes on without the internet – try again when the connection is back.',
    'צריך אינטרנט בשביל זה – נסו שוב כשהחיבור יחזור.': 'This needs the internet – try again when the connection is back.',
    'לא ניתן אישור לשימוש ב-Claude מהדף הזה.': "Claude can't be used from this page.",
    'צריך להזין לפחות נושא אחד.': 'Enter at least one topic.',
    'לא הצלחנו לקרוא את הדפים. נסו צילום חד יותר, או נסו שוב מאוחר יותר.': "We couldn't read the pages. Try a sharper photo, or try again later.",
    'לא הצלחנו להוסיף שאלות. נסו שוב מאוחר יותר.': "We couldn't add questions. Try again later.",
    'לא הצלחנו לבנות את הפרק. נסו שוב מאוחר יותר.': "We couldn't build the chapter. Try again later.",
    'מוסיפים תמונות לשאלות…': 'Adding pictures to the questions…',
    'השאלה תוקנה, והדיווח הועבר למנהל המערכת.': "The question was fixed, and the report was sent to the app's admin.",
    'הדיווח הועבר למנהל המערכת.': "The report was sent to the app's admin.",
    'הכיתה': 'The class', 'יום': 'Day', 'שעה': 'Time', 'מההתחלה': 'From the start', 'עצירה': 'Pause',
    'בוחרים את התשובה הנכונה מתוך 4 ומתקדמים במסלול': 'Pick the right answer out of 4 and move along the road',
    'מותחים קו בין כל שאלה לתשובה הנכונה': 'Draw a line from each question to its answer',
    'מרכיבים את התשובה מאותיות – עם רמזים': 'Build the answer from letters – with hints',
    'שומעים את המילה ומסדרים את האותיות': 'Hear the word and put the letters in order',
    'בטלפון הזה הצליל כבוי באפליקציה: לוחצים 🔇 במסך המשחק כדי להפעיל': 'Sound is off in the app on this phone: tap 🔇 on the game screen to turn it on',
    'הדפדפן לא מפעיל צלילים. באייפון: הגדרות ← צלילים, ולוודא שהטלפון לא על שקט': "The browser doesn't play sounds. On iPhone: Settings → Sounds, and make sure the phone isn't on silent",
    'הטלפון לא התחיל להקריא': "The phone didn't start reading aloud",
    'אין בטלפון קול באנגלית: הגדרות ← נגישות ← תוכן מוקרא ← קולות ← English': 'The phone has no English voice: Settings → Accessibility → Spoken Content → Voices → English',
    'הטלפון במצב נעילה (Lockdown) – הוא חוסם חלק מהצלילים. ב-Safari: aA ← הגדרות אתר ← לכבות מצב נעילה': 'The phone is in Lockdown Mode – it blocks some sounds. In Safari: aA → Website Settings → turn off Lockdown Mode',
    'תקלה': 'Bug', 'רעיון': 'Idea', 'חדש: תרגול ממוקד': 'New: focused practice',
    'לאיזה תלמיד/ה?': 'Which student?', 'כללי': 'General', 'חזרה על העובדות המרכזיות': 'Key facts review', 'מאז השיעור הקודם': 'Since the last lesson'
  });
  Object.keys(GR).forEach(g => { T[g] = 'Grade ' + GR[g]; });

  // "העולם שלי" – the kid's world on the road map
  Object.assign(T, { 'העולם שלי': 'My world', 'עיצוב המסלול': 'Road design', 'לבחור עולם': 'Choose a world', 'בחרו את העולם שלכם': 'Choose your world', 'המסלול שלכם ייראה ככה. תמיד אפשר להחליף.': 'Your road will look like this. You can always change it.',
    'יוצאים לדרך!': "Let's go!", 'אחר כך': 'Later', 'פתחת את היעד!': 'You reached the goal!', 'היעד': 'The goal',
    'דרקונים וטירות': 'Dragons & castles', 'נסיכות וארמונות': 'Princesses & palaces', 'חלל': 'Space', 'פיראטים ואוצר': 'Pirates & treasure', 'מתחת לים': 'Under the sea', 'דינוזאורים': 'Dinosaurs' });
  // the admins' AI usage screen (☰ → שימוש ב-AI)
  Object.entries({
    'שימוש ב-AI': 'AI usage', '🤖 שימוש ב-AI': '🤖 AI usage', 'רק מנהלי האפליקציה. העלות משוערת לפי מה שהשרת רושם בכל קריאה ל-AI.': 'App admins only. The cost is an estimate, from what the server records on every AI call.',
    'חודש': 'Month', 'מתוך': 'of', 'ביום לכל האפליקציה': 'a day for the whole app', 'התראה ב-': 'Alert at ', 'ההתראה נשלחה היום': 'The alert was sent today',
    'החודש עד עכשיו': 'This month so far', 'סה״כ בחודש': 'Month total', 'קריאות ל-AI': 'AI calls', 'נענו במודל חלופי': 'Answered by a fallback model',
    'שמור לקריאות שרצות עכשיו': 'Held for calls running now', 'מורה פרטי': 'Private tutor', 'מורה בכיתה': 'Class teacher', 'לחודש': 'a month',
    'בניות החודש': 'Builds this month', 'החזרים': 'Refunds', 'עריכות קטנות': 'Small edits', '👪 לפי משפחה': '👪 By family', 'אין שימוש בחודש הזה': 'No usage this month',
    '⚙️ לפי שלב': '⚙️ By step', 'קריאות': 'calls', 'לקריאה': 'a call', 'מזה של האפליקציה:': "Of it the app's own:", '🗃️ העלות של האפליקציה עצמה': "🗃️ The app's own cost",
    'קריאות שלא שייכות לאף משפחה (מאגר השאלות אחרי בנייה) – לא נספרות על אף משפחה.': "Calls that belong to no family (the question bank after a build) – counted on no family.",
    'מאגר השאלות ושאר הקריאות של האפליקציה': "The question bank and the app's other calls", 'לא נרשם בנפרד בחודש הזה': 'Not recorded separately this month',
    'לא משויך לאף משפחה': 'Not tied to a family', '📅 לפי יום': '📅 By day', 'אין ימים עם קריאות': 'No days with calls', 'אין קריאות בחודש הזה': 'No calls this month',
    'הבניות נשמרות 90 יום – בחודש ישן יותר מופיעים רק הסכומים.': 'Builds are kept 90 days – an older month shows only the totals.',
    'קריאת הדפים': 'Reading the pages', 'כתיבת שאלות': 'Writing questions', 'תמונות': 'Pictures', 'פתרון לבדיקה': 'Solving to check', 'בדיקת השאלות': 'Reviewing the questions',
    'תיקון שאלות': 'Fixing questions', 'בדיקת דיווח על שאלה': 'Checking a reported question', 'התאמת נושאים': 'Matching topics', 'בחירת שאלות': 'Choosing questions', 'סינון למאגר השאלות': 'Filtering for the question bank',
    'עלות החודש': "This month's cost", 'בניות שנספרו במכסה': 'Builds counted in the quota', 'החזרים על בניות שנכשלו': 'Refunds of failed builds',
    'נכשלו': 'failed', 'בוטלו': 'cancelled', 'רצות': 'running', 'עלות הבניות': 'Cost of the builds', 'בתשלום': 'Paid', 'בניות של מנהל': 'Admin builds', '🧱 הבניות': '🧱 The builds',
    'הסתיימה': 'Finished', 'נכשלה': 'Failed', 'בוטלה': 'Cancelled', 'רצה': 'Running', 'חינם': 'Free', 'הוחזרה': 'Refunded'
  }).forEach(([k, v]) => { if (!(k in T)) T[k] = v; });
  const tr = s => (s && HE.test(s)) ? translate(s) : s;
  // patterns for text with numbers or names in it
  const P = [
    // English for the rest of the app (30.11) – first, so an older, looser pattern does not take them
    [/^נשלח ל(.+?): (\d+) שאלות מהטעויות$/, (m, k, n) => `Sent to ${k}: ${n} questions from the mistakes`],
    [/^✓ כבר אצל (.+?)(?: · (\d+) נושאים)? – הוספה תעדכן את הנושאים$/, (m, k, n) => `✓ Already with ${k}${n ? ` · ${n} topics` : ''} – adding updates the topics`],
    [/^(\d+) (מילה|מילים|שאלה|שאלות)$/, (m, n, u) => `${n} ${{ 'מילה': 'word', 'מילים': 'words', 'שאלה': 'question', 'שאלות': 'questions' }[u]}`],
    [/^פרק (\d+) ופרק (\d+)$/, (m, a, b) => `chapters ${a} and ${b}`], [/^פרקים (\d+) עד (\d+)$/, (m, a, b) => `chapters ${a} to ${b}`],
    [/^לא הצלחנו להתחיל את הבנייה: ([\s\S]*)$/, (m, e) => `We couldn't start the build: ${e}`],
    [/^כל (\d+) הפרקים \+ חזרה$/, (m, n) => `All ${n} chapters + review`],
    [/^(\d+) פרקים עד (.+?) \+ חזרה ביום שלפני$/, (m, n, d) => `${n} chapters by ${d} + review the day before`],
    [/^(\d+) פרקים · (\d+) שאלות$/, (m, a, b) => `${a} chapters · ${b} questions`],
    [/^להוסיף לפרק: (.+)$/, (m, c) => `Add to the chapter: ${tr(c)}`],
    [/^קוראים את (\d+) הקבצים ובונים פרק חדש…$/, (m, n) => `Reading the ${n} files and building a new chapter…`],
    [/^נוסף הפרק "(.+)" עם (\d+) שאלות( מדפי העבודה)?$/, (m, c, n, w) => `Added the chapter "${tr(c)}" with ${n} questions${w ? ' from the worksheets' : ''}`],
    [/^"(.+)" וכל (\d+) השאלות שבו יוסרו מהתרגול\.$/, (m, c, n) => `"${tr(c)}" and all ${n} of its questions will be removed from the practice set.`],
    [/^קוראים את (\d+) הדפים וכותבים (\d+) שאלות…$/, (m, n, q) => `Reading the ${n} pages and writing ${q} questions…`],
    [/^כותבים (\d+) שאלות חדשות…$/, (m, n) => `Writing ${n} new questions…`],
    [/^נוספו (\d+) שאלות לפרק( מדפי העבודה)?$/, (m, n, w) => `Added ${n} questions to the chapter${w ? ' from the worksheets' : ''}`],
    [/^בונים פרק חדש: (.+)…$/, (m, c) => `Building a new chapter: ${c}…`],
    [/^(\d+) שאלות · אפשר להמשיך באפליקציה$/, (m, n) => `${n} questions · you can keep using the app`],
    [/^(.*?)(\d+) שאלות קיבלו תמונה(?: · (\d+) עוד בלי)?$/, (m, a, n, l) => `${a}${n} questions got a picture${l ? ` · ${l} still without` : ''}`],
    [/^קולות באנגלית: (\d+)$/, (m, n) => `English voices: ${n}`], [/^קולות בעברית: (\d+)$/, (m, n) => `Hebrew voices: ${n}`],
    [/^נשמר לאחרונה: (.+)$/, (m, d) => `Last saved: ${d}`], [/^💰 הוצאות AI (\d+)$/, (m, n) => `💰 AI spend ${n}`],
    [/^· מבחן ב-(.+)$/, (m, d) => `· Test on ${d}`], [/^· (\d+) לחזק$/, (m, n) => `· ${n} to strengthen`], [/^מ-(\d+\.\d+)$/, (m, d) => `from ${d}`], [/^· שיעור (\d+)$/, (m, n) => `· lesson ${n}`],
    [/^(יואב|מאיה|אורי) \(דוגמה\)$/, (m, n) => `${{ 'יואב': 'Yoav', 'מאיה': 'Maya', 'אורי': 'Ori' }[n]} (example)`],
    [/^מאז השיעור הקודם \((.+)\)$/, (m, d) => `Since the last lesson (${d})`],
    [/^תרגל\/ה (היום|אתמול) · (.+)$/, (m, w, t) => `Practised ${w === 'היום' ? 'today' : 'yesterday'} · ${tr(t)}`],
    [/^\+(\d+) ועוד (\d+) על הגביע נקודות ללוח האלופים של הקבוצה 🏅$/, (m, a, b) => `+${a} points, plus ${b} for the trophy, on the group leaderboard 🏅`],
    // the set's history sheet (level 3 of the tracking screen)
    [/^(\d+) משחקים ב-14 ימים · (\d+) ימים עם תרגול · (\d+)% הצלחה$/, (m, g, d, p) => `${g} games in 14 days · ${d} days of practice · ${p}% success`],
    [/^(\d+) ימים עם תרגול$/, (m, d) => `${d} days of practice`],
    // a game left in the middle (✕): its end screen and its row in the set's history
    [/^ענית על (\d+) מתוך (\d+)$/, (m, a, b) => `You answered ${a} of ${b}`], [/^(\d+) נכונות$/, (m, n) => `${n} right`],
    [/^יצא\/ה באמצע · (\d+)\/(\d+)$/, (m, a, b) => `Left in the middle · ${a}/${b}`],
    [/^עוד (\d+) משחקים$/, (m, n) => `${n} more games`],
    [/^(היום|אתמול), (\d+:\d+)$/, (m, w, t) => `${w === 'היום' ? 'Today' : 'Yesterday'}, ${t}`],
    // the readiness meter (map header + the parent's row)
    [/^עוד (\d+) ימים$/, (m, d) => `${d} days left`],
    [/^(\d+)% בתשובות האחרונות$/, (m, n) => `${n}% in the latest answers`],
    [/^עד המבחן: עוד (\d+) פרקים$/, (m, n) => `Until the test: ${n} more chapters`],
    [/^כ-(\d+) שאלות · כ-(\d+) דקות ביום$/, (m, q, d) => `~${q} questions · ~${d} min a day`],
    [/^עוד (\d+) ימים · (\d+)\/(\d+) פרקים$/, (m, d, a, b) => `${d} days · ${a}/${b} chapters`],
    [/^(המבחן עבר|המבחן היום|המבחן מחר) · (\d+)\/(\d+) פרקים$/, (m, w, a, b) => `${{'המבחן עבר': 'Test over', 'המבחן היום': 'Test today', 'המבחן מחר': 'Test tomorrow'}[w]} · ${a}/${b} chapters`],
    [/^כדאי היום: (\d+)%$/, (m, n) => `Today's goal: ${n}%`],
    [/^(היום|הפרק הבא|אפשר להמשיך|לחזק): פרק (\d+)$/, (m, w, a) => `${{'היום': 'Today', 'הפרק הבא': 'Next', 'אפשר להמשיך': 'You can go on', 'לחזק': 'Strengthen'}[w]}: chapter ${a}`],
    [/^היום: פרק (\d+) ופרק (\d+)$/, (m, a, b) => `Today: chapters ${a} and ${b}`],
    [/^היום: פרקים (\d+) עד (\d+)$/, (m, a, b) => `Today: chapters ${a} to ${b}`],
    [/^כ-(\d+) שאלות · כ-(\d+) דקות$/, (m, q, d) => `~${q} questions · ~${d} min`],
    [/^עד המבחן: ~(\d+) דק׳ ביום$/, (m, d) => `Until the test: ~${d} min a day`],
    [/^מוכנות (\d+)%$/, (m, n) => `Readiness ${n}%`],
    [/^מבחן ב-(\d+\.\d+) · (עוד (\d+) ימים|מחר|היום)$/, (m, d, w, n) => `Test on ${d} · ${n ? n + ' days left' : w === 'מחר' ? 'tomorrow' : 'today'}`],
    [/^(בדרך|כמעט שם|מוכנים ✓|כדאי להאיץ) · (.+)$/, (m, w, r) => `${{'בדרך': 'On the way', 'כמעט שם': 'Almost there', 'מוכנים ✓': 'Ready ✓', 'כדאי להאיץ': 'Speed up a bit'}[w]} · ${translate(r)}`],
    [/^היום (פרק .+|פרקים .+)$/, (m, r) => translate('היום: ' + r).replace(/^Today: c/, 'Today c')],
    [/^(בדרך|כמעט שם|מוכנים ✓|כדאי להאיץ) ·$/, (m, w) => `${{'בדרך': 'On the way', 'כמעט שם': 'Almost there', 'מוכנים ✓': 'Ready ✓', 'כדאי להאיץ': 'Speed up a bit'}[w]} ·`],
    [/^(🎯 )?היום: פרק (\d+) · כ-(\d+) שאלות$/, (m, e, a, q) => `${e || ''}Today: chapter ${a} · about ${q} questions`],
    [/^(🎯 )?היום: פרקים (\d+)–(\d+) · כ-(\d+) שאלות$/, (m, e, a, b, q) => `${e || ''}Today: chapters ${a}–${b} · about ${q} questions`],
    [/^עד המבחן: עוד (\d+) פרקים · כ-(\d+) שאלות · כ-(\d+) דקות ביום$/, (m, n, q, d) => `Until the test: ${n} more chapters · about ${q} questions · about ${d} minutes a day`],
    [/^(\d+) \(ועוד (\d+) תוקנו\)$/, (m, a, b) => `${a} (${b} more fixed)`],
    // the parent's tracking
    [/^(\d+) ימים$/, (m, n) => `${n} days`],
    [/^(\d+)\/(\d+) ימים$/, (m, a, b) => `${a}/${b} days`],
    [/^(\d+) שאלות$/, (m, n) => `${n} questions`],
    [/^(\d+) (מילים|מילה|שאלות|שאלה) לחזק ב(.+):$/, (m, n, u, s) => `${n} ${/מיל/.test(u) ? (n === '1' ? 'word' : 'words') : (n === '1' ? 'question' : 'questions')} to strengthen in ${translate(s)}:`],
    [/^(נושא אחד|(\d+) נושאים) לחזק ב(.+):$/, (m, a, n, s) => `${n ? n + ' topics' : 'One topic'} to strengthen in ${translate(s)}:`],
    [/^לא תרגל\/ה (\d+) ימים(?: – המבחן (.+))?$/, (m, n, e) => `No practice for ${n} days${e ? ' – the test is ' + stExam(e) : ''}`],
    [/^עוד לא התחיל\/ה לתרגל(?: – המבחן (.+))?$/, (m, e) => `Hasn't started practising yet${e ? ' – the test is ' + stExam(e) : ''}`],
    [/^מבחן (היום|מחר|ביום .+)$/, (m, e) => `Test ${stExam(e)}`],
    [/^(\d+)\/(\d+) פרקים$/, (m, a, b) => `${a}/${b} chapters`],
    [/^(\d+)% מהשבוע שעבר$/, (m, n) => `${n}% from last week`],
    [/^(\d+) משחקים ב-14 ימים$/, (m, n) => `${n} games in 14 days`],
    [/^עוד לא תורגלו: (\d+)$/, (m, n) => `Not practised yet: ${n}`],
    [/^תרגול ממוקד ל(.+) · (\d+) (מילים|מילה|שאלות|שאלה)$/, (m, k, n, u) => `Focused practice for ${k} · ${n} ${/מיל/.test(u) ? (n === '1' ? 'word' : 'words') : (n === '1' ? 'question' : 'questions')}`],
    [/^([֐-׿][֐-׿ /׳״']*)(, [֐-׿][֐-׿ /׳״']*)+$/, m => m.split(', ').map(x => translate(x)).join(', ')],
    [/^(.+) · (\d+) לחזק$/, (m, s, n) => `${translate(s)} · ${n} to strengthen`],
    [/^✓ הסתיימו · (\d+)$/, (m, n) => `✓ Finished · ${n}`],
    [/^יושב טוב · (\d+)$/, (m, n) => `Sits well · ${n}`],
    [/^(בוקר טוב|צהריים טובים|ערב טוב), (.+)$/, (m, g, n) => `${tr(g)}, ${n}`],
    [/^השבוע (\d+) מתוך (\d+) תלמידים תרגלו\.$/, (m, a, b) => `This week ${a} of ${b} students practised.`], [/^(\d+) מהם צריכים אותך היום\.$/, (m, n) => `${n} of them need you today.`],
    [/^ועוד (\d+)$/, (m, n) => `and ${n} more`], [/^(\d+) תלמידים נתקעו ב(.+)$/, (m, n, t) => `${n} students are stuck on ${t}`], [/^תלמיד\/ה אחד\/ת נתקע\/ה ב(.+)$/, (m, t) => `1 student is stuck on ${t}`],
    [/^שליחת תרגול ממוקד ל-(\d+)$/, (m, n) => `Send focused practice to ${n}`], [/^(\d+) בקשות הצטרפות מחכות$/, (m, n) => `${n} join requests waiting`],
    [/^(\d+) עוד לא התחילו את המשימה$/, (m, n) => `${n} haven't started the assignment`], [/^נשארו (\d+) ימים$/, (m, n) => `${n} days left`], [/^(\d+) לא תרגלו השבוע$/, (m, n) => `${n} didn't practise this week`],
    [/^כל הכבוד! (\d+)\/(\d+) סיימו$/, (m, a, b) => `Well done! ${a}/${b} finished`], [/^עוד (\d+) משימות ›$/, (m, n) => `${n} more assignments ›`],
    [/^(\d+) תלמידים$/, (m, n) => `${n} students`], [/^(\d+) שאלות$/, (m, n) => `${n} questions`], [/^(סיימו|באמצע|לא התחילו) (\d+)$/, (m, w, n) => `${{ 'סיימו': 'Finished', 'באמצע': 'In the middle', 'לא התחילו': 'Not started' }[w]} ${n}`],
    [/^(שולט\/ת|כמעט|צריך\/ה עזרה|לא תרגל\/ה) · (\d+)$/, (m, w, n) => `${tr(w)} · ${n}`],
    [/^בעוד (\d+) (שעות|דקות|ימים)$/, (m, n, u) => `in ${n} ${{ 'שעות': 'hours', 'דקות': 'minutes', 'ימים': 'days' }[u]}`], [/^(היום|מחר) (\d\d:\d\d)$/, (m, d, t) => `${d === 'היום' ? 'today' : 'tomorrow'} ${t}`],
    [/^ביום (\S+) (\d\d:\d\d)$/, (m, d, t) => `on ${tr(d)} ${t}`], [/^שיעור (\d+)$/, (m, n) => `lesson ${n}`],
    [/^מאז השיעור הקודם: (\d+) משחקים$/, (m, n) => `Since the last lesson: ${n} games`], [/^(\d+)% נכונות$/, (m, n) => `${n}% right`], [/^(\d+) ימים ברצף$/, (m, n) => `${n} days in a row`],
    [/^כדאי לעבוד היום על (.+) – טעה\/תה ב-(\d+) מתוך (\d+)\.(?: שולט\/ת כבר ב(.+)\.)?$/, (m, t, a, b, s) => `Work on ${t} today – ${a} mistakes out of ${b}.${s ? ` Already strong in ${s}.` : ''}`],
    [/^לא תרגל\/ה (\d+) ימים$/, (m, n) => `No practice for ${n} days`], [/^(\d+) הורים עוד לא קיבלו עדכון החודש$/, (m, n) => `${n} parents haven't had an update this month`],
    [/^(\d+) מתוך 3$/, (m, n) => `${n} of 3`], [/^(\d+) בקשות ממתינות$/, (m, n) => `${n} requests waiting`], [/^יום (\S+) · (\d\d:\d\d)$/, (m, d, t) => `${tr(d)} · ${t}`], [/^נשלח (.+)$/, (m, d) => `Sent ${d}`],
    [/^(\d+) תלמידים$/, (m, n) => `${n} students`], [/^שלום, (.+) 👋$/, (m, n) => `Hello, ${n} 👋`],
    [/^(\d+) כוכבים$/, (m, n) => `${n} stars`],
    [/^(\d+) קבוצות$/, (m, n) => `${n} groups`], [/^מורה פרטי ל-(\d+) משפחות$/, (m, n) => `private tutor for ${n} families`],
    [/^🧑‍🏫 התלמידים ממשפחת (.+)$/, (m, n) => `🧑‍🏫 The ${n} family's kids`],
    [/^(.+) סיים\/ה את (.+) עם (\d+)% הצלחה$/, (m, n, x, v) => `${n} finished ${tr(x)} with ${v}% success`],
    [/^כדאי לעקוב אחרי מה שעוד לא יושב ולבנות תרגול ממוקד – בדיוק לפי הקצב של (.+)\.$/, (m, n) => `It's worth following what isn't solid yet and building focused practice – right at ${n}'s pace.`],
    [/^(\d+) (מילים|מילה|שאלות|שאלה) לחזק · (.+)$/, (m, n, u, x) => `${n} ${/מיל/.test(u) ? (n === '1' ? 'word' : 'words') : (n === '1' ? 'question' : 'questions')} to strengthen · ${tr(x)}`],
    [/^(המבחן היום|המבחן מחר|המבחן בעוד (\d+) ימים) · מהטעויות של (.+)$/, (m, w, d, n) => `${d ? `The test is in ${d} days` : /מחר/.test(w) ? 'The test is tomorrow' : 'The test is today'} · from ${n}'s mistakes`],
    [/^מהטעויות של (.+)$/, (m, n) => `From ${n}'s mistakes`], [/^מוכן מיד · בחינם · מופיע ל(.+) ראשון$/, (m, n) => `Ready at once · free · comes first for ${n}`],
    [/^ועוד (\d+) נושאים לחזק ב(.+) ›$/, (m, n, x) => `and ${n} more topics to strengthen in ${tr(x)} ›`], [/^ועוד נושא אחד לחזק ב(.+) ›$/, (m, x) => `and one more topic to strengthen in ${tr(x)} ›`],
    [/^(.+) טעה\/תה ב-(.+)$/, (m, n, w) => `${n} got ${w} wrong`],
    [/^רואים מה ייכנס, לוחצים "ליצור" – ותרגול רק על (המילים|השאלות) האלה מחכה ל(.+) ראשון$/, (m, u, n) => `See what goes in, tap "Create" – and practice on just these ${u === 'המילים' ? 'words' : 'questions'} is waiting for ${n}, first thing`],
    [/^לראות מה לחזק אצל (.+)$/, (m, n) => `See what ${n} should strengthen`],
    [/^תרגול ממוקד ל(?!נושאים$)(.+)$/, (m, n) => `Focused practice for ${n}`],
    [/^תרגול ממוקד · (\d+) (מילים|מילה|שאלות|שאלה)$/, (m, n, u) => `Focused practice · ${n} ${/מיל/.test(u) ? (n === '1' ? 'word' : 'words') : (n === '1' ? 'question' : 'questions')}`],
    [/^(\d+) (מילים|מילה|שאלות|שאלה) לחזק$/, (m, n, u) => `${n} ${/מיל/.test(u) ? (n === '1' ? 'word' : 'words') : (n === '1' ? 'question' : 'questions')} to strengthen`],
    [/^בנייה לפי הנושאים · נשארו (\d+) בניות החודש$/, (m, n) => `Built for the topics · ${n} builds left this month`],
    // focused practice, 7.12: the sheet, the line on the kid's card, the two kinds' lines
    [/^שאלות חדשות בנושא · בנייה אחת מהמכסה · נשארו (\d+) בניות החודש$/, (m, n) => `New questions on the topic · one build from the quota · ${n} left this month`],
    [/^מחכה ל(.+)$/, (m, n) => `Waiting for ${n}`], [/^תוקנו (\d+) מתוך (\d+) ✓$/, (m, a, b) => `Fixed ${a} of ${b} ✓`],
    [/^תרגול קצר רק ממה ש(.+) טעה\/תה בו\.$/, (m, n) => `A short practice of only what ${n} got wrong.`],
    [/^התרגול יחכה ל(.+) ראשון, בפתיחת האפליקציה\.$/, (m, n) => `It will be waiting for ${n} first, when the app opens.`],
    [/^(\d+) מילים · (\d+) (שאלות|שאלה) · כ-(\d+) דקות$/, (m, a, b, u, c) => `${a} words · ${b} ${b === '1' ? 'question' : 'questions'} · about ${c} min`],
    [/^(\d+) שאלות · כ-(\d+) דקות$/, (m, a, c) => `${a} questions · about ${c} min`],
    [/^ועוד (\d+) שאלות$/, (m, n) => `and ${n} more questions`], [/^1 שאלה$/, () => '1 question'],
    [/^לחזק ב(.+):$/, (m, x) => `To strengthen in ${tr(x)}:`],
    [/^ועוד (\d+) נושאים שכבר יושבים טוב$/, (m, n) => `and ${n} more topics that are already solid`],
    [/^עם (\d+)% הצלחה$/, (m, n) => `with ${n}% success`], [/^ועוד (\d+) נושאים לחזק ב$/, (m, n) => `and ${n} more topics to strengthen in`],
    [/^הושלם · (\d+)\/(\d+) פרקים$/, (m, a, b) => `Done · ${a}/${b} chapters`], [/^✓ תרגול ממוקד · (\d+) (.+) ✓$/, (m, n) => `Focused practice · ${n} ✓`],
    [/^עד יום (ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)$/, (m, d) => `Due ${T[d]}`], [/^עד (\d{1,2}\.\d{1,2})$/, (m, d) => `Due ${d}`], [/^מתחיל ב-(.+)$/, (m, d) => `Starts ${d}`],
    [/^(\d+)\/(\d+) סיימו$/, (m, a, b) => `${a}/${b} finished`], [/^(\d+) באמצע$/, (m, n) => `${n} in the middle`], [/^(\d+) פרקים$/, (m, n) => `${n} chapters`],
    [/^(\d+) שאלות$/, (m, n) => `${n} questions`], [/^(\d+) תרגולים$/, (m, n) => `${n} practice sets`], [/^(\d+) נבחרו$/, (m, n) => `${n} chosen`],
    [/^(\d+) ביום – (.+)$/, (m, n, r) => `${n} a day – ${tr(r)}`], [/^נשארו (\d+) בניות החודש$/, (m, n) => `${n} builds left this month`],
    [/^ניצלת את (\d+) הבניות של החודש – מתחדש ב-(.+)$/, (m, n, d) => `You've used this month's ${n} builds – renewed on ${d}`],
    [/^⚠️ (צריך להתחבר שוב ואז למחוק|המחיקה לא הושלמה – החשבון עדיין קיים\. נסו שוב)( \(.*\))?$/, (m, t, c) => '⚠️ ' + (t[0] === 'צ' ? 'Please sign in again, then delete' : 'The deletion did not finish – the account is still there. Please try again') + (c || '')],
    [/^קבוצה זו נועדה לתרגול עבור שנת הלימודים (.+)\.$/, (m, y) => `This group is for practice in the school year ${y}.`],
    [/^בהתאם למדיניות הפרטיות שלנו, כל נתוני התלמידים בקבוצה זו יימחקו ב-1\.9\.(\d{4})\.$/, (m, y) => `As our privacy policy says, all the students' data in this group will be deleted on 1.9.${y}.`],
    [/^📅 שנת הלימודים (.+)$/, (m, y) => `📅 School year ${y}`],
    [/^ב-(\d+)\.(\d+) יימחקו התלמידים וההתקדמות שלהם$/, (m, d, mo) => `On ${d}.${mo} the students and their progress will be deleted`],
    [/^יימחקו לצמיתות: התלמידים, ההסכמות, ההתקדמות, המשימות וההערות של (.+)\. הטלפונים של התלמידים יתנתקו\.$/, (m, n) => `Deleted for good: the students, the consents, the progress, the assignments and the notes of ${n}. The students' phones will be disconnected.`],
    [/^כדי להמשיך לבנות, צריך לפחות (\d+) תלמידים שהצטרפו\.(.*)$/, (m, n, r) => `To keep building, you need at least ${n} students who joined.${r.trim() ? ' You can give an assignment from the catalog meanwhile.' : ''}`],
    [/^חזרה על העובדות המרכזיות בעוד שבועיים \((\d+) שאלות$/, (m, n) => `Core facts again in two weeks (${n} questions`],
    [/^נשלח ל(.+): (\d+) שאלות מהטעויות$/, (m, k, n) => `Sent to ${k}: ${n} questions from the mistakes`],
    [/^המשפחה של (.+) הזמינה אותך\. מעכשיו רואים יחד מה (.+) יודע\/ת, ונותנים תרגול כיפי עד השיעור הבא$/, (m, n) => `${n}'s family invited you. From now on you see together what ${n} knows, and give fun practice until the next lesson`],
    [/^לכרטיס של (.+)$/, (m, n) => `To ${n}'s card`], [/^השבוע של (.+)$/, (m, n) => `${n}'s week`], [/^מבחן ב-(.+)$/, (m, d) => `Test on ${d}`], [/^לשלוח ל-(\d+) תלמידים$/, (m, n) => `Send to ${n} students`],
    [/^(\d+) הימים האחרונים$/, (m, n) => `Last ${n} days`], [/^(\d+) החודשים האחרונים$/, (m, n) => `Last ${n} months`],
    [/^לפני (\d+) ימים$/, (m, n) => `${n} days ago`],
    [/^ההפנמה של כל תלמיד: (\d+) השאלות האחרונות שלו בנושא\. מתעדכן מיד כשתלמיד מסיים משחק\.$/, (m, n) => `Each student's mastery: their last ${n} questions on the topic. Updated as soon as a student finishes a game.`],
    [/^ההפנמה של כל תלמיד: (\d+) השאלות האחרונות שלו בנושא\. הדוח לא כולל שמות תלמידים\.$/, (m, n) => `Each student's mastery: their last ${n} questions on the topic. The report has no student names.`],
    [new RegExp(`^כיתה ${GRX}(.*)$`), (m, g, rest) => `Grade ${GR[g]}${tr(rest)}`],
    [/^(שאלה|חידה|מילה|סיבוב) (\d+) מתוך (\d+)$/, (m, w, a, b) => `${{ 'שאלה': 'Question', 'חידה': 'Riddle', 'מילה': 'Word', 'סיבוב': 'Round' }[w]} ${a} of ${b}`],
    [/^פרק (\d+)$/, (m, n) => `Chapter ${n}`],
    [/^כל (\d+) השאלות נבדקו, וכל התשובות נכונות\.$/, (m, n) => `All ${n} questions were checked, and all the answers are correct.`],
    [/^(\d+) שאלות נוסחו מחדש כדי שיהיו ברורות יותר\.$/, (m, n) => `${n} questions were reworded to make them clearer.`],
    [/^(\d+) שאלות לא היו ברורות והוסרו\.$/, (m, n) => `${n} unclear questions were removed.`],
    [/^(.*?)(\d+) שאלות$/, (m, a, n) => `${a.replace(/עמ'/, 'p.')}${n} questions`],
    [/^🔗 לשלוח ל(.+)$/, (m, n) => `🔗 Send to ${n}`],
    [/^ההורה עוד לא הוסיף\/ה תרגול ל(.+)$/, (m, n) => `Your parent hasn't added a practice set for ${n} yet`],
    [/^ההזמנה עוד לא נפתחה · (.*)$/, (m, r) => `Invitation not opened yet · ${tr(r)}`],
    [/^(👨‍👩‍👧 )?המשפחה של (.+)$/, (m, e, n) => `${e || ''}${n}'s family`],
    [/^(\d+) ילדים$/, (m, n) => `${n} kids`], [/^(\d+) תרגולים וכל ההתקדמות$/, (m, n) => `${n} practice sets and all the progress`],
    [/^(\d+) טלפונים של ילדים יתנתקו$/, (m, n) => `${n} kids' phones will be disconnected`], [/^(\d+) מבוגרים יאבדו גישה$/, (m, n) => `${n} adults will lose access`],
    [/^כדי לאשר, הקלידו: (.+)$/s, (m, n) => `To confirm, type: ${n}`], [/^אפשר עד (\d+) משפחות \(כולל משפחה שרוקנתם\)$/, (m, n) => `Up to ${n} families (including one you emptied)`],
    [/^(\d+) מתוך (\d+)$/, (m, a, b) => `${a} of ${b}`], [/^⚠️ אפשר עד (\d+) משפחות$/, (m, n) => `⚠️ Up to ${n} families`], [/^אפשר עד (\d+) משפחות$/, (m, n) => `Up to ${n} families`],
    [/^לטלפון של (.+) בלבד · בלי סיסמה$/, (m, n) => `For ${n}'s phone only · no password`],
    [/^(.+) \(את\/ה\)$/, (m, n) => `${n} (you)`],
    [/^✓ הצטרפת למשפחה של (.*)$/, (m, n) => `✓ You joined ${n}'s family`],
    [/^עוד אין ילדים( – מוסיפים בלשונית 👧 ילדים)?$/, (m, x) => `No kids yet${x ? ' – add them in the 👧 Kids tab' : ''}`],
    [/^כיתה (.+) · (📱 משחק\/ת|⚪ עוד לא התחיל\/ה)$/, (m, g, st) => `Grade ${GR[g] || g} · ${st.includes('📱') ? '📱 Playing' : '⚪ Not started yet'}`],
    [/^עוד אין תרגול ל(.+) – ההורה מוסיף\/ה מהקטלוג$/, (m, n) => `No practice set for ${n} yet – the parent adds one from the catalog`],
    [/^הטלפון עוד לא מחובר לילד\/ה$/, () => 'This phone is not connected to a kid yet'],
    [/^(📚 )?פרקי התרגול – לפי הסדר במסלול של (.+)$/, (m, e, n) => `${e || ''}The chapters – in order on ${n}'s road`],
    [/^(⭐ )?(\d+) עברו$/, (m, e, n) => `${e || ''}${n} passed`],
    [/^⭐ = עבר\/ה את הפרק \(70% ומעלה\) · ❓ = מספר השאלות בפרק$/, () => '⭐ = chapter passed (70%+) · ❓ = questions in the chapter'],
    [/^✨ (תרגול עודכן|(\d+) תרגולים עודכנו) – ההתקדמות נשמרה$/, (m, a, n) => `✨ ${n ? n + ' practice sets' : 'Practice set'} updated – progress kept`],
    [/^🎲 דוגמה – עוד אין תרגול ל(.+)$/, (m, n) => `🎲 Example – no practice set for ${n} yet`],
    [/^🎲 דוגמה – עוד אין תרגול$/, () => '🎲 Example – no practice set yet'],
    [/^מתאים ל(.+)$/, (m, n) => `Right for ${n}`],
    [/^✓ כבר אצל (.+)$/, (m, n) => `✓ Already with ${n}`],
    [/^＋ הוספה ל(.+)$/, (m, n) => `＋ Add for ${n}`],
    [/^עוד אין תרגול מוכן לכיתה (.+)$/, (m, g) => `No ready practice set for grade ${GR[g] || g} yet`],
    [/^(\d+) (מילים)$/, (m, n) => `${n} words`],
    [/^פרק (\d+) · (\d+)%$/, (m, n, p) => `Chapter ${n} · ${p}%`],
    [/^היעד של היום: פרק (\d+)( ✓)?$/, (m, n, c) => `Today's goal: chapter ${n}${c || ''}`],
    [/^(עברתי|לנסות שוב|עוד) (\d+)$/, (m, w, n) => `${{ 'עברתי': 'Passed', 'לנסות שוב': 'Try again', 'עוד': 'Left' }[w]} ${n}`],
    [/^קלף (\d+)$/, (m, n) => `Card ${n}`],
    [/^＋ תרגול ל(.+)$/, (m, n) => `＋ Practice set for ${n}`],
    [/^(\d+) פרקים(.*)$/, (m, n, r) => `${n} chapters${tr(r)}`],
    [/^(\d+) שאלות(.*)$/, (m, n, r) => `${n} questions${tr(r)}`],
    [/^(\d+) (מילים|מילה)$/, (m, n, w) => `${n} ${w === 'מילה' ? 'word' : 'words'}`],
    [/^(\d+) תמונות$/, (m, n) => `${n} photos`],
    [/^(\d+) תרגולים$/, (m, n) => `${n} rounds`],
    [/^(\d+)\/(\d+) פרקים$/, (m, a, b) => `${a}/${b} chapters`],
    [/^לחזק:$/, () => 'Strengthen:'],
    [/^(\d+) פרקים ביום כדי להספיק$/, (m, n) => `${n} chapters a day to make it`],
    [/^(\d+)\/(\d+) משחקים$/, (m, a, b) => `${a}/${b} games`],
    [/^היום (\d+)\/(\d+) משחקים$/, (m, a, b) => `Today ${a}/${b} games`],
    [/^✓ (\d+) תרגולים מוכנים$/, (m, n) => `✓ ${n} ready practice sets`],
    [/^✓ תרגול מוכן$/, () => '✓ Ready practice set'],
    [/^✓ (.+) מוכן$/, (m, n) => `✓ ${n} is ready`],
  [/^מהשאלות של (\d+) בניות היו מגיעות מהמאגר$/, (m, n) => `of the questions of ${n} builds could have come from the bank`], [/^היה נחסך החודש \(מתוך (.+)\)$/, (m, x) => `could have been saved this month (of ${x})`],
    [/^🔎 לראות את הטעויות · (\d+)$/, (m, n) => `🔎 See the mistakes · ${n}`],
    [/^❗ עוד לא הצליח\/ה · (\d+)$/, (m, n) => `❗ Not yet right · ${n}`],
    [/^✅ תוקן אחר כך · (\d+)$/, (m, n) => `✅ Fixed later · ${n}`],
    [/^🔎 הטעויות של (.+) · (.+)$/, (m, k, s) => `🔎 ${k}'s mistakes · ${tr(s)}`],
    [/^✓ תרגולים שהסתיימו · (\d+)$/, (m, n) => `✓ Finished practice sets · ${n}`],
    [/^✓ סיימתי · (\d+)$/, (m, n) => `✓ Done · ${n}`],
    [/^🎉 כל התרגולים הסתיימו – מוסיפים תרגול מהקטלוג 📚$/, () => '🎉 All practice sets are finished – add one from the catalog 📚'],
    [/^🐞 דיווחים מהמשתמשים · (\d+)$/, (m, n) => `🐞 User reports · ${n}`],
    [/^🖥️ יומן שרת · (\d+)$/, (m, n) => `🖥️ Server log · ${n}`],
    [/^(\d+) אישורים$/, (m, n) => `${n} approval${n === '1' ? '' : 's'}`],
    [/^נשמר (\d+) ימים$/, (m, n) => `Kept ${n} days`],
    [/^נשמר (\d+) שבועות$/, (m, n) => `Kept ${n} weeks`],
    [/^אפשר לשחזר מ-(.+)$/, (m, t) => `Can restore from ${t}`],
    [/^(\d+) · האחרון: (.+)$/, (m, n, t) => `${n} · latest: ${t}`],
    [/^ · נמחק אחרי (.+) ימים · (חסום לציבור|⚠️ לא חסום לציבור)$/, (m, n, p) => ` · deleted after ${n} days · ${p === 'חסום לציבור' ? 'not public' : '⚠️ public access not blocked'}`],
    [/^נמחק אחרי (.+) ימים · (חסום לציבור|⚠️ לא חסום לציבור)$/, (m, n, p) => `deleted after ${n} days · ${p === 'חסום לציבור' ? 'not public' : '⚠️ public access not blocked'}`],
    [/^ · (אוטומטי|ידני)( · (\d+) מסמכים)?( · (\d+) חשבונות)?$/, (m, k, a, d, b, u) => ` · ${k === 'ידני' ? 'manual' : 'automatic'}${d ? ` · ${d} documents` : ''}${u ? ` · ${u} accounts` : ''}`],
    [/^(אוטומטי|ידני)( · (\d+) מסמכים)?( · (\d+) חשבונות)?$/, (m, k, a, d, b, u) => `${k === 'ידני' ? 'manual' : 'automatic'}${d ? ` · ${d} documents` : ''}${u ? ` · ${u} accounts` : ''}`],
    [/^אז \((.+)\):$/, (m, t) => `Then (${t}):`],
    [/^ (\d+) ילדים · (\d+) תרגולים · (\d+) התקדמות$/, (m, a, b, c) => ` ${a} kids · ${b} practice sets · ${c} progress`],
    [/^(\d+) ילדים · (\d+) תרגולים · (\d+) התקדמות$/, (m, a, b, c) => `${a} kids · ${b} practice sets · ${c} progress`],
    [/^ייכתבו (\d+) מסמכים וימחקו (\d+)$/, (m, a, b) => `${a} documents will be written and ${b} deleted`],
    [/^שוחזר למצב של (.+)$/, (m, t) => `Restored to ${t}`],
    [/^נכתבו (\d+) · נמחקו (\d+)( · נכשלו (\d+))?$/, (m, a, b, c, f) => `${a} written · ${b} deleted${f ? ` · ${f} failed` : ''}`],
    [/^לביטול: לשחזר שוב את אותה משפחה ל-(.+)\.$/, (m, t) => `To undo: restore the same family again to ${t}.`],
    [/^מה שהשתנה במשפחה הזו מאז (.+) יוחלף\.$/, (m, t) => `What changed in this family since ${t} will be replaced.`],
    [/^⚠️ תקלות (\d+) · 🐢 קריאות איטיות (\d+) · 🔀 מודל חלופי (\d+)(?: · 💰 הוצאות AI (\d+))?$/, (m, a, b, c, d) => `⚠️ Errors ${a} · 🐢 Slow calls ${b} · 🔀 Fallback model ${c}${d ? ` · 💰 AI spend ${d}` : ''}`],
    [/^(\d+) שאלות$/, (m, n) => `${n} questions`],
    [/^📋 מה לומדים בכיתה (.+) לפי התוכנית$/, (m, g) => `📋 What grade ${GR[g] || g} learns`],
    [/^＋ (?:הוספה ל(.+)|הוספה) · (\d+) שאלות$/, (m, k, b) => `＋ Add${k ? ' for ' + k : ''} · ${b} questions`],
    [/^(\d+) תרגולים מוכנים$/, (m, n) => `${n} ready practice sets`],
    [/^(\d+) (תרגול|תרגולים)$/, (m, n) => `${n} practice set${n === '1' ? '' : 's'}`],
    [/^👨‍👩‍👧 מחובר\/ת למשפחה של (.+)$/, (m, n) => `👨‍👩‍👧 Connected to ${n}'s family`],
    [/^🎁 נשארו לכם (\d+) מתוך (\d+) תרגולים חינם החודש(.*)$/, (m, a, b, r) => `🎁 ${a} of ${b} free practice sets left this month${r.replace(/ · ועוד (\d+) ששולמו/, ' · plus $1 paid')}`],
    [/^השתמשתם ב-(\d+) התרגולים החינמיים של החודש\.$/, (m, n) => `You've used this month's ${n} free practice sets.`],
    [/^תרגול נוסף: (\d+) ₪ · התשלום באפליקציה ייפתח בקרוב · מתחדש ב-(.+)$/, (m, p, d) => `Extra practice set: ${p} ₪ · in-app payment opens soon · renews on ${d}`],
    [/^💳 תרגול נוסף · (\d+) ₪ \(בקרוב\)$/, (m, p) => `💳 Extra practice set · ${p} ₪ (soon)`],
    [/^(\d+)% הצלחה$/, (m, n) => `${n}% success`],
    [/^(\d+) שאלות$/, (m, n) => `${n} questions`],
    [/^(\d+)\/(\d+) היום$/, (m, a, b) => `${a}/${b} today`],
    [/^(\d+) משחקים היום$/, (m, n) => `${n} games today`],
    [/^(🏆 )?(\d+)\/(\d+) משחקים היום לגביע$/, (m, t, a, b) => `${t || ''}${a}/${b} games today for the trophy`],
    [/^עוד (\d+) ימים למבחן$/, (m, n) => `${n} days to the test`],
    [/^המבחן מחר!$/, () => 'Test tomorrow!'], [/^המבחן היום – בהצלחה!$/, () => 'Test today – good luck!'], [/^המבחן עבר$/, () => 'Test is over'],
    [/^(\d+) ימים אחרונים$/, (m, n) => `Last ${n} days`],
    [/^(\d+) ביום$/, (m, n) => `${n} a day`],
    [/^~?15 דק׳$/, () => '~15 min'],
    [/^כמעט! התשובה: (.+)$/, (m, a) => `Almost! The answer: ${a}`],
    [/^התשובה היא: (.+)$/, (m, a) => `The answer is: ${a}`],
    [/^(.+?)!? (\d+) ברצף!$/, (m, a, n) => `${tr(a)}! ${n} in a row!`],
    [/^פתרת! \(עם (\d+) (רמז|רמזים)\)$/, (m, n, w) => `Solved! (with ${n} hint${n === '1' ? '' : 's'})`],
    [/^זוגות: (.+)$/, (m, v) => `Pairs: ${v}`], [/^מהלכים: (.+)$/, (m, v) => `Moves: ${v}`],
    [/^מצאת את כל (\d+) הזוגות ב-(\d+) מהלכים!$/, (m, a, b) => `You found all ${a} pairs in ${b} moves!`],
    [/^חיברת הכול! (\d+) מתוך (\d+) מהניסיון הראשון$/, (m, a, b) => `All connected! ${a} of ${b} on the first try`],
    [/^התשובות · (\d+) נשארו$/, (m, n) => `Answers · ${n} left`],
    [/^שאלה (\d+) מתוך (\d+)$/, (m, a, b) => `Question ${a} of ${b}`],
    [/^סיבוב (\d+) מתוך (\d+)$/, (m, a, b) => `Round ${a} of ${b}`],
    [/^(נוסף|עודכן): (.+)$/, (m, w, r) => `${w === 'נוסף' ? 'Added' : 'Updated'}: ${tr(r)}`],
    [/^(.*)— 🔗 לשלוח לילד$/, (m, a) => `${a}— 🔗 Send to kid`],
    [/^מבחן: (.+)$/, (m, r) => `Test: ${tr(r)}`],
    [/^(\d+) מקצים מכסים את כל החומר פעם אחת ב-(\d+) ימים, ובערב שלפני המבחן – מקצה חזרה נוסף$/, (m, a, b) => `${a} rounds cover all the material once in ${b} days, plus a review round the evening before the test`],
    [/^המבחן (היום|מחר) – כל החומר \((\d+) מקצים\) ועוד מקצה חזרה$/, (m, d, n) => `Test ${d === 'היום' ? 'today' : 'tomorrow'} – all the material (${n} rounds) plus a review round`],
    [/^(\d+) פרקים עד (.+) \+ חזרה ביום שלפני$/, (m, n, d) => `${n} chapters by ${d} + review the day before`],
    [/^\+(\d+)( ועוד (\d+) על הגביע)? נקודות ללוח האלופים של הקבוצה(.*)$/, (m, a, x, b, r) => `+${a}${b ? ` and ${b} for the trophy` : ''} points on the group leaderboard${r}`],
    [/^משהו השתבש בבנייה: (.*)$/, (m, r) => `Something went wrong while building: ${r}`],
    [/^לא ניתן אישור לשימוש ב-(.*)$/, (m, r) => `No permission to use ${r}`],
    [/^נשארו (\d+) תווים$/, (m, n) => `${n} characters left`],
    [/^עד (\d+) תווים$/, (m, n) => `Up to ${n} characters`],
    [/^▶ לשחק עם (.+)$/, (m, n) => `▶ Play with ${n}`],
    [/^📬 שלחנו קישור ל-(.+)$/, (m, n) => `📬 We sent a link to ${n}`],
    [/^עד (\d+) נושאים בתרגול אחד – אפשר לבנות עוד תרגול לשאר\.$/, (m, n) => `Up to ${n} topics in one practice set – you can build another one for the rest.`],
    [/^קובץ ה-PDF ארוך מדי – עד (\d+) עמודים\. אפשר לשלוח רק את העמודים של המבחן\.$/, (m, n) => `The PDF is too long – up to ${n} pages. You can send only the test's pages.`],
    [/^🔗 שליחת קישור ל(.+)$/, (m, n) => `🔗 Send the link to ${n}`],
    [/^עריכה · (.+)$/, (m, n) => `Edit · ${n}`],
    [/^מחיקת (.+)$/, (m, n) => `Delete ${n}`],
    [/^לאפס את ההתקדמות של (.+)\?$/, (m, n) => `Reset ${n}'s progress?`],
    [/^להחליף את הקישור של (.+)\?$/, (m, n) => `Replace ${n}'s link?`],
    [/^הבקשה ל(.+?) התקבלה\. כשהמורה יאשר\/תאשר – יופיע כאן הקישור של הילד\/ה$/, (m, n) => `The request for ${n} was received. When the teacher approves, your child's link will appear here`],
    [/^זה הקישור האישי של (.+?) לקבוצה\. פותחים אותו בטלפון של הילד\/ה – בלי סיסמה$/, (m, n) => `This is ${n}'s personal link to the group. Open it on your child's phone – no password`],
    [/^(.*?)בקשות ממתינות \((\d+)\)$/, (m, a, n) => `${a}Waiting requests (${n})`],
    [/^(.*?)התלמידים \((\d+)\)$/, (m, a, n) => `${a}Students (${n})`],
    [/^בתוקף עד (.+)$/, (m, d) => `valid until ${d}`],
    [/^(\d+) תלמידים$/, (m, n) => `${n} students`],
    [/^הקישור של (.+)$/, (m, n) => `${n}'s link`],
    [/^ההסכמה של (.+?) תצורף לתלמיד\/ה \(למשל הורה שני$/, (m, n) => `${n}'s consent will be attached to a student (e.g. a second parent`],
    [/^להוציא את (.+?) מהקבוצה\?$/, (m, n) => `Take ${n} out of the group?`],

    [/^סוקרים את הפרקים… (\d+) מתוך (\d+)$/, (m, a, b) => `Reviewing the chapters… ${a} of ${b}`],
    [new RegExp(`^(מורה לכיתה|מורה פרטי/ת) · כיתה ${GRX}(?: · (.+))?$`), (m, t, g, subj) => `${t === 'מורה לכיתה' ? 'Class teacher' : 'Private tutor'} · Grade ${GR[g]}${subj ? ' · ' + tr(subj) : ''}`],
    [/^הקישור הישן יפסיק לעבוד, והטלפון של (.+) יצטרך את הקישור החדש\. ההתקדמות נשמרת\.$/, (m, n) => `The old link will stop working, and ${n}'s phone will need the new one. Progress is kept.`],
    [/^✓ קישור חדש\. שלחו אותו שוב לטלפון של (.+)$/, (m, n) => `✓ A new link. Send it again to ${n}'s phone`],
    [/^למחוק את (.+)\?$/, (m, n) => `Delete ${n}?`]
  ];
  // the day of a test: היום / מחר / ביום ה׳
  function stExam(e) { const D = { 'א׳': 'Sunday', 'ב׳': 'Monday', 'ג׳': 'Tuesday', 'ד׳': 'Wednesday', 'ה׳': 'Thursday', 'ו׳': 'Friday', 'ש׳': 'Saturday' };
    return e === 'היום' ? 'today' : e === 'מחר' ? 'tomorrow' : 'on ' + (D[e.replace(/^ביום /, '')] || e); }

  const cache = new Map(); const missing = W.__i18nMissing = new Set();
  const names = () => { try { return (W.sffNames && W.sffNames()) || []; } catch (e) { return []; } };
  function translate(s) {
    // a practice set's own label (topic, chapter title, set name): its English from the set itself, or – a Hebrew set – kept as it is
    const lb = W.sffLabel && W.sffLabel(s.trim()); if (lb != null) return s.replace(s.trim(), lb);
    if (cache.has(s)) return cache.get(s);
    const lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0], t = s.trim();
    let out = null;
    if (T[t] != null) out = T[t];
    if (out == null) for (const [re, fn] of P) { const m = t.match(re); if (m) { out = fn(...m); break; } }
    if (out == null && t.includes(' · ')) { const src = t.split(' · '), parts = src.map(x => HE.test(x) ? translate(x) : x), N = names();   /* a part that stays Hebrew because it is a person's name stays as it is ("Math · נועה") */
      if (parts.every((x, i) => !HE.test(x) || N.includes(src[i].trim())) && parts.some((x, i) => x !== src[i])) out = parts.join(' · '); }
    if (out == null && t.search(HE) > 0) {              // a leading emoji / sign ("⚠️ ", "✨ "): the rest as it is, with its own punctuation
      const a = t.search(HE), pre = t.slice(0, a), rest = t.slice(a);
      if (T[rest] != null) out = pre + T[rest];
      else for (const [re, fn] of P) { const m = rest.match(re); if (m) { out = pre + fn(...m); break; } } }
    if (out == null) {                                  // non-Hebrew edges (emoji, numbers, punctuation) stay as they are
      const a = t.search(HE), b = t.length - [...t].reverse().join('').search(HE);
      const core = t.slice(a, b), pre = t.slice(0, a), post = t.slice(b);
      if (core !== t) { const c = T[core] != null ? T[core] : null;
        if (c != null) out = pre + c + post;
        else { for (const [re, fn] of P) { const m = core.match(re); if (m) { out = pre + fn(...m) + post; break; } } } }
    }
    if (out == null) { missing.add(t); out = t; }
    else out = out.replace(/[‹›]/g, c => c === '‹' ? '›' : '‹');   // "next / back" arrows point the other way in English
    const r = lead + out + trail; cache.set(s, r); return r;
  }

  // learning content – never translated
  const SKIP = '.qbox,.opts .opt,.mqa,.mBcard,.mpills,.mtans,.passage .ptext,.expl,.mcard .f,.mitem,.slots,.tiles,.wchips,.wchip,.wdetail .hint,.q-list .q>:not(.meta),#repQ,.ttile b,[translate="no"]';
  const ALLOW = '.key,.expl>b:first-child';
  const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
  const skipEl = el => !!el && !el.matches(ALLOW) && !!el.closest(SKIP) && !(el.closest('.expl') && el.matches('.expl>b:first-child'));
  let busy = false;
  // a person's name is never "translated" (a kid called נועה / שני / דנה stays herself – the dictionary's 'נועה': 'Emma' is for the
  // explanation screens only): a text that IS a name of this family stays, and a translation that would drop a name is not used
  const keepNames = (el, v, o) => { if (o === v || (el && el.closest('#intro,.icard0'))) return o; const N = names(); if (!N.length) return o;
    const t = v.trim(); if (N.includes(t)) return v;
    const lost = N.filter(x => v.includes(x) && !o.includes(x)); if (!lost.length) return o;
    // a name the translation dropped: translate again with a mark in its place – kept as a name ("נועה · Grade 5"), or, when the
    // line means nothing without it, it was a word of a fixed phrase ("מורה לכיתה" with a teacher called "מורה") → the translation
    let v2 = v; lost.forEach((x, i) => { v2 = v2.split(x).join(String.fromCharCode(0xE000 + i)); });
    const t2 = translate(v2), back = lost.reduce((a, x, i) => a.split(String.fromCharCode(0xE000 + i)).join(x), t2);
    if (t2 === v2) return HE.test(v2) ? o : v;   // nothing Hebrew left but the name (a line already translated): the name stays
    return /[\uE000-\uE0FF]/.test(t2) && !HE.test(t2.replace(/[\uE000-\uE0FF]/g, '')) ? back : v; };
  function fixText(n) { const el = n.parentElement; if (!el || el.closest('script,style') || skipEl(el)) return; const v = n.nodeValue; if (!HE.test(v)) return; const o = keepNames(el, v, translate(v)); if (o !== v) n.nodeValue = o; }
  function fixAttrs(el) { if (el.classList && el.classList.contains('langbtn')) { if (el.textContent !== 'עב') el.textContent = 'עב'; return; } if (skipEl(el)) return; for (const a of ATTRS) { const v = el.getAttribute && el.getAttribute(a); if (v && HE.test(v)) { const o = keepNames(el, v, translate(v)); if (o !== v) el.setAttribute(a, o); } } }
  function walk(root) {
    if (root.nodeType === 3) return fixText(root);
    if (root.nodeType !== 1) return;
    fixAttrs(root);
    const w = D.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n; while ((n = w.nextNode())) { if (n.nodeType === 3) fixText(n); else fixAttrs(n); }
  }
  function run(muts) {
    if (busy) return; busy = true;
    try { for (const m of muts) { if (m.type === 'characterData') fixText(m.target); else if (m.type === 'attributes') fixAttrs(m.target); else m.addedNodes.forEach(walk); } }
    finally { busy = false; }
  }
  const mo = new MutationObserver(run);

  function apply() {
    const h = D.documentElement; h.lang = lang; h.dir = lang === 'he' ? 'rtl' : 'ltr';
    if (lang === 'en' && !D.getElementById('i18n-ltr')) { const st = D.createElement('style'); st.id = 'i18n-ltr';
      st.textContent = '.carhead{flex-direction:row-reverse}'; D.head.appendChild(st); }
    D.querySelectorAll('.langbtn').forEach(b => b.textContent = lang === 'he' ? 'EN' : 'עב');
    if (lang === 'en') { mo.observe(D.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS }); if (D.body) walk(D.body); D.title = D.documentElement.classList.contains('teachapp') ? 'SFF Teachers' : 'Study for fun'; }   // the teachers' app: "SFF Teachers" (the owner's decision, 29.11)
  }
  W.SFF_LANG = () => lang;
  W.sffT = s => lang === 'en' ? keepNames(null, s, tr(s)) : s;   // a name of this family stays itself, as on the rest of the screen
  W.setLang = l => { if (l === lang) return; try { localStorage.setItem('sff_lang', l); } catch (e) {} location.reload(); };
  W.toggleLang = () => W.setLang(lang === 'he' ? 'en' : 'he');
  D.documentElement.lang = lang; D.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', apply); else apply();
})();
