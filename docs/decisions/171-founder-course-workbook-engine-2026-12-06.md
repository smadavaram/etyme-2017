# 171. Founder course: the workbook engine and three doors — 2026-12-06

Pax's pack item C. Course 2, "Start Your AI Agency Tonight". Free.

```
sign in ─▶ /dashboard/founder: 7 sections, each saved to her record
              │ niche ─▶ lanes      freedom ─▶ target      profit/insurance ─▶ checklist
              ▼
        "Set up my portal" (her yes, settings.manage) ─▶ firm tagline + "What we supply" page
setup checklist ─▶ "Open the workbook" · "Skip" (never blocked)
etyme.com/get-started ─▶ agency · vendor portal · resume portal (hero untouched)
```

| Section | Result, from her answers + the record only |
|---|---|
| 1 Strengths | ≤3 lanes (horizontal catalog) + a positioning line |
| 2 Market | Verdict WITH evidence (record counts, her notes); "No evidence yet" if none |
| 3 Freedom | Salary÷12 or costs+draw; true breakeven +25–35%; runway; bridge; ladder; agent's next depth, she approves |
| 4 Signals | Job requests (90 days), leads, questions; agent off without credits/own key |
| 5 Profit | Margin on her numbers; seats $10, 2% seller, credits as cost lines (169) |
| 6 Insurance | E&O, GL, cyber, workers' comp, umbrella |
| 7 Partners | Solo by default; partner only when ownership multiplies |

Snapshot download is hers; living data refreshes only inside Etyme.

## Built
- Schema 09d7f9cfd (FounderWorkbook, +24 lines, none removed).
- Engine `lib/training/founder-workbook.ts`, record `founder-db.ts`, route `/api/founder`, page `/dashboard/founder`, setup note, /learnai listing, `/get-started` doors.

## Not built
- The paid agent run for buy signals (rules-first evidence only).
- Founder-course projects + grading (waits on lesson content).
- Cohorts, pods, digital-product listing and ledger.
- Lesson content: proposed in `docs/learnai/founder-course-content-proposal.md`.
- A link to /get-started from the home page (hero locked; placement is Pax's).

## Lessons written — 2026-12-07 (Pax approved the list as is, 2026-12-06)

| What | Where |
|---|---|
| 22 lessons, 8 chapters, 3 parts | `src/lib/training/courses/founder.ts` (`FOUNDER_TRACK`, key `founder`) |
| 3 projects, rubric per step, pass mark 70 | Part 1 a niche with evidence · Part 2 a freedom number and profit sheet · Part 3 a live portal; graded as every LearnAI project (agent drafts, a person confirms) |
| Where it runs | The course firm's learning site: `/learn/<course firm>/founder` (public course page with lengths), lessons signed in |
| Its own course | Found by `trackOf('founder')`; never one of the AI course's tracks or counts; no 3-hour split; not a "What are you?" answer |
| Each chapter → its workbook section | `CHAPTER_SECTION`; every lesson links "Open your workbook" |
| Lesson 5.2 cost lines | 3% buyer / 1% seller on work the firm already owns; 2% / 2% on work Etyme originated (Pax's wording note) |

**Finding for Pax (not changed):** the money code and the workbook engine still compute a flat 2% / 2% flow charge
(`src/lib/money/pricing-flow.ts` `flowSellerBp`, section 5 of `src/lib/training/founder-workbook.ts`). The adopted
3/1 vs 2/2 split needs its own ruling recorded in decision 169 and the money owner's change before the engine and
the lesson agree.

Validation gates: string test `scripts/verify/founder-course.mjs` · unit `__tests__/unit/founder-course-lessons.test.ts` ·
scenarios `__integration__/founder-course-scenarios.test.ts` (5). Screenshots: `docs/screens/founder-course/course-page-{1440,390}.png`,
`lesson-5-2-{1440,390}.png`.
