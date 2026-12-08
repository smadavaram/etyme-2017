# How money moves: job to timesheet to bill to invoice receipt to payment

For Owners, Finance, AP clerks and account managers at clients and suppliers: how one week of work becomes a bill, an invoice receipt and a payment.

## The four steps

```
Job ──> Submissions ──> Timesheets ──> Invoices
request,  award to       worker files,    supplier sends a bill,
award     first day      manager approves client receives it,
                                          client's own system pays
```

## Three money documents

| Document | Who issues it | Who receives it |
|---|---|---|
| Bill | The firm selling upward (a supplier to its client) | The firm above |
| Invoice receipt | Typed in by the payer, from the bill it received | Its own record |
| Payroll | The employer, for its own W-2 employee | The employee (no order, no bill) |

A supplier's bill is its client's invoice receipt.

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

Each money event books one journal entry, in the same save as the record. A retry never books twice.

| Event | Booked by |
|---|---|
| Payment received against a bill, or on account | The firm it landed with |
| Invoice receipt paid on its own | The payer |
| One line of a payment run paid | The payer |
| Credit note applied | The firm that raised the bill, in the bill's period |
| Invoice receipt typed in | The payer |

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
