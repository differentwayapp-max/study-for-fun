# Prompt: finish the English version – what is left after sff-v175 (30.11.2026)

> **Status 30.11 12:50 UTC: all done in branch `origin/en-ui`** (A – 4b4c3fc; B – via `catalog-fix-tiger`; C – commit ec86765,
> with `match-rows` merged in). Not on main, not deployed. What is left: merge `en-ui` into main and deploy hosting + functions –
> only after the owner approves. This prompt is kept for the record.

You are working on the Study for fun repo (read `CLAUDE.md` first). The English version of the practice content is already
live (sff-v175, on `main`). Three things are left. Start a new branch from the newest `origin/main` and do them in this order.
**Deploy only after the owner approves.**

## A. The fix for a line with a person's name (ready – one commit)
Branch `origin/en-no-hebrew-hints`, commit `4b4c3fc` (only `public/i18n.js`): a line joined with " · " is translated even when one
part is a person's name ("Math · נועה", not "מתמטיקה · נועה" – uses the names list `W.sffNames()` that `main` already has).
`git cherry-pick 4b4c3fc`, then check in English mode: the practice set's header and the builder's kid line ("נועה · Grade 7").

## B. Three Hebrew fixes in grade 7 sets (the content skills are mandatory: `build-practice-set` before, `review-practice-set` after)
They were done in `origin/claude/friendly-goldberg-0w7hhg`, but **do not merge that branch** – it also carries test-level questions
and other night work that wait for a separate decision. Make only these three changes on your branch (you may look at that
branch's wording):
| File · question | Problem (match / memory game) | Fix |
|---|---|---|
| `tools/sets/math7_nov26.py` «איזו זווית קהה?» → 100° | the chapter's card 120° is also obtuse | «איזו מהן קהה?» |
| `tools/sets/sci7.py` «מחממים מים בסיר. מה המים מקבלים מהלהבה?» → חום | the card «אנרגיה שעוברת» (answer of «מהו חום?») also fits | «מחממים מים בסיר. מה מהבאים המים מקבלים מהלהבה?» |
| `tools/sets/sci7.py` «רקמה בנויה מ…» → תאים | «תא» is another answer in the same chapter (singular / plural) | answer «תאים רבים» (or move one of the two questions to another chapter) |
Before and after each change: `node tools/match_list.js <id>`. The full instructions (also the English side): `docs/hebrew-fix-prompt.md`
§3–§4 (on main). In short: after the Hebrew edit, `SFF_EN_DUMP=/tmp/<id>.json python3 -I tools/build_set.py tools/sets/<file>.py`,
update the changed entries in `tools/sets_en/<id>.json` (new `he`, `a`, `h`; English: math7-nov26 "Which of these angles is
obtuse?", sci7 "Water in a pot sits on a flame. Which of these does the water get from it?", sci7 "A tissue is made of…" →
"Many cells"), then `SFF_DRY=1 …` → `ok (dry)` and `EN: N/N`, build, `local_scenes.js` in both languages → 0 bad scenes.

## C. English for the rest of the app
The full list, with the English for every text, is in branch `origin/claude/sharp-volta-jie6e7`:
`git show origin/claude/sharp-volta-jie6e7:docs/english-ui-fix-prompt.md` (and the survey: `…:docs/english-ui-gaps.md`).
Follow it, with these updates:
- **First re-run the code scan on today's main** (method: `english-ui-gaps.md` §1 – every Hebrew string literal in
  `public/index.html`, `${…}` → a sample value, HTML tags removed, through `sffT()`). Some items were already done since the list was
  written (e.g. "עוד 3 ימים" → "3 days left", "הפרק הבא: פרק 4" → "Next: chapter 4"; people's names are kept – `sffNames`), and line
  numbers moved – work from the scan's result, search by the Hebrew text.
- The match game is being rewritten in branch `origin/match-rows` (not on main as of 30.11 07:50; it brings its own English). If it is
  merged before you start, its texts are already done – the rescan will show it; don't translate the old match game's texts twice.
- §0 of that file (the " · " bug) is part A here – skip it.
- **The owner's decisions (29.11):** names typed into the app (kids, students, families, groups, parents, topics a parent typed) are
  never translated; the teachers' app is "SFF Teachers" (`public/teach.webmanifest` name and short name, the page title in English
  mode); the AI's verdict on a reported question is written in the parent's language (`sendReport` sends `lang`, the `report` step in
  `functions/prompts.js` writes `feedback` in it, the fake AI too) – this needs a functions deploy as well.
- Still open, as of 30.11: the sound check, building / editing with AI (progress, errors, quota), the games ("3 ברצף!", "פתרת! (עם 2
  רמזים)", the four game descriptions, "N משחקים היום"), the WhatsApp / share messages (in English when the sender's app is in
  English), the private tutor's screens, focused practice "new" notices, the competition card, deleting the account, the menu's family
  line, the group's school-year notice, the admin's catalog suggestions, the demo set's explanations, "SFF Teachers", the report verdict.

## D. Checks, then stop
1. `for f in tools/sets/*.py; do SFF_DRY=1 python3 -I tools/build_set.py $f; done` – every set `ok (dry)`.
2. App served (`python3 tools/serve.py 8765 &`): `IDS=math3,sci4,math7-nov26,sci7 node tools/tests/local_english.js` → ok;
   `for t in tools/tests/local_*.js; do node $t; done` (`local_games`, `local_round2` failed before this work – check the same on main).
3. In the emulators (with functions): `OUT=/tmp/qa node tools/tests/qa_screens.js` → no "Hebrew left in English" except names;
   `e2e_intro.js`, `e2e_stats.js`, `e2e_focus.js`, `e2e_assign.js`, `e2e_teacher_app.js`; a report in English mode with the fake AI →
   the verdict in English.
4. Re-run the code scan → only code, comments and names left.
5. Commit and push your branch. Report what was done and what was not (with the reason). **Do not run `tools/deploy.sh` or deploy
   functions** – the owner approves first; the deploy will be hosting + functions.
