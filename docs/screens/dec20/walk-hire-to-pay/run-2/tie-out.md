# Hire to pay, run 2: tie-out from the records

Read from the local database after the walk. Step results are in steps.json beside this file.

| Step | Seat | Result | Detail |
|---|---|---|---|
| 01-job-request | Hiring manager (client) | done on screen |  |
| 02-send-to-supplier | Hiring manager (client) | done on screen | sent from the job request form |
| 03-submission | Supplier owner | done on screen | John Martinez at $110/h |
| 04-award | Hiring manager (client) | done on screen |  |
| 05-contract-so-po | Owner, then contract manager (supplier) | done on screen | SO $110/h monthly net 30; pay $70/h W2 |
| 06-worker-files-week | Worker | done on screen | 40.0 h, week of 2026-11-29 |
| 07-client-approves | Hiring manager (client) | done on screen |  |
| 08-supplier-accepts | AP & Payroll (supplier) | done on screen |  |
| 09-bill-drawn | Accounts receivable (supplier) | done on screen | cmxfxn6dr008j6q6l08s990vc |
| 10-bill-sent | Accounts receivable (supplier) | done on screen |  |
| 11-invoice-receipt | AP clerk (client) | done on screen | IN_25US0R_001 arrived: IN_25US0R_001 Tecwyn Inc. $4,400.00 Jan 4 Submitted |
| 12-three-way-check | AP clerk (client) | done on screen | matches · 40 h signed, 40 h billed Ask Tecwyn Inc. |
| 13-payment-run-draft | AP clerk (client) | DEFECT | Assemble a draft run could not be pressed (drawn disabled: nothing proposed to pay) |
| 14-payment-run-approved | Second person (client) | not reached | stopped at 13-payment-run-draft |
| 15-payment-recorded | AP clerk (client) | not reached | stopped at 13-payment-run-draft |
| 16-etyme-fee | Owner (supplier) | not reached | stopped at 13-payment-run-draft |
| 17-monthly-statement | Owner (supplier) | not reached | stopped at 13-payment-run-draft |

| What | Expected | Record | Verdict |
|---|---|---|---|
| SO bill rate (sell line) | $110.00/h typed at award | $110.00 | ties |
| Buy line pay rate (W2 terms) | $70.00/h typed on terms | $70.00 | ties |
| Invoice line rate = SO rate | $110.00 | $110.00 | ties |
| Invoice line rate differs from buy rate | not $70.00 | $110.00 | ties |
| Hours billed = accepted week | 40 | 40 | ties |
| Line amount = hours × rate | $4400.00 | $4400.00 | ties |
| Bill total = sum of lines | $4400.00 | $4400.00 | ties |
| Three-way: line to contract | cmxfxlja7001w6q6l85si1638 | cmxfxlja7001w6q6l85si1638 | ties |
| Three-way: line to the approved and accepted week | cmxfxme4c006l6q6l8a9vqhp2 | cmxfxme4c006l6q6l8a9vqhp2 | ties |
| Bill plan MONTHLY / SPLIT: hours dated inside the bill period 2026-12-01 to 2026-12-05 | 32 h | 40 h billed | **does not tie** |
| Bill due = period end + net days | 30 days after 2026-12-05 | 2027-01-04 | ties |
| Payment run holds the receipt | $4400.00 | no run | not reached |
| Journal: delivery at approval (supplier books) Dr COGS / Cr Accrued wages | $2800.00 (40 h × $70) | 1 entries, Dr COGS $2800.00 Cr $2800.00 | ties |
| Journal: goods receipt at approval (client books) Dr Contract labor / Cr GR/IR | $4400.00 (40 h × $110) | 1 entries, Dr 5050 $4400.00 Cr 2160 $4400.00 | ties |
| Journal: AR at bill (supplier books) Dr AR / Cr Revenue | $4400.00 | 1 entries, Dr 1100 $4400.00 Cr 4000 $4400.00 | ties |
| Journal: invoice receipt clears GR/IR (client books) Dr GR/IR / Cr AP | Dr 2160 $4400.00, GR/IR left $0.00 | 0 receipt record(s), 0 entries, Dr 2160 $0.00 Cr 2100 $0.00, GR/IR left $4400.00 | **does not tie** |
| Journal: payment (client books) Dr AP / Cr Bank | $4400.00 | no run | not reached |
| Journal: every entry balanced (debits = credits) | 3 of 3 | 3 of 3 | ties |
| Etyme fee lines = fee arithmetic on the settled amount | settled amount × fee rate | not read | not reached |
