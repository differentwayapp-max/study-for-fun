# Warning-looking emoji in the catalog (29–30.11.2026)

The match game (`MATCH_WARN` in public/index.html) never shows 🔺 🔻 ⚠️ ❗ ❕ 🛑 ⛔ – on a small card they read as a warning, not as the
thing the question means. Where the catalog uses them (the other games – multiple choice, memory – still show them):

| Emoji | Sets (number of uses) | Used as |
|---|---|---|
| 🔺 | math1 (9), math2 (3), math3 (4), math4 (7), math5 (5), math6 (7), math7 (28) | a triangle (shapes, angles) |
| ⚠️ | en6 (1), en7 (5), en7_nov26 (1), en8 (2), heb4 (1), heb6 (1), heb7 (1), heb8 (2), sci6 (3), sci8 (1) | a warning / a stop sign / an exclamation in the picture |
| 🛑 | math2 (1), math7 (2) | a warning / a stop sign / an exclamation in the picture |
| ❗ | en7_nov26 (1), en8 (2), heb3 (1) | a warning / a stop sign / an exclamation in the picture |

Suggestion for a content round: replace 🔺 as a triangle with a text card ("משולש") or 📐 where the shape matters – the build
skill's picture rules (`tools/pic_rules.py`) could flag it.
