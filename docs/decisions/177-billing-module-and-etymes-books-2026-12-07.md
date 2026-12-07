# 177. The billing module and Etyme's own books — 2026-12-07

Sharath, via the coordinator: "focus on billing module and superadmin updates."

## What was decided

**§10, the billing module.**

| Rule | Built as |
|---|---|
| An issued invoice never changes; a credit note is the only correction | `EtymeInvoice`, `EtymeCreditNote`; `issueCreditNote` refuses more than the invoice less earlier notes, and a blank reason |
| Lifecycle: trial, active, past due, read-only on day 61, active again on payment | `lifecycleOf`; payment carries `paidThrough` to the period's end, which lifts read-only (`lib/tenant-state`) |
| Proration to the day | `proratedSeats`: seat-days × $19 ÷ days in the month, rounded half up |
| Reminders at due, +7, +14, each with the pay link; nothing charged automatically | `dunningDue`, `runDunning`, `DunningReminder` unique per step |
| One consolidated monthly invoice | `monthInvoiceLines`: seats (or the client fee in their place), flow, packages, services, royalties, tax |
| Refund rule | `REFUND_RULE`, marked "(Owner to confirm.)" |
| USD only; tax a $0.00 line reading "Tax not yet calculated" | `CURRENCY`, `TAX_NOT_CALCULATED`; no rate is invented |

**§11, Superadmin only** (`/api/superadmin/platform-books`, the Etyme's books panel):

- The revenue ledger (`PlatformLedgerEntry`): every invoice line posts once by source key. Unused credits and tax collected are liabilities, never revenue.
- The month close (`MonthClose`): a lock and a report computed from the ledger alone. A late entry is refused: "2026-11 is closed. Post it to the current month with a note."
- The partner payout run stays the affiliate payout run (Owner approves once with a fresh second check; a file; paid with the bank's reference).
- Off-catalog services: $200 an hour to a client, $150 an hour to a partner; royalty lines.
- AI cost reconciliation: provider invoices entered by staff against the gateway's metered cost; over 2% is flagged.
- The AI margin report: cost share of list price per kind of action; over 40% is flagged.

**Placement.** Settings › Company gains two tabs. Plan & billing (`/dashboard/settings/billing`): invoices with credit notes and pay links, the credits balance and packages, flow fees, charges and the plan. Read by the Owner and by a seat holding `invoices.read`; an Admin is refused by role. Usage (`/dashboard/settings/usage`): the month's work, AI limits and draws; the Owner's. The Plan panel left the Settings page for the Plan & billing tab; it had no address of its own, so nothing redirects.

## Examples (exact to the cent)

- 2 seats all December plus 1 added on the 16th: 78 seat-days × $19 ÷ 31 = $47.81.
- 3 seats, one removed on the 11th: 72 seat-days = $44.13.
- A client's contractors billed $3,520.00 and $12,000.00: $35.20 + $99.00 = $134.20, raised to the $199.00 minimum.
- Gateway $100.00 against an invoice of $102.00 is 1.96%, not flagged; $103.00 is 2.91%, flagged.

## Not built

Tax engine; ACH or wire rails; revenue recognition events; the marketplace partner's tiers; merchant-of-record terms; Stripe Connect. No charge is live and no key is set.

## Open for Pax

- An Admin holds every permission, so the two tabs carry `notForRoles: ['Admin']` in `lib/nav-table`: the menu, the + button and search drop them for an Admin, by the same rule the routes refuse by (test: "an Admin's menu, search and + never show Plan & billing or Usage").
- The refund rule waits on the Owner's word.

## Simplified, 2026-12-07

One reminder at the due date replaced the +7 and +14 reminders. The flow side is one invoice a month per client, Net 30; new flow pauses 15 days past due. Wires are matched by invoice number (MATCH_WIRE). Revenue recognition events export as JSON or CSV from the Superadmin books route. See 175 for Pax's ten rulings.
