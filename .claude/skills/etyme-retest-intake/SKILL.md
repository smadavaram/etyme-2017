---
name: etyme-retest-intake
description: Turn the tester's numbered production retest list into work — each failed item becomes a failing screen walk, the check that would have caught it, and the next day's first package. ALWAYS use when a retest report arrives.
metadata: { author: etyme, layer: "flow", decision: "172, 188, 8" }
---

# Retest intake

For each numbered item:
1. Passed → mark the package DONE_RETESTED in STATE.md with the date.
2. Failed → reproduce it as a screen walk that fails first (`etyme-screen-walk`),
   name the behavior check that would have caught it (172), add it to the gate,
   and queue the fix as tomorrow's first package.
3. New finding → it goes into the next daily cut (188).

Report: passed / failed / new, with the walk and check names.

## Calls
`etyme-guardrails` first.
