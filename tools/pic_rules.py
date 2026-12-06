"""Picture rules for practice sets (used by build_set.py).

1. A question that relies on its picture (\"What is this?\", \"Which verb?\", \"X is for…\", a missing-letter word …)
   must show the ANSWER itself. Its emoji must be on the APPROVED list for that answer – otherwise the build stops
   and says so. Fix it with a clearer picture (then add the pair here after checking it) or put the Hebrew meaning
   in the question, e.g. \"j_mp (לקפוץ)\" – a question with Hebrew in it does not rely on the picture.
   (Why: 🐸 for \"jump\" made kids think \"frog\".)
2. Any other question: the picture must NOT give the answer away – show all the options or the question's data,
   never the right option alone (build_set.py stops when the picture holds only the right option's emoji).
3. No emoji newer than 2019 anywhere – older phones show an empty box.
4. A drawn shape (SHAPE(...) in a set file, shape_check): the shape the question names; every measure of the question on it,
   with the same unit; the asked measure is "?", and no label is the answer; a label up to 16 characters (one by a side: 10,
   a diagonal inside a rectangle / square: 7, a radius: 6). Its English labels (label_en_check): the same numbers, cm / cm² / m.
"""
import re

PIC_DEPENDENT = re.compile(r"^(What is this\?|Which verb\?|What color is it\?|Which animal\?|[A-Z] is for…|Starts with [A-Z]:|Starts with\?"
                           r"|How does (he|she) feel\?|[A-Za-z_]*_[A-Za-z_]*)$")
HEBREW = re.compile(r"[֐-׿]")

# answer → emojis that show exactly that word (checked by hand; one picture, one word)
APPROVED = {
    # animals
    "dog": "🐕🐶", "cat": "🐈🐱", "lion": "🦁", "alligator": "🐊", "tiger": "🐅🐯", "bird": "🐦", "ladybird": "🐞",
    "monkey": "🐒🐵", "octopus": "🐙", "elephant": "🐘", "giraffe": "🦒", "fish": "🐟",
    # colors (objects whose color is not in doubt)
    "red": "🔴🍓", "blue": "🔵💙", "green": "💚🥦🍏", "purple": "💜🍇", "black": "⚫", "orange": "🍊", "brown": "🐻", "gray": "🐘",
    # verbs: someone doing the action
    "run": "🏃", "swim": "🏊", "sleep": "😴🛌", "fly": "🕊️",
    # no emoji shows these clearly – use a sentence or the Hebrew meaning: jump, drink, eat, cut
    # grade 7 nouns
    "rain": "🌧️", "cloud": "☁️", "snow": "❄️⛄", "storm": "⛈️", "mountain": "🏔️", 
    "city": "🏙️", "earth": "🌍", "worried": "😟", "surprised": "😲", "finger": "☝️", "bone": "🦴",
    "scarf": "🧣", "coat": "🧥", "ice cream cone": "🍦", "wave": "🌊", "park": "⛲",
}
# emoji newer than 2019 (Unicode 12+) or known to render badly on older phones
TOO_NEW_SEQ = {"🧑‍🌾", "🧑‍🍳", "🧑‍🏫", "🧑‍🎓", "🧑‍⚕️", "🧑‍💻", "🧑‍🚀", "🧑‍🎨", "🧑‍🔧", "🧑‍🚒"}   # gender-neutral jobs: Emoji 12.1 (late 2019)
TOO_NEW = set("🪑🪭🛝🪁🪀🟦🟥🟫🟩🟪🟧🟨🟢🩻🪼🫏🪿🪸🫧🧇🦘🩶🪢🫖🪴🪨🪵🛖🫐🫒🫑🫓🫔🫕🦬🦣🦫🦤🪶🦭🪲🪳🪰🪱🫀🫁🥷🫂🪄🪅🪆🧋🛻🛼🪃🪓🪔🪕🦯🦽🦾🧃🧉🧊🧄🧅🦩🦥🦦🦨🦪🧆🧈🧏🧍🧎🪐🪂🤿🥽🥼🦺🩰🩱🩲🩳🩸🩹🩺")

def emojis(scene):
    items = [scene] if isinstance(scene, str) else [e for e, *_ in scene]
    return [e for e in items if not re.fullmatch(r"[A-Za-z]", e)]

def check(question, answer, scene):
    """Return a list of problems (empty when the picture is fine)."""
    out, ems = [], emojis(scene)
    new = [e for e in ems if e in TOO_NEW_SEQ or any(ch in TOO_NEW for ch in e)]
    if new: out.append(f"emoji newer than 2019: {''.join(new)}")
    q = question.replace("⁦", "").replace("⁩", "").strip()
    if not HEBREW.search(q) and PIC_DEPENDENT.match(q):
        a = answer.strip().lower()
        if len(a) == 1:   # "Starts with?" → the picture must be an approved word that starts with that letter
            ok = "".join(v for w, v in APPROVED.items() if w.startswith(a))
        else:
            ok = APPROVED.get(a, "")
        if not any(e in ok for e in ems):
            out.append(f"the picture {''.join(ems) or '(none)'} does not clearly show \"{answer}\" – use an approved picture or add the Hebrew meaning to the question")
    return out


# ---------- drawn shapes (SHAPE in build_set.py; drawn by shapeSvg in public/index.html; the same keys in build-core.js) ----------
SHAPE_KEYS = {"tri": "b h s1 s2 v", "rtri": "a b c v", "iso": "b s h v m", "para": "b h s t v x", "trap": "a b h s v", "rect": "a b d v x", "sq": "a d v x", "sqc": "a r", "rhomb": "a a2 d1 d2 v"}
SHAPE_CAPS = ["area", "per", "n1", "n2"]      # captions under the shape (at most two); n1 / n2: data named by letters ("AC = 12", "AM = ?")
SHAPE_LETTERS = ("v", "x", "m")              # letters: the vertices ("ABCD"), the diagonals' meeting point, the middle of an isosceles base
SHAPE_WORD = {"tri": r"משולש", "rtri": r"ישר[- ]זווית|ניצב|יתר", "iso": r"שווה[- ]שוקיים|AB ?= ?AC", "para": r"מקבילית", "trap": r"טרפז", "rect": r"מלבן", "sq": r"ריבוע", "sqc": r"ריבוע.*עיגול", "rhomb": r"מעוין"}
SHAPE_NOT = {"tri": r"ישר[- ]זווית|שווה[- ]שוקיים|ניצב", "rect": r"ריבוע", "sq": r"עיגול"}       # a more exact shape is named
UNITS = {"ס״מ": "cm", "סמ״ר": "cm²", "מ״מ": "mm", "ק״מ": "km", "מ״ר": "m²", "מ'": "m", "מ׳": "m", "מטר": "m"}
UNIT_RE = "|".join(sorted(map(re.escape, UNITS), key=len, reverse=True))
WORDS_EN = {"שטח": "Area", "היקף": "Perimeter"}
ISO = re.compile(r"[\u2066-\u2069\u202A-\u202E]")
NUM = r"\d+(?:[.,]\d+)?"
_flat = lambda t: re.sub(r"\s", "", ISO.sub("", str(t)))

def _measures(text):
    """[(number, unit or None)] of a text: a number's unit is the one written after it, else the next one of its sentence ("5 ו-9 ס״מ", "20 על 21 ס״מ")."""
    t, out = ISO.sub("", str(text)), []
    for m in re.finditer(NUM, t):
        rest = t[m.end():]
        u = re.match(r"\s*(" + UNIT_RE + r")", rest) or re.match(r"\s*(?:ו-?|על|,)\s*" + NUM + r"(?:\s*(?:ו-?|על|,)\s*" + NUM + r")?\s*(" + UNIT_RE + r")", rest)
        if not u: u = re.match(r"[^.?!]*?(?<![\w֐-׿])(" + UNIT_RE + r")", rest)      # "בסיסים 6 ו-10, גובה 4 ס״מ": the unit written later in the sentence
        out.append((m.group(0), u.group(1).replace("מ׳", "מ'") if u else None))
    return out

def shape_check(question, answer, sh):
    """Problems of a drawn shape (empty when it is fine)."""
    out, q, k, l = [], ISO.sub("", str(question)), sh.get("k"), sh.get("l") or {}
    if k not in SHAPE_KEYS: return [f"unknown shape \"{k}\" – one of {', '.join(SHAPE_KEYS)}"]
    roles = SHAPE_KEYS[k].split() + SHAPE_CAPS
    if sum(1 for r in l if r in SHAPE_CAPS) > 2: out.append("at most two captions (area / per / n1 / n2)")
    for r in l:
        if r not in roles: out.append(f"{k} has no \"{r}\" ({' '.join(roles)})")
    if not l: out.append("no labels")
    if not re.search(SHAPE_WORD[k], q): out.append(f"a {k} is drawn, but the question does not name it ({SHAPE_WORD[k]})")
    if k in SHAPE_NOT and re.search(SHAPE_NOT[k], q): out.append(f"a plain {k} is drawn, but the question names a more exact shape")
    for o, w in SHAPE_WORD.items():
        if o != k and o not in ("tri", "rtri", "iso") and k not in ("tri", "rtri", "iso") and re.search(w, q) and not re.search(SHAPE_WORD[k], q): out.append(f"the question is about a {o}")
    for r, v in l.items():
        if r in SHAPE_LETTERS:
            n = {"v": 3 if k in ("tri", "rtri", "iso") else 4}.get(r, 1)
            if not (re.fullmatch(r"[A-Z]{%d}" % n, v) or (r == "x" and v == ".")): out.append(f"{r} = \"{v}\": {n} capital letter(s)")
            elif any(c not in q for c in v if c != ".") and r != "v": out.append(f"the letter {v} is not in the question")
            continue
        if r in ("n1", "n2") and "=" in v and "?" in "".join(l.values()) and all(n in re.findall(NUM, q) for n in re.findall(NUM, v)): pass
        elif r in ("n1", "n2") and "=" in v and _flat(v.split("=", 1)[1]).lower() == _flat(answer).lower(): out.append(f"the caption \"{v}\" gives the answer – write \"= ?\"")
        lim = 16 if r in SHAPE_CAPS else 7 if r == "d" else 6 if r == "r" else 10
        if len(v) > lim: out.append(f"label \"{v}\" is longer than {lim} characters")
        own = any("?" in x for x in l.values()) and re.findall(NUM, v) and all(n in re.findall(NUM, q) for n in re.findall(NUM, v))   # the question's own datum, and the asked measure is marked ("AB = 7. DC?")
        if own: pass
        elif _flat(v).lower() == _flat(answer).lower(): out.append(f"the label \"{v}\" is the answer – the asked measure is \"?\"")
        if "→" in v or "←" in v: out.append(f"label \"{v}\": no arrows")
    expr = {r for r, v in l.items() if re.search(r"[a-z]", v) and r not in SHAPE_LETTERS}          # a label with a letter: an expression ("2x", "x+4") – the unknown is its letter
    asks = sum(1 for v in l.values() if "?" in v)
    if asks > 1: out.append("more than one \"?\"")
    last = re.split(r"[.:,]", q.rstrip(" ?"))[-1]
    if not asks and not expr and not re.search(r"שטח|היקף", last): out.append("the asked measure is not marked – label it \"?\" (only an asked area / perimeter may go unmarked)")
    # every measure of the question is on the drawing with the same unit, and the drawing adds none
    qm, lm = _measures(q), [x for r, v in l.items() if r not in expr for x in _measures(v)]
    xn = [n for r in expr for n in re.findall(NUM, l[r])]             # an expression's numbers carry no unit ("x + 3")
    for n in xn:
        if n not in [a for a, _ in qm]: out.append(f"the drawing's {n} (in an expression) is not in the question")
    for n, u in qm:
        if (n, u) not in lm and n not in xn: out.append(f"the question's {n}{' ' + u if u else ''} is not on the drawing" + (" with that unit" if any(n == a for a, _ in lm) else ""))
    for n, u in lm:
        if (n, u) not in qm: out.append(f"the drawing's {n}{' ' + u if u else ''} is not in the question")
    # never misleading: a height is shorter than the slanted side beside it, a leg shorter than the hypotenuse
    f = lambda r: float(re.search(NUM, l[r]).group(0).replace(",", ".")) if r in l and r not in expr and re.search(NUM, l[r]) else None
    for a, b in (("h", "s"), ("h", "s1"), ("h", "s2"), ("a", "c"), ("b", "c"), ("a", "d"), ("b", "d")):
        if (k, a) in (("trap", "a"), ("para", "a")): continue
        if f(a) is not None and f(b) is not None and f(a) >= f(b): out.append(f"{a} = {l[a]} is not shorter than {b} = {l[b]}")
    return out

def label_en(v):
    """A shape's Hebrew label with its unit in English ("7 ס״מ" → "7 cm", "שטח 45 סמ״ר" → "Area 45 cm²") – what SFF_EN_DUMP fills in."""
    v = re.sub(UNIT_RE, lambda m: UNITS[m.group(0)], str(v))
    for he, en in WORDS_EN.items(): v = re.sub(r"^" + he + r"(?=\s)", en, v)
    return v

def label_en_check(he, en):
    out = []
    if HEBREW.search(en): out.append("Hebrew left")
    if len(en) > (16 if re.match(r"שטח|היקף|[A-Z]", he) else 10): out.append("too long")
    if re.findall(NUM, he) != re.findall(NUM, en): out.append(f"not the numbers of \"{he}\"")
    hu, eu = [UNITS[u] for u in re.findall(UNIT_RE, he)], re.findall(r"(?<![A-Za-z])(cm²|m²|cm|mm|km|m)(?![A-Za-z²])", en)
    if hu != eu: out.append(f"the unit of \"{he}\" is {' '.join(hu) or 'none'}")
    if ("?" in he) != ("?" in en): out.append("the \"?\" is the asked measure in both languages")
    return out
