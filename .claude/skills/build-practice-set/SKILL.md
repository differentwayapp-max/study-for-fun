---
name: build-practice-set
description: MANDATORY before building, extending or rewriting any Study for fun practice set (a catalog set in tools/sets/<file>.py or a set for a family) – questions, options, explanations, pictures, chapters – with every rule the app, the games and the owner set. Use whenever asked to build a new practice set / test (שאלון, תרגול, מבחן), add chapters or questions, or rewrite questions.
---

# Building a practice set

A catalog practice set is a Python file `tools/sets/<file>.py` (name with `_`, id with `-`: `sci7_materials.py` → `sci7-materials`).
`tools/build_set.py` turns it into `public/share/<id>.txt` + its entry in `public/share/catalog.json`. Never edit `public/share/*.txt` by hand.
Kids answer by playing: multiple choice, connect-with-lines (התאמה בקו), memory (bonus), riddles (letter tiles) and spelling.
Every rule below exists because a child got a wrong "טעות", saw the answer in the picture, or was confused. Follow all of them.

## 0. Before writing
- **Source of the content:** the Israeli Ministry of Education curriculum for that grade and subject (`public/share/curriculum.json` lists the topics per grade). Material a parent sends (worksheet photo, presentation, word list) only shows WHAT the test covers – topics, words, kinds of exercises, level.
- **A family's set built from material (worksheets, a photo, a presentation):** only what is in the material – the same kinds of exercises, kinds of numbers (whole / negative / fractions / decimals) and ranges, operations and formats. No "step forward", no extension, no neighbouring topic (pages with √ of whole squares and fractions → never √1.21). The only exception is what the parent wrote (topics they added, pasted text, notes): those go in too, at the material's level and in its formats. (The app does the same: the scan step's `scope`, `BUILD_RULES`, the reviewer's "beyond".) A catalog set follows the curriculum instead (below).
- **Grade level – match real school tests:** knowing the topic is not enough. A catalog set must cover every KIND of task a real test of that grade asks (multi-step chains, a missing number, signs with letters on a number line, true / sometimes / never, word problems written as one exercise…) at its number range (fractions, decimals, mixed numbers), about 10 questions per kind. The level documents in `docs/grade-levels/<subject><grade>.md` (made from real worksheets, never copied) list the kinds per grade – read the one for the set's grade if it exists.
- **Copyright – own words only:** write every question, sentence, story, reading passage, table and explanation yourself. Never copy the source's wording, a sentence, a story, a passage, a table or an exercise – not even with small changes – and never a whole page or exercise list. Single words, concept names, numbers and facts are fine (a word list for a vocabulary test is fine). No textbook page numbers in chapter titles of catalog sets (a family's own exam set may keep them: the app shows "· עמ' 21" as the pages to study).
- Read an existing set of the same subject first (e.g. `tools/sets/sci4.py`, `en4.py`, `heb3.py`, `math5.py`) and copy its helpers (`W`, `Q`, `ROW`, `TWO`, `CARD`…) and layout.

## 1. File layout
- Header comment: grade, subject, the topics, `# Run: python3 -I tools/build_set.py tools/sets/<file>.py`.
- `SET = dict(name=…, grade=<0-based: 0 = א', 3 = ד', 6 = ז'>, subject="מתמטיקה"|"עברית / לשון"|"מדעים"|"אנגלית", title=…, desc=… (Hebrew), desc_en=…, tags=[…], examDate="", dailyGoal=2, perRound=10, topics=[…])`.
- `sname` (required) – the short display name the app shows big (the subject and date small under it), so two sets of one subject differ: a whole-year set `"<subject> · כל השנה"` (exactly that form: `"מתמטיקה · כל השנה"`, `"עברית · כל השנה"`; English `"Math · Full year"` – the app shows only the date under it, the grade is beside the kid's name); a topic set its topics, short, joined with " · " or "," (`"ABC · Colors · Animals"`, `"צירים, מכוונים וזוויות"` – an English set may use English). ≤ 24 characters, no grade otherwise, no kid name; two sets of the same subject + grade never share it. The English file's `set.sname`: `"Full year · Grade 4"` / the topics in English, ≤ 28 characters, no Hebrew. `name` stays as it was.
- `C` = list of chapters `(title, [topics], [questions], optional reading passage text)`. Organise by **fine topics, about 20 questions per topic (two chapters of ~10)**, so a parent can tick only what the test covers, plus a mixed review chapter.
- Chapter titles: never two chapters with one name – several chapters of one topic each get their own focus in the title ("מקצועות – כלי עבודה"). A set name (`sname`) is never only a word of the app (מקצועות, נושאים, תרגול, פרקים, שיעורים) – say what is practised ("מקצועות ועבודות (Jobs)").
- Question tuple: `(topic, question, [4 options], answer_index, explanation, scene)`; many sets use a `Q(...)` helper. The answer may be listed first – the build shuffles the options.
- Optional: `MAX_Q_WORDS` (default 6), `ANSWER_IN_Q_OK`, `KINDS` (station type: abc / gram / word / read / rev), `WORD_LIST` (every word must be a correct answer somewhere), `OLD_CODES`.
- Numbers and math inside Hebrew text go in `{…}` (wrapped in Unicode isolates by `W`), so "-5", "(3, -2)", "3/4" show the right way round.
- A coordinate pair is written with a space after the comma: "(2, 180)", never "(2,180)" (it reads as 2,180 – a thousands number) – in the question, options, explanation, picture cards and the English file; the build refuses a pair without the space.
- Reading passage chapter: 80–300 words, original text; its questions are played as multiple choice only.

## 2. Every question
- **Exactly 4 different options, ≤ 3 words each; exactly one correct.** Explanation ≤ 10 words, simple, says WHY. Question ≤ `MAX_Q_WORDS`.
- **No distractor is also correct** – not even a strange but grammatical sentence ("I have a girl"), not a synonym, not a looser true statement ("לא יגדל טוב" next to "יתייבש").
- **Distractors in the same form as the answer**: a pair answer ("אור וחום") → pair distractors; a tool → tools ("במגנט / בפילטר / בכף", not "באידוי"); insects → insects (or ask "מי מעביר אבקה?"); same gender/number/tense.
- **The question text never contains or hints the answer.**
- **Suited to the grade**, no trick questions, correct Hebrew (gender agreement, spelling, niqqud where the grade uses it) and correct English.
- A question that only makes sense next to its options ("Which of these…", "איזה מהם…", "מה מהבאים…", "מה נכון?", "מה לא שייך?") is fine – the app keeps it in multiple choice (`needOpts` in `public/index.html`). Use that wording on purpose whenever the answer is right only relative to the options ("איזה מספר הכי גדול?" → "איזה מהם הכי גדול?").

## 3. Pictures (the strictest rules – a parent's complaint)
Every question has a picture (`scene`): items `(emoji, x, y, size)` in a 0–100 frame, ground at y≈85.
- **The picture never shows or hints the correct answer, and never confuses.** Test: "Could a child who does not know the answer pick it by looking?" → change it. "Could it lead to a wrong answer, or is it unrelated?" → change it.
- What the picture shows, by question type:
  - **Naming** ("What is this?", "מה זה?", a verb, "X is for…"): the thing to name – the picture IS the question; it must point to exactly that word (🐸 for "jump" is wrong – the child thinks "frog"). Approved pairs: `tools/pic_rules.py`.
  - **Counting / arithmetic:** the objects (`COUNT(("🍎",3))`) or a text card of the given numbers (`TXT("5 + 3")`) – never the result.
  - **Reading a table / graph / sentence / clock:** that data.
  - **Every other question (knowledge, facts, categories, opposites, tools, concepts):** never the right option alone and never the answer + only one distractor. Show **all the options** (`OPTS(...)`), or the situation the question describes without its result ("which tool measures mass?" → the objects to weigh, not ⚖️), or no picture rather than a misleading one.
- **Option rows – `OPTS(...)`:** when the pictures ARE the options, write `OPTS("🐕", "🐈", "🐟", "🐦")` in the **same order as the options** (picture i ↔ option i; 3 pictures = the first 3 options, so put the option without a picture last). The build moves them so the answer is not always in the same place. Use plain `ROW(...)` (fixed order) for a story row (🍰 👍 🥕 👎), the question's data, a sequence/pattern, or any question about place or order (מימין, ראשון, לפני, first, left, order…) – the build refuses to move those.
- One emoji per scene item (several of the same → `COUNT`). All items inside the frame, not overlapping.
- **No emoji newer than 2019** (older phones show a box) – see `TOO_NEW` in `tools/pic_rules.py` (🧊 🪛 🪱 🪷 🪁 🪟 🫘 🧍 🧃 🪙 … are forbidden).
- No lone decoration (🤔 ❓ 🔢 ✏️ 📚 🎯 …) – show what the question is about.
- Text cards: ≤ 16 characters; a Hebrew card never uses "→" (write "←"); a card that is exactly the answer is an error; a card holding the answer is fine only when it is the question's own data.
- **Drawn shapes (geometry):** a question that gives or asks the measures of one shape (triangle, right / isosceles triangle, parallelogram, trapezoid, rectangle, square, rhombus) gets a drawing: add `+ SHAPE("trap", a="5 ס״מ", b="9 ס״מ", h="?")` AFTER its text cards (the cards stay – an older app shows them; roles per kind: the `SHAPE` docstring in `tools/build_set.py`; `area=` / `per=` are a caption, e.g. `area="שטח 45 סמ״ר"`). Every measure of the question is a label with the same unit, the asked measure is `"?"` (an asked area / perimeter needs none), no label is the answer; a label ≤ 10 characters (caption 16). Not to scale but never misleading. Not for real-world objects that have their own emoji (a ladder, a garden), concept questions, angle questions, or two shapes in one question (congruence, similarity). Named vertices / points: `v="ABCD"` (a triangle from its top, a quadrilateral from its top left, clockwise), `x="M"` the diagonals and their meeting point, `m="D"` the median / height of an isosceles triangle, and the lettered data as captions `n1="AC = 12"`, `n2="AM = ?"`. An expression is a label like any other (`a="2x"`, `b="x + 3"`; a rhombus's two sides `a`, `a2`) and needs no "?". A height longer than the base is drawn tall by itself. In a Pythagoras chapter keep at least as many find-the-side questions WITHOUT a drawing (text cards only; written as their own questions – never take a drawing off a question) as with one – the child must also work with no picture. English: after the change run `SFF_EN_DUMP` – it fills the labels (`"<item>.<role>": "5 cm"`); check them. Then `node tools/tests/local_shapes.js`.
- 🥛 is not glass, a litre or chocolate milk; 🍷 is not a liquid example – use a text card.

## 4. The match and memory games (a parent's complaint: a right line marked "טעות")
In these games all questions of a **chapter** meet: each question shows only its text and picture, and the answer cards are the chapter's correct answers. A line is accepted only to the question's own card or to a card with **identical** answer text (case-insensitive, except one-letter answers: D ≠ d).
- For every question, check every other answer card of the same chapter: **no other card may also answer it** – synonyms (big/large), a looser true answer, a grammatical alternative ("Put on your ___" → coat AND scarf), the same value in another form ("20 ₪"/"20", "1 מטר"/"מטר", "ימין"/"ימינה"), singular/plural, masculine/feminine ("קטן"/"קטנה" → "הזרם קטן"/"ההתנגדות קטנה").
- Fix in this order: make the two answers identical text when both truly fit both; make the question specific (add an anchor word, a unit, "לפי הצלעות", a Hebrew hint "(אוכל)"); or reword it to "איזה מהם… / Which of these…" so it stays in multiple choice.
- List each chapter's match-game questions and answer cards (from the last build): `node tools/match_list.js <id>`. The game logic: `needOpts`, `ansKey`, `modePool` in `public/index.html`.

## 5. Repetition
- **The same question must not appear twice** in a set, and not as an identical question in **any** set of the same subject (other grades included). The build warns `DUP vs <id>` (same text + answer, or the same numbers + answer). In a duplicate pair, change the **higher grade** and raise its level.
- Near-duplicates inside a set (same answer, almost the same wording) – vary them, unless they are deliberate practice of a core fact.
- **Core facts / characteristics (מאפיינים)** – the facts a child must simply know, e.g. "כמה דקות יש בשעה?" (60), "כמה מטרים יש בקילומטר?" (1,000), units, definitions, properties – are part of learning by repetition: the child should meet them more than once, but **varied** – a different game (choice → match → riddle), a different wording or angle ("כמה דקות בשעה וחצי?", "2 ק״מ = ? מטר", "60 דקות = ?"), a later chapter or the review. Never the identical question again and again in the same form.
- **Mark the core facts** of a set in `tools/core_facts.json` (set id → exact question texts, about 10–15% of the set, questions that make sense on their own): the app brings them back as 2–3 "🔁 שאלת חזרה" questions at the end of later stations, in another kind of game. If you reword a marked question, update its text there too (the build warns when a listed text is not found).

## 5b. Explanations (הסברים) – a short lesson per topic
The kid opens it by a tap (the 📘 mark of a station, "להסבר המלא" after a mistake) to go over the material before / while practising. A set that has `EXPLAIN` must have one for **every** topic (the build refuses otherwise). Models: the end of `tools/sets/math7.py` (math), `sci7.py` (science – sentences only), `en7.py` (English – grammar, word lists, Unseen).
- `EXPLAIN = {topic: [card, …]}` – **2–4 cards**, the first a `rule`, at least one `ex`:
  - `dict(k="rule", t="the rule in ONE sentence", m="3(x + 4)", n="a short note")` (+ `arc=[(from, to)…]` – arrows over `m`, by character; `shape=SHAPE(…)` with letter / number labels only);
  - `dict(k="ex", m="the exercise", s=[("what is done", "the math of this step"), …], r="the result")` – 2–4 steps; `t` = a short story / question when there is one;
  - `dict(k="warn", t="the common mistake", m=…, ok="the right result", bad="the mistake")`;
  - `dict(k="words", t="the group's name", s=[("the meaning", "word"), …])` – a word list of a vocabulary topic (English): 2–7 words a card, only words of the set's `WORD_LIST`; it stands for the example.
- **Science and other subjects with no formulas:** sentences only – a rule is `t` + `n` (no `m`), an example is a question in `t` and the reasoning as steps with an empty math part `("…", "")`, a `warn` is `t` + `n`. Facts exact, never a simplification that teaches a mistake (heat ≠ temperature, mass ≠ weight).
- **English sets:** the sentences in Hebrew, the big lines (`m`, `r`, `ok`, `bad`, a step's second part) in English; a grammar topic = rule + a new sentence solved in steps + the common mistake; Unseen = how to answer a text question (never a passage or a question of the set). In `tools/sets_en` the sentences are English (a word's meaning = a short English definition).
- **Hebrew-language sets** (model: `heb7.py`): sentences only, like science (a big line takes no Hebrew) – the example words go inside the sentence, in quotes; a reading topic = how to read and answer (never a passage or a question of the set); no English is written for them (the set stays Hebrew).
- **Grades 1–2:** 2–3 cards a topic, very short sentences (the kid hears them with 🔊), one small example. A Hebrew set written with niqqud (heb1, heb2) has its explanations with full niqqud too; niqqud is not counted in the 90 / 44 limits, but a sentence with its niqqud stays ≤ 140 characters and a step ≤ 70 (what the app keeps).
- A sentence never OPENS with Latin letters or a letter name ("BD בתוך…" is drawn from the left) – start with a Hebrew word ("הקרן BD…").
- **Sentences** (`t`, `n`, a step's text): Hebrew, simple, ≤ 90 characters (a step ≤ 44); numbers and math inside them in `{…}`. **Math fields** (`m`, `r`, `ok`, `bad`, a step's math): math only, ≤ 26 characters, **no Hebrew** (a unit goes in the sentence) – they are shown the same in English.
- Own words, the grade's level, the kinds of exercises the set's questions ask – nothing the questions do not practise. **An example is never a question of the set** (other numbers; the build checks the exact text – also avoid the same numbers in another wording).
- One idea a card. The mistake of a `warn` card is the one kids really make in this topic (the set's distractors show them).
- English: `SFF_EN_DUMP=<file>` adds `explain` (per card: `h`, `he`, and `t` / `n` / `s` to write) → copy it into `tools/sets_en/<id>.json`; same numbers as the Hebrew, no Hebrew left.
- After the build: `node tools/tests/local_explain.js` (with `OUT=<dir>` look at the screenshots: nothing cut, the arrows land on the right characters).

## 6. Build and check (every time)
1. `SFF_DRY=1 python3 -I tools/build_set.py tools/sets/<file>.py` – checks without writing (safe when several sets are edited at once). Must end with `ok (dry)`. Read every `warning:` line (picture card holding the answer, `DUP vs …`) and fix the real ones.
   `SFF_PICSTATS=1` prints how many option rows were shuffled and where the answer landed (≈25% per place is right).
2. `python3 -I tools/build_set.py tools/sets/<file>.py` – writes the set and the catalog entry (build sets one at a time).
3. With the app served (`python3 -m http.server 8765 --directory public &`): `IDS=<id> node tools/tests/local_scenes.js` → **0 bad scenes**.
4. `for t in tools/tests/local_*.js; do node $t; done` – all pass.
5. Commit and push. **Never run `tools/deploy.sh` before the owner approves.** Report: what was built/changed, what was skipped and why, the check results.
