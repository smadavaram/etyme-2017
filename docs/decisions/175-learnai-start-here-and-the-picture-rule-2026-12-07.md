# 175. LearnAI: Start here, and when a lesson gets a picture — 2026-12-07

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

## Checks

`learn-start-here.test.ts`, `learn-picture-decisions.test.ts`. Picture pair:
`prototypes/lesson-1-start-here-built-2026-12-07.png`.
