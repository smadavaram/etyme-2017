---
name: etyme-daily-release
description: Release a green cut to production — only on Pax's word for that cut — by replay through the gates, then health, smoke and read-only verify against production. ALWAYS use for any production deploy.
metadata: { author: etyme, decision: "131, 107, 172" }
---

# Release

**Gate first:** production deploys need Pax's word for this cut. Decision 107
allows weekend deploys only; a daily release needs Pax's standing exception,
recorded. Without it, the cut waits for the weekend.

1. Replay the cut to the deploy branch (`replay.sh`): no Ruby, brand kit present,
   no source difference, no schema line removed.
2. Push; wait for the health page to show the cut's commit.
3. Smoke: every public page, `/site/tapin`, the inbound email door answering 404.
4. `npm run verify -- https://www.etyme.com --commit=<sha>` read only.
5. Report the release line to Pax; the tester retests the next morning.

Never: load or simulation on production, a secret in chat, writing seats or records.
