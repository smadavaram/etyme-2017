# 173. The validation pipeline — 2026-12-06

Sharath, Dec 6: "What we build has to go through this process." Relayed by Pax.
Full text: Pax's factory playbook, "THE VALIDATION PIPELINE".

```
① walk + string test ─▶ ② unit green ─▶ ③ 4–5 scenarios ─▶ ④ integration (Forge) ─▶ ⑤ live validation (Pax, twice) ─▶ DONE
```

| Gate | Who | Proof |
|---|---|---|
| 1 Walk + string test | Builder | The walk saved as a repeatable script / validation skill with the build (`scripts/verify/`, the verify-surfaces pattern) |
| 2 Unit tests | Builder | Green, with the count |
| 3 Scenarios | Builder | 4–5 named scenarios per build, failure and edge paths included, all passing |
| 4 Integration | Forge | Full suite + release check on the integrated cut |
| 5 Deployment validation | Pax | On live production, by doing, replicated twice |

A build is "done" only after gate 5. No exceptions (founder course and pricing included).

## Report shape (every build)

`string test saved (name) · unit N/N · scenarios N/N (names) · integration result · deployed version awaiting Pax validation`
