# Hire to pay, run pax213-2: tie-out from the records

Read from the local database after the walk. Step results are in steps.json beside this file.

| Step | Seat | Result | Detail |
|---|---|---|---|
| 01-job-request | Hiring manager (client) | done on screen |  |
| 02-send-to-supplier | Hiring manager (client) | done on screen | sent from the job request form |
| 03-submission | Supplier owner | done on screen | John Martinez at $110/h |
| 04-award | Hiring manager (client) | done on screen |  |
| 05-contract-so-po | Owner, HR, then contract manager (supplier) | done on screen | SO $110/h monthly net 30; pay $70/h W2; start gate (HR): Record verified experience: (no sentence) / HR decides on the background check: (no sentence) |
| 06-worker-files-week | Worker | done on screen | 40.0 h, week of 2026-11-22 |
| 07-client-approves | Hiring manager (client) | done on screen |  |
| 08-supplier-accepts | AP & Payroll (supplier) | done on screen |  |
| 09-bill-drawn | Accounts receivable (supplier) | done on screen | cmxk6k19q00bhis6r60r72vr6 |
| 10-bill-sent | Accounts receivable (supplier) | done on screen |  |
| 11-invoice-receipt | AP clerk (client) | done on screen | IN_BCWQ7N_001 arrived: IN_BCWQ7N_001 Tecwyn Inc. $4,400.00 Dec 28 Submitted |
| 12-three-way-check | AP clerk (client) | done on screen | matches · 40 h signed, 40 h billed Ask Tecwyn Inc. |
| 13-payment-run-draft | AP clerk (client) | done on screen | draft run cmxk6kh5900cxis6rg2uj3yc8 |
| 14-payment-run-approved | Second person (client) | done on screen | CLIENT_OWNER, after a fresh second check |
| 15-payment-recorded | AP clerk (client) | done on screen | USD $4,800 · 1 invoice receipt paid assembled by Lena Ortiz approved by Walk Owner paid on Dec 12, 2026 Confirmed paid by Lena Ortiz on 2026-12-12, payer’s |
| 16-etyme-fee | Owner (supplier) | done on screen | no flow fee on the settled $4400.00: no MSP seat at the client (decision 210) |
| 17-monthly-statement | Owner (supplier) | done on screen | no flow-fee statement: error:code:REFUSED,message:Nothing settled in this cycle, so there is no flow fee to state. (decision 210) |

| What | Expected | Record | Verdict |
|---|---|---|---|
| SO bill rate (sell line) | $110.00/h typed at award | $110.00 | ties |
| Buy line pay rate (W2 terms) | $70.00/h typed on terms | $70.00 | ties |
| Invoice line rate = SO rate | $110.00 | $110.00 | ties |
| Invoice line rate differs from buy rate | not $70.00 | $110.00 | ties |
| Hours billed = accepted week (the week’s lines on this bill) | 40 | 40 | ties |
| Line amount = hours × rate | $4400.00 | $4400.00 | ties |
| Bill total = sum of lines | $4400.00 | $4400.00 | ties |
| Three-way: line to contract | cmxk6gccz0048is6ro06qj2hs | cmxk6gccz0048is6ro06qj2hs | ties |
| Three-way: line to the approved and accepted week | cmxk6j83u009ois6ro97bcdwn | cmxk6j83u009ois6ro97bcdwn | ties |
| Bill plan MONTHLY / SPLIT: hours dated inside the bill period 2026-11-22 to 2026-11-28 | 40 h | 40 h billed | ties |
| Bill due = period end + net days | 30 days after 2026-11-28 | 2026-12-28 | ties |
| Payment run holds the receipt | $4400.00 | no run | not reached |
| Approval, sell line (supplier books): Dr 1150 Unbilled / Cr 4000 Revenue | $4400.00 (40 h × $110) | 1 entries, Dr 1150 $4400.00 Cr 4000 $4400.00 | ties |
| Approval, W-2 buy line (supplier books): Dr 5000 Consultant pay / Cr 2150 Accrued wages | $2800.00 (40 h × $70) | 1 entries, Dr 5000 $2800.00 Cr 2150 $2800.00 | ties |
| Buy-line tags: the cost entry carries the buy line and the person, never the sales order | buy line cmxk6h18u006iis6rw778weg4, person on every line, no master contract | buy line cmxk6h18u006iis6rw778weg4; person on every line; master contract none | ties |
| Approval, goods receipt (client books): Dr 5050 Contract labor / Cr 2160 GR/IR | $4400.00 | 1 entries, Dr 5050 $4400.00 Cr 2160 $4400.00 | ties |
| Bill sent (supplier books): Dr 1100 AR / Cr 1150 Unbilled, no second revenue | $4400.00, Cr 4000 $0.00, unbilled left $0.00 | 1 entries, Dr 1100 $4400.00 Cr 1150 $4400.00 Cr 4000 $0.00, unbilled left $0.00 | ties |
| Invoice receipt (client books): Dr 2160 GR/IR / Cr 2100 AP, GR/IR cleared | Dr 2160 $4400.00, GR/IR left $0.00 | 1 entries, Dr 2160 $4400.00 Cr 2100 $4400.00, GR/IR left $0.00 | ties |
| Payment, Etyme bank file (client books): Dr 2100 / Cr 1210, then Dr 1210 / Cr 1200 | $4400.00 through 1210, 1210 left $0.00 | 0 entries, Dr 2100 $0.00, 1210 Cr $0.00 Dr $0.00, Cr 1200 $0.00 | not reached |
| Service period split: each day billed once, in its own month, each line its own service period | 2026-11: 40 h | 1 lines: 40 h 2026-11-22..2026-11-28 | ties |
| Etyme fee: 2% of the payment settled through Etyme | $0.00 (2% of $0.00) | no fee on the record | not reached |
| Statement: the month’s Etyme statement carries the fee and its lines add to its total | a statement with $0.00 on it | no statement on the record | not reached |
| Every entry balanced (debits = credits) | 5 of 5 | 5 of 5 | ties |
| Etyme fee on the Owner’s Plan & billing screen | the record’s fee, on screen | no fee line on Plan & billing (0 statements) | ties |
