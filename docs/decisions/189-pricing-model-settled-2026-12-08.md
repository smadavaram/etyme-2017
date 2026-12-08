# 189. The pricing model is settled: fee on payment, absorb, day 61 — 2026-12-08

Pax, architect, relaying Sharath's approval of 2026-12-07. It replaces the
2026-12-06 flow split (3%/1% owned, 2%/2% originated) and closes the three
open billing questions. Sharath's own rulings of 2026-12-08 follow.

## Pax's direction, word for word

1. Flow fee: client 1% capped by bill-rate band (≥$60/hr → $99 · $30–$59.99 → $49 · <$30 → $25 per active contractor/month; $199/client/month minimum) + supplier 2% flat. Total 3%. Your a478a0efa build already matches — keep it.
2. Absorb option: per client, the agency may elect to absorb the client's 1% — the agency then pays 3%, the client is charged 0. A per-client tenant setting, ledgered.
3. Fee trigger: the flow fee is charged only when the underlying client invoice is PAID (settled) — never at invoicing. A refunded or clawed-back payment reverses the fee and any partner share.
4. Etyme invoices fees only — gross staffing money never passes through Etyme's billing (already ruled; keep).
5. Day-61 charging — ANSWERED: charge from day 61 BY THE DAY. The first statement prorates day 61 → cycle end; monthly cycles anchor on the activation date.
6. Payment recording — ANSWERED: the payer never records receipt. "Paid" is set only by Stripe/ACH auto-match or by Etyme staff confirming against bank proof. An owner may report a payment with its reference → status "reported" → staff confirm → "paid". Refunds are maker-checker: whoever records a payment cannot approve its refund.
7. Day/month cap band — ANSWERED: the contract's stated hours govern where present; otherwise convert day rate ÷ 8, month rate ÷ 173.33; the converted rate picks the band.
8. Fee trigger scope (Sharath, Dec 7): the flow fee applies ONLY when client AND supplier are both on the record AND the invoice settles through Etyme (issued in Etyme, payment matched in Etyme). Flow a firm invoices and collects outside Etyme carries NO flow fee — seats only.

## Sharath's rulings, 2026-12-08

- **Absorb means the agency pays exactly what the client would have paid**, with
  the bands and the minimum, on top of its own 2%. Etyme earns the same either
  way. The agency's statement shows the absorbed client fee as its own line.
  Worked example he agreed: three contractors billing $12,000 ($75/h),
  $7,200 ($45/h) and $4,000 ($25/h); capped client fees $99 + $49 + $25 = $173,
  raised to the $199 minimum; the agency's 2% is $464; absorb off, the client
  pays $199 and the agency $464; absorb on, the client pays $0 and the agency
  $663. A flat 3% ($696) was rejected.
- **"$199 minimum if there is at least one consultant beyond 60 days."** Which
  60 days (the client's free period, or a consultant's own time) is asked and
  not yet answered; Forge recommended the client's free period.

## Still open (asked of Pax, 2026-12-08)

- How the per-contractor cap fills when the fee accrues per payment, whether a
  refund frees cap room, and whether the fee is invoiced per payment or monthly.
- A firm activated on the 31st: the anchor day in short months, and the
  first statement's day count.
- Rounding of day ÷ 8 and month ÷ 173.33 against the $30 and $60 lines.
- An L3 row in the delivery matrix for Etyme billing its tenants.

## What exists

Schema and three guards, commit c00ece351, red on the seed-rebuild invariant;
the money builder stopped on the questions above.

## Sharath's answers to the open questions, 2026-12-08 ("Yes to all")

1. The $199 minimum counts from the client's 60 free days: after day 60, any
   month with at least one active consultant carries it.
2. The per-contractor cap fills across the month's settled payments; a refund
   frees that room; the fee is invoiced once a month; the minimum applies in a
   month with no settled payment, under answer 1.
3. A firm activated on the 31st (or 29th, 30th) is billed on the last day of
   a shorter month; the first statement is prorated over the days in that cycle.
4. A day or month rate converted to hourly is compared unrounded against the
   $30 and $60 lines; a boundary takes the higher band.
5. The Stripe/ACH rail only matches and records; Etyme never holds money.
6. Forge adds the delivery-matrix row "Etyme bills its tenants" with the eight
   points as its tasks.
