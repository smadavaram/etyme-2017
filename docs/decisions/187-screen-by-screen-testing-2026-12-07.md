# 187 · Screen by screen: every tested transaction is clicked, never written

2026-12-07 · Sharath: "what am I worried is also that you do skim through
tests visually and not go screen by screen executing transactions" — then
"yes make it a standing rule and add the check".

Why: the learner-flow walk of the same day reported a pass while 50 lessons,
two projects and an agent grade were written straight to the database, and
sign-up was not walked. It said so in prose; the verdict still read green.

## The rule

| # | Rule | Enforced by |
|---|---|---|
| 1 | Every transaction under test is done on the screen: type, click, press Save, as the seat would | `walks-click-not-write.test.ts`: a walk in `scripts/verify/` may read the database, never write, unless tagged |
| 2 | Every Save is proven three ways: the sentence on screen, the record after reload, the row | Each step asserts all three; a missing one fails the step |
| 3 | A write that prepares the world before the walk is tagged `// SETUP:` on the line above | The same test |
| 4 | A step done without the screen is tagged `// SHORTCUT:` and calls `r.shortcut`; any shortcut makes the verdict **AMBER**, never green | The test, and `report()` in `scripts/verify/lib.mjs` |
| 5 | Proof a person can open: a screenshot per step and a replayable recording per run | Saved beside the walk's report |
| 6 | Run twice, on fresh demo data | The five-gate line (173) |
| 7 | The builder does not grade itself: another agent runs the walk and writes the report | Report names who ran it |
| 8 | Every report ends with counts: screens · Saves · checks · failed · shortcuts, and GREEN / AMBER / RED | `report().done()` |
| 9 | A walk that opens a database client is named on a list that only shrinks (today: learner-flow) | The same test |

The 10,000-transaction billing validation is the first walk held to this rule;
then every package of the two-week sprint (docs/plans/wbs-two-week-sprint-2026-12-07.md).
