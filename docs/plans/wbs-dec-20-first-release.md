# Dec 20 first release: task-level WBS

Frozen by decision 191. Scope only; nothing else is built until Dec 20 ships.
Build Dec 9–13. Validation and operator training Dec 14–19. Release Dec 20 on Sharath's word.

Model by kind of judgment: **Fable** for money and papers reviews; **Opus-high** for money,
payroll and safety logic; **Opus-low** for standard builds; **Sonnet** for walks and mechanical runs.
Credits are estimates: tokens in millions and dollars at a blended rate per tier.

| ID | Track | Task | Owner | Day | Model | Tokens (M) | Credits |
|---|---|---|---|---|---|---:|---:|
| M1 | Money integrity | Whole cents: every money field and sum in integer cents, audit and fix | Forge build | Dec 9 | Opus-high | 5 | $10 |
| M2 | Money integrity | Void a bill; credit note releasing its lines | Forge build | Dec 9-10 | Opus-high | 6 | $12 |
| M3 | Money integrity | A ledger row for every money event (bill, receipt, payment, payroll, credit) | Forge build | Dec 10 | Opus-high | 5 | $10 |
| M4 | Money integrity | Over-bill second approver | Forge build | Dec 10 | Opus-low | 3 | $4 |
| M5 | Money integrity | Stored pay periods (first Sunday Dec 27; holiday never moves written days) | Forge build | Dec 10-11 | Opus-high | 4 | $8 |
| M6 | Money integrity | Payment run maker-checker; fresh second check per release of money | Forge build | Dec 11 | Opus-high | 4 | $8 |
| M7 | Money integrity | Strongest-model review of M1-M6, two skeptics per finding, fixes | Forge build | Dec 12 | Fable | 12 | $48 |
| B1 | Etyme billing | Monthly fee writer: cycle job writes seat, client fee, flow fee, absorbed slice, extra late line | Forge build | Dec 9-10 | Opus-high | 6 | $12 |
| B2 | Etyme billing | Shared $199 minimum split by settled share; service-month attribution (191 cases) | Forge build | Dec 10 | Opus-high | 3 | $6 |
| B3 | Etyme billing | Statement line and statement screen (Plan & billing) | Forge build | Dec 11 | Opus-low | 3 | $4 |
| B4 | Etyme billing | Absorb setting screen per client, Owner only, ledgered | Forge build | Dec 11 | Opus-low | 2 | $3 |
| B5 | Etyme billing | Staff screens: confirm a reported payment, approve a refund (maker-checker) | Forge build | Dec 11-12 | Opus-low | 3 | $4 |
| B6 | Etyme billing | Payment-rail match writes Payment PAID only on a match; webhook processedAt | Forge build | Dec 12 | Opus-high | 2 | $4 |
| B7 | Etyme billing | Strongest-model review of B1-B6 and fixes | Forge build | Dec 12-13 | Fable | 10 | $40 |
| P1 | Papers | Insurance-expiry block with renewal | Forge build | Dec 9 | Opus-low | 2 | $3 |
| P2 | Papers | Offer to award to activate on the screen, the papers set confirmed | Forge build | Dec 10-11 | Opus-low | 4 | $5 |
| P3 | Papers | Nobody starts without the I-9 or right to work: start refused in a sentence | Forge build | Dec 11 | Opus-high | 2 | $4 |
| P4 | Papers | Strongest-model review of P1-P3 | Forge build | Dec 12 | Fable | 4 | $16 |
| T1 | Tapin payroll | Tapin pay defaults set: period, overtime rule, first Sunday Dec 27 | Sharath ruling | Dec 9 | — | 0 | $0 |
| T2 | Tapin payroll | Payroll file for the outside provider from stored periods | Forge build | Dec 11 | Opus-high | 3 | $6 |
| T3 | Tapin payroll | Pay stubs and final-pay deadline check | Forge build | Dec 12 | Opus-high | 3 | $6 |
| T4 | Tapin payroll | Dry run of the Dec 27 cycle on staging with Tapin-shaped data | Forge build | Dec 13 | Sonnet | 2 | $1 |
| S1 | Safety | Error alerts on production errors to staff | Forge build | Dec 9 | Opus-low | 2 | $3 |
| S2 | Safety | Tenant isolation test: one tenant never reads another, every read route | Forge build | Dec 10-11 | Opus-high | 5 | $10 |
| S3 | Safety | Staging environment with its own database | Forge build | Dec 9 | Opus-low | 2 | $3 |
| S4 | Safety | Rollback steps for a schema change, rehearsed once on staging | Forge build | Dec 12 | Opus-low | 2 | $3 |
| V1 | Proof | Saved walks for every money form (timesheet, bill, receipt, payment run, payroll, statement) | Forge build | Dec 12-13 | Sonnet | 8 | $5 |
| V2 | Proof | Saved walks for every papers form (I-9, insurance, offer, award, activate) | Forge build | Dec 12-13 | Sonnet | 5 | $3 |
| V3 | Proof | Integration scenarios run on the test database (never run here before) | Forge build | Dec 13 | Sonnet | 3 | $2 |
| V4 | Proof | Overnight walk runs, twice, by an agent that did not build | Pax validation | Dec 14-18 | Sonnet | 12 | $7 |
| V5 | Proof | Production retest of the hire-to-pay month on Tapin, then the second tenant | Pax validation | Dec 15-19 | Sonnet | 4 | $2 |
| R1 | Release | Daily cut and full release check on a quiet copy | Forge build | Dec 9-19 | Opus-low | 8 | $10 |
| R2 | Release | Operator walkthroughs and runbooks for Tapin and the second tenant | Forge build | Dec 14-19 | Opus-low | 4 | $5 |
| R3 | Release | Release on Sharath's word; smoke; read-only verify | Sharath ruling | Dec 20 | Opus-low | 1 | $1 |
| C1 | PO/SO | SO on the sell contract and PO on the buy contract, each with + Add; agreed rates and the bill plan on the order; invoices draw rates and schedule from the sell side, vendor payments from the buy side (191) | Forge build | Dec 13-14 | Opus-high | 6 | $12 |
| C2 | PO/SO | Strongest-model review of C1 | Forge build | Dec 14 | Fable | 3 | $12 |
| D1 | Data first | Shared icon action, build check on paragraphs and text action columns, sweep of the screens (191, track 8) | Forge build | Dec 13-15 | Sonnet | 25 | $15 |
| X1 | Release | Orchestration: routing, commits, reports | Forge build | Dec 9-20 | Opus-high | 15 | $30 |
| | **Total** | | | | | **159** | **$297** |

By model: Opus-high $126, Opus-low $47, Fable $104, Sonnet $20.

**One buy number: $297 computed, $500 approved** (headroom for rework and retries).

## Kill list (parked until Dec 20 ships)

Enterprise sign-in for client firms; penetration test; connectors and the accounting feed (Layer 9);
Websites; Trainings; Pods; proposals; advanced outreach; the makeover; the ten product skills
WP 7.1–7.10; the 40 found-missing items except S1–S4 above; marketplace partner tiers; LearnAI
stitching; the merge of the try-it branch; every two-week WBS package not listed here.

## Create list (needed by this release, not existing today)

Monthly fee writer (B1); statement screen (B3); absorb screen (B4); staff confirm and refund
screens (B5); stored pay periods (M5); pay stubs and final-pay check (T3); error alerts (S1);
tenant isolation test (S2); staging environment and its database (S3); rollback rehearsal (S4);
saved walks for every money and papers form (V1, V2); operator runbooks (R2).

## Dependencies Sharath owns

Dec 9: Tapin pay defaults (T1); a test database password through the secure form; the payment
and model keys in Settings. Daily: 30 minutes of rulings. Dec 20: the release word.
