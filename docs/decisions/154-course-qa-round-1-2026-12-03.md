# 154 — Course QA round 1: fix it all (Pax, on Sharath's order, 2026-12-03)

## Source

Two panels walked the whole live LearnAI course: five learner-persona testers
(IT 8/10, Kid 8/10, Non-IT 7/10, Recruiter 7/10, Fresher) and five
professor-level reviewers. All five professors found no false technical
claim. The fixes were packaging, naming, one misnomer, missing topics and
unreachable projects. Sharath: "fix it all". Items 27 (progress signals) and
28 (animated flowcharts where dense, Sharath's ruling) were added during the
round.

## Ruled

- A. Site-wide (1–5): no project checklists on lesson pages; each level
  project has its own page; no "Video coming"; chapter recaps, level
  wrap-ups, a track completion page; examples read in order.
- B. Correctness (6–9): "Remembering", never "Learning", in the five parts;
  the diagram aligned to the five parts with limits across all of them;
  context rot is the general decline as context grows; unquantified claims
  qualified and the listed corrections applied.
- C. Missing teaching (10–20): hallucination in chapter 1 of every track,
  retrieval by meaning, weights (IT), compaction, stale memory, the grounding
  habit, token taught with the budget, never-send data, rollback, the IT
  additions, the training pipeline drawn once, cost at labeled example prices.
- D. Track fixes (21–26): Fahrenheit throughout Non-IT; Entry exercises
  raised and moved; the door and track pages say what Medium and Complex
  teach; the Etyme lesson disclosed as the maker's own product; a recruiter
  page the Recruiter answer opens; Kids bridge and consolidation; a non-code
  tool-call path in Non-IT.
- 27: lesson titles, "Chapter n of 9 · Lesson n of y", level bridges.
- 28: one Flowchart component (plays once, Replay, still under reduced
  motion, before the text, text complete without it), on the five parts,
  the connection server, the tool/skill/neither choice, handoffs, the
  gateway, lookup, the training pipeline and the Kids consolidation.

## Rules changed to fit

- The course price guard lets through only a line that says "example price".
- A bridge or consolidation lesson builds no new term.
- The formal "token" glossary entry stays in the Medium token lesson; the
  word is first taught in chapter 3 and recalled later.

## Open, named

- Visual 2 is three steps (agent, server, system) on IT, Entry and Non-IT:
  a five-step chart needs a closing chapter-5 lesson there.
- The completion page's badge sentence does not yet check the badge row.

## Deploy (Pax ruling)

Course-only, cut from live production code, not with Item 0, which stays
held on F1.
