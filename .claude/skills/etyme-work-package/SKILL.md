---
name: etyme-work-package
description: Build one Etyme work package from the sprint WBS end to end — scout, spec as English test names, build, own tests, screen walk, five-gate line. ALWAYS use when starting any numbered work package (e.g. "WP 1.2") or any item from docs/plans/wbs-*.md.
metadata: { author: etyme, layer: "flow", decision: "187, 173" }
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
| 3 Build | The owning agent edits only its area; a schema need goes through `etyme-schema-change` and waits | Code compiles |
| 4 Own tests | Run only the files covering the package, by name | Green |
| 5 Screen walk | Skill `etyme-screen-walk`, run twice by an agent that did not build it | GREEN, or AMBER with every shortcut named |
| 6 Review | Money or security: skill `etyme-fable-review`. Screens: desktop + phone pair | No confirmed blocker |
| 7 Docs | Update docs/guides, docs/runbooks, the decision register and the map source for everything changed (195) | Doc files listed beside code files |
| 8 Report | The five-gate line (173), screenshot pairs (194), commit by explicit path, push to the branch | STATE.md row updated |

## Calls
`etyme-guardrails` first. A choice the record does not settle, or a step that
cannot be done as written: `etyme-escalation`. A schema need: `etyme-schema-change`.
