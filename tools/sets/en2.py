# Practice set: English enrichment, grade 2 (כיתה ב') – a listening set (listen=True): the kid hears and taps a picture.
# The same topics as en1 a level up and from another angle: a colour with a shape or a thing ("a red square", "the blue book"),
# numbers 1–20 heard → the digits (teen / -ty), capital and small letters (recognising the shape, not reading words),
# short heard phrases ("three red apples"). Not test material ("העשרה") – no test date, no readiness.
# Run: python3 -I tools/build_set.py tools/sets/en2.py

CS, NU, AB, PH = "Colors & shapes", "Numbers 1–20", "Big & small letters", "Short phrases"

SET = dict(name="English ב' – העשרה", grade=1, subject="אנגלית",
           title="אנגלית לקטנים – העשרה: צבעים, מספרים עד 20 ואותיות",
           desc="העשרה באנגלית לכיתה ב' – לא חומר מבחן. הילד שומע באנגלית ולוחץ על התמונה: צבע וצורה, מספרים עד 20, אות גדולה וקטנה, צירופים קצרים (three red apples).",
           desc_en="English enrichment for grade 2 – not test material. The kid hears English and taps the picture: colors and shapes, numbers to 20, big and small letters, short phrases (three red apples).",
           tags=["Listening", "Colors & shapes", "Numbers 1–20", "Big & small letters", "Short phrases"],
           examDate="", dailyGoal=2, perRound=10, listen=True, enrich=True,
           topics=[CS, NU, AB, PH])
MAX_Q_WORDS = 4
ANSWER_IN_Q_OK = True   # heard, not read: "big B" is tapped as the letter B – the text shows only as a fallback


def Q(t, q, opts, ans, expl): return (t, q, opts, ans, expl, None)


HE = {"red": "אדום", "orange": "כתום", "yellow": "צהוב", "green": "ירוק", "blue": "כחול", "purple": "סגול", "pink": "ורוד",
      "black": "שחור", "white": "לבן", "brown": "חום"}

# ---- a colour and a shape (a circle or a heart): the same colour in the other shape and the same shape in another colour are
#      the distractors (coloured squares 🟥🟦… are newer than 2019 – not used) ----
CIR = {"red": "🔴", "blue": "🔵", "yellow": "🟡", "orange": "🟠", "purple": "🟣", "brown": "🟤", "black": "⚫", "white": "⚪"}
HRT = {"red": "❤️", "blue": "💙", "yellow": "💛", "orange": "🧡", "purple": "💜", "brown": "🤎", "black": "🖤", "white": "🤍"}
shapes = []
for c, other in [("red", "blue"), ("blue", "red"), ("yellow", "purple"), ("orange", "black"), ("purple", "yellow"),
                 ("brown", "white"), ("black", "orange"), ("white", "brown")]:
    shapes.append(Q(CS, f"a {c} circle", [CIR[c], HRT[c], CIR[other], HRT[other]], 0, f"{c} circle = עיגול {HE[c]}"))
for c, other in [("red", "yellow"), ("blue", "orange")]:
    shapes.append(Q(CS, f"a {c} heart", [HRT[c], CIR[c], HRT[other], CIR[other]], 0, f"{c} heart = לב {HE[c]}"))

# ---- the colour of a thing: books (one thing, only the colour differs), then flowers, leaves, an apple ----
BOOK = {"red": "📕", "green": "📗", "blue": "📘", "orange": "📙"}
things = [Q(CS, f"the {c} book", [BOOK[c]] + [BOOK[x] for x in BOOK if x != c], 0, f"{c} book = ספר {HE[c]}") for c in BOOK]
# the colour heard together with the thing: a thing in another colour and another thing in the same colour are the distractors
# (en1 already has the hearts – here flowers, leaves and apples)
for q, o, x in [("a green apple", ["🍏", "🍎", "🥒", "🍋"], "green apple = תפוח ירוק"),
                ("a red flower", ["🌹", "🌻", "💮", "🍓"], "red flower = פרח אדום"),
                ("a yellow flower", ["🌻", "🌹", "💮", "🍋"], "yellow flower = פרח צהוב"),
                ("a white flower", ["💮", "🌹", "🌻", "☁️"], "white flower = פרח לבן"),
                ("a green leaf", ["🍃", "🍁", "🌹", "🥒"], "green leaf = עלה ירוק"),
                ("a red leaf", ["🍁", "🍃", "🌻", "🍓"], "red leaf = עלה אדום")]:
    things.append(Q(CS, q, o, 0, x))

# ---- numbers: heard → the digits (1–10, then 11–20: teen against -ty) ----
NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen",
       "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"]
small = [Q(NU, f"the number {NUM[n]}", [str(n)] + [str(x) for x in d], 0, f"{NUM[n]} = {n}") for n, d in [
    (1, [7, 4, 10]), (2, [5, 3, 12]), (3, [8, 13, 6]), (4, [14, 9, 1]), (5, [2, 15, 8]),
    (6, [9, 16, 3]), (7, [1, 17, 4]), (8, [3, 18, 6]), (9, [6, 19, 1]), (10, [1, 0, 20])]]
teens = [Q(NU, NUM[n], [str(n)] + [str(x) for x in d], 0, f"{NUM[n]} = {n}") for n, d in [
    (11, [1, 17, 12]), (12, [20, 2, 21]), (13, [30, 3, 31]), (14, [40, 4, 41]), (15, [50, 5, 51]),
    (16, [60, 6, 61]), (17, [70, 7, 71]), (18, [80, 8, 81]), (19, [90, 9, 91]), (20, [12, 2, 10])]]

# ---- capital and small letters: recognising the shape (one-letter answers keep their case: B ≠ b) ----
letters = [Q(AB, f"big {L}", [L, L.lower()] + d, 0, f"big {L} = {L} גדולה") for L, d in [
    ("G", ["C", "c"]), ("R", ["P", "p"]), ("N", ["M", "m"]), ("H", ["K", "k"]), ("E", ["F", "f"]), ("Y", ["V", "v"])]]
letters += [Q(AB, f"small {l}", [l, l.upper()] + d, 0, f"small {l} = {l} קטנה") for l, d in [
    ("b", ["d", "D"]), ("q", ["p", "P"]), ("n", ["h", "H"]), ("t", ["f", "F"]), ("g", ["j", "J"]), ("w", ["v", "V"])]]

# ---- short heard phrases: a number, a colour and a thing together ----
phrases = [
    Q(PH, "three red apples", ["🍎🍎🍎", "🍏🍏🍏", "🍎🍎", "🍎🍎🍎🍎"], 0, "three = 3, red = אדום, apples = תפוחים"),
    Q(PH, "two yellow circles", ["🟡🟡", "🔵🔵", "🟡🟡🟡", "🟡"], 0, "two = 2, yellow = צהוב"),
    Q(PH, "four blue books", ["📘📘📘📘", "📗📗📗📗", "📘📘📘", "📘📘📘📘📘"], 0, "four = 4, blue = כחול, books = ספרים"),
    Q(PH, "two brown bears", ["🐻🐻", "🐼🐼", "🐻", "🐻🐻🐻"], 0, "two = 2, brown = חום, bears = דובים"),
    Q(PH, "five purple hearts", ["💜💜💜💜💜", "💛💛💛💛💛", "💜💜💜💜", "💜💜💜💜💜💜"], 0, "five = 5, purple = סגול"),
    Q(PH, "one orange carrot", ["🥕", "🥕🥕", "🥒", "🥒🥒"], 0, "one = 1, orange carrot = גזר כתום"),
    Q(PH, "six black squares", ["⬛⬛⬛⬛⬛⬛", "⬜⬜⬜⬜⬜⬜", "⬛⬛⬛⬛⬛", "⬛⬛⬛⬛⬛⬛⬛"], 0, "six = 6, black = שחור"),
    Q(PH, "three white clouds", ["☁️☁️☁️", "☁️☁️", "🌧️🌧️🌧️", "☁️☁️☁️☁️"], 0, "three = 3, white clouds = עננים לבנים"),
    Q(PH, "seven red hearts", ["❤️❤️❤️❤️❤️❤️❤️", "💙💙💙💙💙💙💙", "❤️❤️❤️❤️❤️❤️", "❤️❤️❤️❤️❤️❤️❤️❤️"], 0, "seven = 7, red = אדום"),
    Q(PH, "four green books", ["📗📗📗📗", "📕📕📕📕", "📗📗📗", "📗📗"], 0, "four = 4, green = ירוק"),
]

# ---- review: new phrasing of the same topics ----
review = [
    Q(CS, "a pink flower", ["🌸", "🌻", "💮", "🐷"], 0, "pink flower = פרח ורוד"),
    Q(CS, "an orange ball", ["🏀", "⚽", "🍊", "🎾"], 0, "orange ball = כדור כתום"),
    Q(CS, "a black square", ["⬛", "⬜", "⚫", "⚪"], 0, "black square = ריבוע שחור"),
    Q(AB, "big M", ["M", "m", "W", "w"], 0, "big M = M גדולה"),
    Q(AB, "small r", ["r", "R", "n", "N"], 0, "small r = r קטנה"),
    Q(NU, "number zero", ["0", "10", "8", "6"], 0, "zero = 0"),
    Q(AB, "small d", ["d", "D", "b", "B"], 0, "small d = d קטנה"),
    Q(AB, "big Q", ["Q", "q", "O", "o"], 0, "big Q = Q גדולה"),
    Q(PH, "two pink pigs", ["🐷🐷", "🐷", "🐷🐷🐷", "🐻🐻"], 0, "two = 2, pigs = חזירים"),
    Q(PH, "five yellow stars", ["⭐⭐⭐⭐⭐", "⭐⭐⭐⭐", "⭐⭐⭐⭐⭐⭐", "⭐⭐⭐"], 0, "five = 5, stars = כוכבים"),
]

C = [("צבע וצורה", [CS], shapes),
     ("איזה צבע? ספרים, פרחים ועלים", [CS], things),
     ("מספרים 1 עד 10", [NU], small),
     ("מספרים 11 עד 20", [NU], teens),
     ("אות גדולה ואות קטנה", [AB], letters),
     ("כמה, איזה צבע ומה", [PH], phrases),
     ("חזרה כללית", [CS, NU, AB, PH], review)]
KINDS = {"צבע וצורה": "word", "איזה צבע? ספרים, פרחים ועלים": "word", "מספרים 1 עד 10": "word", "מספרים 11 עד 20": "word",
         "אות גדולה ואות קטנה": "abc", "כמה, איזה צבע ומה": "word", "חזרה כללית": "rev"}
