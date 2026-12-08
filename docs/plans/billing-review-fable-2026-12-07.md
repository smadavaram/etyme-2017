# Billing review (Fable), 2026-12-07

Five lenses found 50 defects; two skeptics per finding tried to refute each. Confirmed = neither could. Read only: nothing fixed yet. Several overlap (two lenses found the same defect).

43 confirmed · 6 split · 1 refuted

| Severity | Lens | Finding | File | Example |
|---|---|---|---|---|
| blocker | ledger | Charges paid by payment link never reach Etyme's books: no ledger entry, no invoice | src/lib/money/billing-db.ts:33 | An Owner buys the Growth package ($99.00) through /api/settings/billing/credits and pays the link. The webhook marks the BillingCharge PAID and adds 3,300 credits. PlatformLedgerEntry gets no row. Close 2026-12: the report shows Liabilities 'Unused credits' $0.00 and Revenue $0.0 |
| blocker | ledger | A webhook that fails halfway is treated as done on retry: paid package, no credits | src/lib/money/billing-db.ts:242 | Charge ch1 is a $99.00 Growth package. Event evt_1 arrives; the event row and the PAID update succeed; creditLedgerEntry.create fails on a dropped connection and the route returns 500. The provider resends evt_1: line 236 finds the event and returns already: true. The firm paid $ |
| blocker | screens | Plan panel on Plan & billing prints the superseded price and "Nothing is due" beside real invoices | src/components/settings/plan-panel.tsx:20 | Supplier on STARTER, activated 70 days ago, 3 working seats, 10 active contractors, nothing paid. Panel: 'Day 70: the 60 days are over and nothing is paid. $199.90 a month is owed' and 'Due this month $199.90'. The billing module's month for the same firm is 3 x $19 = $57.00. Sec |
| major | arithmetic | Seat month is billed whole from a snapshot at month start, never prorated to the day | src/lib/money/billing-db.ts:170 | November 2026 (30 days), run on Dec 1: seat A revoked Nov 2 00:00, seat B granted Nov 30, seat C granted Dec 1 before the run. Code: all three pass isBillableSeat(on = Nov 1) -> 3 x $19.00 = $57.00. By the rule: A = 1 day, B = 1 day, C = 0 -> 2 seat-days x 1900 / 30 = $1.27. Veri |
| major | arithmetic | The month the 60 free days end in is never charged: up to 30 extra free days | src/lib/money/pricing-flow.ts:82 | Firm started 2026-01-15, 5 seats. freeUntil = 2026-03-16. seatMonthCharge(monthStart 2026-03-01) -> owed:false; first charge is April ($95.00). March 16-31 (16 days) is free: 76 free days instead of 60. To the day it should be 5 x 16 = 80 seat-days x 1900 / 31 = $49.03. A firm st |
| major | arithmetic | Month invoice prices a client's originated flow at 3% instead of 2% | src/lib/money/billing-module.ts:91 | Client with 10 contractors, each billed $1,600.00 on flow Etyme originated. Correct: 10 x 2% x $1,600 = $320.00 (clientMonthFee with origins returns 32000). monthInvoiceLines({clientContractorsBilledCents: 10 x 160000, flow:[{side:'BUYER', rateBp:200, basisCents:1600000}]}) retur |
| major | arithmetic | Paying a month invoice in arrears sets paid-through to a past instant, so a firm that paid in full stays read-only | src/lib/money/etyme-books-db.ts:131 | Firm past day 60. December 2026 seats (2 seats + 1 added on the 16th = $47.81, the decision's own example) are invoiced Jan 1 2027 with periodEnd 2027-01-01, due Jan 16. The Owner pays Jan 5. paidThrough = 2027-01-01 <= now, so trialOf returns UNPAID and the firm is read-only wit |
| major | arithmetic | A credit note posts its whole amount as negative revenue on the invoice's first revenue line, whatever it corrects | src/lib/money/etyme-books-db.ts:109 | Invoice: Seats $47.81, Flow fee $100.00, Starter package $20.00, total $167.81. Posted: Seats +4781, Flow fees +10000, Unused credits (liability) +2000. Credit note for the full $167.81 posts Seats -16781. Close report: Seats -$120.00, Flow fees +$100.00, revenue total -$20.00, l |
| major | arithmetic | A month can be closed and locked before it has ended (or before it starts), which refuses every later invoice in it | src/lib/money/etyme-books-db.ts:160 | On 2026-12-07 staff POST {act:'CLOSE', month:'2026-12'} -> ok, locked. On Dec 20 ISSUE_SERVICE or CREDIT_NOTE returns 409 '2026-12 is closed. Post it to the current month with a note.' The current month is 2026-12. Nothing can be invoiced or corrected for 24 days. {month:'2027-06 |
| major | arithmetic | Provider invoice totals and flow bases overflow 32-bit columns at ordinary amounts | src/lib/money/etyme-books-db.ts:190 | Provider invoice of $3,000.00 for 2026-12: totalMicros = 3,000,000,000 passes the check on line 190 and exceeds 2,147,483,647 at the upsert on line 193 -> Prisma rejects the value, no row, reconciliation for that provider shows no invoice. Flow: a settled payment of $25,000,000.0 |
| major | rules | Month invoice charges a client 3% on originated flow instead of 2% | src/lib/money/billing-module.ts:91 | Run locally: a client with 10 contractors each billed $3,000.00 on originated flow. clientMonthFee with origins gives $600.00 (10 x $60). monthInvoiceLines({ clientContractorsBilledCents: [300000 x10], flow:[{side:'BUYER',rateBp:200,...}] }) writes a CLIENT_FEE line of $900.00. T |
| major | rules | Seats are billed by whole month from the count on day 1, never prorated to the day | src/lib/money/billing-db.ts:170 | December, 2 seats on the 1st and 1 added on the 16th. Ruled: $47.81. chargeSeatMonth records $38.00. Reverse case: 3 seats, one removed Dec 2 -> ruled about $39.23 (64 seat-days), recorded $57.00. |
| major | rules | A firm goes read-only on day 61 while no seat charge exists for it to pay | src/lib/money/pricing-flow.ts:82 | Activated 2026-10-15, 3 seats. seatMonthCharge for December returns { owed:false, 'Inside the 60 free days.' } (run locally). On 2026-12-14 trialOf returns UNPAID, so writes are refused until a January charge is recorded and paid: 18 days locked with nothing billed. The same firm |
| major | rules | The due-date reminder is never sent and carries no pay link; invoices never get a pay link | src/lib/money/etyme-books-db.ts:147 | Issue a service invoice (ISSUE_SERVICE) for $400.00; wait past dueAt. No DunningReminder row, no message, and the Owner's Plan & billing row has no Pay link even with a payment key set and the type live. |
| major | rules | A credit note does not reduce what an invoice asks for, or close it | src/lib/money/etyme-books-db.ts:108 | Invoice ET-202612-0001 for $218.00 (seat $19.00 + client fee $199.00). Staff issue a $218.00 credit note. The Owner still sees '1 to pay', $218.00, Due; a reminder is still owed at the due date. |
| major | rules | A credit note against a package or tax line is posted as negative revenue | src/lib/money/etyme-books-db.ts:110 | Invoice with one Starter package: LIABILITY 'Unused credits' +$20.00. Credit note $20.00 posts REVENUE 'Services' -$20.00. The month closes with revenue understated by $20.00 and a $20.00 liability for credits that were refunded. Mixed case: seats $19.00 + Agency $399.00, credit  |
| major | security | An Admin reads Plan & billing by renaming the Admin role | src/lib/money/billing-module.ts:204 | 1) Admin signs in. GET /api/settings/billing -> 403 (correct). 2) Same Admin: PATCH /api/settings/roles {id:<Admin role id>, name:'IT'} -> 200. 3) GET /api/settings/billing -> 200 with every invoice, credit note, charge, pay link and credit balance; the Plan & billing menu link a |
| major | security | A payment link can be paid more than once; the second payment is taken and recorded nowhere | src/lib/money/pay-link.ts:45 | Owner buys Growth ($99). Link opens, she pays: event evt_1 -> charge PAID, 3,300 credits. A colleague opens the same link from the forwarded email (or she presses back and pays again): provider takes a second $99, sends evt_2; recordPaid returns {already:true}; credits stay 3,300 |
| major | security | A paid report whose handling fails midway is swallowed on retry: money taken, credits never land | src/lib/money/billing-db.ts:242 | evt_9 for a $399 Agency package: event row written, charge set PAID, then the creditLedgerEntry.create times out -> webhook 500. Provider retries evt_9: line 236 returns already:true, HTTP 200. Charge reads PAID, balance is still 0 credits, 13,300 credits never granted, nothing f |
| major | security | The webhook grants credits on checkout completion without checking that money was actually paid | src/app/api/billing/webhook/route.ts:20 | Owner at a read-only firm opens the seats link and chooses bank debit. Event checkout.session.completed arrives with payment_status:'unpaid' -> charge PAID, paidThrough moved to period end, firm active again, affiliate commission accrued. The debit bounces three days later; nothi |
| major | security | Superadmin can close and lock the current or a future month, with no unlock | src/lib/money/etyme-books-db.ts:160 | 2026-12-07: POST /api/superadmin/platform-books {act:'CLOSE', month:'2026-12'} (or a typo '2027-01') -> ok. From then until Jan 1 (or all of January), ISSUE_SERVICE and CREDIT_NOTE return 409 and no monthly invoice can be issued; a wrongly issued invoice cannot be corrected. |
| major | ledger | A paid seat charge can leave no receipt and no paid-through date, silently | src/lib/money/billing-db.ts:256 | A firm created 2026-09-01 with activatedAt null. chargeSeatMonth for December records 3 seats, $57.00. The Owner pays the link. markSubscriptionPaid returns 'has not been activated yet', which is discarded. The charge is PAID, paidThrough stays null, and lifecycleOf still returns |
| major | ledger | issueEtymeInvoice is not atomic: a failed first try leaves an invoice with no ledger entries for good | src/lib/money/etyme-books-db.ts:70 | ISSUE_SERVICE with key 'k1': the header ET-202612-0001 ($400.00) is created, then createMany fails on a connection drop. Staff press again with the same key: the function finds the header and returns already: true. The invoice exists at $400.00 with zero lines and zero PlatformLe |
| major | ledger | A credit note always posts as negative revenue, even when it takes back a package or tax | src/lib/money/etyme-books-db.ts:109 | An invoice with SEATS $19.00 and a Growth package $99.00, total $118.00. The ledger holds Revenue Seats +$19.00 and Liability Unused credits +$99.00. A credit note for $118.00 posts Revenue Seats -$118.00. The month shows Seats revenue of -$99.00 and a $99.00 credit liability for |
| major | ledger | The current month or a future month can be closed, which then refuses every invoice and credit note | src/lib/money/etyme-books-db.ts:160 | On 2026-12-07 a Superadmin presses 'Close 2026-12'. On 2026-12-15 ISSUE_SERVICE returns 409 '2026-12 is closed. Post it to the current month with a note.' The current month is the closed one, so no invoice or credit note can be issued until 2027-01-01. A POST of { act: 'CLOSE', m |
| major | ledger | Wire matching marks an invoice paid on its number alone: no amount, no firm, no credit notes | src/app/api/superadmin/platform-books/route.ts:75 | Firm A wires $199.00 quoting ET-202612-0012. Staff type ET-202612-0021, which is Firm B's $1,450.00 month invoice. B's invoice becomes PAID with A's bank reference and B's paidThrough moves to the period end. A's invoice stays ISSUED and is dunned at its due date. Equally, a $1.0 |
| major | ledger | AI cost reconciliation matches a provider's invoice against a model name, so real invoices never reconcile | src/lib/money/etyme-books-db.ts:175 | December metered: model-a $60.00, model-b $40.00, both from one provider. Staff enter that provider's invoice for $100.00 under its name. The report shows three rows: the provider at metered $0.00, invoice $100.00, variance 100%, flagged; model-a and model-b with no invoice, not  |
| major | ledger | A provider invoice above $2,147.48 cannot be entered | src/lib/money/etyme-books-db.ts:190 | POST { act: 'PROVIDER_INVOICE', provider: 'x', month: '2026-12', totalMicros: 3000000000 } for a $3,000.00 invoice. Validation passes, the upsert throws an integer-overflow error and the route returns 500. The month cannot be reconciled. |
| major | screens | Finance is shown the three Buy package buttons; the route refuses every one | src/app/dashboard/settings/billing/page.tsx:69 | Sign in as Finance (or Accounts Receivable, AP & Payroll, Account Manager, Contract Manager, client AP Clerk or Program Manager: all hold invoices.read). Open Settings > Plan & billing, press 'Growth · 3,300 for $99.00'. Result: 403, red line 'Credits are bought by the firm's Own |
| major | screens | An invoice corrected by a credit note still shows its full total as Due and counts in 'N to pay' | src/app/dashboard/settings/billing/page.tsx:60 | Staff issue service invoice ET-202612-0001: 2 h x $200 = $400.00. Staff then issue credit note CN-202612-0001 for $400.00 'billed in error'. The firm's page: chip '1 to pay', row 'ET-202612-0001 ... Total $400.00 ... Due'. $0.00 is owed. With a partial note of $100.00 the row sti |
| major | screens | Invoices never carry a pay link: nothing writes EtymeInvoice.chargeId, so every unpaid invoice is a bare 'Due' chip | src/app/api/settings/billing/route.ts:42 | Superadmin POST platform-books { act: 'ISSUE_SERVICE', hours: 2, ratePerHourCents: 20000 } for a firm with the payment key set and links live. The firm's Finance seat opens Plan & billing: '1 to pay', row 'ET-202612-0001 $400.00 Due', no Pay link, no instruction. The same holds a |
| major | screens | A firm in its trial reads 'Credits left 0 · Empty: agents on Etyme's AI are stopped' beside 'Trial: 25 a day, 100 a week' | src/components/settings/billing-panel.tsx:60 | Create a firm today, sign in as Owner, open Settings > Usage. Card: 'Credits left 0', chip 'Empty: agents on Etyme's AI are stopped', chip 'Trial: 25 a day, 100 a week', rows 'Today 0 / 25 · This week 0 / 100'. The first site-editor action is refused with 'Your credits have run o |
| minor | arithmetic | Flow fees in different currencies are added together and printed as dollars | src/lib/money/billing-db.ts:278 | Seller side at 100 bp: one settlement of 10,000.00 USD (fee 100.00 USD) and one of 10,000.00 EUR (fee 100.00 EUR). 'Flow fees by split' shows one row: 1%, 2 payments, $200.00. Void the EUR charge and it still shows $200.00. |
| minor | arithmetic | Three clocks for day 61 disagree by up to a day | src/lib/money/billing-module.ts:141 | Activated 2026-01-01T15:00Z, nothing paid, now 2026-03-02T01:00Z. trialOf: day 61 -> UNPAID, read-only. lifecycleOf -> 'TRIAL' (run locally), freeUntil = 2026-03-02T15:00Z. 14 hours of disagreement; activated at 23:59Z the live rule gives 59 days and 1 minute of trial, not 60 day |
| minor | rules | Partner earnings are netted off the monthly statement balance immediately | src/lib/money/billing-module.ts:244 | Month 1 of a referral: seats $19.00, partner earnings $15.00, payments $0. balanceCents is $4.00. The partner has received $15.00 of value on day 30, below the $50 minimum and 60 days early. |
| minor | rules | Flow charges are recorded in any currency and summed together as one figure | src/lib/money/billing-db.ts:278 | One settlement of 10,000.00 EUR (buyer charge 300.00 EUR) and one of $10,000.00 (buyer charge $300.00), both owned. flowByRate returns { kind:'FLOW_BUYER', rateBp:300, cents:60000, count:2 }: a single 600.00 with no currency. |
| minor | rules | Two day-61 rules disagree after a paid period lapses | src/lib/money/billing-module.ts:145 | Paid through 2026-06-01, now 2026-06-05: lifecycleOf returns PAST_DUE (run locally); trialOf returns UNPAID and every new-work write is refused. |
| minor | rules | Closing the current month blocks every invoice and credit note with a refusal that points back to the same month | src/lib/money/etyme-books-db.ts:161 | On 2026-12-07 staff POST { act:'CLOSE', month:'2026-12' }. Every ISSUE_SERVICE and CREDIT_NOTE until January returns '2026-12 is closed. Post it to the current month with a note.' The current month is 2026-12. |
| minor | security | A provider invoice can be entered or overwritten for a month that is already closed | src/lib/money/etyme-books-db.ts:188 | Nov closed with provider X invoice 100,000,000 micros against gateway 99,000,000 (1% variance, not flagged). On Dec 7: POST {act:'PROVIDER_INVOICE', provider:'X', month:'2026-11', totalMicros:150000000} -> ok. The locked month now shows a 34% variance, flagged, while the stored c |
| minor | security | The service-invoice idempotency key is not scoped to the firm, and the firm id is not checked | src/app/api/superadmin/platform-books/route.ts:88 | Staff issue 10 hours at $200 to firm A with key 'dec-01' -> ET-202612-0001, $2,000. Later they issue 4 hours at $150 to firm B with key 'dec-01' -> 200 {already:true} carrying firm A's invoice; firm B is never invoiced and the route logs a successful ISSUE_SERVICE. |
| minor | ledger | A service invoice can be issued to a firm that does not exist | src/app/api/superadmin/platform-books/route.ts:87 | POST { act: 'ISSUE_SERVICE', tenantCompanyId: 'cmp_typo', hours: 10, ratePerHourCents: 20000, key: 'abc' } issues an ET- invoice for $2,000.00 and posts Revenue Services +$2,000.00 for a firm no one can find or bill. Only a credit note can undo it. |
| minor | screens | Usage page labels another month's draws 'Drawn this month' and mixes them with today's limits | src/app/dashboard/settings/usage/page.tsx:80 | On 2026-12-07 pick 2026-11 in the month box. The heading says 'Usage · November 2026', and the card below says 'Drawn this month 412 · 103 finished actions' (November's draws) beside 'Team seats today' and today's cap bars. |
| minor | screens | 'Flow fees by split' adds charges of different currencies and prints the sum in dollars | src/lib/money/billing-db.ts:278 | Two settled payments on owned flow: $1,000.00 USD and 1,000.00 EUR. Buyer charges: $30.00 and 30.00 EUR. 'Flow fees by split' row: 'Flow charge, buyer side · 3% · 2 · $60.00'. Charges table: '$30.00' and '30.00 EUR'. |

## Split votes

- major: Month invoice total includes packages that were already paid by payment link (src/lib/money/billing-module.ts)
- minor: Seat and client-fee invoice lines do not foot: quantity x unit price is not the amount (src/lib/money/billing-module.ts)
- minor: Proration refuses a valid month when a removal and an addition fall on the same day (src/lib/money/billing-module.ts)
- major: New flow is never paused 15 days past due, and flow is not invoiced monthly Net 30 (src/lib/money/billing-db.ts)
- minor: A provider invoice can be entered or overwritten for a month that is already closed (src/lib/money/etyme-books-db.ts)
- minor: The seats line stores a quantity and unit price that do not multiply to its amount (src/lib/money/billing-module.ts)

## CPA-style audit

# CPA audit of Etyme's own billing — branch claude/extract-rails-business-logic-s1pd8

**Opinion: not ready to bill.** The pure arithmetic is right to the cent for the cases the rulings describe. The books around it are not: most billable events never become a charge, the one live money path (packages by link) never reaches Etyme's ledger, and a firm's Owner can record her own payment.

How I tested: read every file in scope and decisions 175, 176, 177 with amendments. Ran the six unit files (116 tests, all green). Recomputed a sample month with a node script against the real functions. The two integration files could not run (local Postgres asks for a password), so every database-level finding below is from reading the code, not from execution.

## Areas

| # | Area | Verdict | One line of evidence |
|---|---|---|---|
| 1 | Completeness: one event, one charge, one ledger line | **FAIL** | `chargeSeatMonth`, `chargeFlow`, `clientMonthFee`, `proratedSeats`, `monthlyStatement`, `runDunning`, `flowPaused` have no caller outside tests; a paid package writes no `PlatformLedgerEntry` |
| 2 | Cutoff: month boundaries, proration, close and lock | **FAIL** | Two seat rules disagree; revenue posts to the issue month; any month, including the current or a future one, can be closed |
| 3a | Accuracy: supplier month | **PASS** (pure math) | 137 seat-days → $83.97; seller flow $481.23 + $250.01; total $815.21, matches by hand |
| 3b | Accuracy: client month, owned flow | **PASS** (pure math) | Seats $38.00 + fee $270.00 = $308.00, matches by hand |
| 3c | Accuracy: client month, originated flow | **FAIL** | Invoice builder charges 3% where the ruling says 2%: $270.00 instead of $199.00 |
| 3d | Accuracy: package buyer | **PASS** (pure math) | Growth $99.00 + Starter $20.00 = $119.00, tax $0.00 |
| 4 | Presentation: statement, invoice, tax note, credit notes | **FAIL** | Plan & billing shows no invoice lines, no $0.00 tax line, no monthly statement, and the retired price book in the Plan panel |
| 5 | Revenue recognition and deferred credits | **FAIL** | Package liability is never released on a draw; a credit note on a package posts negative revenue |
| 6a | Controls: who reads | **PASS** | Billing route refuses an Admin by role; Usage and package purchase are Owner only; refusals logged first |
| 6b | Controls: who issues, credits, closes, marks paid | **FAIL** | One staff person does all four with no second person; an Owner self-records her own payment |
| 6c | Audit trail | **FAIL** (partial) | Who marked an invoice paid is not stored on the invoice; the access-log line carries no invoice or amount |
| 7 | Dunning, Net 30, pause at 15 days | **NOT TESTABLE** | Rules are right in isolation (reminder at due; paused day 15, not day 14) but nothing calls them |
| 8 | Day 61 read-only, nothing deleted, agents stop | **PASS** by reading, with exception F8 | `trialOf` / `tenantIsReadOnly` enforce it; `lifecycleOf` with its 14-day grace is unused |
| 9 | Partner program 30% / 24 months / 15%, 90 days, $50 | **NOT TESTABLE** | Constants match (`partner-tracks.ts:19,22`); payouts still accrue on subscription receipts, not net earnings (176 says so) |
| 10 | AI packages, draw on completed only, caps | **PASS** (constants and pure rule) | 650/$20, 3,300/$99, 13,300/$399; failed or own-key draws 0; caps 50/200/500 |
| 11 | USD, tax $0 "not yet calculated", never an automatic charge | **PASS** with note | Tax line is always $0.00 with the note; every charge is a link. `chargeFlow` accepts any currency |

## Sample month, by hand (January 2027, 31 days)

**Supplier.** 4 seats; one added on the 12th, one removed on the 25th.
- Seat-days: 11 × 4 + 13 × 5 + 7 × 4 = 44 + 65 + 28 = 137.
- 137 × $19.00 ÷ 31 = $2,603.00 ÷ 31 = $83.967… → **$83.97**.
- Seller flow, owned: 1% × $48,123.45 = $481.2345 → **$481.23**.
- Seller flow, originated: 2% × $12,500.50 = **$250.01**.
- Total $83.97 + $481.23 + $250.01 = **$815.21**. Code: 81521 cents. Agrees.

**Client, owned flow.** 2 working seats; contractors billed $3,520.00, $12,000.00, $2,400.00, $0.
- Seats: 2 × $19.00 = **$38.00**.
- Fee: 3% × $3,520 = $105.60 → cap $99.00; 3% × $12,000 = $360.00 → cap $99.00; 3% × $2,400 = $72.00; $0 is not active.
- $99 + $99 + $72 = **$270.00**, above the $199 minimum. Total **$308.00**. Code: 30800 cents. Agrees.

**Package buyer.** Growth $99.00 + Starter $20.00 = **$119.00**; tax $0.00 "Tax not yet calculated". Code: 11900 cents. Agrees.

## Failures

**F1. Most billable events never become a charge (completeness).**
No route, job or script calls `chargeSeatMonth` (`src/lib/money/billing-db.ts:161`), `chargeFlow` (`:187`), or `issueEtymeInvoice` with kind SUBSCRIPTION (`src/lib/money/etyme-books-db.ts:62`). The only issuer is ISSUE_SERVICE (`src/app/api/superadmin/platform-books/route.ts:81-90`). Decision 175 admits it: "functions exist, nothing schedules them".
Example: the supplier above owes $815.21 for January. On this branch it gets no charge, no invoice and no ledger line.

**F2. A paid package never reaches Etyme's books (completeness).**
`recordPaid` (`billing-db.ts:230-264`) marks the charge paid and adds credits, and posts nothing to `PlatformLedgerEntry`. `buyPackage` (`:105`) issues no `EtymeInvoice`.
Example: an Owner buys Growth by link for $99.00. Cash arrives, 3,300 credits land, and the month's close report shows $0.00 "Unused credits" and no invoice exists for the buyer. This is the only money path that can go live today.
Linked: `EtymeInvoice.chargeId` is never written, so the Pay link on Plan & billing (`src/app/api/settings/billing/route.ts:39-42`) is always empty, and a link payment can never mark an invoice paid. If both paths were switched on, one seat month would exist as a `BillingCharge` and as an invoice line with nothing joining them.

**F3. An Owner can record her own payment (control).**
`mayRecordReceipt` (`src/lib/money/subscription-door.ts:20-25`) lets the firm's own Owner post a receipt. `parseReceiptBody` (`:47-62`) accepts 0 cents, any period end and no reference. `markSubscriptionPaid` then moves `paidThrough` (`src/lib/money/affiliate-receipts.ts:53-55`) and accrues partner commission.
Example: on day 61 an unpaid Owner posts periodStart 2027-01-01, periodEnd 2099-12-31, contractorCents 0, reason "paid". The firm is no longer read-only and no money arrived. (Read from code; not executed.)

**F4. Originated flow is overcharged on the client's invoice (accuracy).**
`monthInvoiceLines` calls `clientMonthFee` without origins (`src/lib/money/billing-module.ts:91`), so every contractor is priced as owned.
Example: three contractors at $3,000.00, all originated. Ruling: 2% × $3,000 = $60.00 each = $180.00, raised to the $199.00 minimum. Invoice builder: 3% × $3,000 = $90.00 each = **$270.00**. Overcharge $71.00. The pure function with origins returns $199.00, so the fault is the missing argument.

**F5. Two seat rules give two answers for the same month (cutoff, accuracy).**
`chargeSeatMonth` uses `seatMonthCharge` (`src/lib/money/pricing-flow.ts:79-85`): whole months, never prorated. The invoice uses `proratedSeats` (`billing-module.ts:44`). The ruling is "prorated to the day".
Example, supplier above: whole-month path $76.00 (4 × $19.00); prorated path $83.97.
Also `countSeats` at `billing-db.ts:170` checks only `revokedAt`, never when the seat was created. A January run made on February 3 bills a seat added February 2 for all of January: $19.00 for a month it did not exist.

**F6. The free period and read-only do not meet (cutoff).**
Example: activated 2026-10-10, 3 seats. Free until 2026-12-09. `seatMonthCharge` says December owes nothing ("a month is never split") and January owes $57.00. Yet the firm is read-only from December 9 with nothing issued that it could pay. Proration to the day would bill December 9–31: 23 days × 3 = 69 seat-days × $19.00 ÷ 31 = **$42.29**, which the whole-month rule forgoes.

**F7. Revenue lands in the month of issue, not the month earned (cutoff, recognition).**
`issueEtymeInvoice` posts every line to `monthKey(now)` (`etyme-books-db.ts:72,90`), and recognition events take the issue date (`billing-module.ts:292`).
Example: January's $815.21 invoiced on February 1 is February revenue; January closes at $0.00. The service period is carried on the event, so an accountant can re-date it, but the close report cannot.

**F8. The close can lock the wrong month, and cannot be undone (cutoff, control).**
`closeMonth` (`etyme-books-db.ts:160-168`) checks only the YYYY-MM format. It does not require the month to have ended, flagged reconciliation to be cleared, or a second person.
Example: on 2026-12-07 staff close "2026-12". Every invoice and credit note for the rest of December is refused with "Post it to the current month", which is the closed month. There is no reopen.

**F9. Deferred credits are never earned; credit notes hit the wrong line (recognition).**
A package posts a liability "Unused credits" (`etyme-books-db.ts:27`). No code releases it to revenue when credits are drawn, and `recognitionEvents` drops packages with no later event (`billing-module.ts:290`). A credit note always posts negative revenue to the invoice's first revenue line, or to "Services" where there is none (`etyme-books-db.ts:109-110`).
Example: an invoice holds only a Starter package, $20.00. Liability +$20.00. Staff credit the full $20.00. The ledger shows Services revenue −$20.00 and the liability still $20.00; the 650 credits stay spendable. My run of `recognitionEvents` on that invoice returns one event: −2000.
Also the ledger is single-sided: nothing posts cost, cash, receivables or partner liability (`postLedger` is called only for invoice lines and credit notes), so "net" in the close report equals revenue.

**F10. One staff person issues, credits, marks paid and closes (segregation of duties).**
All acts sit behind one staff check in `platform-books/route.ts:64-96`, with no second approver and no fresh second check.
- `markEtymeInvoicePaid` (`etyme-books-db.ts:120-137`) compares no amount, ignores credit notes, and stores no person on the invoice.
- MATCH_WIRE (`route.ts:75-79`) pays an invoice by its number alone.
- The access-log line is "Etyme's books: MARK_PAID." with no invoice or amount (`route.ts:94`); the only fuller record is a fire-and-forget event (`void emit`).
- A credit note does not reduce what an unpaid invoice shows as due.

**F11. The payment report can lose a payment (completeness).**
`recordPaid` writes the event row before it finds the charge and runs without a transaction (`billing-db.ts:236-245`). A report that matches no charge, or a failure after line 242, is answered "already" on replay and never reprocessed. It also flips a VOID charge to PAID and never compares the paid amount. `markSubscriptionPaid(...).catch(() => null)` at `:260` swallows a failed receipt silently.

**F12. Presentation gaps.**
- `src/app/dashboard/settings/billing/page.tsx:53-66` shows number, due, total and status only: no lines, no counts, no $0.00 tax line per invoice (one footer note), and the total is not shown net of credit notes.
- `monthlyStatement` is not rendered anywhere, so "one statement a month" does not exist on a screen.
- The same page mounts `PlanPanel`, which reads the retired price book (`src/lib/money/pricing.ts:15-23`: $19.99 a contractor, $1,000 and $12,000 yearly fees). The Superadmin subscriptions list reads the same "amount due" (`src/app/api/superadmin/subscriptions/route.ts:33`). Decision 163 dropped those fees.
- The seats line does not multiply out: quantity 137 × unit $19.00 ≠ $83.97 (`billing-module.ts:88`).
- `monthlyStatement` counts a paid package as a charge; unless the caller also passes it as a payment the balance is overstated. My run: balance $659.29 including a $99.00 package already paid.

**F13. A provider invoice above $2,147.48 cannot be entered.**
`ProviderInvoice.totalMicros` is a 32-bit `Int` (`prisma/schema.prisma:13329`). $3,000.00 is 3,000,000,000 millionths, above the 2,147,483,647 limit, so the save fails and that month cannot be reconciled. `AgentRun.costMicros` (`:9286`) has the same type.

## Smaller notes

- Stale words that contradict the rulings: `pricing-flow.ts:9-14` (old package sizes, "clients are never seats"), `billing-module.ts:8,123` and decision 177's table (+7 and +14 reminders), decision 177's example ($35.20 + $99.00 is option (a); under option (b) it is $99.00 + $99.00 = $198.00, raised to $199.00).
- `isBillableSeat` never bills a `CLIENT_CONTACT` context (`pricing-flow.ts:61`). If a client's working staff are stored under that type, the $19 client seat is never charged. Worth one check by the architect.
- Net 30 is a constant nobody passes: `issueEtymeInvoice` defaults to 15 days (`etyme-books-db.ts:82`).
- Invoice numbers come from a count (`etyme-books-db.ts:49-55`); two issues at once collide on the unique number and one fails. Invoice, lines and ledger posts are not one transaction, and a retry returns "already" without posting missing ledger lines.
- `grantTrialCredits` has no caller, and only the site editor draws credits (decision 175 says so).
- Script used for the arithmetic: `/tmp/claude-0/-home-user-etyme-2017/46b578fe-3268-5218-8165-cf9b0445a5fc/scratchpad/audit.ts`. Nothing in the repository was changed.