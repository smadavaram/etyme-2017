---
name: etyme-work-package
description: Build one Etyme work package from the sprint WBS end to end — scout, spec as English test names, build, own tests, screen walk, five-gate line. ALWAYS use when starting any numbered work package (e.g. "WP 1.2") or any item from docs/plans/wbs-*.md.
metadata: { author: etyme, decision: "187, 173" }
---

# Build a work package

One package, one owner agent, one code area. Escalate, never improvise.

```
1 scout → 2 test names → 3 build → 4 own tests → 5 screen walk ×2 → 6 review → 7 report
```

| Step | Do | Done when |
|---|---|---|
| 1 Scout | `etyme-scout` reads the decision records the package cites and the code it touches | A list of files, rules and owners |
| 2 Test names | Write English-sentence tests that fail first | Red tests that name the behavior |
| 3 Build | The owning agent edits only its area; a schema need goes to `etyme-architect` and waits | Code compiles |
| 4 Own tests | Run only the files covering the package, by name | Green |
| 5 Screen walk | Skill `etyme-screen-walk`, run twice by an agent that did not build it | GREEN, or AMBER with every shortcut named |
| 6 Review | Money or security: skill `etyme-fable-review`. Screens: desktop + phone pair | No confirmed blocker |
| 7 Report | The five-gate line (173), commit by explicit path, push to the branch | STATE.md row updated |

## Escalate (stop, do not work around)
- Money arithmetic, signing, a person's consent, an outside send → Sharath via Pax.
- Two rulings conflict → Pax, with both cited.
- The skill itself failed (a step cannot be done as written) → write the failure to
  `docs/plans/skill-escalations.md` (date, skill, step, what happened) and stop.
  The skill is fixed, then rerun. Never patch the step silently.
