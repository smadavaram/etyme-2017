# Invoice receipts, the three-way check, holds and the second approver

For AP clerks, Finance and Owners at clients and primes: how a supplier's invoice is checked, held and paid.

## The three-way check

Etyme checks three things against each other before it pays:

| Leg | What it is |
|---|---|
| Order | The purchase order or work order: the rate, the ceiling, the dates |
| Receipt | The signed timesheet (or the accepted expense or milestone, or a one-time charge on the order) |
| Supplier's invoice | The invoice receipt you record, or the invoice the supplier sent |

There is no "approved for payment" status. Passing the check is the approval.

## The one gate

Every payment goes through one gate, `mayPayInvoiceReceipt`. In order, it asks:

1. Is the invoice submitted, not held, cancelled or already paid?
2. Does it pass the three-way check now?
3. Are the supplier's bank details checked by your company?


## Record an invoice receipt

1. Open **Accounting › Payables**.
2. Press **Record an invoice receipt**.
3. Fill in **Supplier**, **The supplier's invoice number**, **Period from**, **Period to** and the lines.
4. Add each line with **Add a week**, **Add an expense** or **Add a milestone**.
5. Save. The receipt opens with **The three-way check, as it stands now**.

## Record the day an invoice arrived

Either party to the invoice may record it. On "receipt date" terms, it starts the due-date clock.

- A date in the future is refused.
- A date before the invoice was raised is refused.
- A button for this on the invoice page: **Not live yet**. Today it exists only as the route behind the page.

## Waive a failed check

1. On the receipt, find the check that **fails**.
2. Press **Waive with a reason**.
3. Fill in **Why this difference should be paid**. It stays with the receipt for good.
4. Press **Waive with this reason**.

A waiver covers that total only.

### The second approver

An over-bill waiver needs a second person. Two checks are over-bills:

- the quantity check: more hours than were accepted;
- the PO balance check: more than the order has left.

Rules:

- The person who recorded the waiver cannot be the second approver.
- Until a second person agrees, the receipt does not pass.
- Recording the waiver again clears any earlier second approval.
- A button for the second person on the receipt screen: **Not live yet**.
- The same rule holds for a bill a supplier sent through Etyme. On the bill's page, the second person presses **Agree to this exception** on the check. The person who recorded it sees no such button.

### Checks nobody can waive

Duplicates, no approved timesheet, wrong rate, bad line math, wrong header total. Fix the record.

A one-time charge your supplier added to an order is held until your firm agrees it. Agreeing a charge on screen: **Not live yet.**

## Put an invoice on hold

This applies to an invoice a supplier sent through Etyme. A hold button on the invoice page: **Not live yet**. The rules below are what the hold does once it is used.

- Only the firm that pays may hold an invoice, and it must say why.
- You can hold an invoice that is submitted or part paid.
- The supplier is told: "[Your firm] put bill [number] on hold: [reason]. Nothing is paid on it until they lift the hold."
- Lifting the hold returns the invoice to submitted. It can then be paid once it passes the check.

## A bill sent to you through Etyme

When a supplier sends you a bill through Etyme, it is your invoice receipt as it arrives. You do not type it in.

| What | Your books |
|---|---|
| The bill arrives | Dr 2160 GR/IR / Cr 2100 Accounts payable, at the hours you accepted |
| Billed rate differs from the order | The difference goes to 5910 |
| Billed hours differ from the hours accepted | The difference goes to 5920 |
| You pay it from the bill's own page | Dr 2100 Accounts payable / Cr 1200 Cash |
| The supplier voids the bill | The entry is reversed |

The entry is dated the day the bill arrives. If that month is closed, it is dated the first day of the next open month.

## Pay an invoice receipt

1. Open the receipt.
2. Press **Pay**.
3. Fill in **Paid on**, **How it was paid** and **Reference**.
4. Press **Pay [amount] to [supplier]**.

If the bank is not checked, compare the shown details with the supplier's proof. Press **They match: record the check**.

## Rules worth knowing

- **A week your company has not accepted blocks the receipt.** Accept the week first.
- **The 0.5% hours tolerance decides what is raised to a person.** It never decides what is paid. Payment needs the accepted hours at the contract rate.
- **No PO:** if the client requires a PO, the check fails without one. An invoice without a PO, approved first by the engagement owner: **Not live yet**.
- **A bank change holds payment.** Your company confirms it by call back. Payment opens 72 hours later.

## What stops you

| The screen says | The fix |
|---|---|
| "Invoice [number] has not been submitted yet. Your supplier sends it through the three-way check first; it can be paid once it has." | Wait for the supplier to submit it. |
| "Invoice [number] is on hold. Lift the hold on its page first, then pay it." | Lift the hold. |
| "Invoice [number] does not pass the check now: [what fails]. Fix it or record an exception with a reason on its page, then pay it." | Fix the record, or waive with a reason. |
| "[Firm] has not accepted [person]'s week of [date]. Accept it first, then pay this invoice." | Approve the timesheet. |
| "It counts once a second person, not [name], agrees to it." | A second person agrees. On a bill sent through Etyme: **Agree to this exception** on the bill's page. On a typed-in receipt the button is **Not live yet**. |
| "[Supplier] changed its bank details, so payment to [supplier] is held." | Confirm by call back. Wait 72 hours. |
| "Say why. This travels with the invoice receipt, and the next person to read it will be an auditor." | Give a reason of five or more letters. |
| "Say why it is on hold. The supplier and the next AP clerk to open it will read it." | Give a hold reason. |
| "Only the AP clerk, or whoever pays invoices, can put a payment on hold. Ask whoever runs accounts payable." | Ask for that role. |

## Who can do this

| Task | Who |
|---|---|
| Record an invoice receipt | AP & Payroll, Finance or AP clerk |
| Waive a check | A seat with `payments.record` |
| Put on hold or lift a hold | A seat with `payments.record`, at the firm that pays |
| Pay | A seat with `payments.record` |
| Second approver | Any permitted seat except the person who waived |

## Payment block (record 205, 2026-12-09)

- Posting a receipt clears GR/IR into the supplier's payable at the PO rate times
  the accepted hours. A rate difference goes to 5910, an hours difference to 5920.
- Past the 0.5% tolerance, the receipt is posted with a **payment block** and its
  reason. No run proposes it, and it cannot be paid from its own row either:
  "Pay" refuses with code `PAYMENT_BLOCKED` until the block is released.
- **Release it** with a reason (the screen button is not built yet; the route is
  `POST /api/ap/bills/:id/release-block`). Your role must pay invoices, and you
  must not be the person who posted the receipt: somebody else releases it. It is then
  an open item due. No "approved" step exists.
- **GR/IR at month end** is a list by PO and person of what was received and not
  yet invoiced (`grirByOrderAndPerson`). It posts nothing.

## A week across two months (record 198)

- One week split across a month end sits on two lines. Each line reads the
  hours signed on its own days: 8 h signed for the November day, 32 h for the
  December days. The receipt reads **40 h signed, 40 h billed**, and **1 week**.
- People and weeks are counted by the person's record, never by name. Two people
  with the same name are two people.
- Where your cut cannot be priced to one line's days, the check reads the whole
  week's approved hours, as before. Each such case is flagged in the activity log
  for a ruling (decision 209, item 12).
- A line with no service period, or one covering the whole week, reads the
  whole week as signed.
