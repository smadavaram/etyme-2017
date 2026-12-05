# 158 — A professional learning site, aligned with the main site (Sharath, Dec 5; relayed by Pax)

The full pack (professional-learning-site-direction-2026-12-05.md) and the
UI audit (4/10) and UX audit (6/10) of 2026-12-05 sit in Pax's workspace;
this record holds the items as relayed. Build in this order:

1. One shared chrome: learning surfaces carry the main site's logo, header
   and footer as ONE shared component.
2. **Tripwire funnel (the most important piece; if the queue bends, it bends
   for this):** email capture to start a track, with first-100-free as the
   tripwire; the lead lands on the record; the same session continues into
   the track; a returning email is recognized; nothing is sent without an
   approved pack.
3. Door alignment fixes.
4. Click-through and button defects: real feedback with icons and clear
   selected states; every button click-tested per page type.
5. Sidebar: collapsible chapters, clean title truncation, "Chapter recap"
   once per chapter.
6. Example boxes: no horizontal scroll and no mid-word clipping at any width.
7. Try-it boxes: consistent sizing, no empty mint void.
8. Track pages: the same furniture on all four; a progress bar on Non-IT and
   Kids too.
9. Visual carriers: animated flowcharts per the Round 1 item-28 list,
   full-contrast diagrams with arrows, Replay as a real button.
10. The Kids track visually distinct.
11. Project pages as real pages.
12. The lesson column uses the page width.
13. A chapter completion moment and a recap tick.
14. Progress counts lessons actually completed, not only correct exercise
    answers.
15. Try-it checks accept semantically correct answers, not literal keywords;
    the interactive harness adds paraphrase inputs (canonical-only clearance
    is not enough).
16. Wrong-answer feedback explains the learner's own error with a try-again
    cue; the lesson-6 chapter 1 wording fixed in IT, Entry and Non-IT.
17. The track-complete page delivers the door's certificate promise.
18. Projects get a submission and feedback loop, or an honest statement of
    what happens.
19. Sidebar chapters numbered; the Kids chapter 4 numbering offset fixed;
    the "Your learning" hub placeholders removed.

**Acceptance:** Pax's Reliability Test on live production (door → capture →
track → lessons in all four tracks, desktop and phone; the test lead found
on the record; header, footer and logo matching the main site), then the
UI/UX pair re-run. Branch work only; deploys only in the Saturday–Sunday
window, after a green full release check and Pax's word.

## Also ruled the same day (Pax, answers to Forge's message 8)

- Queue bench name/photo consent: "show my name on the firm's page", built
  on the worker's own page, consent captured first (record 151); no name or
  photo shows without it.
- Fix both feed gaps in record 157: "job posted" dates from the owner's yes,
  and a real "unpublished" event type replaces the settings-change row.
- The record 157 deploy is not authorised: branch only, waiting on Pax's
  Reliability Test and Sharath's word, and it needs its own cut from live.

## Rulings on the open choices (Pax, 2026-12-05)

- A job taken off the page keeps its dated feed line without the job name;
  the line is never removed, and the ledger history stays.
- No email wall in front of every lesson; capture stays at track start.
- Past 100, no recognition that would reveal which addresses already
  started; the plain places-taken message stays.
- The place-100 race is closed: an atomic claim so two starts at the same
  moment cannot both take the last free place, covered by a test.
- The 158 deploy is cut from what is live (production 2ce8070). The decision
  155 pricing change and course reviews do not ride; a conversion /learnai
  piece rides only where 158 directly depends on it, each listed for Pax's
  ruling before any deploy.
