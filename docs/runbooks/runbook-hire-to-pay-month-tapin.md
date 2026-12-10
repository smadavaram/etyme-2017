# Running your hire-to-pay month on Etyme: Tapin

For Tapin's Owner, HR, Account Manager and AP & Payroll seats. Tapin employs its people on W-2. An outside payroll provider pays them. Tapin pays once a month, after the month ends.

Every step names the seat, the screen, the button and the sentence you read. The pictures come from the saved screen walk (`scripts/verify/walk-hire-to-pay.mjs`, runs 3 and 4) and the single-form walks in `docs/screens/walk-*`. Each picture has a phone copy beside it, named `-390.png`. The pictures show the walk's own test firms, not a customer.

## The month at a glance

| # | When | Who | Screen | Button |
|---|---|---|---|---|
| 0 | Once | Owner or AP & Payroll | **Settings › Payroll** | **Save payroll** |
| 1 | A client needs somebody | The client's hiring manager | **Jobs** | **Raise job request** |
| 2 | The job arrives | Account Manager | **Jobs** | **Put forward**, then **Submit consultant** |
| 3 | The client chooses | The client's hiring manager | **Submissions** | **Place** |
| 4 | After the award | Owner, then the worker | **Submissions › Terms** | **Set the pay**, then **Yes, I agree these terms** |
| 5 | Before day one | HR | **HR › Contracts** | **Save** on each start check, then **Activate** |
| 6 | Each week | The worker | **HR › Timesheets** | **Save the week**, then **Submit** |
| 7 | Each week | The client | **HR › Timesheets**, or the emailed link | **Approve** |
| 8 | Each week | AP & Payroll | **HR › Timesheets** | **Accept** |
| 9 | Month end | Accounts Receivable | The week, then the bill | **Bill this week**, then **Send** |
| 10 | After month end | AP & Payroll | **Accounting › Payroll** | **Calculate**, **Process**, **Download pay file** |
| 11 | When paid | Accounts Receivable | The bill's page | **Record** |
| 12 | Past due | Accounts Receivable | **Accounting › Receivables › What to send** | **Send all** |
| 13 | Month end | Owner | **Settings › Plan & billing** | **Show statement lines** |

## 0. Set the pay schedule (once)

1. Open **Settings**, then the **Payroll** panel.
2. Under **Pay period**, press **Once a month**.
3. Pick an early **Pay day**, such as the 5th. November is then paid on Dec 5.
4. Pick **Worked out**: how many days before the pay day pay is worked out.
5. Press **Save payroll**.
6. You read: "Saved. Placements recorded from now on take these pay dates."

A separate "days after the month ends" choice is not live yet. The early pay day does the same job.

## 1. The job request (the client's step)

1. The client's hiring manager opens **Jobs** and presses **Raise one**.
2. She fills the title, **Which cost center pays for it**, **Site** and **Remote**, onsite or hybrid.
3. She sets **Background check**: not required (the default), side by side with the I-9, or before the I-9.
4. She picks Tapin as a supplier and presses **Raise job request**. The job reaches Tapin's **Jobs**.

![The job request form](../screens/dec20/walk-hire-to-pay/run-4/01-job-request-form.png)
![The job sent to the supplier](../screens/dec20/walk-hire-to-pay/run-4/02-send-to-supplier.png)

## 2. Put a candidate forward

1. Open **Jobs**. Open the job the client sent.
2. Press **Put forward**.
3. Under **Consultant**, pick the person. Enter the rate.
4. Press **Submit consultant**.
5. Where a rule warns, you read the reason box. Fill **Reason to go ahead** and press **Submit with this reason**.

A person Tapin employs on W-2 is put forward without a bench listing. She is told, not asked. Anybody else needs her bench listing and her yes.

![Jobs at the supplier](../screens/dec20/walk-hire-to-pay/run-4/03-supplier-jobs.png)
![The submission form](../screens/dec20/walk-hire-to-pay/run-4/03-submission-form.png)

## 3. The award (the client's step)

1. The hiring manager opens **Submissions** and presses **Place** on the person.
2. If the work is already under way, she ticks **The work is already under way**.
3. She presses **Place**. The award writes the sales order and its first line together.

![The award form](../screens/dec20/walk-hire-to-pay/run-4/04-award-form.png)
![Placed](../screens/dec20/walk-hire-to-pay/run-4/04-award.png)
See also `docs/screens/walk-award/` and `docs/screens/walk-offer/`.

## 4. The contract: sales order and pay terms

The award gives Tapin the sales order: the bill rate, the rhythm and the net days. Tapin's own W-2 person has no purchase order; payroll pays her.

1. Open **Submissions**, the person, then **Terms**.
2. Tick **Employee of the firm (W2)**. Enter the pay rate.
3. Press **Set the pay**. You read the terms saved.
4. The worker opens the same page and presses **Yes, I agree these terms**.
5. Open **HR › Contracts**. The new contract shows the sales order (SO) and the pay line.

![The terms form](../screens/dec20/walk-hire-to-pay/run-4/05a-terms-form.png)
![The worker agreed](../screens/dec20/walk-hire-to-pay/run-4/05b-worker-agreed.png)
![The contract with its orders](../screens/dec20/walk-hire-to-pay/run-4/05-contract-so-po.png)

## 5. Start checks, then Activate (HR)

A start waits on these (decisions 207 and 209):

- **I-9 Section 1** on file by the first day.
- **I-9 Section 2**, the employer's document check, within 3 business days of the start. Business days are Monday to Friday, without federal holidays. Etyme nudges before the deadline. A lapse blocks and puts a card in the queue.
- **The background check**, where the job asks for one: the provider's verdict word for word, and HR's own decision on it.
- **The degree** the job asks for, verified.
- **Verified years of experience** at the company's minimum (7 by default, a job may raise it). Typed years read "Claimed, not verified".

Steps:

1. Open **HR › Contracts** and open the contract. The drawer reads **Key details**.
2. Each missing check shows its own form. Fill it and press **Save**:
   - **Record the I-9 sections**: **Section 1 completed on**.
   - **HR decides on the background check**: **HR decision on the result**, **Go ahead** or not.
   - **Record verified experience**: **Years verified**.
3. Press **Activate**.

A form is drawn only for a seat that can save it. A refusal names the missing paper, for example:

- "Priya cannot start: Section 1 of her I-9 is not on file. Get it on file, then activate."
- "Priya cannot start: her background check reads Result received, waiting on HR. HR decides, then activate."
- "Priya cannot start: her degree is not verified yet. Verify it, then activate."

![The contract drawer](../screens/dec20/walk-hire-to-pay/run-4/05c-contract-drawer.png)
![HR's start checks](../screens/dec20/walk-hire-to-pay/run-4/05d-hr-start-gate.png)
![A start check saved](../screens/dec20/walk-hire-to-pay/run-4/05d-2-start-fact-saved.png)
See also `docs/screens/walk-i9/` and `docs/screens/walk-activate/`.

## 6–8. Each week: file, approve, accept

1. The worker opens **HR › Timesheets** (or **Your work**) and presses **+ New**.
2. She enters **Hours per day** and presses **Save the week**, then **Submit**.
3. The client's hiring manager presses **Approve**. A client not on Etyme gets **Ask the client to approve by email**: name the approver, press **Send the link**.
4. A client that approved in its own system: under **Approved outside Etyme**, attach it and press **Attach and record the approval**.
5. AP & Payroll presses **Accept** on each week its turn shows.
6. To accept fewer hours: **Accept fewer hours…**, enter the hours and why, then **Accept**. Never more than filed.

One payroll person may attach the client's approval and accept the same week. Nobody approves their own hours.

![The week form](../screens/dec20/walk-hire-to-pay/run-4/06-week-form.png)
![The client approves](../screens/dec20/walk-hire-to-pay/run-4/07-client-approves.png)
![Tapin accepts](../screens/dec20/walk-hire-to-pay/run-4/08-supplier-accepts.png)
See also `docs/screens/walk-timesheet/`.

## 9. Month end: bill the client

1. Open the accepted week, or **Accounting › Receivables**.
2. Press **Bill this week**. The bill takes only accepted hours, at the sales order's rate.
3. A week across the month end: each month's bill takes its own days.
4. The bill reads **Raised, not sent**. Press **Open the bill**, read where it goes, and press **Send**.
5. It reads **Sent, not yet paid**. It is now an open item until a payment clears it.

A mistake on a sent bill: press **Void bill**, pick **Why?**, then **Void and credit in full**. A bill is never edited.

![The bill drawn](../screens/dec20/walk-hire-to-pay/run-4/09-bill-drawn.png)
![Before sending](../screens/dec20/walk-hire-to-pay/run-4/10-bill-before-send.png)
![Sent](../screens/dec20/walk-hire-to-pay/run-4/10-bill-sent.png)
See also `docs/screens/walk-bill/`.

## 10. After month end: payroll file and pay stubs

1. Open **Accounting › Payroll**.
2. Under **Pay period**, pick the month.
3. Read **Weeks held off this pay**. A W-2 week over 40 hours waits until you press **Record as exempt**, or record the person as not exempt.
4. Press **Calculate (n)**. The rows read **Calculated**.
5. Press **Process (n)**. This releases pay and issues the pay stubs.
6. Press **Download pay file**. It holds hours and gross pay.
7. Send the file to the payroll provider. Etyme never moves money.

Process waits for a verified Owner. "Payroll run failed": stop, do not run it again, and tell Etyme support.

![Payroll, first screen of the walk](../screens/walk-payroll-file/01-1440.png)
See also `docs/screens/walk-payroll-file/` (all six pictures).

## 11. When the client pays

1. Open the bill under **Accounting › Receivables**.
2. Under **Record a payment received**, fill **Amount**, **How it was paid** and **Reference**.
3. Press **Record**. The payment clears the open item.

## 12. Overdue reminders (decision 208)

No reminder goes before a bill is due. After it:

| Days past due | What happens |
|---|---|
| 3 | A soft nudge by email to the client's AP contact |
| 7 | A second soft nudge, the hiring manager copied |
| 14 | New submissions to that client pause. A person takes it up. Placed work and billing go on |

1. Open **Accounting › Receivables**, tab **What to send**.
2. Read the list. Press **Send all (n)**.
3. A rung already sent is not sent again. A bill in dispute is left out.
4. A payment that clears the bill lifts the pause.

## 13. Month end: Etyme's statement

1. Open **Settings › Plan & billing**.
2. Read the flow fee: 2% of each payment settled through Etyme.
3. Press **Show statement lines** on the month. Tax reads "not yet calculated".

![The fee](../screens/dec20/walk-hire-to-pay/run-4/16-etyme-fee.png)
![The monthly statement](../screens/dec20/walk-hire-to-pay/run-4/17-statement-open.png)
See also `docs/screens/walk-statement/` and the runbook `runbook-month-end-statement.md`.

## What stops you

| You read | Do this |
|---|---|
| "... cannot start: ... Get it on file, then activate." | Save the missing check, then press **Activate**. |
| "Nobody approves their own hours." | Ask another approver. |
| "Add a billing address under Setup → Addresses, then send the bill." | Add it, then press **Send**. |
| A sentence that says the company needs a verified Owner | The Owner finishes verification. Process waits for it. |
| "A pay file comes from one of your pay periods, so no hour is paid twice. Pick a pay period above." | Pick the month under **Pay period**. |
| "Payroll run failed" | Stop. Do not run it again. Tell Etyme support. |

Guides: "Papers to start", "File and approve a timesheet", "Purchase orders and sales orders", "Bills and credit notes", "Pay schedules and pay periods", "Payroll file and pay stubs", "Your Etyme statement and fees", "Month close".
