# 178. LearnAI: Start here, and when a lesson gets a picture — 2026-12-07

Sharath, Dec 7: "why dont you introduce Bysiness model picture in slide 1 and
give context. on a second note how do you decide when a picture is required
and not." On the prototype and the proposed rule: "yes to both, build it for
all four tracks." Then: "chatbot - 2014; Agent 2022 - this timeline of Gen AI
and prior timeline would be great to give larger perspective and if fpossible
till 2027 or future into quantum."

## Start here: what lesson 1 opens on

```
Start here ─▶ How Maple Mart runs ─▶ One job, start to finish ─▶ How we got here ─▶ Three projects ─▶ Lesson 1
              suppliers ⇄ shop ⇄       the track's lesson 6        1950 … 2026,          read from
              customers; goods in       agent example, word         then "expected,       the track
              ink, money dashed         for word                    not certain"
```

| Part | Rule |
|---|---|
| The shop picture | Every person, paper and supplier on it is already in that track's lessons. Lesson 1's thing carries a "Lesson 1" tag. |
| One job | The steps are the lines of the track's "An agent" lesson (1-1-6), word for word. The step that waits for Milo's yes is drawn as the yes. |
| The timeline | Dated past only. 2027 and quantum computing sit under "Ahead: expected, not certain". No company or product is named. |
| The projects | Read from the track, never typed twice. |
| Which tracks | The four AI tracks. The founder course (171) is its own course and opens without Maple Mart. |

Dates corrected from Sharath's note, and said to him: the first chatbot was
1966, and chatbots spread to websites and apps 2014–16; 2022 is when chat
assistants on large models opened to everyone; agents came into everyday
tools in 2025, with the first tried in 2023. Sources are kept in a comment in
`src/lib/training/courses/start-here.ts`.

IT's job moved from the prototype's Monday order to "milk is short", lesson
6's own example, so a test can hold the steps to the lesson.

## The picture rule

A lesson gets a picture when its main point is one of four things, and its
example does not already show it plainly:

| Test | The lesson's point is |
|---|---|
| 1 | Steps in order: three or more, one after another |
| 2 | Something passing between people or systems: who sends what to whom |
| 3 | A choice between options, picked by a rule |
| 4 | A place or setup the learner has not seen yet: how the parts are arranged |

A lesson that teaches one word or one idea, where the example shows it in a
few lines, gets none: a picture there only repeats the example.

## Every lesson's call (`picture-decisions.ts`)

| Track | Drawn | Needed | None |
|---|---|---|---|
| IT | 7 | 11 | 38 |
| Entry | 7 | 15 | 32 |
| Non-IT | 7 | 14 | 35 |
| Kids | 7 | 11 | 38 |
| **All** | **28** | **51** | **143** |

Each track was judged lesson by lesson against its own example, so one topic
can differ between tracks. The 51 "needed" were put to Sharath on Dec 7;
nothing is drawn until he says yes to the list.

**Drawn, Dec 7.** Sharath: "yes to all, start drawing." All 51 are drawn with
the two shapes the course already has (steps in a row, or a choice), so the
course now holds 79 pictures and every lesson reads "drawn" or "none".

| Track | Drawn | None |
|---|---|---|
| IT | 18 | 38 |
| Entry | 22 | 32 |
| Non-IT | 21 | 35 |
| Kids | 18 | 38 |

Three checks hold every picture, old and new: each label is words the
lesson's title, opening or example already uses; each number is one the
lesson gives; a row holds three to five steps, a choice two to four.

Where the two shapes fall short, the words carry the point:

| Lessons | What the picture cannot draw | What it does instead |
|---|---|---|
| The agent loop (1-1-6), Entry 3-7-5, Non-IT 3-7-6 | An arrow back to the start | "Picks again", or the ways a search can end, as a choice |
| Glue code (2-5-1), every track | A grid of joins | One box per agent or system, the joins counted in words |
| Several agents (1-2-4); the system map (2-6-2) | A manager over agents | The manager named in the question or a step |
| Non-IT 3-9-6 | Five shared parts | Four boxes; traces named inside the fifth |
| Entry 3-8-6 | Two requests side by side | One request's parts, kept or read fresh |

A slip found while drawing: the lesson copy the sorters read had lost the
example of seven lessons (lesson 1-1-4 in all four tracks, 1-3-6 in three).
Read again with their examples, every recorded call stands: 1-3-6's example
is a side-by-side table with nothing to draw, and 1-1-4's picture draws the
hand-off its four-line example lists.

Gallery: https://claude.ai/artifact/4f2ueBdjxoseZtYrSyAQAg.

## A lesson learned, Dec 7

Sharath: "I cannot type answers above the Run field." A bar fixed to the
screen's edge steps aside while a text box has the cursor. Check a phone with
the keyboard open.

## In CLAUDE.md, Dec 8

The build branch left CLAUDE.md 16 words under its 17,000-word cap. The rule
line for this record and the lesson above are folded into one line there:
"Start here, pictures by rule; a fixed bar yields to typing (Sharath → 178)."
The full text is this record.

## The founder course, Dec 8

Sharath: "Can you finish the second course and submit to Etyme build upon my
approval?" The second course is "Start Your AI Agency Tonight" (→ 171). It
now meets the same bar as the four LearnAI tracks.

| Part | What it does now |
|---|---|
| Start here | Lesson 1 opens on "Meet Dana’s agency": people doing the work, her agency, her clients, and her first five steps (lesson 22’s example, in order). Same frame as Maple Mart, its own words. |
| Pictures | The rule read all 22 lessons: 2 drawn (the runway choice, 2-3-3; which breakeven is yours, 2-3-4), 20 none. |
| Try-its | Every try-it goes through the same truth and other-words checks as the AI tracks. 14 accept other wording; 8 are exempt for a reason the test works out. |
| Exercises | No right answer is copied from the lesson’s example (1-1-1, 1-1-3, 2-5-2 changed). |

Two limits, said plainly: lesson 3-6-1 checks one cover plus three words, not
three covers ("cyber, car, home" passes), and a short word is found inside a
longer one ("new" inside "renew"). Fixing either changes the checker, shared
by every track.

Nothing goes to the build thread before Sharath’s yes. Decision 191 froze the
Dec 20 release, so this ships after Dec 20 unless he adds it.

## Checks

`learn-start-here.test.ts`, `learn-picture-decisions.test.ts`. Picture pair:
`prototypes/lesson-1-start-here-built-2026-12-07.png`.
