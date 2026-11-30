# Redesign prototype, 2026-11-30 (drawing only)

A drawing, not a build. Nothing here is wired into the app or deployed.

## What each file is

- `home.html` — the etyme.com home page, redrawn. Papers first (cash flow and
  document flow lead), Learn AI sold second.
- `learnai.html` — the Learn AI page, laid out like a course page: hero,
  what you will learn, course content by chapter, requirements, the maker,
  and the join button.
- `photos/` — screenshots at desktop and phone width of both pages
  (`home-desktop.png`, `home-phone.png`, `learnai-desktop.png`,
  `learnai-phone.png`).

## Rules applied

- Brand kit tokens, serif headlines, Inter body; light only.
- Category badge: "Enterprise contingent workforce management". Never leads
  with AI on the home page; Learn AI is the second section.
- No real company named, no size range, no invented customer or figure;
  sample figures are labeled as the demo's.
- No "desk" or "program office"; plain English, short sentences.
- No price invented by an agent.

## Placeholders

Ratings, the maker's name and the price slot are placeholders. The founder
fills them; no agent invents them.

## Panel result (50 simulated readers, new page vs the Muse page)

| Group | n | New | Muse |
|---|---|---|---|
| Kid or teen 12-17 | 6 | 0 | 6 |
| Parent | 6 | 0 | 6 |
| Fresher 19-25 | 8 | 0 | 8 |
| Worker outside IT | 12 | 0 | 12 |
| IT professional | 8 | 8 | 0 |
| Recruiter or staffing person | 5 | 3 | 2 |
| Enterprise HR or L&D buyer | 5 | 5 | 0 |
| **Total** | **50** | **16** | **34** |

Neither: 0. Would join: 50 of 50. The new page wins IT professionals and
enterprise buyers; the Muse page wins everyone outside IT.

## Open review findings (not fixed in this drawing)

1. `learnai.html` lines 200-208: chapters 4 to 9 show only "Lesson list opens
   with the level". Fill each with its real lessons from
   `src/lib/training/courses/` (IT upgrade track), counts in step.
2. `learnai.html` line 130 and line 242: "Maker: [founder to name]" shows.
   Put the founder's name in, or remove the Maker line and card until named.
3. `learnai.html` line 28, `.pill` "Opening soon": white on `#C0622E` is about
   3.9:1, below AA 4.5:1 at this size. Darken to about `#9E4E22`, or use ink
   text on a light tint.
4. `learnai.html` line 151: "One project per level, 3 in all" renders the "3"
   as a detached badge in the flex row. Wrap the label in one span.
