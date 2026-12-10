# Send a bill, and void a bill with a credit note

For Accounts Receivable and Owners at suppliers, primes and MSPs: raise a bill, send it, and correct it.

## Before you start

- A bill carries only weeks the firm above accepted. A week still waiting or on hold is left off, with a sentence.
- Your firm needs a billing address under Setup → Addresses. Without it, no bill is sent.

## Raise and send a bill

1. Open **Accounting › Receivables**. This is the Bills page.
2. Raise the bill for the engagement. Etyme adds the accepted, unbilled weeks, expenses and milestones.
3. The bill now reads **Raised, not sent**. A bill Ask Etyme drafted reads **Drafted, not sent**.
4. Open the bill. The page says where it goes before you press anything.
5. Press **Send**. The bill reads **Sent, not yet paid**.

## Send a bill again

1. Open a bill that reads **Sent, not yet paid** or **Part paid**.
2. Press **Send again**. Within five minutes of the last sending, it is refused.

## Withdraw a draft

Use this only for a bill nobody has been sent.

1. Open the draft bill.
2. Press **Withdraw**.
3. Say why. Your reason goes on the trail with your name.
4. Its weeks can be billed again from the Bills page.

## Void a sent bill with a credit note

A sent bill is the customer's document too, so it is never deleted.

1. Open the bill. It must read raised, sent, on hold or disputed, with nothing paid.
2. Press **Void bill**.
3. Pick a reason under **Why?**.
4. For "Something else — say what", write at least one sentence.
5. Press **Void and credit in full**.

The bill keeps its number and total and reads **Void**. One credit note for the whole total sits against it. Every week, expense and milestone on it can be billed again.

## Withdraw or void

| Bill reads | What you do |
|---|---|
| Drafted, not sent | Withdraw |
| Raised, not sent | Void |
| Sent, not yet paid | Void |
| On hold at the payer | Void |
| Disputed by the payer | Void |
| Part paid, Paid | Neither. Refunds are not live yet. |

## One-time charges on a bill

- A one-time charge rides on the next bill drawn on its own sales order.
- A charge on another sales order waits. The bill says so: "Raise a bill for its day alone."
- The check holds the line to the amount on the sales order.
- A withdrawn draft, or a voided bill, releases its charge. The next bill carries it once.

## Over the order

A bill over its order's amount is not drafted. A second approver for it: **Not live yet.**

## What stops you

| Sentence | Fix |
|---|---|
| "Add a billing address under Setup → Addresses, then send the bill." | Add the address, then press Send. |
| "Sending a bill needs a seat that sends bills: Accounts Receivable, Finance or Admin." | Ask your Owner for that seat. |
| "[Name] sends this bill. Ask Etyme drafted it on your authority, so you send it only where nobody else at the firm sends bills." | Ask that person to send it. |
| "Bill [number] is still a draft." | Raise it first. |
| "This bill does not match its timesheets or purchase order: …" | Fix the week or the order, then send. |
| "Order [number] has [amount] left and this bill would be [amount], over by [amount]. …" | Ask your customer to raise the order, or bill fewer weeks. |
| "Those weeks are on draft bill [number], which has not been sent. Send it or withdraw it." | Send or withdraw that draft. |
| "Bill [number] has been sent, so it cannot be withdrawn. A sent bill is corrected with a credit note." | Void it instead. |
| "Bill [number] has been raised, so it is not a draft and cannot be withdrawn." | Void it instead. |
| "Say why bill [number] is being withdrawn, so whoever reads the trail knows." | Write the reason. |
| "Bill [number] is a draft nobody has sent. Withdraw it instead." | Press Withdraw. |
| "Bill [number] has money received against it, so it cannot be voided. Paying a customer back is a refund, and refunds are not built yet." | No fix today. |
| "Bill [number] already has a credit note against it. Voiding it on top of that is not ruled yet, so credit the rest instead." | Issue a credit note for the rest. |
| "Bill [number] carries tax on a line. Voiding a taxed bill is not ruled yet, so credit it instead." | Issue a credit note. |
| "Bill [number] names no agreement and no order, so once voided nobody could read it. Issue a credit note against it instead." | Issue a credit note. |
| "Pick why bill [number] is being voided." | Pick a reason. |
| "Say in a sentence why, when the reason is something else." | Write ten characters or more. |
| "This bill was sent a moment ago by somebody else." | Reload. It is already sent. |

## Overdue bills: open items and reminders (decision 208)

A sent bill is an open item on the customer. A payment clears it. Nothing marks a bill paid by changing the bill.

| Day past due | What happens |
|---|---|
| Before the due date | Nothing. Only an overdue bill is chased |
| Day 3 | First reminder, a soft nudge to the customer's AP contact |
| Day 7 | Second reminder, a soft nudge, the hiring manager copied |
| Day 14 | New work with that customer is paused. No more letters; an account manager owns it |
| A payment clears the bill | The pause lifts by itself |

While paused, a new submission to that customer is refused: "New work for [customer] is paused: bill [number] is 14 days past due. A payment that clears it lifts the pause." Work already done is never stopped and keeps billing.

Payables work the same way: an invoice receipt is an open item until the payment run's bank reference clears it.

## Who can do this

| Act | Needs |
|---|---|
| Raise a bill | `invoices.issue` |
| Send, send again | `invoices.issue`, at the firm that raised the bill |
| Withdraw a draft | `invoices.issue` |
| Void a bill | `invoices.issue` |

A bill Ask Etyme drafted for an Owner is sent by another seat holding `invoices.issue`. The Owner sends it only where nobody else does.

## Service periods and closed months (decision 205 items 3 and 4)

| Case | What happens |
|---|---|
| A week crosses a month end, the earlier month's bill not sent | Each day goes on its own month's bill. |
| The earlier month's bill already sent | Not live yet: the late day going on the next bill as its own line. The sent bill never changes. |
| Days after the bill's period end | They wait for the next bill. |
| A posting dated in a closed month | It books on the first day of the first open month; the day worked stays on the posting. |

- Every bill line carries `servicePeriodStart` and `servicePeriodEnd`.
- Finance or the Owner closes a month, or reopens the last closed one with a reason. See "Month close".
- A screen for it: Not live yet. The route is `POST /api/settings/posting-periods`.
