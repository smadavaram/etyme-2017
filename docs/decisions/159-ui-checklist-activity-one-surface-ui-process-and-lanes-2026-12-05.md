# 159 — The UI checklist, Activity as one surface, the UI process, test-by-doing, real data first, and three specialization lanes (Sharath, 2026-12-05; relayed by Pax)

## (a) UI checklist, locked line

No paragraph above a table. A table opens with a one-line heading (what it
is and how many) and its action button. Status is shown as icons, badges
and color, never as sentences. If a page needs a paragraph to explain
itself, the page is wrong, not the user.

## (b) Activity is one surface

The Activity page holds the records table at the top: the complete log,
which is the audit trail. Notifications are the rows that need a person,
badged with a bell and held at the top of the table until read, then they
settle into the log. Notifications and the activity log are two views of
the same ledger. Records are never buried under cards or summaries.

## (c) The UI process, standing for all UI work

1. Target first: no UI work starts without a visual target (Sharath's
   screenshot of a page he likes, or a mockup Pax builds).
2. Every brief carries a positive design spec (grid, spacing, type
   hierarchy, the one feeling the page must carry) beside the prohibitions.
3. Every changed page is screenshotted on desktop and phone and placed
   side by side with the target, with the differences listed, fixed and
   re-shot. No "done" report without the pair.
4. Pax grades the pair, and the scores are tracked.
5. A frozen component system: cards, tables, buttons and headers defined
   once, with the look built in.
6. Every visual defect Pax catches becomes a line in the UI checklist.

## (d) Lessons

- A test is doing, not reading: perform the user's actions end to end on
  the live surface (type, click, submit). A walk that finishes a lesson by
  calling the progress route is not a test.
- A result counts only if it replicates: the same steps and the same
  outcome, twice.
- Directions carry screenshots of the current rendered state; acceptance is
  on rendered pages, never on reports.
- When a check fails, the fix goes into the harness, not only the one case.

## (e) Build pattern, standing

Real data first, evidence only, load it into the app, verify on the live
surface. No invented skills, jobs, names or numbers; where the record has
no evidence, the surface says so plainly. A build is done when the live
page shows the real thing working.

## (f) Specialization lanes (Sharath, 2026-12-05, about 15:14 MT)

For tenant Settings and the record 157 board and bench: (1) Data
Engineering (BI, Databricks, Datadog and the like); (2) SAP; (3) AI (Azure
and AWS). Areas go into Settings, then talent-pool postings per lane, then
bench skills added per lane.

## Also ruled

- Record 158 deploys alone, uncapped; the first-100 offer and cap come with
  the record 155 deploy.
- Deploy when green (renewed): complete, release-check green and in scope
  deploys without a further word, then a production retest and one report.
  Items gated by something other than the release check (Pax's visual pass,
  Sharath's pricing call) stay held.
- The first UI assignment is the bench surface: the before-and-after pair
  goes to Sharath before any deploy.

## Correction to (f) (Sharath, 2026-12-05, relayed by Pax 2026-12-06)

Lanes are each firm's own, read from its record, never one list for every
tenant. Tapin's are Data Engineering; BI & Analytics (Tableau-led); AI Data
Readiness; and Trainee-to-bench. SAP belongs to the second live tenant only,
never under Tapin's name. The record 158 email-to-first-lesson retest stays
open until it passes with a real inbox.
