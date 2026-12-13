# Duet: next work, 2026-12-13

Read `docs/plans/duet-brief-2026-12-12.md` first (access, git, rules); it still governs. Merge `origin/claude/extract-rails-business-logic-s1pd8` into `duet/first-cut-2026-12-12` before each package. Push only your own branch. The lead reviews, gates and deploys.

**The gate for every screen change (decision 219):** old-versus-new screenshot pairs at 1440 and 390 in `docs/screens/219/<screen>-{old,new}-{1440,390}.png`. OLD from www.etyme.com (public) or a local build of production's commit (signed in). Nothing beyond the item changes; a screen that looks worse than OLD fails.

**Lanes (decision 219):** money packages get the lead's full gate; screen and form packages merge on tests green plus Pax's live check.

## In order

1. **Package 4: worker home address** (money lane). As in the first brief: street, city, state, zip, country with dated history, read by the payroll file; additive schema, local only; a test per field; walk twice; strongest-model review.
2. **Jobs count** (screen lane). `src/app/dashboard/requirements/page.tsx` counts only the rows it fetched (one tab, at most 20), so Open and Archived change with the tab. Make `src/app/api/requirements/route.ts` return the count per stage and show those.
3. **Jammed login button** (screen lane). Reproduce Pax's report at 390 on `/login` and in the header row (Menu, Sign in, Start free); fix.
4. **Dashboard paragraph** (screen lane). Move the paragraph Pax named above dashboard data behind the shared "?" popover.
5. **Candidate public link** (screen lane). Where she made her page public, the link shows and opens `/c/<slug>` from the candidate record and the bench.
6. **Trainings door** (screen lane). The menu says "Training"; decision 181 says "Trainings". Rename the label only (the route stays). If the door is missing in production, it is the tenant's plugin switch, not code: say so.
7. **LearnAI look, the rest** (screen lane). The track page and the lesson page: brand-kit tokens, serif headlines, a balanced layout, one accent on the action, readable lesson width, a clean phone layout. No change to content or learner logic.
8. **The remaining Duet-buildable items on `docs/plans/completion-list-2026-12-13.md`**, in its order, in parallel across seats. Not these: the homepage (waits for convergence), #23 the NDA hop (owner's definition owed), #27 and #28 (Pax's money rules owed).

## Report

After each package, in `docs/plans/duet-progress.md`: files, tests with counts, the old/new pairs, and a "For Pax" list.
