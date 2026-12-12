# Hire to pay, run 25: tie-out from the records

Read from the local database after the walk. Step results are in steps.json beside this file.

| Step | Seat | Result | Detail |
|---|---|---|---|
| 01-job-request | Hiring manager (client) | DEFECT | locator.fill: Timeout 30000ms exceeded. |
| 02-send-to-supplier | Hiring manager (client) | not reached | stopped at 01-job-request |
| 03-submission | Supplier owner | not reached | stopped at 01-job-request |
| 04-award | Hiring manager (client) | not reached | stopped at 01-job-request |
| 05-contract-so-po | Owner, HR, then contract manager (supplier) | not reached | stopped at 01-job-request |
| 06-worker-files-week | Worker | not reached | stopped at 01-job-request |
| 07-client-approves | Hiring manager (client) | not reached | stopped at 01-job-request |
| 08-supplier-accepts | AP & Payroll (supplier) | not reached | stopped at 01-job-request |
| 09-bill-drawn | Accounts receivable (supplier) | not reached | stopped at 01-job-request |
| 10-bill-sent | Accounts receivable (supplier) | not reached | stopped at 01-job-request |
| 11-invoice-receipt | AP clerk (client) | not reached | stopped at 01-job-request |
| 12-three-way-check | AP clerk (client) | not reached | stopped at 01-job-request |
| 13-payment-run-draft | AP clerk (client) | not reached | stopped at 01-job-request |
| 14-payment-run-approved | Second person (client) | not reached | stopped at 01-job-request |
| 15-payment-recorded | AP clerk (client) | not reached | stopped at 01-job-request |
| 16-etyme-fee | Owner (supplier) | not reached | stopped at 01-job-request |
| 17-monthly-statement | Owner (supplier) | not reached | stopped at 01-job-request |

Tie-out not read: WALK_TIE_DB not set.
