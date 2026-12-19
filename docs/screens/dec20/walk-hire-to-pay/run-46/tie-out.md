# Hire to pay, run 46: tie-out from the records

Read from the local database after the walk. Step results are in steps.json beside this file.

| Step | Seat | Result | Detail |
|---|---|---|---|
| 01-job-request | Hiring manager (client) | done on screen |  |
| 02-send-to-supplier | Hiring manager (client) | done on screen | sent from the job request form |
| 03-submission | Supplier owner | DEFECT | no submission on the job after Submit; the form says:  |
| 04-award | Hiring manager (client) | not reached | stopped at 03-submission |
| 05-contract-so-po | Owner, HR, then contract manager (supplier) | not reached | stopped at 03-submission |
| 06-worker-files-week | Worker | not reached | stopped at 03-submission |
| 07-client-approves | Hiring manager (client) | not reached | stopped at 03-submission |
| 08-supplier-accepts | AP & Payroll (supplier) | not reached | stopped at 03-submission |
| 09-bill-drawn | Accounts receivable (supplier) | not reached | stopped at 03-submission |
| 10-bill-sent | Accounts receivable (supplier) | not reached | stopped at 03-submission |
| 11-invoice-receipt | AP clerk (client) | not reached | stopped at 03-submission |
| 12-three-way-check | AP clerk (client) | not reached | stopped at 03-submission |
| 13-payment-run-draft | AP clerk (client) | not reached | stopped at 03-submission |
| 14-payment-run-approved | Second person (client) | not reached | stopped at 03-submission |
| 15-payment-recorded | AP clerk (client) | not reached | stopped at 03-submission |
| 16-etyme-fee | Owner (supplier) | not reached | stopped at 03-submission |
| 17-monthly-statement | Owner (supplier) | not reached | stopped at 03-submission |

Tie-out not read: WALK_TIE_DB not set.
