# Two-week sprint: work breakdown (Dec 8 – Dec 21)

2026-12-07 · Built from the checked completion list
(docs/plans/completion-timeline-2026-12-07.md). For Pax to approve.
Goal: Sharath works on the market; the build and its tests finish here.

## 0. What money buys, and what it cannot

| Buys | Cannot buy (gates) |
|---|---|
| Builders on parallel streams, one per code area | The tester's retest in production |
| Fable review of every money and security item | Pax's deploy word (two weekends: Dec 12–13, 19–20) |
| Tests, browser walks, release checks | Sharath's 10 answers and keys |
| | Real firms signing up (market work) |

## 1. Day-1 list for Sharath (30 minutes, then hands off)

| # | Item | Unblocks |
|---|---|---|
| 1 | Paste the model key, Microsoft and LinkedIn secrets, second-check key backup (owner pastes; never in chat) | Ask Etyme at 90%, sign-in doors, sensitive-number seal |
| 2 | Confirm the sending domain with one test invitation | Second firm's 21 invitations, mail |
| 3 | Monthly pay in arrears: the four pay defaults | Tapin payroll (record 95) |
| 4 | Work done before Dec 27: how to count it | First pay period |
| 5 | A long week at a changed base: hold the whole week, or only the premium | Payroll |
| 6 | Vision UI file: does the queue replace the signed-in home | Home |
| 7 | The tester's list of overclaiming screens | Rewording |
| 8 | Cookie line for page analytics | Legal pages |
| 9 | 105 rulings 1–5 (entities, mail, pay hold, metering, order) | Pack batches |
| 10 | May an agent send outreach or a final notice | Agents |

## 2. Work packages

Streams run in parallel, one agent per code area (at most four at once).
Schema changes queue one at a time through the architect. Money and
security packages get a Fable review before they are called built.

| WP | Package | Stream (agent) | Weekends of work | Week | Review |
|---|---|---|---:|---|---|
| 1.1 | Whole cents audit and fix | money | 1 | 1 | Fable |
| 1.2 | Void; credit note releasing its lines | money | 1.5 | 1 | Fable |
| 1.3 | Ledger row for every money event | money | 2 | 1–2 | Fable |
| 1.4 | Over-bill exception, second approver | money | 1 | 2 | Fable |
| 1.5 | Stored pay periods | architect → money | 2 | 1–2 | Fable |
| 1.6 | One money rule on the Ask pay card | money | 1 | 2 | Fable |
| 1.7 | Payment run, maker and checker; approvals screen | money | 3 | 2 | Fable |
| 2.1 | Insurance-expiry block with renewal | regulatory | 1 | 1 | Fable |
| 2.2 | Sensitive-number reveal window and shares | regulatory | 1.5 | 1 | Fable |
| 2.3 | Tenure display | regulatory | 1 | 2 | |
| 3.1 | Offer record finished | demand | 1 | 1 | |
| 3.2 | Availability, tier, consent on the candidate | demand | 1 | 1 | |
| 3.3 | Order/line date warning; bill across parties | demand → money | 2 | 2 | Fable |
| 4.1 | Mail outbox with visible retries | conversation | 1.5 | 1 | |
| 4.2 | One person, several addresses | architect | 2 | 2 | Fable |
| 4.3 | Company fields, entity types, companies import | architect | 2.5 | 2 | |
| 5.1 | Tapin: colors, timesheet on import, walk defects | supply | 2.5 | 1 | |
| 5.2 | Pack batches 2–5 (census import, money loop draft, tracker, queue seeds) | supply / money | 3.5 | 2 | |
| 6.1 | Billing module: Fable review (running), fixes, 10,000-click test, accountant audit | money | 2 | 1 | Fable |
| 6.2 | Release checks, saved walks, the five gates per package | release | continuous | 1–2 | |
| 6.3 | Billing screens that do not exist (Sharath, 2026-12-07): seats and the client fee on the statement with their lines; unpaid-bill reminders and day-61 read-only shown to the Owner; daily and weekly AI caps; Superadmin credit note, match a wire, mark paid; supplier remit-to account; confirm the "Bill this week" route | money | 2 | 1 | Fable |
| 6.4 | Staffing contracts clicked first: job → submission → award → papers → activate, so every timesheet in the 10,000-transaction test runs on a contract created on screen | demand → release | 1 | 1 | |
| 6.5 | Contracts as Sharath reads them (docs/plans/contracts-2017-review-2026-12-07.md): the customer PO shown and added on the sell contract, our PO to a supplier on the vendor buy contract, agreements listed on each contract; `BuyContract.msaId` queued through the architect | demand → architect | 1.5 | 2 | |
| | **Total** | | **about 37.5** | | |

### 2b. The ten product skills, staged (Pax, 2026-12-08)

Validated build order from the Architect pack. Payroll is integrated, never built
(first rail named in the pack). Background checks are a rail inside the placement
flow, not a plugin. Money postures (payroll pricing, pass-through fees, envelope
cost) are Sharath's: nothing that depends on them is built until he rules.
Days are Forge's estimates for the work beyond what the 111-capability study
already counts (see the reconciliation, docs/plans/ten-pieces-reconciliation-2026-12-08.md).

| WP | Skill | Package | Order | Already counted in the 111 | New days | Review | Waits on |
|---|---|---|---:|---|---:|---|---|
| 7.1 | etyme-book-import | Bring-your-book importer, done-for-you slice | 1 | P5 import (2.5) | 2 | Fable | – |
| 7.2 | etyme-link-action | Approvers who never sign in: one-time emailed links | 1 | none | 2 | Fable | – |
| 7.3 | etyme-compliance-radar | Compliance workbench for HR and the compliance officer | 2 | A8 compliance watch (2) | 2 | Fable | – |
| 7.4 | etyme-background-check | Background-check rail in the placement flow, FCRA steps | 2 | none | 3 | Fable | provider key |
| 7.5 | etyme-signing-rail | E-signature through the client's own app | 3 | Agreements PART | 3 | Fable | envelope cost (Sharath) for any charge |
| 7.6 | etyme-trust-pack | Trust pack: DPA, retention, security status | 3 | P6 attestation (2) | 1 | – | – |
| 7.7 | etyme-coi-watch | Supplier insurance certificates watched; lapse blocks | 3 | R1 insurance block (1) | 1.5 | Fable | – |
| 7.8 | etyme-contract-events | Conversion and falloff events | 4 | none | 2.5 | Fable | fee postures (Sharath) |
| 7.9 | etyme-payroll-cycle | Payroll cycle on the integrated rail | 4 | M14 payroll export (0.5) | 3 | Fable | payroll pricing (Sharath) |
| 7.10 | etyme-cross-submit | Cross-tenant submission: Stage 2, design only | 5 | Bill across parties MISS | 0.5 | – | first anchor demand |
| | | **New days** | | | **20.5** | | |

Standing rule from 2026-12-08 (Pax): a cross-tenant submission never moves a worker without her own yes.

**Out of the two weeks:** Pods contracts and milestones (Pods is not built, decision 184), Ask Etyme at 90% (needs the key, then a measured
run), five firms live and the second and third firms onboarded (market work,
people), the digest scanner (waits on 105), and new work (templates, LearnAI,
Layer 9, Trainings, Websites, Pods).

## 3. Calendar

| Day | Build | Gate |
|---|---|---|
| Mon Dec 8 | Sharath's day-1 list; streams start | Pax approves this plan and the sprint exception |
| Tue–Fri Dec 9–12 | Week-1 packages; daily release check; Fable reviews | Tester retests the 16 built items daily |
| Sat–Sun Dec 12–13 | **Deploy 1:** week-1 packages that passed all five gates | Pax's word; tester retests Monday |
| Mon–Fri Dec 14–19 | Week-2 packages; fixes from the retest | Tester retests daily |
| Sat–Sun Dec 19–20 | **Deploy 2:** week-2 packages that passed | Pax's word |
| Mon Dec 21 | Final retest; report | Then the payroll freeze to Dec 27 |

## 4. What it takes

| Item | Estimate |
|---|---|
| Tokens | 60–115 M (Opus builders, Fable reviews) |
| Cost at API prices | about $120–$220; on a plan, usage limits instead |
| Sprint exception from Pax | several packages per deploy weekend |
| Tester | a retest every weekday |
| Sharath | day-1 list, then a 15-minute yes/no each evening on cards |

## 5. Risks

1. A failed retest takes the next slot; the plan has no slack for many.
2. Two schema changes cannot run at once: WP 1.5, 4.2 and 4.3 queue.
3. Usage limits paused agents once already; a pause costs a day.
4. Estimates come from reviewers, not measurement; actuals are logged per package.
