# 175. Pricing, the adopted spec, and Sharath's three rulings — 2026-12-07

Pax, 2026-12-07: "the adopted adjusted spec SUPERSEDES decision 169's terms
wherever they differ. Item A was built to the original terms, so do NOT
rebuild from scratch: first report a GAP LIST … then close the gaps as a
delta pass." The gap list is `docs/pricing/gap-list-2026-12-07.md` (f733b67b3).
This record closes the unblocked part of it.

Sharath, 2026-12-07, "lets do it" to three proposals (relayed by the
coordinator). **They change Pax's §10.7 package sizes: flagged to Pax here.**

## The model, drawn

```
                    ┌─────────────── one tenant's month ───────────────┐
 team seats  ──▶ $19 a seat (admins, users), after 60 free days
 flow fee    ──▶ settled payment × split   OWNED 3% buyer / 1% seller
                                           ORIGINATED 2% / 2%
 client fee  ──▶ Σ per active contractor: 1% of billed, $25 floor, $99 cap
                 at least $199; ALL-IN: the client's seats + buyer flow
                 share + AI allowance are inside it
 AI          ──▶ packages of credits; a COMPLETED action draws
                 Quick 1 · Work 4 · Deep 16; own key draws 0
 caps        ──▶ person 50/day, 200/week · firm 500/day · chain 64 · trial 25/100
 partners    ──▶ referral 30% of profit → 15% (decision 176) · client partner 25% (30% supported) → 10%
```

## The figures

| Line | Rule | Example (labeled) |
|---|---|---|
| Seats | $19 a seat a month after 60 free days; workers and viewers never; a client's seats sit inside its fee | 5 seats = $95.00 |
| Flow, owned | 3% buyer / 1% seller, each side rounded half up to the cent | $10,000.00 → $300.00 / $100.00 |
| Flow, originated | 2% / 2% | $10,000.00 → $200.00 / $200.00 |
| Client fee | 1% of each active contractor's billed month, floor $25, cap $99, firm minimum $199; a $0 month is not active | $22/h × 160 h → $35.20; $15/h → $25.00; $75/h → $99.00 |
| AI credit | about $0.03 (Sharath) | — |
| Packages | Starter 650 / $20 · Growth 3,300 / $99 · Agency 13,300 / $399, non-expiring | — |
| Trial | 650 credits once (the old 100 scaled; **proposed, flagged**) | — |
| AI allowance | client: 5 credits per active contractor a month, at least 50; supplier: 20 a seat a month (**proposed, flagged**) | 12 contractors → 60 |
| Action classes | Quick 1 · Work 4 · Deep 16 (unchanged) | — |
| Margin guardrail | flag a class whose measured cost passes 40% of list; review only, never changes a rate | — |
| Caps | person 50/day, 200/week (Owner-set per person or role, ledgered); firm 500/day; trial 25/100; chain breaker 64; one-tap day lift, ledgered; reset at the firm's midnight and Monday | — |
| Referral | **Superseded by decision 176:** 30% of the firm's PROFIT (what it paid Etyme minus Etyme's direct costs: AI provider, payment fees, 5% hosting) for 24 paid months, then 15% (rate kept from the day of referral); a loss pays $0 and never claws back; implementation never counts. A monthly statement per referred firm (`/api/affiliate/referral-statement`). Past entries untouched | profit $2,207.45 → $662.24 (months 1–24), $331.12 (from 25) |
| Client partner | 25% of the net flow fee months 1–24 (30% when it onboards and supports), then 10% while agency of record; never on gross, processing, taxes or refunds | $400.00 net fee → $100.00 (month 24), $40.00 (month 25) |

## Flags for Pax

| # | Flag |
|---|---|
| 1 | Sharath's credit price changes §10.7's package sizes (100 / 600 / 3,000 → 650 / 3,300 / 13,300) |
| 2 | Trial credits 650 is a proposal (scaled from 100) |
| 3 | Supplier allowance 20 credits a seat a month is a proposal |
| 4 | The caps (50 / 200 / 500 / 64 / 25 / 100) were set in the old credit; at about $0.03 a credit, 50 a day is about $1.50. Kept as written; whether to scale them is Pax's |
| 5 | "A viewer is free": no read-only role exists by that name; a seat whose role does only its own week is already not a seat (`holdsADesk`) |
| 6 | The small top-up path ($20 minimum) is built and switched off: packages are the sold unit until ruled |
| 7 | The public words (home Price section, /pricing) still print decision 169's figures through `PUBLIC_WORDS_PENDING`; the adopted words are a prototype for Sharath's yes (`docs/screens/pricing-adopted/`) |

## Built (branch only, not deployed)

| Piece | Where |
|---|---|
| Schema, additive (74 lines): `SellContract.flowOrigin` + who/when, `FlowOriginChange`, `AgentRun.actionClass/actorPersonId/creditsDrawn`, `CreditLedgerEntry.credits/packageKey/actionClass/actorPersonId`, `CreditEntryKind.TRIAL`, `AiCapSetting`, `AiCapLift`, `AffiliateAttribution.track/onboardsAndSupports/agencyOfRecordUntil` | 7dfd9972c |
| Money rules (pure) | `src/lib/money/pricing-flow.ts` (seats, flow split, client fee, packages, credits, margin), `ai-caps.ts`, `partner-tracks.ts`, `affiliate-commission.ts` (30 / 10) |
| Ledger | `billing-db.ts`: `buyPackage`, `grantTrialCredits`, `drawCredits` (completed only; class, actor, run row), `chargeFlow` (origin split; buyer share inside the client fee), `setFlowOrigin` (ledgered), `marginReview`, `readBilling` |
| Caps on the record | `ai-caps-db.ts`: `capGate`, `setCap`, `liftToday`, `capView`; the model gateway checks a named action before any model is asked (`status: CAPPED`) |
| Routes | `/api/settings/billing/credits` (a package), `/api/settings/billing/caps` (set, lift) — the Owner only, refusals logged first |
| Screens | usage page: credits, packages, the day/week bars with 80% alerts and Lift for today, flow fees by split, draws by class and model; the affiliate page reads the terms |
| AI editor | a site change is a Work action (4 credits), cap-checked, drawn only when the proposal is usable |
| Workbook | profit lines read $19 and the seller split by origin |

## Still blocked (waiting on answers)

Tax engine · ACH / wire rails and consolidated Net invoicing (the client fee
and flow are computed and recorded, never invoiced monthly yet) · marketplace
tiers and redemption · Etyme's merchant-of-record revenue ledger and close ·
revenue recognition · Stripe Connect payouts · the /pricing and home rewrite
(waits on Sharath's yes on the words) · a monthly run that charges seats and
the client fee (functions exist, nothing schedules them) · every other AI
skill naming its action class (only the site editor does today).

## Pax's rulings, 2026-12-07 (escalations only)

| # | Ruling | Built |
|---|---|---|
| 1 | Etyme bills only its own charges: seats, its flow fee, AI packages, services and royalties. Gross flow never passes through Etyme's billing. | Already so; nothing changed. |
| 2 | Packages govern. No top-up unit; Starter $20 is the least; a top-up is another package. | The small top-up path and its switch are removed. |
| 3 | Tax by the payment provider's tax service, off per state by default; an owner toggle and a per-state switch; no state hard-coded. | The rule (`taxCollects`). Where the switches are stored waits on a schema line. |
| 4 | ACH through the payment provider; wires to Etyme's bank, matched by invoice number by hand. | MATCH_WIRE on the Superadmin books route. |
| 5 | Revenue recognition as plain records: JSON, CSV, an API read. | `recognitionEvents`, `?export=recognition[&format=csv]`. |
| 6 | Partner payouts by the payment provider's connected accounts and its own onboarding. | Not built: needs the owner's key. The payout file stays. |
| 7 | Owned or originated is decided by the record; unclear is owned; a dispute reads first touch. | `originOf`. |
| 8 | The $99 cap and $199 minimum apply to the buyer-side flow fee, per client per month across all its contractors. | **Not changed: flagged.** A $99 cap below a $199 minimum on the same amount cannot both hold. The fee stays as built (1% per contractor, $25 floor, $99 cap per contractor, $199 minimum per client) until Pax says which applies to which. |
| 9 | A Viewer reads and is never a seat, on both sides. | A Viewer seat is never billed. Adding the role to the role table waits on the architect. |
| 10 | The $499 marketplace-partner tier: unlimited team, white-label client portal, resale as agency of record, flow-share eligibility. | The rules (`MARKETPLACE_TIER`, `tierAllows`). Redemption waits on the owner's key. |

**Simpler bills (Sharath, 2026-12-07):** one statement a month per tenant (`monthlyStatement`: seats in one line, a flow line per client, "AI usage: N actions", package purchases as paid lines, partner earnings, then the balance); one flow invoice a month per client, Net 30, one reminder at the due date, new flow paused 15 days past due (`FLOW_TERMS`, `flowPaused`). Dollars and counts, never credits.

Open: whether day 61 read-only still applies to seats (Pax's rules do not say; flagged). Receipts as PDFs are not built.

## Amendment — the client fee and day 61 (Sharath, 2026-12-07)

Sharath: "Client fee (b), and day-61 read-only is fine."

| Question | Ruled |
|---|---|
| Client fee | **Option (b):** per active contractor, the client's buyer share of the flow fee on that month's billing (3% owned, 2% originated), capped at $99 a contractor; at least $199 a month for the firm; **no per-contractor floor.** Option (a) (1%, $25 floor) is retired |
| Day 61 | An unpaid firm goes read-only from day 61: nothing deleted, agents stop (decision 126, as built in `lifecycleOf`) |

Built on the branch: `contractorFeeCents` and `clientMonthFee` in
`src/lib/money/pricing-flow.ts` now compute (b); the tests carry the worked
examples ($22/h → $99.00 cap; $15/h → $72.00; $10/h → $48.00 owned, $32.00
originated; three $75/h → $297.00; small client → $199.00 minimum).

**One point kept as it was, for Sharath to confirm:** what the fee covers. Under
175 the fee is all-in (seats and AI allowance inside it). Pax's (b) caps the
flow share; whether client seats are now billed on top is not said, so the
build keeps them inside the fee until Sharath says otherwise.

## Amendment — client seats and AI sit outside the fee (Sharath via Pax, 2026-12-07)

Closes the point left open above.

| Rule | Ruled |
|---|---|
| The $99 cap and $199 minimum | Apply to the buyer flow fee only |
| Client seats | $19 a seat a month for the client's own staff who work in the system; viewers stay free |
| Client AI | The client's personal-agent AI draws on the client's own prepaid packages, metered per action, shown on its Usage page |

Built on the branch: the client fee carries no AI allowance and covers the
buyer flow fee only; a client's month invoice now carries its seats line
beside the client fee (example: one working seat $19.00 + fee $199.00 =
$218.00). The fee formula itself (48c592290) is unchanged.

## Amendment — the flow-fee cap is banded by bill rate (Sharath, 2026-12-07, 10:10 MT, via Pax)

Replaces the flat $99 cap. Per active contractor, by the hourly bill rate on
its contract as recorded; a rate exactly on a boundary takes the higher band.

| Bill rate | Cap a month |
|---|---:|
| $60.00 an hour or more | $99 |
| $30.00 to $59.99 | $49 |
| under $30.00 | $25 |

Unchanged: the $199 monthly minimum; the cap covers the buyer flow fee only
(client seats $19 and client AI packages stay separate).

Built on the branch: `clientFeeCapCents` and the banded `contractorFeeCents`
in `src/lib/money/pricing-flow.ts`; a month with a contractor whose bill rate
is not recorded is refused, never guessed. Tests at $60.00, $59.99, $30.00,
$29.99. No deploy: the pricing deploy keeps its existing gates.

**Flagged for Pax, not changed:** the relay says "the buyer-side 2% is what gets
capped". The build keeps 175's split (3% buyer on owned flow, 2% on originated).
If the buyer share is now 2% on all flow, that is a separate money ruling.
**Also flagged:** a contract billed by the day or month has no hourly rate; the
build refuses it until Sharath says how its band is chosen.

## Amendment — client 1% capped, supplier a flat 2% (Sharath, 2026-12-08)

Sharath: "On the client side ... 1% of the bill ... On the supply side, we
thought we'll stick to 2% of the transaction at the start." Asked whether 1% is
viable, he took Forge's recommendation, then: "Okay, let's go ahead and complete it."
Replaces option (b) and the 3% / 1% and 2% / 2% splits.

| Side | Rule |
|---|---|
| Client | 1% of each active contractor's monthly bill, capped by its bill rate ($99 at $60/h or more, $49 under $60, $25 under $30; a boundary takes the higher band); no floor; at least $199 a month per client |
| Supplier | A flat 2% of every transaction, whoever brought the work |
| Unchanged | Client seats $19 (viewers free); client AI from its own packages; the $199 minimum |

Viability worked at 160 hours a month (examples, not a forecast): $25/h → $105
to Etyme per contractor; $45/h → $193; $75/h → $339. About 265 active
contractors reach the recorded $50,000-a-month goal (decision 144), about 315
after partner shares. **Review trigger:** when five real firms are live, compare
real cost per firm to these figures; if the supplier side brings in under about
$150 a contractor, raise the client minimum first, not the percentages.

Built on the branch: `PRICING.flowBp` is 1% client / 2% supplier for owned and
originated flow; the client fee is 1% capped by band. The founder-course lesson
"The honest cost lines" now teaches the new split. Unit tests pass; the
database scenario test could not run locally (no database password).
