"""Build a practice set into a share code the app can import.

Usage:  python3 -I tools/build_set.py tools/sets/<file>.py
Writes  public/share/<id>.txt  (an SFF1: code). In the app: New practice → 🔗 → type  SFF1@<id>  → Import.
Checks the same rules the app uses (clean, needsPic, riddleOK) so no AI pass is needed after import.
"""
import base64, json, pathlib, random, re, secrets, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import pic_rules   # the picture must show the answer itself; no emoji newer than 2019

src = pathlib.Path(sys.argv[1])
def COUNT(*rows, top=10, bottom=84):
    """Counting picture: each row is (emoji, n). Lays the emoji out one by one, evenly, inside the frame.
    COUNT(("🍎", 3))  ·  COUNT(("🐟", 3), ("🐟", 3))  ·  COUNT(("🍎", 2), ("🍎", 2), ("🍎", 2))  (groups of 2)"""
    split = []                                                     # more than 6 in a row gets too small: wrap into rows of ≤ 6
    for e, n in rows:
        k = -(-n // 6); per = -(-n // k)
        split += [(e, min(per, n - i * per)) for i in range(k)]
    rows = split
    r, out = len(rows), []
    for i, (e, n) in enumerate(rows):
        s = min(44, 0.75 * (bottom - top) / r, 125 / n)          # font size in % of the frame height (the frame is 16:10)
        y = top + (bottom - top) * (i + .5) / r
        step = min(92 / n, s / 1.6 * 1.35)                        # % of the width between neighbours
        for j in range(n): out.append((e, round(50 + (j - (n - 1) / 2) * step, 1), round(y, 1), round(s)))
    return out

def TXT(*lines, s=None):
    """A number card instead of a decoration: TXT("12 → ?")  ·  TXT("5 + 3", "= ?"). Shown big, left-to-right."""
    n = len(lines); z = s or min(34, 70 / n, 140 / max(len(l) for l in lines))
    return [(l, 50, round(14 + 70 * (i + .5) / n, 1), round(z)) for i, l in enumerate(lines)]

class OptRow(list):
    """A picture row whose pictures ARE the options (made by OPTS) – the only kind of row the build may shuffle."""
def OPTS(*es, y=52):
    """The options as pictures, side by side, in the same order as the question's options (picture k = option k; fewer
    pictures = the first options). The build moves them so the answer is not always in the same place:
    Q(..., ["כלב", "חתול", "דג", "ציפור"], ..., OPTS("🐕", "🐈", "🐟", "🐦"))"""
    n = len(es); s = min(40, 125 / n); step = min(92 / n, s / 1.6 * 1.35)
    return OptRow((e, round(50 + (j - (n - 1) / 2) * step, 1), y, round(s)) for j, e in enumerate(es))

class ShapeItem(tuple):
    """The scene item of a drawn shape: an invisible sign (an app from before shapes draws nothing for it) + .shape."""
def _num(t):
    m = re.search(r"\d+(?:\.\d+)?", str(t or "")); return float(m.group(0)) if m else None
def SHAPE(kind, **labels):
    """A drawn shape with its measures (the app draws it as an SVG instead of the text cards; the cards stay in the picture
    as the backup an older app shows):  TXT("בסיס 7 ס״מ", "גובה 4 ס״מ") + SHAPE("para", b="7 ס״מ", h="4 ס״מ")
    The asked measure is "?"; a label is never the answer. Roles (pic_rules.SHAPE_KEYS):
      tri b h s1 s2 · rtri a b c (legs, hypotenuse) · iso b s h · para b h s · trap a b h s (a = the top base) · rect a b d ·
      sq a d · sqc a r (a square with a circle inside, r = its radius) · rhomb a a2 d1 d2 (d1 = the long diagonal, a2 = the side beside a – two expressions)   + area= / per= (a caption under the shape, e.g. "שטח 45 סמ״ר").
    Letters: v="ABCD" names the vertices (a triangle from its top, a quadrilateral from its top left, clockwise; a rhombus from its top), x="M" draws both
    diagonals of a para / rect / sq and names their meeting point ("." = no letter), m="D" the line from an isosceles triangle's top to the middle of its base,
    t = a parallelogram's top side; n1= / n2= a caption for data named by letters ("AC = 12", "AM = ?"). At most two captions.
    Not to scale, but never misleading: the longer of two known measures is drawn longer (legs, a rectangle's sides,
    a trapezoid's bases, a rhombus's diagonals; an isosceles triangle whose base is not longer than its leg is drawn tall,
    and so is a parallelogram / trapezoid whose height is longer than its base)."""
    l = {k: str(v) for k, v in labels.items() if v is not None and str(v) != ""}
    sh = {"k": kind, "l": l}
    pair = {"rtri": ("a", "b"), "rect": ("b", "a"), "trap": ("a", "b"), "rhomb": ("d2", "d1")}.get(kind)   # (the shorter, the longer) as drawn
    if pair:
        x, y = _num(l.get(pair[0])), _num(l.get(pair[1]))
        if x is not None and y is not None:
            if x > y: l[pair[0]], l[pair[1]] = l[pair[1]], l[pair[0]]; x, y = y, x
            if kind in ("rtri", "rect") and y: sh["r"] = round(max(.35, min(1, x / y)), 2)
    if kind == "iso" and _num(l.get("b")) is not None and _num(l.get("s")) is not None and _num(l["b"]) <= _num(l["s"]): sh["r"] = round(max(.35, _num(l["b"]) / _num(l["s"])), 2)   # drawn tall
    if kind in ("para", "trap"):                       # the height is longer than the (long) base: drawn tall
        bb, hh = _num(l.get("b")), _num(l.get("h"))
        if bb and hh and hh > bb: sh["r"] = round(max(.35, bb / hh), 2)
    it = ShapeItem(("\uFE0F", 50, 50, 10)); it.shape = sh
    return [it]

ns = {"COUNT": COUNT, "TXT": TXT, "OPTS": OPTS, "SHAPE": SHAPE}
exec(src.read_text(encoding="utf-8"), ns)
SET, C = ns["SET"], ns["C"]

def bases(e):
    """How many separate emoji are in e (ZWJ sequences, skin tones, keycaps and flags count as one)."""
    n, cps, i = 0, [ord(c) for c in e], 0
    while i < len(cps):
        c = cps[i]
        if c in (0xFE0F, 0xFE0E, 0x20E3) or 0x1F3FB <= c <= 0x1F3FF or (i and cps[i - 1] == 0x200D) or c == 0x200D: i += 1; continue
        if 0x1F1E6 <= c <= 0x1F1FF and i + 1 < len(cps) and 0x1F1E6 <= cps[i + 1] <= 0x1F1FF: i += 1
        n += 1; i += 1
    return n
EMOJI_RE = re.compile("[\u2300-\u23FF\u2600-\u27BF\u2B00-\u2BFF\U0001F000-\U0001FAFF\uFE0F\u20E3\u200D]")   # arrows (→) and math signs (−) are text
def is_text(e): return not EMOJI_RE.search(e)          # a picture item that is a number card / short text, e.g. "12 → ?"
# a picture that has nothing to do with the question: only allowed next to other, real items
GENERIC = set("🤔 ❓ ❔ 🔢 ➕ ➖ ✖️ ➗ 🧮 💯 ✏️ 📝 ✍️ 🔍 📚 💭 ✨ 🎯 🏆".split())
PAIR_RE = re.compile(r"\((-?[\d.]+),(-?[\d.]+)\)")   # an ordered pair without the space
def words(t): return len(re.sub(r"\((-?[\d.]+), (-?[\d.]+)\)", r"(\1,\2)", str(t)).split())   # a coordinate pair "(2, 180)" is one word
def scene(s):
    if isinstance(s, str): return [{"e": s, "x": 50, "y": 52, "s": 56}]
    return [{"e": it[0], "x": it[1], "y": it[2], "s": it[3], **({"shape": it.shape} if isinstance(it, ShapeItem) else {})} for it in s]

errors, warns, qs, chapters = [], [], [], []
LISTEN = bool(SET.get("listen"))   # the enrichment sets for grades 1–2: the question is heard, the options are pictures (index.html: isListen)
SRC_OPTS = []   # each question's options in the source order (the English file lists them so)
# core facts (tools/core_facts.json: set id → question texts): they come back in later stations as review questions, in another game
_nq = lambda t: re.sub(r"[\s\u0591-\u05C7\u2066-\u2069]", "", str(t))
# the set's short display name (shown big in the app, the subject and date small under it): tells two sets of a subject apart
SNAME_MAX, SNAME_EN_MAX = 24, 28
_sn = str(SET.get("sname", "")).strip()
# a whole-year set: "<subject> · כל השנה" (two whole-year sets of a kid never share a big name; the grade is beside the kid's name)
SUBJ_HE = {"מתמטיקה": "מתמטיקה", "אנגלית": "אנגלית", "מדעים": "מדעים", "עברית / לשון": "עברית"}
SUBJ_EN = {"מתמטיקה": "Math", "אנגלית": "English", "מדעים": "Science", "עברית / לשון": "Hebrew"}
_year_he = f"{SUBJ_HE.get(SET.get('subject'), SET.get('subject'))} · כל השנה"
if not _sn: errors.append(f"SET: no sname (a short display name: \"{_year_he}\" or the set's topics)")
elif len(_sn) > SNAME_MAX: errors.append(f"SET: sname «{_sn}» has {len(_sn)} characters (≤ {SNAME_MAX})")
elif "כיתה" in _sn: errors.append(f"SET: sname «{_sn}» – no grade in a name (a whole-year set is \"{_year_he}\")")
elif "כל השנה" in _sn and _sn != _year_he: errors.append(f"SET: sname «{_sn}» – a whole-year set is exactly \"{_year_he}\"")
try: CORE_Q = {_nq(t) for t in json.loads((pathlib.Path(__file__).resolve().parent / "core_facts.json").read_text(encoding="utf-8")).get(src.stem.replace("_", "-"), [])}
except FileNotFoundError: CORE_Q = set()
rng = random.Random(src.stem)   # same file → same option order
prng = random.Random(src.stem + ":pictures")   # a separate stream, so the option order above never changes because of pictures
# a picture of the options side by side must not always have the answer in the same place (the source files list the answer
# first, so it was always the left picture). Kept in place: sequences / patterns (repeats, ❓, arrows, signs), COUNT, text cards.
KEEP_ORDER = set("❓ ❔ ➡️ ⬅️ ⬆️ ⬇️ ↔️ ↕️ ➕ ➖ ✖️ ➗ 🟰 ⏩ ⏪ 🔜 🔁 🔄 ▶️ ◀️".split()) | {"➡", "⬅", "⬆", "⬇", "↔", "▶", "◀"}
pic_stats = {"rows": 0, "rows_answer_first": 0, "cards": 0}
answer_slot, slot_bags, rows_by_n = {}, {}, {}
POSITION_RE = re.compile(r"מימין|משמאל|ראשון|ראשונה|שני|שנייה|שלישי|רביעי|אחרון|אחרונה|במקום|בתור|לפני|אחרי|באמצע|\b(first|second|third|last|before|after|left|right|order|next to|between)\b", re.I)
def option_picture_row(scn):
    if any("shape" in it for it in scn): return None
    items = [it for it in scn if not is_text(it["e"])]
    if len(items) < 2 or len(items) != len(scn): return None
    if len({round(it["y"]) for it in items}) != 1 or len({it["e"] for it in items}) != len(items): return None
    if any(it["e"] in KEEP_ORDER or EMOJI_RE.sub("", it["e"]).strip() or "\u20e3" in it["e"] for it in items): return None
    return sorted(items, key=lambda it: it["x"]) == items and items or None
for ci, chap in enumerate(C):
    title, topics, items = chap[:3]
    text = chap[3].strip() if len(chap) > 3 and isinstance(chap[3], str) else ""
    kind = (ns.get("KINDS") or {}).get(title, "")          # optional station type on the map (abc / gram / word / read / rev)
    chapters.append({"title": title, "topics": topics, "count": len(items), **({"text": text} if text else {}), **({"kind": kind} if kind else {})})
    if text and not 80 <= words(text) <= 300: errors.append(f"ch{ci+1}: passage has {words(text)} words")
    for topic, q, opts, ans, expl, sc, *lv in items:                 # an optional 7th field: 2 = a test-level question ("⭐ שלב מבחן")
        lvl = lv[0] if lv else 1
        if lvl not in (1, 2): errors.append(f"ch{ci+1} «{q}»: level must be 1 or 2")
        tag = f"ch{ci+1} «{q}» → {opts[ans]}"
        if topic not in SET["topics"]: errors.append(f"{tag}: unknown topic {topic}")
        if len(opts) != 4 or len({o.strip() for o in opts}) != 4: errors.append(f"{tag}: need 4 different options")
        if words(q) > ns.get("MAX_Q_WORDS", 6): errors.append(f"{tag}: question > {ns.get('MAX_Q_WORDS', 6)} words")
        if any(words(o) > 3 for o in opts): errors.append(f"{tag}: option > 3 words")
        if words(expl) > 10: errors.append(f"{tag}: explanation > 10 words")
        if not ns.get("ANSWER_IN_Q_OK") and opts[ans].lower() in q.lower(): errors.append(f"{tag}: question gives the answer away")
        for prob in pic_rules.check(q, opts[ans], sc or []): errors.append(f"{tag}: {prob}")
        # the picture must not give the answer away: a picture of the right option alone (and none of the others)
        if not pic_rules.PIC_DEPENDENT.match(q.replace("⁦", "").replace("⁩", "").strip()):
            pe = {it[0] if not isinstance(it, str) else it for it in ([sc] if isinstance(sc, str) else (sc or []))}
            em = lambda o: [c for c in EMOJI_RE.sub(lambda m: "\0" + m.group(0) + "\0", o).split("\0") if c and EMOJI_RE.match(c)]
            mine, others = em(opts[ans]), [e for i, o in enumerate(opts) if i != ans for e in em(o)]
            if mine and any(e in pe for e in mine) and not any(e in pe for e in others):
                errors.append(f"{tag}: the picture shows the answer – show all the options, or the question's data")
        src_opts = opts; right = opts[ans]; opts = opts[:]; rng.shuffle(opts); ans = opts.index(right)   # answer not always first
        scn = scene(sc) if (sc or not LISTEN) else []   # a listening set (listen=True): the question is heard – no picture needed
        # the option pictures move (the source lists the answer first, so it was always the left picture): only a row made
        # by OPTS(...), or a row whose every picture is written in an option – never a story row, and never when the
        # question is about place or order (first / right / before …). The answer's picture takes the next place of a shuffled
        # rotation (every place gets it about equally often); the other pictures fill the other places at random.
        row = option_picture_row(scn)
        positional = POSITION_RE.search(q.replace("⁦", "").replace("⁩", ""))
        if row and not (isinstance(sc, OptRow) or all(any(it["e"] in o for o in src_opts) for it in row)): row = None
        if isinstance(sc, OptRow) and not row: errors.append(f"{tag}: OPTS(...) needs 2–4 different emoji in one row")
        if row and len(row) > len(opts): row = None
        if row and positional: row = None
        before = [(it["e"], it["x"]) for it in scn]
        if row:
            xs = sorted(it["x"] for it in row)
            src_ans = src_opts.index(right)
            if src_ans < len(row):   # the answer is drawn: rotate its place
                bag = slot_bags.setdefault(len(xs), [])
                if not bag: bag.extend(range(len(xs))); prng.shuffle(bag)
                target = bag.pop(); rest = [i for i in range(len(xs)) if i != target]; prng.shuffle(rest)
                for k, it in enumerate(row): it["x"] = xs[target] if k == src_ans else xs[rest.pop()]
                pic_stats["rows"] += 1; pic_stats["rows_answer_first"] += target == 0
                answer_slot[(len(xs), target)] = answer_slot.get((len(xs), target), 0) + 1; rows_by_n[len(xs)] = rows_by_n.get(len(xs), 0) + 1
            else:
                order = list(range(len(row))); prng.shuffle(order)
                for k, it in enumerate(row): it["x"] = xs[order[k]]
            if __import__("os").environ.get("SFF_PICLIST"): print("SHUF\t" + q + "\t" + " ".join(it["e"] for it in sorted(row, key=lambda it: it["x"])), file=sys.stderr)
        if positional and [(it["e"], it["x"]) for it in scn] != before: errors.append(f"{tag}: the question is about place or order, but its picture was moved")
        # option cards listed one under the other (each card is one of the options): the same, top to bottom
        cards = [it for it in scn if is_text(it["e"])]
        nrm_o = lambda t: re.sub(r"[\s\u2066-\u2069]", "", str(t))
        if len(cards) == len(scn) == len(opts) and len({round(c["x"]) for c in cards}) == 1 and all(nrm_o(c["e"]) in map(nrm_o, src_opts) for c in cards):
            ys = sorted(c["y"] for c in cards); src_n = [nrm_o(o) for o in src_opts]
            for c in cards: c["y"] = ys[opts.index(src_opts[src_n.index(nrm_o(c["e"]))])]
            pic_stats["cards"] += 1
        # a text card in the picture must not give the answer away: a card that IS the answer is an error; a card that holds
        # the answer and none of the other options (and the answer is not in the question) is a warning – fine only when
        # the card is the question's own data (a table, a sentence to read)
        nrm = lambda t: (lambda x: x if len(x) == 1 else x.lower())(re.sub(r"[\s\u2066-\u2069.,!?:;'\"()]", "", str(t)))   # one letter keeps its case
        has = lambda card, o: re.search(r"(?<![\w\u0590-\u05FF])" + re.escape(str(o).strip().lower()) + r"(?![\w\u0590-\u05FF])", card.lower()) is not None
        cards = [it["e"] for it in scn if is_text(it["e"])]
        data = any(has(c, o) for c in cards for o in opts if o != right) or has(q, right)   # the other options are on the cards too (a table) / the question names it
        for it in scn:
            if not is_text(it["e"]) or not nrm(right) or data: continue
            if nrm(it["e"]) == nrm(right) and len(cards) == 1: errors.append(f"{tag}: the picture card \"{it['e']}\" is the answer – show the question's data or all the options")
            elif nrm(it["e"]) == nrm(right) or has(it["e"], right):
                warns.append(f"{tag}: the picture card \"{it['e']}\" holds the answer – fine only if it is the question's own data")
        # emoji options: a picture of only two options, one of them the answer, points at the answer
        oem = [[c for c in o if EMOJI_RE.match(c)] for o in opts]
        if all(oem):
            shown = [i for i, e in enumerate(oem) if any(x in [it["e"] for it in scn] for x in e)]
            if len(shown) == 2 and opts.index(right) in shown: warns.append(f"{tag}: the picture shows only two options, one of them the answer")
        # a coordinate pair is written with a space: "(2,180)" reads as two thousand one hundred eighty
        for t in [q, *opts, expl, *[it["e"] for it in scn if is_text(it["e"])]]:
            for m in PAIR_RE.finditer(str(t)): errors.append(f"{tag}: a coordinate pair needs a space after the comma – \"{m.group(0)}\" → \"({m.group(1)}, {m.group(2)})\"")
        if not (LISTEN and not scn) and (not 1 <= len(scn) <= 12 or any(len(it["e"]) > 4 and not is_text(it["e"]) for it in scn)): errors.append(f"{tag}: bad scene")
        if LISTEN and not all(EMOJI_RE.search(o) or re.fullmatch(r"[A-Za-z0-9]{1,2}", o.strip()) for o in opts): errors.append(f"{tag}: a listening set's options are pictures (emoji), a letter or a number – never words to read")
        if len(scn) == 1 and scn[0]["e"] in GENERIC: errors.append(f"{tag}: the picture is decoration ({scn[0]['e']}) – show what the question is about, or the numbers as a card (TXT)")
        shp = [it["shape"] for it in scn if "shape" in it]
        if len(shp) > 1: errors.append(f"{tag}: one drawn shape a picture")
        for sh in shp:
            for prob in pic_rules.shape_check(q, right, sh): errors.append(f"{tag}: the drawn shape – {prob}")
            if len(scn) < 2: errors.append(f"{tag}: a drawn shape keeps the text cards beside it (what an older app shows)")
        for it in scn:
            if "shape" in it: continue
            if is_text(it["e"]):
                if len(it["e"]) > 16: errors.append(f"{tag}: picture text too long \"{it['e']}\"")
                if "→" in it["e"] and re.search(r"[\u0590-\u05FF]", it["e"]):   # a Hebrew card is drawn right-to-left: the arrow would point back
                    errors.append(f"{tag}: Hebrew card with → \"{it['e']}\" – write it with ←")
                hw = it["s"] * .3 * len(it["e"]) / 1.6
                if it["x"] - hw < 1 or it["x"] + hw > 99: errors.append(f"{tag}: picture text \"{it['e']}\" is too wide")
                continue
            if bases(it["e"]) != 1: errors.append(f"{tag}: one emoji per picture item – \"{it['e']}\" (use COUNT for several)")
            hw, hh = it["s"] * .62 / 1.6, it["s"] * .5                # half width / height of the emoji, in % of the frame
            if it["x"] - hw < -1 or it["x"] + hw > 101 or it["y"] - hh < -1 or it["y"] + hh > 101: errors.append(f"{tag}: \"{it['e']}\" is outside the frame")
        is_core = _nq(q) in CORE_Q
        SRC_OPTS.append(src_opts)
        qs.append({"topic": topic, "question": q, "options": opts, "answer": ans, **({"core": True} if is_core else {}),
                   "explanation": expl, "emoji": scn[0]["e"] if scn else "", **({"scene": scn} if scn else {}), "ch": ci, **({"lvl": 2} if lvl == 2 else {})})

# the answer's place among the option pictures must look random (it was always the left one)
for (n_, slot_), c_ in answer_slot.items():
    if rows_by_n[n_] >= 10 and c_ > max(.4, 1.6 / n_) * rows_by_n[n_]:
        errors.append(f"option pictures: the answer is in place {slot_ + 1} of {n_} in {c_} of {rows_by_n[n_]} rows – too often")
if __import__("os").environ.get("SFF_PICSTATS"): print("pictures:", json.dumps({**pic_stats, "answer_slot": {f"{n}:{k + 1}": v for (n, k), v in answer_slot.items()}}), file=sys.stderr)

seen = {}
for q in qs:
    k = (q["question"], q["options"][q["answer"]])
    if k in seen: errors.append(f"duplicate: {k}")
    seen[k] = 1

# every word of the source list (WORD_LIST) must be a correct answer somewhere
answers = " | ".join(q["options"][q["answer"]] for q in qs).lower()
def practised(w): return re.search(r"\b" + re.escape(w.lower()) + r"(s|es|ed|d|ing)?\b", answers) is not None
word_list = list(ns.get("WORD_LIST", []))
missing = [w for w in word_list if not practised(w)]
if missing: errors.append(f"words not practised ({len(missing)}): " + ", ".join(missing))

# the same question (and answer) in the set of the same subject one grade below or above: a warning (DUP vs <id>)
def _dup_key(q, a):
    t = lambda x: re.sub(r"[\s\u0591-\u05C7\u2066-\u2069.,!?:;'\"()\-–_]", "", str(x)).lower()
    return t(q) + "|" + t(a)
def _num_key(q, a):   # the numbers of the question (at least two) + the same answer
    n = re.findall(r"\d+(?:[.,]\d+)?", str(q))
    return "|".join(n) + "=>" + re.sub(r"[\s\u2066-\u2069]", "", str(a)).lower() if len(n) >= 2 else None
try:
    _share = pathlib.Path(__file__).resolve().parent.parent / "public" / "share"
    _me = src.stem.replace("_", "-")
    for _e in json.loads((_share / "catalog.json").read_text(encoding="utf-8")).get("sets", []):
        if _e.get("id") == _me or _e.get("subject") != SET["subject"]: continue   # every set of the same subject
        _d = json.loads(base64.b64decode((_share / f"{_e['id']}.txt").read_text(encoding="utf-8")[5:]))
        _theirs = {_dup_key(x["question"], x["options"][x["answer"]]) for x in _d["questions"]}
        _nums = {_num_key(x["question"], x["options"][x["answer"]]) for x in _d["questions"]} - {None}
        for q in qs:
            if _dup_key(q["question"], q["options"][q["answer"]]) in _theirs: warns.append(f"DUP vs {_e['id']}: «{q['question']}» → {q['options'][q['answer']]}")
            elif _num_key(q["question"], q["options"][q["answer"]]) in _nums: warns.append(f"DUP vs {_e['id']} (same numbers, same answer): «{q['question']}» → {q['options'][q['answer']]}")
except Exception as _ex: warns.append(f"duplicate check skipped: {_ex}")

# ---------- explanations: a short lesson per topic, opened by the kid before / while practising (index.html: openExplain) ----------
# EXPLAIN = {topic: [card, …]} in the set file – 2–4 cards a topic, the first a "rule", at least one "ex":
#   dict(k="rule", t="the rule in one sentence", m="3(x + 4)", arc=[(0, 2), (0, 6)], n="a short note", shape=SHAPE(…))
#   dict(k="ex",   m="3(x + 4) = ?", s=[("what is done", "3 · x = 3x"), …], r="3(x + 4) = 3x + 12", t=…, n=…)
#   dict(k="warn", t="the common mistake", m="-(x - 6) = ?", ok="-x + 6", bad="-x - 6", n=…)
#   dict(k="words", t=…, s=[("the meaning", "word"), …])   – a word list (a vocabulary topic): 2–7 words a card, stands for the example
# A subject with no formulas (science) writes sentences only: a rule of t + n, an example whose steps have no math part ("").
# t / n / a step's text are sentences (Hebrew; numbers and math inside them in {…}); m / r / ok / bad / a step's math are math
# only – no Hebrew, so they are the same in every language (a unit goes in the sentence). arc = arrows drawn over m, from one
# character of it to another. A shape's labels: numbers / letters only. English: tools/sets_en "explain" (the sentences only).
EXP_T, EXP_N, EXP_M, EXP_ST = 90, 90, 26, 44
_EXP_HE = re.compile(r"[\u0590-\u05FF]")
def _exp_iso(t):    # {…} → an isolate; in an English set a Hebrew sentence that opens with an English word ("too בא לפני התואר") gets a right-to-left mark, so the card draws it from the right
    v = re.sub(r"\{([^}]*)\}", lambda m: "\u2066" + m.group(1) + "\u2069", str(t or "")).strip()
    f = re.search(r"[A-Za-z\u0590-\u05FF]", re.sub(r"\u2066[^\u2069]*\u2069", "", v))
    return "\u200f" + v if SET["subject"] == "אנגלית" and f and f.group().isascii() and _EXP_HE.search(v) else v
def _exp_len(t): return len(re.sub(r"[\u2066-\u2069\u200f\u0591-\u05bd\u05bf-\u05c7]", "", t))     # niqqud takes no room on the card
EXP_RAW_T, EXP_RAW_ST = 140, 70     # what the app keeps of a sentence / a step (cleanExplain), niqqud counted
def explain_cards(raw, tag, err):
    out = []
    if not isinstance(raw, (list, tuple)) or not 2 <= len(raw) <= 4: err(f"{tag}: 2–4 cards"); return out
    for i, c in enumerate(raw):
        ct = f"{tag} card {i+1}"
        if not isinstance(c, dict) or c.get("k") not in ("rule", "ex", "warn", "words"): err(f"{ct}: k must be rule / ex / warn / words"); continue
        bad_keys = set(c) - {"k", "t", "n", "m", "s", "r", "ok", "bad", "arc", "shape"}
        if bad_keys: err(f"{ct}: unknown field {sorted(bad_keys)}")
        o = {"k": c["k"]}
        for f, lim in (("t", EXP_T), ("n", EXP_N)):
            v = _exp_iso(c.get(f))
            if v:
                if _exp_len(v) > lim: err(f"{ct}: {f} has {_exp_len(v)} characters (≤ {lim})")
                if len(v) > EXP_RAW_T: err(f"{ct}: {f} has {len(v)} characters with its niqqud (≤ {EXP_RAW_T})")
                o[f] = v
        for f in ("m", "r", "ok", "bad"):
            v = str(c.get(f) or "").strip()
            if v:
                if _EXP_HE.search(v): err(f"{ct}: {f} «{v}» – math only, no Hebrew (a unit goes in the sentence)")
                if len(v) > EXP_M: err(f"{ct}: {f} «{v}» has {len(v)} characters (≤ {EXP_M})")
                if PAIR_RE.search(v): err(f"{ct}: {f} «{v}» – a space after the comma of a pair")
                o[f] = v
        if c.get("s"):
            st = []
            for x in c["s"]:
                if not isinstance(x, (list, tuple)) or len(x) != 2: err(f"{ct}: a step is (text, math)"); continue
                tx, mm = _exp_iso(x[0]), str(x[1] or "").strip()
                if not tx: err(f"{ct}: a step has no text")
                if _exp_len(tx) > EXP_ST: err(f"{ct}: step «{tx}» has {_exp_len(tx)} characters (≤ {EXP_ST})")
                if len(tx) > EXP_RAW_ST: err(f"{ct}: step «{tx}» has {len(tx)} characters with its niqqud (≤ {EXP_RAW_ST})")
                if _EXP_HE.search(mm): err(f"{ct}: step math «{mm}» – no Hebrew")
                if len(mm) > EXP_M: err(f"{ct}: step math «{mm}» has {len(mm)} characters (≤ {EXP_M})")
                st.append([tx, mm])
            if not 2 <= len(st) <= (7 if c["k"] == "words" else 4): err(f"{ct}: 2–4 steps (a word list: 2–7 words)")
            o["s"] = st
        if c.get("arc"):
            arc = [[int(a), int(b)] for a, b in c["arc"]]
            if "m" not in o or len(arc) > 3 or any(not (0 <= a < len(o["m"]) and 0 <= b < len(o["m"]) and a != b and o["m"][a] != " " and o["m"][b] != " ") for a, b in arc): err(f"{ct}: arc – up to 3 (from, to) characters of m")
            o["arc"] = arc
        if c.get("shape"):
            sh = c["shape"][0].shape if isinstance(c["shape"], list) and c["shape"] and isinstance(c["shape"][0], ShapeItem) else None
            if not sh: err(f"{ct}: shape=SHAPE(…)")
            elif any(_EXP_HE.search(v) for v in sh["l"].values()): err(f"{ct}: a shape's labels – numbers and letters only")
            else: o["shape"] = sh
        if c["k"] in ("rule", "warn") and "t" not in o: err(f"{ct}: no sentence (t)")
        if c["k"] == "ex" and "s" not in o: err(f"{ct}: an example needs steps (s)")
        if c["k"] == "words" and ("s" not in o or any(not x[1] for x in o["s"]) or set(o) - {"k", "t", "n", "s"}): err(f"{ct}: a word list is s=[(meaning, word), …] (+ t / n)")
        if ("ok" in o) != ("bad" in o): err(f"{ct}: ok and bad come together")
        if c["k"] != "warn" and "ok" in o: err(f"{ct}: ok / bad belong to a warn card")
        out.append(o)
    if out and out[0]["k"] != "rule": err(f"{tag}: the first card is the rule")
    if not any(o["k"] in ("ex", "words") for o in out): err(f"{tag}: no worked example (ex)")
    return out
def exp_texts(c): return [c.get("t", ""), c.get("n", "")] + [x[0] for x in c.get("s", [])]     # what a translation is made from
def exp_hash(c): return __import__("hashlib").sha1(json.dumps(exp_texts(c), ensure_ascii=False).encode()).hexdigest()[:8]
EXPLAIN = {}
if ns.get("EXPLAIN"):
    for t in ns["EXPLAIN"]:
        if t not in SET["topics"]: errors.append(f"EXPLAIN: unknown topic «{t}»")
    for t in SET["topics"]:
        if t not in ns["EXPLAIN"]: errors.append(f"EXPLAIN: no explanation for the topic «{t}»"); continue
        EXPLAIN[t] = explain_cards(ns["EXPLAIN"][t], f"EXPLAIN «{t}»", errors.append)
    # an example is never a question of the set (it would hand the kid that question's answer)
    _xn = lambda t: re.sub(r"[\s\u2066-\u2069]|=\?$", "", re.sub(r"=\s*\?\s*$", "", str(t).strip()))
    _qset = {_xn(q["question"]) for q in qs}
    for t, cards in EXPLAIN.items():
        for i, c in enumerate(cards):
            if c["k"] != "rule" and c.get("m") and _xn(c["m"]) in _qset: errors.append(f"EXPLAIN «{t}» card {i+1}: «{c['m']}» is a question of the set – another example")

# ---------- the English version (tools/sets_en/<id>.json) – shown in the app's English mode; the Hebrew stays the key ----------
HE_RE = re.compile(r"[֐-׿]")
EN_PATH = pathlib.Path(__file__).resolve().parent / "sets_en" / f"{src.stem.replace('_', '-')}.json"
EN_SUBJECT = SET["subject"] == "אנגלית"        # an English set keeps the Hebrew that is the exercise (translation, meaning hints)
HEB_SUBJECT = SET["subject"].startswith("עברית")   # a Hebrew set: only its name gets English
def q_hash(q):    # what the translation was made from: the question, its options (source order), explanation and picture text
    i = qs.index(q)
    return hashlib.sha1(json.dumps([q["question"], SRC_OPTS[i], q["explanation"], [it["e"] for it in q.get("scene", []) if is_text(it["e"])]] + [[it["shape"]["k"], it["shape"]["l"]] for it in q.get("scene", []) if "shape" in it], ensure_ascii=False).encode()).hexdigest()[:8]
import hashlib
def en_entry(q):
    i = qs.index(q)
    return {"he": q["question"], "a": q["options"][q["answer"]], "h": q_hash(q), "ho": SRC_OPTS[i], "hx": q["explanation"],
            "hsc": {**{str(k): it["e"] for k, it in enumerate(q.get("scene", [])) if is_text(it["e"])},
                    **{f"{k}.{r}": v for k, it in enumerate(q.get("scene", [])) if "shape" in it for r, v in it["shape"]["l"].items()}}}   # a drawn shape's labels: "<item>.<role>"
def en_key(he, a): return he.strip() + "\u0001" + a.strip()
EN = json.loads(EN_PATH.read_text(encoding="utf-8")) if EN_PATH.exists() else None
OPTS_EN = re.compile(r"\bcorrect\b|\b(is|are) (correct|true|right|wrong|false)\b|^which (one|of these)\b|\bof these\b|odd one|doesn't belong|does not belong", re.I)
OPTS_NOT = re.compile(r"\bNOT\b")
OPTS_HE = re.compile(r"(מה|מי|איזה|איזו|אילו)\s+(נכון|נכונה|נכונים|לא נכון|שגוי)|מהבאים|מבין האפשרויות|לא שיי?ך|יוצא דופן|יוצאת דופן|אינו |אינה |אינם |אינן |איננה|כתוב נכון|כתובה נכון|כתובות נכון|מבין אלה|מאלה|איזה משפט נכון|באיזו מילה יש|יש טעות|איזו מהן|איזה מהם|מי מהם|מה מהם|מי מהן|איזה מהן")
def need_opts(t):   # = needOpts in public/build-core.js (keep in step)
    t = re.sub(r"[\u0591-\u05C7\u2066-\u2069]", "", str(t))
    return bool(OPTS_EN.search(t) or OPTS_NOT.search(t) or OPTS_HE.search(t))
passage_q = lambda q: bool(chapters[q["ch"]].get("text"))   # passage questions are choice-only anyway
EN_OUT = None
if __import__("os").environ.get("SFF_EN_DUMP"):
    # a skeleton for the translator: every question with its Hebrew, and the English already written (kept); then stop
    old = {en_key(e.get("he", ""), e.get("a", "")): e for e in (EN or {}).get("questions", [])}
    out = {"set": {"name": "", "sname": "", "title": "", "tags": [""] * len(SET.get("tags", []))} | ((EN or {}).get("set") or {}),
           "set_he": {"name": SET["name"], "sname": SET.get("sname", ""), "title": SET.get("title", ""), "tags": SET.get("tags", [])},
           "labels": {t: ((EN or {}).get("labels") or {}).get(t, "") for t in list(dict.fromkeys(SET["topics"] + [c["title"] for c in chapters]))},
           "texts": {str(i): ((EN or {}).get("texts") or {}).get(str(i), "") for i, c in enumerate(chapters) if c.get("text")},
           "texts_he": {str(i): c["text"] for i, c in enumerate(chapters) if c.get("text")},
           "questions": []}
    if EXPLAIN:    # the explanations' sentences: {"h", "he": […], "t", "n", "s": […]} per card (the math is not translated)
        oe = (EN or {}).get("explain") or {}
        out["explain"] = {t: [{"h": exp_hash(c), "he": [x for x in exp_texts(c) if x], "t": (oc.get("t", "") if "t" in c else None), "n": (oc.get("n", "") if "n" in c else None), "s": (oc.get("s") or [""] * len(c["s"])) if "s" in c else None,
                               **({"stale": True} if oc and oc.get("h") != exp_hash(c) else {})}
                              for c, oc in zip(cards, list(oe.get(t) or []) + [{}] * len(cards))] for t, cards in EXPLAIN.items()}
        for cards in out["explain"].values():
            for c in cards:
                for f in ("t", "n", "s"):
                    if c[f] is None: del c[f]
    for q in qs:
        e = en_entry(q); o = old.get(en_key(e["he"], e["a"]), {})
        keep = lambda t: "" if HE_RE.search(str(t)) else t      # text with no Hebrew (numbers, an English sentence) is copied as it is
        osc = o.get("sc")
        if osc is not None: osc = {**{k: v for k, v in osc.items() if k in e["hsc"]}, **{k: osc.get(k) or pic_rules.label_en(v) for k, v in e["hsc"].items() if "." in k and pic_rules.label_en(v) != v}}   # the labels of a shape added since: cm / cm² filled in
        out["questions"].append({**e, "q": o.get("q", keep(e["he"])), "o": o.get("o", [keep(x) for x in e["ho"]]), "x": o.get("x", keep(e["hx"])),
                                 "sc": osc if osc is not None else ({k: pic_rules.label_en(v) for k, v in e["hsc"].items() if "." in k and pic_rules.label_en(v) != v} | {k: ("" if HE_RE.search(v) else re.sub(r"([\d?)])\s+:\s+([\d?(])", r"\1 ÷ \2", v)) for k, v in e["hsc"].items()
                                                    if "." not in k and (HE_RE.search(v) or re.search(r"[\d?)]\s+:\s+[\d?(]", v))}),   # a Hebrew card, or a division card ("24 : 4" → "24 ÷ 4"; a ratio stays ":")
                                 **({"stale": True} if o and o.get("h") != e["h"] else {})})
    dst = pathlib.Path(__import__("os").environ["SFF_EN_DUMP"]); dst.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"EN skeleton: {len(qs)} questions → {dst}"); sys.exit(0)
if EN is not None:
    en_err = lambda m: errors.append("EN " + m)
    has_he = lambda t: bool(HE_RE.search(str(t)))
    lim_q = ns.get("MAX_Q_WORDS_EN", -(-3 * ns.get("MAX_Q_WORDS", 6) // 2))
    es = EN.get("set") or {}
    if not str(es.get("name", "")).strip(): en_err("set: no English name")
    _year_en = f"{SUBJ_EN.get(SET.get('subject'), 'Subject')} · Full year"
    _sne = str(es.get("sname", "")).strip()
    if not _sne: en_err(f"set: no English sname (\"{_year_en}\" or the set's topics)")
    elif len(_sne) > SNAME_EN_MAX: en_err(f"set: sname «{_sne}» has {len(_sne)} characters (≤ {SNAME_EN_MAX})")
    elif has_he(_sne): en_err(f"set: sname «{_sne}» has Hebrew")
    elif re.search(r"\bgrade\b", _sne, re.I): en_err(f"set: sname «{_sne}» – no grade in a name (a whole-year set is \"{_year_en}\")")
    elif re.search(r"full year", _sne, re.I) and _sne != _year_en: en_err(f"set: sname «{_sne}» – a whole-year set is exactly \"{_year_en}\"")
    if not HEB_SUBJECT:
        if not str(es.get("title", "")).strip(): en_err("set: no English title")
        if len(es.get("tags") or []) != len(SET.get("tags", [])): en_err("set: tags – one English tag for each tag")
    labels = {k: v for k, v in (EN.get("labels") or {}).items() if str(v).strip()}
    if not HEB_SUBJECT:
        for t in list(dict.fromkeys(SET["topics"] + [c["title"] for c in chapters])):
            if t not in labels: en_err(f"label missing: «{t}»")
            elif not EN_SUBJECT and has_he(labels[t]): en_err(f"label «{t}» → «{labels[t]}» has Hebrew")
    texts = {k: v for k, v in (EN.get("texts") or {}).items() if str(v).strip()}
    for i, c in enumerate(chapters):
        if c.get("text") and not HEB_SUBJECT and not EN_SUBJECT and str(i) not in texts: en_err(f"ch{i+1}: the reading passage has no English")
    by = {en_key(e.get("he", ""), e.get("a", "")): e for e in EN.get("questions", [])}
    used, n_en = set(), 0
    for q in ([] if HEB_SUBJECT else qs):
        k = en_key(q["question"], q["options"][q["answer"]]); e = by.get(k); i = qs.index(q)
        tag = f"ch{q['ch']+1} «{q['question']}»"
        if not e or not str(e.get("q", "")).strip(): en_err(f"{tag}: no English"); continue
        used.add(k)
        if e.get("h") != q_hash(q): en_err(f"{tag}: the Hebrew changed since it was translated – check the English, then dump again (h)"); continue
        def noiso(t):   # English reads left to right: no direction marks (else "⁦5⁩" ≠ "5" in the games)
            t = re.sub(r"[\u2066-\u2069]", "", str(t)).strip()
            first = re.search(r"[A-Za-z\u0590-\u05FF]", t)   # the app shows it dir="auto": a text that starts in English is drawn left to right,
            if not first: return t                                                      # so the Hebrew "←" (= then) must point right,
            return t.replace("→", "←") if HE_RE.match(first.group(0)) else t.replace("←", "→")   # and a text that starts in Hebrew is drawn right to left: "←"
        eo = [noiso(o) for o in (e.get("o") or [])]
        if len(eo) != 4 or len(set(eo)) != 4 or not all(eo): en_err(f"{tag}: need 4 different English options"); continue
        eq, ex = noiso(e["q"]), noiso(e.get("x", ""))
        ea = eo[SRC_OPTS[i].index(q["options"][q["answer"]])]
        if not EN_SUBJECT and any(has_he(t) for t in [eq, ex, *eo]): en_err(f"{tag}: Hebrew left in the English")
        if words(eq) > lim_q: en_err(f"{tag}: English question > {lim_q} words")
        for t in [eq, ex, *eo, *[noiso(v) for v in (e.get("sc") or {}).values()]]:
            for m in PAIR_RE.finditer(str(t)): en_err(f"{tag}: a coordinate pair needs a space after the comma in English – \"{m.group(0)}\"")
        if any(words(o) > 4 for o in eo): en_err(f"{tag}: English option > 4 words")
        if words(ex) > 14: en_err(f"{tag}: English explanation > 14 words")
        if not ns.get("ANSWER_IN_Q_OK") and re.search(r"(?<!\w)" + re.escape(ea.lower()) + r"(?!\w)", eq.lower()): en_err(f"{tag}: the English question gives the answer away ({ea})")
        # the picture's text cards: each Hebrew card needs its English; only text cards may be replaced
        sc = {str(a): noiso(b) for a, b in (e.get("sc") or {}).items() if noiso(b)}
        hsc = en_entry(q)["hsc"]
        for a, b in sc.items():
            if "." in a:      # a drawn shape's label
                if a not in hsc: en_err(f"{tag}: sc {a} is not a label of the drawn shape"); continue
                for prob in pic_rules.label_en_check(hsc[a], b): en_err(f"{tag}: the shape's label \"{b}\" – {prob}")
                flat = lambda t: re.sub(r"\s", "", noiso(t)).lower()
                own = flat(hsc[a]) == flat(q["options"][q["answer"]])   # the Hebrew label already passed as the question's own datum ("AB = 7 ס״מ. DC?")
                if not own and flat(b) == flat(ea): en_err(f"{tag}: the shape's English label \"{b}\" is the answer")
                continue
            if not a.isdigit() or int(a) >= len(q.get("scene", [])) or not is_text(q.get("scene", [])[int(a)]["e"]): en_err(f"{tag}: sc {a} is not a text card of the picture"); continue
            if len(b) > 16: en_err(f"{tag}: English card too long \"{b}\"")
            if "←" in b and not has_he(b): en_err(f"{tag}: English card with ← \"{b}\" – write it with →")
            if not EN_SUBJECT and has_he(b): en_err(f"{tag}: Hebrew left on the card \"{b}\"")
        for a, v in hsc.items():
            if "." in a and has_he(v) and a not in sc: en_err(f"{tag}: the shape's label \"{v}\" has no English")
        if not EN_SUBJECT:
            for k2, it in enumerate(q.get("scene", [])):
                if is_text(it["e"]) and has_he(it["e"]) and str(k2) not in sc: en_err(f"{tag}: the card \"{it['e']}\" has no English")
        cards = [sc.get(str(k2), it["e"]) for k2, it in enumerate(q.get("scene", [])) if is_text(it["e"])]
        same = lambda c, a: c == a if len(a) == 1 else c.lower() == a.lower()   # one letter keeps its case (B ≠ b)
        if len(cards) == 1 and same(cards[0].strip(), ea) and ea.lower() not in eq.lower() and q.get("scene", []) and len([x for x in q.get("scene", []) if is_text(x["e"])]) == len(q.get("scene", [])):
            en_err(f"{tag}: the English card \"{cards[0]}\" is the answer")
        # a question the app keeps in multiple choice in Hebrew must stay there in English (else, in match / memory, another
        # answer card of the chapter may also fit it) – the same test as needOpts in public/build-core.js
        if need_opts(q["question"]) and not need_opts(eq) and not passage_q(q): en_err(f"{tag}: multiple choice only in Hebrew, not in English – write \"Which of these…\" / \"Which one…\" (or NOT in capitals)")
        q["en"] = {"k": q["question"].strip(), "q": eq, "o": [eo[SRC_OPTS[i].index(o)] for o in q["options"]], "x": ex, **({"sc": sc} if sc else {})}
        n_en += 1
    extra = [e.get("he") for k, e in by.items() if k not in used] if not HEB_SUBJECT else []
    if extra: warns.append(f"EN: {len(extra)} English entr(ies) for questions not in the set (old?) – e.g. «{extra[0]}»")
    # match / memory: the English answer cards of a chapter – two different answers that look the same in English
    for ci in range(len(chapters)):
        m, r = {}, {}
        for q in qs:
            if q["ch"] != ci or "en" not in q: continue
            he, en = q["options"][q["answer"]].strip().lower(), q["en"]["o"][q["answer"]].strip().lower()
            if en in m and m[en] != he: warns.append(f"EN ch{ci+1}: «{m[en]}» and «{he}» are both «{en}» in English – a match / memory line to either is accepted")
            m.setdefault(en, he)
            if he in r and r[he] != en: warns.append(f"EN ch{ci+1}: «{he}» is «{r[he]}» in one question and «{en}» in another – the same answer should be the same English text")
            r.setdefault(he, en)
    exp_en = {}
    if EXPLAIN and not HEB_SUBJECT:
        ee = EN.get("explain") or {}
        for t, cards in EXPLAIN.items():
            ec = ee.get(t)
            if not isinstance(ec, list) or len(ec) != len(cards): en_err(f"explain «{t}»: no English (one entry per card)"); continue
            outc = []
            for i, (c, e) in enumerate(zip(cards, ec)):
                ct = f"explain «{t}» card {i+1}"; o = {k: v for k, v in c.items() if k not in ("t", "n", "s")}
                if e.get("h") != exp_hash(c): en_err(f"{ct}: the Hebrew changed since the translation")
                for f, lim in (("t", EXP_T + 20), ("n", EXP_N + 20)):
                    if f in c:
                        v = _exp_iso(e.get(f))
                        if not v: en_err(f"{ct}: {f} has no English")
                        elif has_he(v) and not EN_SUBJECT: en_err(f"{ct}: {f} has Hebrew")
                        elif _exp_len(v) > lim: en_err(f"{ct}: {f} has {_exp_len(v)} characters (≤ {lim})")
                        elif sorted(re.findall(r"\d+(?:\.\d+)?", v)) != sorted(re.findall(r"\d+(?:\.\d+)?", c[f])): en_err(f"{ct}: {f} – the numbers differ from the Hebrew")
                        o[f] = v
                if "s" in c:
                    es_ = e.get("s") or []
                    if len(es_) != len(c["s"]) or any(not str(x).strip() for x in es_): en_err(f"{ct}: one English text per step")
                    elif any(has_he(x) for x in es_) and not EN_SUBJECT: en_err(f"{ct}: a step has Hebrew")
                    elif any(_exp_len(_exp_iso(x)) > EXP_ST + 12 for x in es_): en_err(f"{ct}: a step is over {EXP_ST + 12} characters")
                    else: o["s"] = [[_exp_iso(x), st[1]] for x, st in zip(es_, c["s"])]
                outc.append(o)
            exp_en[t] = outc
    if str(es.get("name", "")).strip(): labels.setdefault(SET["name"], str(es["name"]).strip())   # the set's name (a catalog preview, the add screen)
    EN_OUT = {"labels": labels, **({"texts": texts} if texts else {}), "name": str(es.get("name", "")).strip(), "sname": _sne, "title": str(es.get("title", "")).strip(),
              "tags": [str(t).strip() for t in (es.get("tags") or [])], **({"explain": exp_en} if exp_en else {})}
    print(f"EN: {n_en}/{len(qs)} questions in English", file=sys.stderr)

_missing = CORE_Q - {_nq(q["question"]) for q in qs}
if _missing: warns.append(f"core_facts.json: {len(_missing)} question(s) not found in the set (reworded?)")
if warns and not __import__("os").environ.get("SFF_QUIET"): print("\n".join("warning: " + w for w in warns), file=sys.stderr)
if errors:
    print("\n".join(errors)); sys.exit(1)
if __import__("os").environ.get("SFF_DRY"):   # check only, write nothing (safe to run many builds at once)
    print(f"ok (dry): {len(qs)} questions"); sys.exit(0)

riddle = sum(1 for q in qs if re.fullmatch(r"[A-Za-z0-9 '\-]{2,14}", q["options"][q["answer"]]))
import hashlib
ver = hashlib.sha1(json.dumps([SET, chapters, qs] + ([EN_OUT] if EN_OUT else []) + ([EXPLAIN] if EXPLAIN else []), ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:10]   # changes only when the content changes
payload = {"v": 1, "ver": ver, "src": src.stem, **SET, "group": "", **({"words": word_list} if word_list else {}), "chapters": chapters, "questions": qs, **({"explain": EXPLAIN} if EXPLAIN else {}), **({"en": EN_OUT} if EN_OUT else {}),
           "qa": {"checked": len(qs), "passed": len(qs), "fixed": 0, "dropped": 0, **ns.get("QA", {})}}   # QA = {"fixed": n}: questions reworded after review
code = "SFF1:" + base64.b64encode(json.dumps(payload, ensure_ascii=False).encode("utf-8")).decode()
sid = src.stem.replace("_", "-") + "-" + secrets.token_hex(3)
out = pathlib.Path(__file__).resolve().parent.parent / "public" / "share" / f"{sid}.txt"
out.parent.mkdir(exist_ok=True)
# codes already handed out stay valid and always bring the latest version (import updates in place)
# only this set's own codes (<name>-<6 hex>.txt) – "math7-*" must not catch math7-nov26's files
aliases = {p for p in out.parent.glob(src.stem.replace("_", "-") + "-*.txt") if re.fullmatch(re.escape(src.stem.replace("_", "-")) + r"-[0-9a-f]{6}", p.stem)}
for a in ns.get("OLD_CODES", []): aliases.add(out.parent / f"{a}.txt")
aliases.add(out.parent / f"{src.stem.replace('_', '-')}.txt")   # stable name used by the in-app share link (/?add=<name>)
for f in aliases | {out}: f.write_text(code, encoding="utf-8")
# catalog entry (public/share/catalog.json) – what the in-app catalog shows
cat_path = out.parent / "catalog.json"
try: catalog = json.loads(cat_path.read_text(encoding="utf-8"))
except Exception: catalog = {"sets": []}
code_name = src.stem.replace("_", "-")
samples, seen_ch = [], set()
for q in qs:                                   # one sample from different chapters, pictures first
    if q.get("lvl") == 2 or q["ch"] in seen_ch or len(samples) >= 3 or ("text" in chapters[q["ch"]]): continue
    seen_ch.add(q["ch"]); samples.append({"q": q["question"], "e": "".join(it["e"] for it in q.get("scene", [])[:2]), **({"q_en": q["en"]["q"]} if "en" in q else {})})
entry = {"id": code_name, "ver": ver, "subject": SET["subject"], "grade": SET["grade"], "sname": SET["sname"], "title": SET.get("title", SET["name"]),
         "desc": SET.get("desc", ""), "desc_en": SET.get("desc_en", ""), "tags": SET.get("tags", SET["topics"]), "questions": sum(1 for q in qs if q.get("lvl") != 2), **({"questions2": sum(1 for q in qs if q.get("lvl") == 2)} if any(q.get("lvl") == 2 for q in qs) else {}), "chapters": len(chapters),
         "reading": sum(1 for c in chapters if c.get("text")), "words": len(word_list), "samples": samples, "status": "ready", **({"shapes": sum(1 for q in qs if any("shape" in it for it in q.get("scene", [])))} if any("shape" in it for q in qs for it in q.get("scene", [])) else {}), **({"explain": len(EXPLAIN)} if EXPLAIN else {}), **({"listen": True} if LISTEN else {}), **({"enrich": True} if SET.get("enrich") else {}),
         **({"name_en": EN_OUT["name"], "sname_en": EN_OUT["sname"], "title_en": EN_OUT["title"] or EN_OUT["name"], "tags_en": EN_OUT["tags"] or SET.get("tags", SET["topics"])} if EN_OUT else {})}
catalog["sets"] = [e for e in catalog["sets"] if e.get("id") != code_name] + [entry]
cat_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"OK  words {len(word_list)}/{len(word_list)} practised")
print(f"OK  {len(qs)} questions · {len(chapters)} chapters · riddle-ready {riddle}")
print(f"CODE  SFF1@{sid}")
