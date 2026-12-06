# 155 — Pricing: the hiring firm's record is free, suppliers pay; Learn AI free for the first 100 (Sharath, relayed by Pax, 2026-12-04)

## Ruled

Sharath ruled the prices himself, relayed by Pax in the two-page conversion
build (2026-12-04). It replaces the client and Starter rates of records 126,
127 and 144 on every public page, and settles F1 of the Item 0 visual pass.

**Etyme.** The home page Price line reads exactly: "The record is free for
the firm that hires. No card, no contract — we set it up with you. Suppliers
and contractors join at no cost; suppliers pay on the supply side, and agent
actions are metered — rates are published before metered billing begins."
Its link reads "How pricing works".

/pricing drops the Starter and Enterprise rate entries ($19.99 and $20 per
active contractor, the $199 floor, the $1,000 and $12,000 fees, the 60-day
trial) and "Starter, worked out". Editions has three entries: "The firm that
hires: free"; "Suppliers and contractors: free to join"; "Suppliers pay on
the supply side". "Agent actions" and "Consulting" ($200 an hour) stay. No
supplier rate is stated anywhere. "First five firms" stays only in the
locked hero. No SOC 2 copy anywhere (Sharath, 2026-12-03).

**Learn AI.** Under the locked headline, as fact: "Free for the first 100
learners. $7.99 after." A $299 list price was relayed; it is not shown,
because a list price nobody has paid reads as an invented discount (a
deceptive-pricing risk). It may be shown only once the course is really
sold at $299.

## Asked and not answered

The owner was asked on 2026-12-04 to choose between this copy and the
Nov 30 prices; he declined the question. The relayed ruling is applied.

## Deployed — 2026-12-06 (Pax: "Let's ship it all together")

| | |
|---|---|
| Production before | a65543c (cut 49285cfe3) |
| Production after | 54305c8 (cut d6c8a6a3d) |
| Cut | branch 478b881bc, minus reverts of 161, 164, 160 code and the bake-off |
| In | Item 0 chrome · conversion build · 155 prices + 60-day trial · /learnai with reviews · 159 bench pair + 4 dashboard headings |
| Schema | +1 table (CourseReview), 0 lines removed |

| Release check | Result |
|---|---|
| Type check | pass |
| Unit | 21,366 / 21,366 |
| Integration | 5,311 / 5,311 |
| Build | pass |
| Replay gates | no Ruby · brand kit · src/prisma identical |
| Smoke | 200 on every page; /msps /integrators /suppliers /workers /documentation 404 (never routes); inbound email 404 |
| Live retest ×2 | 10 pages × 2 widths: 200, no side scroll, trial line on / and /pricing, "Free for the first 100 learners. $7.99 after." on /learnai, no rate card or platform fee, no reviews section (none published) |

Trial wording, for Pax's check (no ruled words existed): home "suppliers pay on
the supply side after 60 days free"; /pricing "Free for 60 days. What a
supplier pays after that is not on this page yet."

Screens for the visual pass: `docs/screens/ship-2026-12-06/`.
