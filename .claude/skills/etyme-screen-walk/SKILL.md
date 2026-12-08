---
name: etyme-screen-walk
description: Write and run a saved screen-by-screen walk in scripts/verify (decision 187) — type, click, press Save as the seat, prove each Save three ways, run twice, report GREEN/AMBER/RED with counts. ALWAYS use to test any form, flow or transaction, including the 10,000-transaction billing test.
metadata: { author: etyme, layer: "block", decision: "187, 172, 173" }
---

# Screen walk

| Rule | How |
|---|---|
| Every transaction on the screen | Playwright: `fill`, `click`, press Save as the seat would |
| Prove each Save three ways | The sentence on screen, the record after reload, the row (read only) |
| Count | `r.screen()` per page, `r.saved()` per Save |
| No database writes | Only under `// SETUP:` (world before the walk) or `// SHORTCUT:` + `r.shortcut(...)`, which turns the verdict AMBER |
| Twice | Two runs on fresh local demo data; both must pass |
| Not the builder | A different agent runs and reports |
| Proof | A screenshot per step in `docs/screens/<walk>/`, a recording per run |

Report: the closing line `GREEN|AMBER|RED name · N screens · N Saves · N checks · N failed · N shortcuts`
for both runs. `walks-click-not-write.test.ts` must stay green.

## Calls
`etyme-guardrails`. A step the screen cannot do (no field, no button) is a gap,
never a shortcut: `etyme-escalation`.
