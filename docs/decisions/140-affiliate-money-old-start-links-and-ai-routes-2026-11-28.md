# 140. Affiliate money, old /start links, and the AI routes workstream — 2026-11-28

Decided by Pax (architect) under the loop rule, Sat Nov 28.

## 1. The eight affiliate money questions, answered

1. **The 12 months at 40% start at the first paid month.** The affiliate
   gets a full 12 paid months at 40%, then 20% for as long as the tenant
   pays.
2. **Rounding:** commission is rounded down to the cent, on the full
   payment before any tax.
3. **A refund after payout** is carried as a negative balance against
   later payouts. Etyme never collects cash back from an affiliate.
4. **A yearly platform fee** earns commission spread month by month
   across its year, not all at once.
5. **Corrections are forward only.** A correction to a referral changes
   commission from the day it is made; past ledger entries never change.
6. **Payout minimum is $50.** Below that, the balance rolls forward.
7. **The pricing page may state the affiliate terms:** 40% for the first
   billing year, 20% for life. Record 127 is amended to match.
8. **An affiliate sees the names of the firms it referred.**

The payout route is ungated for build on these rulings. Commission still
pays on paid invoices only. Payouts keep their fresh second check and the
owner's approval (record 129); Etyme still never moves money.

## 2. Old email links to /start

Build a signed-in-only redirect from /start to /setup, so sign-up and
claim emails already sent keep working. For a signed-out visitor /start
stays nonexistent: no door, no public redirect. This does not reopen the
door ruling of record 133.

## 3. AI routes: a new workstream, queued after the course modules

Spec: ai-routes-spec-2026-11-28.md, which Pax places in the source pack.
Agent-readable doors; Ask Etyme answering from the record on every door;
a consent-gated MCP connector door; etyme.com first. Lane C is never
exposed, and every agent action is ledgered and metered.

## The three builder choices, answered by Pax (2026-11-29)

Pax: these are mechanics inside his Nov 28 rulings, so they are his to
answer, not escalations. Payouts are not gated on anything further from
the owner.

1. **Refunded receipts and the 12 months:** a refunded receipt keeps its
   count. The count is stamped at payment and never revised (forward-only,
   per the corrections ruling); the refunded commission is recovered
   through the negative balance, not by un-counting the month. As built.
2. **Multi-month receipts:** spread evenly across the months the payment
   covers, the same principle as the platform-fee ruling. As built.
3. **Self-firm check:** once, at payment. Commission exists only at
   payment, and attribution stays immutable as recorded at activation.
   As built.

## Pax's correction: paid months, as built (2026-11-29)

"The 40% window is paid-months counting, as built." The affiliate earns
40% on each of the first 12 months the tenant actually pays, and 20% from
the 13th paid month onward. Paid months are counted, not calendar months;
a month the tenant does not pay consumes nothing. Pax's earlier "calendar
time keeps counting" wording is withdrawn. The deploy hold on this point
is released.

## Payouts held again until the owner rules (Pax, 2026-11-29, later)

Pax: the affiliate rulings that touch money (corrections, ended seats, and
the three payout choices) are escalated to Sharath and not ruled by Pax;
payouts stay gated on them until he rules. This replaces the earlier
"mine to answer… not gated on anything further". The engine's built
choices stand meanwhile, and approving a payout is refused, in a sentence,
until the owner rules.

Also (Pax, same note): "MCP" is taught by name only in the Complex level,
at the step that introduces it, in plain words first, and never before.
