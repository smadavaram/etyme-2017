# Hire to pay, run 1: tie-out from the records

Read from the local database after the walk. Step results are in steps.json beside this file.

| Step | Seat | Result | Detail |
|---|---|---|---|
| 01-job-request | Hiring manager (client) | done on screen |  |
| 02-send-to-supplier | Hiring manager (client) | done on screen | sent from the job request form |
| 03-submission | Supplier owner | done on screen | John Martinez at $110/h |
| 04-award | Hiring manager (client) | done on screen |  |
| 05-contract-so-po | Owner, HR, then contract manager (supplier) | done on screen | SO $110/h monthly net 30; pay $70/h W2; start gate (HR): Record verified experience: (no sentence) / HR decides on the background check: (no sentence) |
| 06-worker-files-week | Worker | done on screen | 40.0 h, week of 2026-11-29 |
| 07-client-approves | Hiring manager (client) | done on screen |  |
| 08-supplier-accepts | AP & Payroll (supplier) | done on screen |  |
| 09-bill-drawn | Accounts receivable (supplier) | done on screen | cmxhqf0b100agl5glnjeqf1vh |
| 10-bill-sent | Accounts receivable (supplier) | done on screen |  |
| 11-invoice-receipt | AP clerk (client) | DEFECT | the sent bill IN_1XIKB1_001 is not on the client's Payables |
| 12-three-way-check | AP clerk (client) | not reached | stopped at 11-invoice-receipt |
| 13-payment-run-draft | AP clerk (client) | not reached | stopped at 11-invoice-receipt |
| 14-payment-run-approved | Second person (client) | not reached | stopped at 11-invoice-receipt |
| 15-payment-recorded | AP clerk (client) | not reached | stopped at 11-invoice-receipt |
| 16-etyme-fee | Owner (supplier) | not reached | stopped at 11-invoice-receipt |
| 17-monthly-statement | Owner (supplier) | not reached | stopped at 11-invoice-receipt |

Tie-out not read: WALK_TIE_DB not set.
