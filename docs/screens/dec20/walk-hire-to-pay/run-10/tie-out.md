# Hire to pay, run 10: tie-out from the records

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
| 09-bill-drawn | Accounts receivable (supplier) | done on screen | cmxib7hjv00jr12jalhpa8dkr |
| 10-bill-sent | Accounts receivable (supplier) | done on screen |  |
| 11-invoice-receipt | AP clerk (client) | done on screen | IN_W989TB_001 arrived: IN_W989TB_001 Tecwyn Inc. $4,400.00 Dec 28 Submitted |
| 12-three-way-check | AP clerk (client) | done on screen | matches · 40 h signed, 40 h billed Ask Tecwyn Inc. |
| 13-payment-run-draft | AP clerk (client) | done on screen | draft run cmxib7yr000l512ja56vslj3e |
| 14-payment-run-approved | Second person (client) | done on screen | CLIENT_OWNER, after a fresh second check |
| 15-payment-recorded | AP clerk (client) | done on screen | USD $9,200 · 2 invoice receipts paid assembled by Lena Ortiz approved by Walk Owner paid on Dec 11, 2026 Confirmed paid by Lena Ortiz on 2026-12-11, payer’s |
| 16-etyme-fee | Owner (supplier) | done on screen | no flow fee on the settled $4400.00: no MSP seat at the client (decision 210) |
| 17-monthly-statement | Owner (supplier) | DEFECT | SETUP: closing the cycle was refused (409): {"error":{"code":"REFUSED","message":"Nothing settled in this cycle, so there is no flow fee to state."}} |

Tie-out not read: WALK_TIE_DB not set.
