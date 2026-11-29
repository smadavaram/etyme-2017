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

## Three builder choices, escalated to the owner (Pax, 2026-11-29)

Pax did not rule these; they touch money and go to Sharath. The builder's
choices stand as built, and payouts stay gated until he rules:
1. A refunded receipt still counts toward the 12 paid months.
2. A receipt covering several months spreads its whole amount evenly.
3. The rule that an affiliate never earns on its own firm is checked once,
   when the receipt is paid.
