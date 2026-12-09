# How money moves: job to timesheet to bill to invoice receipt to payment

For Owners, Finance, AP clerks and account managers. How one week of work becomes a bill, then a payment.

## The four steps

```
Job ──> Submissions ──> Timesheets ──> Invoices
request   award          worker files     supplier bills
award     first day      manager approves client pays
```

## Three money documents

| Document | Who issues it | Who receives it |
|---|---|---|
| Bill | The firm selling upward (a supplier to its client) | The firm above |
| Invoice receipt | Typed in by the payer, from the bill it received | Its own record |
| Payroll | The employer, for its own W-2 employee | The employee (no order, no bill) |

What a supplier sends as a bill, its client records as an invoice receipt.

## Who issues what at each rung

1. The worker files the week once. Only the worker files hours.
2. The client's hiring manager approves the week. Nobody approves their own hours.
3. Each supplier below accepts the same week, in turn.
4. Each rung bills only the hours the rung above accepted, at its own sell rate.
5. Where a firm buys the rung below, the same hours are its cost, at its own buy rate.
6. The employer's acceptance is the pay at the bottom rung.

## Whole cents

- Every amount is a whole number of cents, in its own currency.
- Two currencies are never added or compared. A document in another currency is named by number and left out.

## One ledger row per money event

Each money event books one journal entry, in each firm's own books, in the same save as the record where it can. A retry never books twice. Every entry balances. Records 196, 197, 200 and 203.

| Event | Sales side (the firm selling the hours) | PO side (the firm buying the hours) |
|---|---|---|
| Week approved or accepted | Revenue earned: Dr Unbilled revenue 1150 / Cr Revenue 4000, at the hours times the sales order rate, on the sell line | Own W-2: Dr Consultant pay 5000 / Cr Accrued wages 2150. Bought from a supplier (the client too): Dr Contract labor 5050 / Cr GR/IR 2160, at the PO rate times the hours accepted. On the buy line and the person, never the sales order |
| Acceptance withdrawn or corrected | The same lines swapped, then a new entry. Never an edit | Same |
| Bill sent | Dr Receivable 1100 / Cr Unbilled revenue 1150 (tax to Sales tax payable 2250). Revenue is never credited twice | — |
| Bill voided | The bill's entry swapped: back to unbilled, ready to bill again | — |
| Invoice receipt typed in | — | Dr GR/IR 2160 / Cr Payable 2100. A difference goes to Purchase quantity variance 5920 (hours) or Purchase price variance 5910 (rate) |
| Payment received | Dr Bank 1200 / Cr Receivable 1100 | — |
| Supplier paid, or a payment run line | — | Dr Payable 2100 / Cr Bank 1200 |
| Credit note applied | Dr Sales deductions 4900 / Cr Receivable 1100, in the bill's period | — |
| Payroll released | Dr Accrued wages 2150 / Cr Payroll clearing 2400 (gross). Split into net pay 2410, withholdings 2420 and employer taxes 2200 only from the payroll provider's figures | — |
| Month end | GR/IR 2160 is the accrual: accepted, not yet invoiced | Same |

Partial acceptance books only the hours accepted. A firm in the middle books both lines for one week. Its revenue posts when the firm above accepts. Its cost posts when it accepts the firm below. An entry is dated the day worked while that month is open. A closed month moves it to the first open month. Employer burden stays a margin estimate and books no entry; employer taxes come from the provider.

**Every entry carries its assignment**, derived from the record, never typed: firm (whose books), client, order, line, person, period.

**The hire-to-pay walk checks these entries on the records** (`scripts/walk-world/tie-out.mjs`, decision 203).

- Unbilled at approval, and AR from unbilled at the bill.
- The cost on the buy line and the person.
- GR/IR cleared by the receipt.
- Paid by Etyme's bank file: AP to Bank clearing 1210, then to Bank 1200. Every entry must balance. Its table is `tie-out.md` beside each run's screenshots.
- The service period split (decision 198): each day billed once, in its own month. Each bill line carries its own service period.
- Etyme's fee: 2% of the payment settled through Etyme, read off Etyme's own invoice to the supplier.
- The statement: Etyme's invoice to the supplier carries the fee, and its lines add up to its total.

A row the walk did not reach reads "not reached", never "ties".

## Two views of the ledger

Both under **Accounting › Reports**, for a seat that reads margin. A client reads its own Journal only.

| Tab | For | Shows |
|---|---|---|
| Books | The owner | Earned, cost of the hours, margin, owed to you, you owe suppliers, accepted not invoiced yet, wages owed. Badges: Margin under target, Invoiced above accepted hours. No debits or credits |
| Journal | The bookkeeper or accountant | Every entry: date, event, person, client, order, line, period, its lines (Dr/Cr, account), amount, balance check. GR/IR at month end. Exports as CSV |

## Etyme never moves money

1. Go to **Accounting › Payables**. The AP clerk reads the invoice receipts.
2. The three-way check compares the hours, the invoice receipt and the contract rate.
3. The AP clerk approves a payment run of what matched.
4. Download the run as a file. Your own payment system pays from it.
5. Bring back the confirmation. Each supplier is told it was paid.

A supplier raises bills under **Accounting › Receivables** (the Bills page).

## Words on an order

| Word | Means |
|---|---|
| Authorized | The order's ceiling |
| Billed | Bills sent on the order, plus invoice receipts the payer typed in and did not cancel |
| Left | Authorized minus Billed. Below zero reads as overdrawn |
| Drafted, not sent | Bills drafted or raised and not sent. Never inside Billed: nobody was asked for this money yet |

## What the records hold for the ERP-style rules (records 198, 203, 205)

The columns are in place; the screens that use them come with their own packages.

| Rule | Where it is kept |
|---|---|
| A bill line says which days it bills; one day is billed once per sell line | Bill line: service period start and end |
| A closed month takes no posting; it posts in the first open month, keeping the date worked | Company: books closed through; every close and reopen is logged with who and why |
| An invoice receipt past tolerance is blocked from payment until a person releases it | Invoice receipt: block reason, blocked at, released by, released at |
| A payment run takes open items due before the next run date; a person may leave one out | Payment run: run date, next run date; each item: left out, by whom, why |
| Expense types are the company's own list, each with an account (default 5200), receipt-above amount, cap, rate, billable default and taxable flag | Expense types, per company |
| When an expense is paid back: billed to a client, when the client pays; billed to nobody, on approval. Either can be switched | Company settings |
| How suppliers and payroll are paid: Etyme's file or the company's own system | Company settings |

## The money loop (one placement, one period)

A loop walks seven states, one at a time, never back: timesheet owed, timesheet received, reconciled, invoiced, payment pending, paid not confirmed, confirmed and closed. It opens from **Accounting › Payroll › Timesheet to payment**, for a seat that holds `payroll.read`.

1. Open the period. A period that has not begun cannot open.
2. Move one state forward. Receiving the timesheet, invoicing and paying each ask the amount a person states.
3. Where two stated amounts disagree, the loop goes to disputed. A decision opens with an owner.
4. Once the decision is recorded, the loop returns, and the amount is stated again.

Etyme works out none of these amounts, and the loop sends nothing.

## What stops you

| The screen says | Fix |
|---|---|
| "Nobody approves their own hours." | Another person approves the week. |
| "No line on this invoice is backed by an approved timesheet or expense" | Get the week approved first. Nobody can waive this. |
| "PO-… has $… left; this invoice is $…, over by $…" | Raise the order, or a named person gives a reason. |
| "Raising a bill is for the Owner here. Ask them." (names the roles that may) | Ask a seat that holds bill rights. |
| "An amount is a whole number of cents, zero or more." | Enter whole cents. |
| "Say the amount's currency as its three-letter code, such as USD." | Add the currency code. |
| "A month moves one state at a time and never back. From … the next state is …." | Choose the next state. |
| "This month is disputed. It moves again once its decision is recorded." | The decision owner records the decision. |
| "This month cannot close while its amounts disagree. …" | Settle the disputed amount. |
| "… has not begun. It can be started from …." | Wait for that day. |

## Who can do this

| Act | Permission the route checks |
|---|---|
| Send a bill | `invoices.issue` |
| Read the money loop | `payroll.read` |
| Move a money loop | `payroll.read` and `payroll.run` |

AP & Payroll never issues a bill.
