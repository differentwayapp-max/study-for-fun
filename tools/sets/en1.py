# Practice set: English enrichment, grade 1 (כיתה א') – a listening set (listen=True): the kid does not read.
# The question is heard (the app says it in English; the word shows only when the phone has no English voice), the
# options are pictures – an emoji, a group to count, or a letter as a big picture. Topics: colours, numbers 1–10, the
# letters with a word (name + sound, no reading). Not test material ("העשרה") – no test date, no readiness.
# The same topics as en3, in another way: there the kid reads, here the kid hears and taps a picture.
# Run: python3 -I tools/build_set.py tools/sets/en1.py

CO, NU, LE = "Colors", "Numbers 1–10", "Letters & words"

SET = dict(sname="צבעים, מספרים ואותיות", name="English א' – העשרה", grade=0, subject="אנגלית",
           title="אנגלית לקטנים – העשרה: צבעים, מספרים ואותיות",
           desc="העשרה באנגלית לכיתה א' – לא חומר מבחן. הילד שומע מילה באנגלית ולוחץ על התמונה: צבעים, מספרים עד 10, ואותיות עם מילה (A – apple).",
           desc_en="English enrichment for grade 1 – not test material. The kid hears an English word and taps the picture: colors, numbers to 10, letters with a word (A – apple).",
           tags=["Listening", "Colors", "Numbers 1–10", "Letters"],
           examDate="", dailyGoal=2, perRound=10, listen=True, enrich=True,
           topics=[CO, NU, LE])
MAX_Q_WORDS = 5
ANSWER_IN_Q_OK = True   # the question is heard, not read: a heard letter ("B") is tapped as its picture – the text shows only as a fallback


def Q(t, q, opts, ans, expl): return (t, q, opts, ans, expl, None)


# ---- colours: hearts (one shape, only the colour differs), then things that are always that colour ----
HEART = {"red": "❤️", "orange": "🧡", "yellow": "💛", "green": "💚", "blue": "💙", "purple": "💜", "pink": "💗",
         "black": "🖤", "white": "🤍", "brown": "🤎"}
HE = {"red": "אדום", "orange": "כתום", "yellow": "צהוב", "green": "ירוק", "blue": "כחול", "purple": "סגול", "pink": "ורוד",
      "black": "שחור", "white": "לבן", "brown": "חום"}
DIS = {"red": ["blue", "green", "yellow"], "orange": ["purple", "blue", "green"], "yellow": ["blue", "red", "black"],
       "green": ["red", "pink", "brown"], "blue": ["yellow", "orange", "red"], "purple": ["green", "yellow", "white"],
       "pink": ["black", "green", "blue"], "black": ["yellow", "pink", "white"], "white": ["black", "brown", "purple"],
       "brown": ["blue", "white", "pink"]}
hearts = [Q(CO, c, [HEART[c]] + [HEART[d] for d in DIS[c]], 0, f"{c} = {HE[c]}") for c in HEART]
THING = {"red": "🍓", "orange": "🥕", "yellow": "🍌", "green": "🥦", "blue": "👖", "purple": "🍆", "pink": "🐷",
         "black": "🎩", "white": "☁️", "brown": "🐻"}
THING_HE = {"red": "תות", "orange": "גזר", "yellow": "בננה", "green": "ברוקולי", "blue": "ג'ינס", "purple": "חציל", "pink": "חזיר",
            "black": "כובע", "white": "ענן", "brown": "דוב"}
things = [Q(CO, f"something {c}", [THING[c]] + [THING[d] for d in DIS[c]], 0, f"{c} = {HE[c]} – כמו ה{THING_HE[c]}") for c in THING]

# ---- numbers 1–10: a group to count (each question its own thing), then a number with a thing ----
NUM = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"]
NHE = ["אחת", "שתיים", "שלוש", "ארבע", "חמש", "שש", "שבע", "שמונה", "תשע", "עשר"]
NEAR = {1: [2, 3, 4], 2: [1, 3, 4], 3: [2, 4, 5], 4: [3, 5, 2], 5: [4, 6, 3], 6: [5, 7, 4], 7: [6, 8, 5], 8: [7, 9, 6], 9: [8, 10, 7], 10: [9, 8, 7]}
OBJ = ["🍎", "🐟", "🌸", "🚗", "⚽", "🐤", "🍪", "🎈", "🐞", "🍓"]   # one thing each – never a pair (🍒) or a bunch (🍇): the kid counts what they see
count = [Q(NU, NUM[n - 1], [OBJ[n - 1] * n] + [OBJ[n - 1] * k for k in NEAR[n]], 0, f"{NUM[n - 1]} = {NHE[n - 1]}") for n in range(1, 11)]
THINGS = [(1, "one sun", "☀️"), (2, "two cats", "🐱"), (3, "three stars", "⭐"), (4, "four dogs", "🐶"), (5, "five birds", "🐦"),
          (6, "six balls", "🏀"), (7, "seven trees", "🌳"), (8, "eight bees", "🐝"), (9, "nine eggs", "🥚"), (10, "ten hearts", "💜")]
NEAR2 = {1: [2, 3, 5], 2: [3, 4, 1], 3: [4, 2, 6], 4: [5, 3, 6], 5: [6, 4, 3], 6: [7, 5, 8], 7: [6, 8, 9], 8: [9, 7, 6], 9: [10, 8, 7], 10: [8, 9, 7]}
numthings = [Q(NU, q, [e * n] + [e * k for k in NEAR2[n]], 0, f"{NUM[n - 1]} = {NHE[n - 1]}") for n, q, e in THINGS]

# ---- letters with a word: "B, b, ball" → ⚽ (the name, the sound, the word – no reading) ----
LW = [("A", "apple", "🍎", "תפוח"), ("B", "ball", "⚽", "כדור"), ("C", "cat", "🐱", "חתול"), ("D", "dog", "🐶", "כלב"),
      ("E", "egg", "🥚", "ביצה"), ("F", "fish", "🐟", "דג"), ("G", "grapes", "🍇", "ענבים"), ("H", "hat", "🎩", "כובע"),
      ("I", "ice cream", "🍦", "גלידה"), ("J", "jeans", "👖", "ג'ינס"), ("K", "key", "🔑", "מפתח"), ("L", "lion", "🦁", "אריה"),
      ("M", "moon", "🌙", "ירח"),
      ("N", "nose", "👃", "אף"), ("O", "octopus", "🐙", "תמנון"), ("P", "pig", "🐷", "חזיר"), ("Q", "queen", "👸", "מלכה"),
      ("R", "rabbit", "🐰", "ארנב"), ("S", "sun", "☀️", "שמש"), ("T", "tree", "🌳", "עץ"), ("U", "umbrella", "☂️", "מטרייה"),
      ("V", "van", "🚐", "מסחרית"), ("W", "watch", "⌚", "שעון"), ("Z", "zebra", "🦓", "זברה")]


def letters(part):
    out = []
    for k, (L, w, e, he) in enumerate(part):
        others = [x for x in part if x[0] != L]
        dis = [others[(k + j * 3) % len(others)][2] for j in (1, 2, 3)]
        out.append(Q(LE, f"the letter {L}, {w}", [e] + dis, 0, f"{L} כמו {w} – {he}"))
    return out


# ---- review: the same topics from another angle – the letter itself as the picture, colour circles, the number as a digit ----
review = [Q(LE, f"the letter {L}", [L] + d, 0, f"{L} – {n}") for L, d, n in [
    ("B", ["D", "P", "R"], "בִּי"), ("D", ["B", "P", "O"], "דִּי"), ("M", ["N", "W", "H"], "אֶם"), ("S", ["Z", "C", "G"], "אֶס"),
    ("A", ["H", "V", "K"], "אֵיי"), ("T", ["F", "L", "I"], "טִי"), ("O", ["Q", "C", "U"], "אוֹ"), ("E", ["F", "B", "H"], "אִי")]]
CIRC = {"red": "🔴", "blue": "🔵", "yellow": "🟡", "orange": "🟠", "purple": "🟣", "brown": "🟤", "black": "⚫", "white": "⚪"}
for c, d in [("red", ["yellow", "blue", "black"]), ("orange", ["purple", "red", "black"]), ("brown", ["white", "yellow", "blue"]),
             ("purple", ["orange", "yellow", "red"]), ("white", ["black", "brown", "blue"])]:
    review.append(Q(CO, f"the {c} circle", [CIRC[c]] + [CIRC[x] for x in d], 0, f"{c} = {HE[c]}"))
# numbers in the review: counting new things (the digits heard → written are en2's)
for n, q, e, d in [(4, "four frogs", "🐸", [3, 5, 6]), (7, "seven lemons", "🍋", [6, 8, 5]), (2, "two bikes", "🚲", [3, 1, 4]),
                   (9, "nine gifts", "🎁", [8, 10, 7]), (6, "six butterflies", "🦋", [5, 7, 4]), (3, "three ducks", "🦆", [2, 4, 5])]:
    review.append(Q(NU, q, [e * n] + [e * k for k in d], 0, f"{NUM[n - 1]} = {NHE[n - 1]}"))

C = [("צבעים – לבבות", [CO], hearts),
     ("צבעים – מה בצבע הזה?", [CO], things),
     ("מספרים – כמה יש?", [NU], count),
     ("מספרים – כמה ומה", [NU], numthings),
     ("אותיות A עד M", [LE], letters(LW[:13])),
     ("אותיות N עד Z", [LE], letters(LW[13:])),
     ("חזרה כללית", [CO, NU, LE], review)]
KINDS = {"צבעים – לבבות": "word", "צבעים – מה בצבע הזה?": "word", "מספרים – כמה יש?": "word", "מספרים – כמה ומה": "word",
         "אותיות A עד M": "abc", "אותיות N עד Z": "abc", "חזרה כללית": "rev"}
