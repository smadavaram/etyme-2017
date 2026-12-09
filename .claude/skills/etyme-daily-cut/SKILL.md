---
name: etyme-daily-cut
description: The daily build — gather packages that passed every gate into a cut branch, run one full release check on a quiet copy, and produce a preview. ALWAYS use at the end of each build day.
metadata: { author: etyme, layer: "flow", decision: "173, 107, 131" }
---

# Daily cut

| Step | Do |
|---|---|
| 1 | List packages whose five-gate line is complete (STATE.md) |
| 2 | Cut branch from the build branch at that commit |
| 3 | One full release check alone: type check, unit, integration, build (`release-link.sh`) |
| 4 | All saved walks (`npm run verify`) against the cut locally |
| 5 | Preview: after every push, read the branch preview's `/api/health` commit and report its URL; a preview behind the pushed commit, or with no database, is reported plainly (194) |
| 6 | Post the cut line: packages, release check counts, walk verdicts |

A red check stops the cut: route each red to its owner; nothing is swapped in.

## Calls
`etyme-guardrails` first.
