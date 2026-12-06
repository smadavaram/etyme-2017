---
name: video-to-workbook
description: Turn one or more videos (given as links plus a transcript or notes) into an original, chapter-based LearnAI workbook chapter — lessons with a try-it, an exercise and a recap — and record the source links internally. ALWAYS use for any instruction to build a new course or lessons from a YouTube or other video (Sharath, 2026-12-06). Use when Sharath shares video links for the course, or asks to "convert a video to a workbook", "add this to LearnAI", or "merge these videos into a chapter".
metadata:
  author: etyme
  version: "1.0"
  decision: "168"
---

# Video to workbook

Decision 168: LearnAI is text-first workbooks. Every minute of a video's
knowledge becomes chapter-based lessons, again and again. Links are kept
for the future, never shown, never credited.

## The flow

```
links (+ transcript or notes)
  → 1 extract the ideas (what a learner can DO after each minute)
  → 2 map ideas to the track + level + chapter they belong in
  → 3 write lessons in Etyme's own words and examples
  → 4 check against the rules below and the course harness
  → 5 record the source links (internal only)
  → 6 a person says yes before it ships
```

## Inputs

| Input | Required | Note |
|---|---|---|
| Video links (1–3 per chapter) | Yes | Stored only, never fetched as the source of truth |
| Transcript or notes per video | Yes | YouTube blocks automated reading. Ask for "⋯ → Show transcript", copied |
| Track (kids · entry · non-it · it-upgrade) and level | Ask if unclear | One chapter goes to one track and level |

With a link and no transcript: stop, and ask for the transcript. Never write a
lesson from a title or a guess.

## Step 1: extract the ideas

- Walk the transcript in time order. For each idea write one line: the skill
  a learner can do after it, in plain words.
- Drop filler, opinion, promotion, and anything the speaker did not show.
- When 2–3 videos are merged, dedupe the ideas, keep the clearest order for a
  beginner, and list contradictions between the videos for a person to decide.
  Never pick a side silently.

## Step 2: map to the course

- Read the target track file in `src/lib/training/courses/<track>-<level>.ts`
  first. Reuse its people and world (for Non-IT: Grace, Milo, Maple Mart; read
  the file for the others). Never introduce a contradiction with earlier
  lessons: a named reading, place or number keeps one value.
- One chapter = 3–6 lessons. One lesson = one idea a learner can do.
- A term is introduced once (`introduces`) and used after (`uses`).

## Step 3: write each lesson (the `Lesson` type in `courses/types.ts`)

| Field | Rule |
|---|---|
| `key` | `<track-prefix>-<level>-<chapter>-<n>`, following the file's pattern |
| `title` | "The X: what it does", short |
| `intro` | 3–7 short sentences, each under 20 words. Plain English, no idioms |
| `introduces` / `uses` | Glossary keys; a new term gets a one-line gloss |
| `example` | A worked example in the track's world; `mono: true` for step traces |
| `tryIt` | The learner types something. `rules` use only `contains`, `containsAny`, `isQuestion`, `minWords`, `maxWords`, `equals`; each `says` is a plain sentence; accept paraphrase (`also` synonyms) |
| `exercise` | One question, 2–4 choices, one right answer, `reason` says why, `whyNot` explains each wrong choice |
| `video` | Leave `null`. Links never go here (decision 168: no credit) |

Add one `NON_IT_SIMPLE_TRY_SAMPLES`-style pair (an input the rules accept, and
one they refuse) for every try-it, in the track's samples table.

## Hard rules

- **Original only.** Never copy the speaker's sentences, examples, jokes,
  slide wording or order. Ideas are reused; expression is Etyme's.
- **No credit, no link, no speaker name** anywhere a learner reads.
- **No real company or person names** (CLAUDE.md). Product names only where a
  learner must type them to use a tool, and then generic where possible.
- **Name hallucination** where a lesson shows a model making something up.
- **No invented facts or figures.** If the video states a number, keep it only
  if it is general knowledge or checkable; otherwise teach the method, not the
  number.
- **American English.** Workbook first: doing beats reading.

## Step 4: check

```bash
npx vitest run __tests__/invariants/learn-interactive-audit.test.ts \
  __tests__/invariants/learn-course-correctness.test.ts \
  __tests__/invariants/learn-course-track-fixes.test.ts \
  __tests__/invariants/american-english.test.ts __tests__/invariants/demo-names.test.ts
```

All must pass: no repeated exercise, every try-it sample accepted/refused as
labeled, no contradiction, no banned word.

## Step 5: record the sources (internal)

Until the source table exists (decision 168 amendment), append one row per
video to `docs/learnai/video-sources.md`:

| date | link | title | track/level/chapter | lesson keys |

Never put a link in course content, a page, or a test name.

## Step 6: hand back

Report in decision 166 style: a table of ideas → lessons, the merge
contradictions for a person to decide, the test results, and the commit.
Nothing ships without a person's yes and Pax's deploy word.
