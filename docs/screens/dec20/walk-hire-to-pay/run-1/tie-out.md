# Hire to pay, run 1: tie-out from the records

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
| 09-bill-drawn | Accounts receivable (supplier) | done on screen | cmxfrcohl02v9zb28w2b7p037 |
| 10-bill-sent | Accounts receivable (supplier) | done on screen |  |
| 11-invoice-receipt | AP clerk (client) | done on screen | IN_GW8FES_001 arrived: IN_GW8FES_001 Tecwyn Inc. $4,400.00 Jan 4 Submitted |
| 12-three-way-check | AP clerk (client) | done on screen | matches · 40 h signed, 40 h billed Ask Tecwyn Inc. |
| 13-payment-run-draft | AP clerk (client) | DEFECT | no Paying on field: 2 invoice receipts open, $12,000.00. $7,600.00 of that is past its due date. These are the invoices your suppliers sent you. Open one below  |
| 14-payment-run-approved | Second person (client) | not reached | stopped at 13-payment-run-draft |
| 15-payment-recorded |  | not reached | stopped at 13-payment-run-draft |
| 16-etyme-fee |  | not reached | stopped at 13-payment-run-draft |
| 17-monthly-statement |  | not reached | stopped at 13-payment-run-draft |

| What | Expected | Record | Verdict |
|---|---|---|---|
| SO bill rate (sell line) | $110.00/h typed at award | $110.00 | ties |
| Buy line pay rate (W2 terms) | $70.00/h typed on terms | $70.00 | ties |
| Invoice line rate = SO rate | $110.00 | $110.00 | ties |
| Invoice line rate differs from buy rate | not $70.00 | $110.00 | ties |
| Hours billed = accepted week | 40 | 40 | ties |
| Line amount = hours × rate | $4400.00 | $4400.00 | ties |
| Bill total = sum of lines | $4400.00 | $4400.00 | ties |
| Three-way: line to contract | cmxfrb13z02p2zb28mt43y4zv | cmxfrb13z02p2zb28mt43y4zv | ties |
| Three-way: line to the approved and accepted week | cmxfrbvza02trzb28twujcv1r | cmxfrbvza02trzb28twujcv1r | ties |
| Bill plan MONTHLY / SPLIT: hours dated inside the bill period 2026-12-01 to 2026-12-05 | 32 h | 40 h billed | **does not tie** |
| Bill due = period end + net days | 30 days after 2026-12-05 | 2027-01-04 | ties |
| Payment run holds the receipt | $4400.00 | no run | not reached |
| Etyme fee lines = fee arithmetic on the settled amount | settled amount × fee rate | nothing settled | not reached |
| Journal entries for this bill (sent) | an entry per money step, debits = credits | 0 entries, Dr $0.00 Cr $0.00 | **does not tie** |
