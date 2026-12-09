# Hire to pay, run 1: tie-out from the records

Read from the local database after the walk. Step results are in steps.json beside this file.

| Step | Seat | Result | Detail |
|---|---|---|---|
| 01-job-request | Hiring manager (client) | done on screen |  |
| 02-send-to-supplier | Hiring manager (client) | done on screen | sent from the job request form |
| 03-submission | Supplier owner | done on screen | John Martinez at $110/h |
| 04-award | Hiring manager (client) | done on screen |  |
| 05-contract-so-po | Owner, then contract manager (supplier) | done on screen | SO $110/h monthly net 30; pay $70/h W2 |
| 06-worker-files-week | Worker | DEFECT | no + New button to file a week |
| 07-client-approves | Hiring manager (client) | not reached | stopped at 06-worker-files-week |
| 08-supplier-accepts | AP & Payroll (supplier) | not reached | stopped at 06-worker-files-week |
| 09-bill-drawn | Accounts receivable (supplier) | not reached | stopped at 06-worker-files-week |
| 10-bill-sent | Accounts receivable (supplier) | not reached | stopped at 06-worker-files-week |
| 11-invoice-receipt | AP clerk (client) | not reached | stopped at 06-worker-files-week |
| 12-three-way-check | AP clerk (client) | not reached | stopped at 06-worker-files-week |
| 13-payment-run-draft | AP clerk (client) | not reached | stopped at 06-worker-files-week |
| 14-payment-run-approved | Second person (client) | not reached | stopped at 06-worker-files-week |
| 15-payment-recorded | AP clerk (client) | not reached | stopped at 06-worker-files-week |
| 16-etyme-fee | Owner (supplier) | not reached | stopped at 06-worker-files-week |
| 17-monthly-statement | Owner (supplier) | not reached | stopped at 06-worker-files-week |

| What | Expected | Record | Verdict |
|---|---|---|---|
| SO bill rate (sell line) | $110.00/h typed at award | $110.00 | ties |
| Buy line pay rate (W2 terms) | $70.00/h typed on terms | $70.00 | ties |
| Invoice line rate = SO rate | $110.00 | — | not reached |
| Invoice line rate differs from buy rate | not $70.00 | — | not reached |
| Hours billed = accepted week | — | — | not reached |
| Line amount = hours × rate | — | — | not reached |
| Bill total = sum of lines | $0.00 | — | not reached |
| Three-way: line to contract | cmxg05zbn03y8zb28wyqmjx2h | — | not reached |
| Three-way: line to the approved and accepted week | — | — | not reached |
| Payment run holds the receipt | — | no run | not reached |
| Journal: delivery at approval (supplier books) Dr COGS / Cr Accrued wages | $0.00 (0 h × $70) | 0 entries, Dr COGS $0.00 Cr $0.00 | not reached |
| Journal: goods receipt at approval (client books) Dr Contract labor / Cr GR/IR | $0.00 (0 h × $110) | 0 entries, Dr 5050 $0.00 Cr 2160 $0.00 | not reached |
| Journal: AR at bill (supplier books) Dr AR / Cr Revenue | — | 0 entries, Dr 1100 $0.00 Cr 4000 $0.00 | not reached |
| Journal: invoice receipt clears GR/IR (client books) Dr GR/IR / Cr AP | Dr 2160 $0.00, GR/IR left $0.00 | 0 receipt record(s), 0 entries, Dr 2160 $0.00 Cr 2100 $0.00, GR/IR left $0.00 | not reached |
| Journal: payment (client books) Dr AP / Cr Bank | — | no run | not reached |
| Journal: every entry balanced (debits = credits) | 0 of 0 | 0 of 0 | **does not tie** |
| Etyme fee lines = fee arithmetic on the settled amount | settled amount × fee rate | not read | not reached |
