# Running your hire-to-pay month on Etyme: a supplier billing clients

For the second live tenant: a supplier that bills its clients for its people's hours. Its people may be its own W-2 employees, or come from a sub-vendor on a purchase order. The client's own steps are shown too, so you know what you wait on.

Every step names the seat, the screen, the button and the sentence you read. The pictures come from the saved screen walk (`scripts/verify/walk-hire-to-pay.mjs`, runs 3 and 4) and the single-form walks in `docs/screens/walk-*`. Each picture has a phone copy beside it, named `-390.png`. The pictures show the walk's own test firms, not a customer.

## The month at a glance

| # | When | Who | Screen | Button |
|---|---|---|---|---|
| 0 | Once | Admin | **Settings › Setup → Addresses** | Add a billing address |
| 1 | A client needs somebody | The client's hiring manager | **Jobs** | **Raise job request** |
| 2 | The job arrives | Account Manager | **Jobs** | **Put forward**, then **Submit consultant** |
| 3 | The client chooses | The client's hiring manager | **Submissions** | **Place** |
| 4 | After the award | Owner or contract manager | **Submissions › Terms**, **HR › Contracts** | **Set the pay** or the purchase order |
| 5 | Before day one | HR | **HR › Contracts** | **Save** on each start check, then **Activate** |
| 6 | Each week | The worker | **HR › Timesheets** | **Save the week**, then **Submit** |
| 7 | Each week | The client | **HR › Timesheets**, or the emailed link | **Approve** |
| 8 | Each week | Your timesheets seat | **HR › Timesheets** | **Accept** |
| 9 | Bill day | Accounts Receivable | The week, then the bill | **Bill this week**, then **Send** |
| 10 | A sub-vendor bills you | AP clerk | **Accounting › Payables › AP** | **They match: record the check** |
| 11 | Pay day | AP clerk, then a second person | **Accounting › Payables › Payment runs** | **Assemble a draft run**, **Approve it**, **Mark it paid** |
| 12 | Payroll day | AP & Payroll | **Accounting › Payroll** | **Calculate**, **Process**, **Download pay file** |
| 13 | The client pays | Accounts Receivable | The bill's page | **Record** |
| 14 | Past due | Accounts Receivable | **Accounting › Receivables › What to send** | **Send all** |
| 15 | Month end | Owner | **Settings › Plan & billing** | **Show statement lines** |

## 0. Before the first bill (once)

1. The Admin opens **Settings**, then **Setup → Addresses**, and adds a billing address. No bill is sent without it.
2. The Owner finishes verification. Payment runs and payroll wait for a verified Owner.

## 1. The job request (the client's step)

1. The client's hiring manager opens **Jobs** and presses **Raise one**.
2. She fills the title, **Which cost center pays for it**, **Site** and **Remote**, onsite or hybrid.
3. She sets **Background check**: not required (the default), side by side with the I-9, or before the I-9.
4. She picks you as a supplier and presses **Raise job request**.

![The job request form](../screens/dec20/walk-hire-to-pay/run-4/01-job-request-form.png)
![The job sent to the supplier](../screens/dec20/walk-hire-to-pay/run-4/02-send-to-supplier.png)

## 2. Put a candidate forward

1. Open **Jobs**. Open the job the client sent.
2. Press **Put forward**.
3. Under **Consultant**, pick the person. Enter the rate.
4. Press **Submit consultant**.
5. Where a rule warns, fill **Reason to go ahead** and press **Submit with this reason**.

Your own W-2 employee needs no bench listing; she is told, not asked. A sub-vendor's person needs her bench listing and her yes.

![Jobs at the supplier](../screens/dec20/walk-hire-to-pay/run-4/03-supplier-jobs.png)
![The submission form](../screens/dec20/walk-hire-to-pay/run-4/03-submission-form.png)

## 3. The award (the client's step)

1. The hiring manager opens **Submissions** and presses **Place** on the person.
2. She presses **Place** in the dialog. The award writes the order and its first line together.

![The award form](../screens/dec20/walk-hire-to-pay/run-4/04-award-form.png)
![Placed](../screens/dec20/walk-hire-to-pay/run-4/04-award.png)
See also `docs/screens/walk-award/` and `docs/screens/walk-offer/`.

## 4. The contract: sales order and purchase order

- **The sales order (SO)** is the client's side: the bill rate, the rhythm and the net days. It comes from the award.
- **The purchase order (PO)** is your side toward a sub-vendor: the rate you pay it. Your own W-2 person has no PO; payroll pays her.

1. Open **Submissions**, the person, then **Terms**.
2. For your own employee: tick **Employee of the firm (W2)**, enter the pay rate, press **Set the pay**.
3. For a sub-vendor's person: enter the buy terms and press **Send the terms**.
4. The worker presses **Yes, I agree these terms**.
5. Open **HR › Contracts**. The contract shows the SO and, where there is one, the PO.

Terms follow the agreement between each pair. An order differs only with a recorded reason.

![The terms form](../screens/dec20/walk-hire-to-pay/run-4/05a-terms-form.png)
![The worker agreed](../screens/dec20/walk-hire-to-pay/run-4/05b-worker-agreed.png)
![The contract with its orders](../screens/dec20/walk-hire-to-pay/run-4/05-contract-so-po.png)

## 5. Start checks, then Activate (HR)

A start waits on these (decisions 207 and 209):

- **I-9 Section 1** on file by the first day.
- **I-9 Section 2** within 3 business days of the start (Monday to Friday, without federal holidays). Etyme nudges first. A lapse blocks.
- **The background check**, where the job asks for one: the provider's verdict word for word, and HR's decision.
- **The degree** the job asks for, verified.
- **Verified years of experience** at the minimum (7 by default).

1. Open **HR › Contracts** and open the contract. The drawer reads **Key details**.
2. Fill each start check shown and press **Save**: **Record the I-9 sections**, **HR decides on the background check**, **Record verified experience**.
3. Press **Activate**.

A refusal names the missing paper: "Priya cannot start: her degree is not verified yet. Verify it, then activate."

![The contract drawer](../screens/dec20/walk-hire-to-pay/run-4/05c-contract-drawer.png)
![HR's start checks](../screens/dec20/walk-hire-to-pay/run-4/05d-hr-start-gate.png)
![A start check saved](../screens/dec20/walk-hire-to-pay/run-4/05d-1-start-fact-saved.png)
See also `docs/screens/walk-i9/`, `docs/screens/walk-insurance/` and `docs/screens/walk-activate/`.

## 6–8. Each week: file, approve, accept

1. The worker opens **HR › Timesheets**, presses **+ New**, enters the hours and presses **Save the week**, then **Submit**.
2. A client on Etyme presses **Approve**.
3. A client not on Etyme: open the week, then **Send the link**. Or attach its approval and press **Attach and record the approval**.
4. Your seat presses **Accept** when it is your turn. A sub-vendor's week is accepted rung by rung, the client first.

![The week form](../screens/dec20/walk-hire-to-pay/run-4/06-week-form.png)
![The client approves](../screens/dec20/walk-hire-to-pay/run-4/07-client-approves.png)
![You accept](../screens/dec20/walk-hire-to-pay/run-4/08-supplier-accepts.png)
See also `docs/screens/walk-timesheet/`.

## 9. Bill the client

1. Open the accepted week and press **Bill this week**, or raise it from **Accounting › Receivables**.
2. The bill carries accepted, unbilled hours at the SO rate, plus expenses and milestones.
3. It reads **Raised, not sent**. Press **Open the bill**, then **Send**.
4. It reads **Sent, not yet paid**. It is an open item until a payment clears it.
5. A mistake on a sent bill: **Void bill**, pick **Why?**, then **Void and credit in full**.

![The bill drawn](../screens/dec20/walk-hire-to-pay/run-4/09-bill-drawn.png)
![Before sending](../screens/dec20/walk-hire-to-pay/run-4/10-bill-before-send.png)
![Sent](../screens/dec20/walk-hire-to-pay/run-4/10-bill-sent.png)
See also `docs/screens/walk-bill/`.

## 10. The invoice receipt from a sub-vendor

1. Open **Accounting › Payables**, tab **AP**. The sub-vendor's invoice arrives, or press **Record an invoice receipt**.
2. Open it. The three-way check runs: the PO, the signed week, the invoice.
3. Where the bank details are new, call the sub-vendor back and press **They match: record the check**.
4. A difference past the tolerance holds the receipt with its reason. Releasing a hold is route only for now.

![The invoice receipt](../screens/dec20/walk-hire-to-pay/run-4/11-receipt-open.png)
![The bank check](../screens/dec20/walk-hire-to-pay/run-4/12-bank-checked.png)
![The three-way check](../screens/dec20/walk-hire-to-pay/run-4/12-three-way-check.png)
See also `docs/screens/walk-invoice-receipt/` and `docs/screens/walk-confirm-payment/`.

## 11. The payment run

1. Open **Accounting › Payables**, tab **Payment runs**.
2. Choose **Paying on**. Read **What would go** and **Looked at and left out**.
3. Press **Assemble a draft run**.
4. A second person makes a fresh second check (**Code from your authenticator app**), then presses **Approve it**.
5. Press **Download for your payment system**. Pay from your own bank. Etyme never moves money.
6. Back on the run, fill **Your payment reference** and **Paid on**, and press **Mark it paid**.

![The draft run](../screens/dec20/walk-hire-to-pay/run-4/13-payment-run-draft.png)
![The second check](../screens/dec20/walk-hire-to-pay/run-4/14-second-check.png)
![Approved](../screens/dec20/walk-hire-to-pay/run-4/14-payment-run-approved.png)
![Paid](../screens/dec20/walk-hire-to-pay/run-4/15-payment-recorded.png)
See also `docs/screens/walk-payment-run/`.

## 12. Payroll for your own W-2 people

1. Open **Accounting › Payroll** and pick the **Pay period**.
2. Clear **Weeks held off this pay**: **Record as exempt**, or record the person as not exempt.
3. Press **Calculate (n)**, then **Process (n)**. Process issues the pay stubs.
4. Press **Download pay file** and send it to your payroll provider.

See `docs/screens/walk-payroll-file/` and `docs/screens/walk-payroll-semimonthly/`.

## 13. When the client pays

1. Open the bill under **Accounting › Receivables**.
2. Under **Record a payment received**, fill **Amount**, **How it was paid** and **Reference**.
3. Press **Record**. The payment clears the open item.

## 14. Overdue reminders (decision 208)

No reminder goes before a bill is due. After it:

| Days past due | What happens |
|---|---|
| 3 | A soft nudge by email to the client's AP contact |
| 7 | A second soft nudge, the hiring manager copied |
| 14 | New submissions to that client pause. A person takes it up. Placed work and billing go on |

1. Open **Accounting › Receivables**, tab **What to send**.
2. Press **Send all (n)**. A rung already sent is never sent twice.
3. A payment that clears the bill lifts the pause.

## 15. Month end: Etyme's statement

1. Open **Settings › Plan & billing**.
2. Read the flow fee: 2% of each payment settled through Etyme.
3. Press **Show statement lines** on the month.

![The fee](../screens/dec20/walk-hire-to-pay/run-4/16-etyme-fee.png)
![The monthly statement](../screens/dec20/walk-hire-to-pay/run-4/17-statement-open.png)
See also `docs/screens/walk-statement/` and `runbook-month-end-statement.md`.

## What stops you

| You read | Do this |
|---|---|
| "... cannot start: ... Get it on file, then activate." | Save the missing check, then press **Activate**. |
| "Sending a bill needs a seat that sends bills: Accounts Receivable, Finance or Admin." | Ask your Owner for that seat. |
| "You assembled this run, so you cannot also release it. ..." | Ask somebody else to approve it. |
| "Check it is you first: a payment run is approved only after a fresh second check." | Make the second check. |
| "That second check is more than 5 minutes old. Check again, then approve." | Check again. |
| "This run is not released. ... Cancel the run and assemble it again without them, or check their details first." | Check the bank details first. |

Guides: "Papers to start", "Purchase orders and sales orders", "File and approve a timesheet", "Bills and credit notes", "Invoice receipts and the check", "Payment runs", "The payment program", "Payroll file and pay stubs", "Your Etyme statement and fees", "Month close".
