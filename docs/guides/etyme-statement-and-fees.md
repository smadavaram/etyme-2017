# Etyme's own bill to your firm: statement, fee, minimum, payments and refunds

For Owners and Finance at a firm on Etyme: how to read what Etyme bills you, and how it is paid.

## What is on Etyme's bill

Etyme sends one statement a month, in US dollars and counts. It bills its own fees only, never staffing money.

| Line on the statement | What it is | Figure in the code |
|---|---|---|
| Seats | Your tier by team seats, after 60 free days | $49 up to 3 seats, $99 up to 10, $199 up to 25 |
| Client fee | The client's flow fee: 1% of payments settled, capped per contractor | Cap $99, $49 or $25 a contractor |
| Client fee you pay | A client's fee your firm chose to pay | Same as the client's fee |
| Flow fee | The supplier's fee on payments settled | 2% |
| AI credits package | A package of AI credits | The package price |
| Services | Consulting work | As billed |
| Royalty | A royalty line | As billed |
| Tax not yet calculated | Tax is not worked out yet | $0 |

## The client fee cap and the $199 minimum

- The cap is chosen by the contractor's bill rate: $99 at $60 an hour or more, $49 under $60, $25 under $30.
- A rate exactly on a boundary takes the higher band.
- The client fee is at least $199 a cycle, when a contractor was on site on a charged day.
- The fee is earned only on a payment settled through Etyme, with both firms on Etyme.
- Both fees apply only where Etyme is the MSP: the firm that runs the client's program. Elsewhere neither fee is charged (decision 210).

**When several agencies serve one client and one pays the client's fee:** the fee is split by each agency's share of payments settled. The agency that pays covers only its own share, and the client pays the rest.

## What a client's monthly statement carries (B1, B2)

Etyme writes each client's statement the day after its cycle ends, once.

| Line | What it is |
|---|---|
| Team seats | The tier for the seats at the cycle's start. Nothing inside the 60 free days. |
| Client fee | 1% of payments settled, capped per contractor, at least $199 when a contractor who started was on site on a charged day |
| Client fee, later payment | A payment settled after its month was billed: the difference, labeled "[service month YYYY-MM]" |
| Tax not yet calculated | $0.00 |

- Where an agency pays the client's fee, its share goes on the agency's own invoice, not the client's.
- A month that now comes to less than was billed gets a credit note. The billed statement never changes.
- An earlier month is worked out again at the rates in force in that month. A later raise never bills it again.
- A contract nobody activated, or one called off, puts nobody on site. It brings no minimum.
- A month whose fee an agency paid is not worked out again by the job. A person decides it.
- A night the job did not run is caught up: every ended cycle after the last statement is written, oldest first.
- A cycle a rule refuses (a contractor with no bill rate, a refund not split) stops that client's statements until a person fixes it.

## Reminders and the pause

| Day | What happens |
|---|---|
| Due date (30 days after the statement) | Nothing is sent yet. |
| 3 days past due | A first reminder, with how to pay. Nothing is charged. |
| 7 days past due | A second reminder, with how to pay. |
| 14 days past due | New flow for your firm is locked. Paying the invoice lifts it. |

An invoice its credit notes cover in full owes nothing. It gets no reminder and pauses nothing.

Where the pause stops work on screen: **Not live yet.** Today the nightly job lists the paused firms.

## Read your plan and statements

1. Open **Settings › Company › Plan & billing**.
2. The plan panel shows the day you are paid through and the amount due. Only the Owner sees it. Credited shows only where a credit note exists.
3. The table lists each invoice: Invoice, Month, Due, Total, Credited, Amount due, Status.
4. Press **Show statement lines** to see each line. Press **Hide statement lines** to close them.
5. Press **Pay invoice** where an invoice has a pay link.

The Plan & billing statement and Etyme's bill read one price book (`lib/money/pricing-flow`). The statement shows:

| Row | What it says |
|---|---|
| Team seats | Your billable seats today: people on your firm's own email domain who hold a role at your firm, and workers you placed there. People on personal email or a client's domain, clients and viewers are never seats. |
| Tiers | $49.00 up to 3 team seats, $99.00 up to 10, $199.00 up to 25, a month, after 60 free days. No per-seat charge. |
| Flow | The client pays 1% of each active contractor's billed month, capped by bill rate, at least $199 a month. The supplier pays 2% of each payment settled through Etyme. Billed once a cycle. |
| Seat charge this month | Your tier's price. Nothing inside the 60 free days. |
| AI usage | Drawn from prepaid credit packages, only on completed actions. |

### The supplier's flow fee, from the payment (decisions 175, 177, 189)

| Step | What happens |
|---|---|
| The client pays your bill in Etyme | A flow fee of 2% of the amount settled is recorded on your firm, once per bill |
| The bill is paid inside your 60 free days | The fee is recorded at $0.00, and says the 2% starts on day 61 |
| Nobody your firm placed has started work, and it has issued no bill | The 60 free days have not started. The fee is $0.00 and says so |
| The payment is marked as settled outside Etyme | No fee |
| Etyme was not the client's MSP on the day the payment settled | No fee |
| The bill is not in US dollars | No fee is worked out. Etyme bills in US dollars and never converts by guess; a person checks it |
| The cycle ends | One statement lists each flow fee and a $0.00 tax line ("Tax not yet calculated") |
| Every payment in the cycle settled inside your 60 free days | No statement is issued: nothing is owed |

Example: a $4,400.00 bill paid on day 61 or later: flow fee $88.00.

The 60 free days start the day your first contract starts, or the day it was created if that is later. A first bill starts them too. A contract nobody started starts no clock. They never start on the day you signed up (decisions 209, 210).

- The fee reads the day the payment settled: the day the payment provider or Etyme's staff confirmed it, else the day it was recorded.
- The 60 free days never start twice. Once a flow fee is counted from your first own-business day, that day stays your start.

The old per-contractor price list ($19.99, the $1,000 platform fee) is retired (2026-12-09).

| Status badge | Meaning |
|---|---|
| Due | Not paid yet |
| Reported, waiting for Etyme | A payment was reported; Etyme has not confirmed it |
| Paid | Etyme confirmed the payment |
| Credited in full | Credit notes cover the whole invoice |

## Pay a client's fee for them (Owner only)

1. Open the client fee page (`/dashboard/ar/client-fee`). It lists each client and "Who pays the 1%".
2. Press **Pay this client's fee**, or **Client pays its fee** to undo it.
3. Fill **Reason (required)** and save.
4. The screen says: "Saved. You pay this client's fee. Which month it starts from is waiting on a ruling."

Which month a change starts from is **Not live yet**. A change made on or after the first of a month waits for a person to decide that month.

## How a payment becomes Paid

1. Your firm never marks itself paid.
2. A payment from the payment provider is marked Paid only when it matches: same reference, same amount, same currency.
   A bank debit is marked Paid only when the provider says the money arrived, never when the checkout is completed. This holds for a credits package too.
3. Anything else stays "Reported, waiting for Etyme" until Etyme's staff confirm it against the bank's proof.
4. The person who reported a payment never confirms it.
5. Nobody who holds a seat at the invoiced firm confirms its payment, whatever the role (decision 218). The refusal is recorded.

A screen for your firm to report a bank payment is **Not live yet**.

## Refunds and corrections

- An invoice is never edited. A correction is a credit note against it.
- A refund is asked for by one Etyme staff member and approved by a second.
- The person who recorded the payment never approves its refund.
- A refund after a cycle is invoiced comes back as a credit note.
- Credits: "Credits never expire and are not refunded, except where the law requires it."

## What stops you

| The screen says | What to do |
|---|---|
| "Your firm's billing is read by its Owner and Finance." | Ask your Owner, or a seat that reads bills. |
| "Who pays a client's fee is set by the firm's Owner." | Ask your Owner. |
| "Give a reason for the change. It is kept on the record." | Fill the reason. |
| "You can pay the fee only for a client you bill on a contract." | Pick a client you bill. |
| "The payer cannot mark its own payment paid. Report it with its reference, and Etyme confirms it against the bank." | Wait for Etyme's confirmation. |
| "You hold a seat at <firm>, so someone outside it confirms its payment." | Ask a staff member with no seat at that firm to confirm it. |
| "The amount that arrived differs from the amount asked, so staff check it before it is marked paid." | Wait for staff to check it. |
| "This contractor has no bill rate recorded, so the cap cannot be chosen." | Record the bill rate on the contract. |

## Who can do this

| Task | Who |
|---|---|
| See the plan panel | The firm's Owner |
| Read Plan & billing | The Owner and seats that read bills (Finance); never an Admin |
| Pay a client's fee | The firm's Owner |
| Confirm a payment, refuse a report, ask for or decide a refund | Etyme's Superadmin staff only, never one seated at the invoiced firm, two different people for a refund |
