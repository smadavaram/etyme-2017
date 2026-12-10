# Hire to pay, run 2: tie-out from the records

Read from the local database after the walk. Step results are in steps.json beside this file.

| Step | Seat | Result | Detail |
|---|---|---|---|
| 01-job-request | Hiring manager (client) | done on screen |  |
| 02-send-to-supplier | Hiring manager (client) | done on screen | sent from the job request form |
| 03-submission | Supplier owner | done on screen | John Martinez at $110/h |
| 04-award | Hiring manager (client) | done on screen |  |
| 05-contract-so-po | Owner, then contract manager (supplier) | done on screen | SO $110/h monthly net 30; pay $70/h W2; start gate (Owner; HR has no form): Record verified experience: (no sentence) / HR decides on the background check: (no  |
| 06-worker-files-week | Worker | done on screen | 40.0 h, week of 2026-11-29 |
| 07-client-approves | Hiring manager (client) | done on screen |  |
| 08-supplier-accepts | AP & Payroll (supplier) | done on screen |  |
| 09-bill-drawn | Accounts receivable (supplier) | done on screen | cmxh7hwku009k5rufu2bawwug |
| 10-bill-sent | Accounts receivable (supplier) | done on screen |  |
| 11-invoice-receipt | AP clerk (client) | done on screen | IN_YKFTP7_001 arrived: IN_YKFTP7_001 Tecwyn Inc. $4,400.00 Jan 4 Submitted |
| 12-three-way-check | AP clerk (client) | done on screen | matches with exceptions · 80 h signed, 40 h billed Ask Tecwyn Inc. |
| 13-payment-run-draft | AP clerk (client) | done on screen | draft run cmxh7iczr00b35ruff4s9zlcs |
| 14-payment-run-approved | Second person (client) | done on screen | CLIENT_OWNER, after a fresh second check |
| 15-payment-recorded | AP clerk (client) | done on screen | USD $4,400 · 1 invoice receipt paid assembled by Walk AP Clerk approved by Walk Owner paid on Dec 10, 2026 Confirmed paid by Walk AP Clerk on 2026-12-10, p |
| 16-etyme-fee | Owner (supplier) | done on screen | 00 Flow fees by split · 1 Flow charge, seller side 2% 1 $88; expected $88.00 (2% of $4400.00) |
| 17-monthly-statement | Owner (supplier) | done on screen | Flow fee Flow fee, 2% of $4,400.00 settled on IN_YKFTP7_001 $88.00 Tax not yet calculated Tax not yet calculated $0.00 Net $88.00 |

| What | Expected | Record | Verdict |
|---|---|---|---|
| SO bill rate (sell line) | $110.00/h typed at award | $110.00 | ties |
| Buy line pay rate (W2 terms) | $70.00/h typed on terms | $70.00 | ties |
| Invoice line rate = SO rate | $110.00 | $110.00 | ties |
| Invoice line rate differs from buy rate | not $70.00 | $110.00 | ties |
| Hours billed = accepted week (the week’s lines on this bill) | 40 | 40 | ties |
| Line amount = hours × rate | $3520.00 | $3520.00 | ties |
| Bill total = sum of lines | $4400.00 | $4400.00 | ties |
| Three-way: line to contract | cmxh7dhrf001x5rufstxvfujz | cmxh7dhrf001x5rufstxvfujz | ties |
| Three-way: line to the approved and accepted week | cmxh7h2s1007r5rufqxrxbhne | cmxh7h2s1007r5rufqxrxbhne | ties |
| Bill plan MONTHLY / SPLIT: hours dated inside the bill period 2026-12-01 to 2026-12-05 | 32 h | 32 h billed | ties |
| Bill due = period end + net days | 30 days after 2026-12-05 | 2027-01-04 | ties |
| Payment run holds the receipt | $4400.00 | on a run, PAID | ties |
| Approval, sell line (supplier books): Dr 1150 Unbilled / Cr 4000 Revenue | $4400.00 (40 h × $110) | 1 entries, Dr 1150 $4400.00 Cr 4000 $4400.00 | ties |
| Approval, W-2 buy line (supplier books): Dr 5000 Consultant pay / Cr 2150 Accrued wages | $2800.00 (40 h × $70) | 1 entries, Dr 5000 $2800.00 Cr 2150 $2800.00 | ties |
| Buy-line tags: the cost entry carries the buy line and the person, never the sales order | buy line cmxh7e6ph00495rufrvijrrsf, person on every line, no master contract | buy line cmxh7e6ph00495rufrvijrrsf; person on every line; master contract none | ties |
| Approval, goods receipt (client books): Dr 5050 Contract labor / Cr 2160 GR/IR | $4400.00 | 1 entries, Dr 5050 $4400.00 Cr 2160 $4400.00 | ties |
| Bill sent (supplier books): Dr 1100 AR / Cr 1150 Unbilled, no second revenue | $4400.00, Cr 4000 $0.00, unbilled left $0.00 | 1 entries, Dr 1100 $4400.00 Cr 1150 $4400.00 Cr 4000 $0.00, unbilled left $0.00 | ties |
| Invoice receipt (client books): Dr 2160 GR/IR / Cr 2100 AP, GR/IR cleared | Dr 2160 $4400.00, GR/IR left $0.00 | 1 entries, Dr 2160 $4400.00 Cr 2100 $4400.00, GR/IR left $0.00 | ties |
| Payment, Etyme bank file (client books): Dr 2100 / Cr 1210, then Dr 1210 / Cr 1200 | $4400.00 through 1210, 1210 left $0.00 | 2 entries, Dr 2100 $4400.00, 1210 Cr $4400.00 Dr $4400.00, Cr 1200 $4400.00 | ties |
| Service period split: each day billed once, in its own month, each line its own service period | 2026-11: 8 h; 2026-12: 32 h | 2 lines: 8 h 2026-11-30..2026-11-30, 32 h 2026-12-01..2026-12-05 | ties |
| Etyme fee: 2% of the payment settled through Etyme | $88.00 (2% of $4400.00) | $88.00 | ties |
| Statement: the month’s Etyme statement carries the fee and its lines add to its total | a statement with $88.00 on it | ET-202612-0001: lines $88.00, total $88.00 | ties |
| Every entry balanced (debits = credits) | 7 of 7 | 7 of 7 | ties |
| Etyme fee on the Owner’s Plan & billing screen | the record’s fee, on screen | 00 Flow fees by split · 1 Flow charge, seller side 2% 1 $88 | ties |
