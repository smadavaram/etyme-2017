# Billing: bills, orders and the Etyme fee

For Accounts Receivable, AP, Finance and Owners at a supplier or a client.

Etyme records money. It never moves it. Your own bank pays and receives.

## Where things are

| What | Where |
|---|---|
| Bills you send, money you receive | **Accounting › Receivables** |
| Invoices you receive, payment runs | **Accounting › Payables** |
| Purchase orders (a supplier) | **HR › Contracts**, the **POs** tab |
| Purchase orders (a client) | **Accounting › Payables** |
| Etyme's own bill to you | **Settings › Plan & billing** |

## One order, two names

A client calls its order a purchase order. The supplier sees the same order as a sales order. The contract's sell line shows it under **Sales order**.

## Raise a bill from a sales order (supplier)

1. Open **Accounting › Receivables**.
2. Press **+ Raise a bill**.
3. Under **Who and which weeks**, pick the placement.
4. Fill in **Period start** and **Period end** if you need a set period.
5. Press **Raise a bill**.
6. Etyme adds the accepted weeks, expenses, accepted milestones and one-time charges. The bill takes its order from the contract.
7. The bill reads **Raised, not sent**.

A bill carries only weeks the firm above accepted.

[Screenshot: Raise a bill, 1440 and 390]

## Send a bill

1. Open the bill. The page says where it goes.
2. Press **Send**. The bill reads **Sent, not yet paid**.
3. To send it again, press **Send again**. This waits five minutes after the last send.

Your firm needs a billing address first, under **Setup → Addresses**.

Sending needs Accounts Receivable, Finance or Admin.

Printing a bill as a PDF from a button is not yet available.

## Record money received

1. Open the bill.
2. Under **Record a payment received**, fill in **Amount**.
3. Pick **How it was paid**: ACH, Wire, Check, Credit Card or Other.
4. Fill in the **Reference**.
5. Press **Record** and the amount.

Money that came in without a bill: open **Accounting › Receivables**, the **AR** tab, and use **Place against this bill**.

## Correct a sent bill

1. Open the bill.
2. Press **Void bill**.
3. Pick a reason under **Why?**.
4. Press **Void and credit in full**.

The bill keeps its number and reads **Void**. A credit note covers its full total. Its weeks can be billed again.

A draft nobody was sent is withdrawn instead, with **Withdraw**.

## Raise a purchase order (client)

1. Open the purchase orders page.
2. Press **Raise one**.
3. Fill in **Number your finance team will recognize**, **Supplier** and **Authorized amount**.
4. Add **Runs until (optional)** if the order ends.
5. Press **Raise it**.

## Record an order you were given (supplier)

1. Open **HR › Contracts**, the **POs** tab.
2. Press **Record an order you were given**.
3. Fill in the order's details and a reason.
4. Press **Record it**.

## Record a supplier's invoice (client or prime)

1. Open **Accounting › Payables**.
2. Press **Record an invoice receipt**.
3. Fill in the **Supplier**, the contractor, the supplier's invoice number, and the received and due days.
4. Add lines with **Add a week**, **Add an expense** or **Add a milestone**.
5. Press **Check it**.
6. Press **Record it**, or **Record it as held**.

A bill a supplier sent through Etyme appears by itself under **Bills sent to you through Etyme**.

## The three-way check

Etyme checks the order, the accepted hours and the supplier's invoice against each other.

1. Open the receipt. Read **The three-way check, as it stands now**.
2. If a check fails and the difference should be paid, press **Waive with a reason**.
3. Fill in why, then press **Waive with this reason**.

## Pay one receipt

1. On the receipt, press **Pay**.
2. Fill in **Paid on**, **How it was paid** and the reference.
3. Press **Pay** with the amount and the supplier's name.

This records a payment your bank already made.

## Pay many at once with a payment run

1. Open **Accounting › Payables** and the **Payment runs** view.
2. Set **Paying on**.
3. Press **Assemble a draft run**.
4. Read **What would go** and **Looked at and left out**.
5. A second person opens the run under **Runs** and presses **Approve it**. They pass a fresh second check first.
6. Press **Download for your payment system**. Pay from your bank.
7. Bring the bank's confirmation back under **Paid from your system? Bring back the confirmation**. Press **Mark what it names as paid**.
8. Or press **Mark it paid** under **Paid already? Mark it paid**.

The person who assembled a run cannot also approve it. Approving pays nothing. Nothing is paid until the run is marked paid.

[Screenshot: Payment runs, 1440 and 390]

## The Etyme fee when Etyme is the MSP (supplier)

Etyme charges the supplier a flow fee on a payment settled through Etyme. It is charged only when all of these hold:

1. The client's bill is paid in Etyme.
2. Both firms are on Etyme.
3. Etyme is the client's MSP on the day the payment settled.
4. The bill is in US dollars.

| Case | Fee |
|---|---|
| Inside your 60 free days | $0.00 |
| After the 60 free days | 2% of the amount settled |
| Paid outside Etyme | None |
| Another MSP, or no MSP | None |

Example: a $4,400.00 bill paid after your free days carries an $88.00 fee.

## The Etyme fee when Etyme is the MSP (client)

Etyme charges the client a fee under the same rule. It applies only when all four conditions above hold, Etyme as the client's MSP included.

| Case | Fee |
|---|---|
| Inside the client's 60 free days | $0.00 |
| After the 60 free days | 1% of what each contractor billed in the cycle |
| Cap per contractor a cycle, bill rate $60.00 an hour or more | $99.00 |
| Cap per contractor a cycle, bill rate $30.00 to $59.99 | $49.00 |
| Cap per contractor a cycle, bill rate under $30.00 | $25.00 |
| Minimum a cycle, once any contractor is active | $199.00 |
| Another MSP, or no MSP | No fee and no minimum. Only the seat price applies. |

A supplier can pay this fee for its client. The client then pays nothing. See **Pay a client's fee for them**, below.

## Read Etyme's bill to you

1. Open **Settings › Plan & billing**.
2. Read **Statements**.
3. Press **Show statement lines** to see each line.
4. Press **Pay invoice** where an invoice has a pay link.

The Owner and Finance read this page. An Admin does not.

Reporting a bank payment to Etyme from this page is not yet available.

## Pay a client's fee for them (supplier Owner)

1. Open **Accounting › Receivables**, the **AR** tab.
2. Press **Who pays each client's fee**.
3. Fill in **Reason (required)**.
4. Press **Pay this client's fee**. To undo it, press **Client pays its fee**.

Only the Owner sets this.

## Refunds

Refunds of Etyme's fees are not yet available.

## What stops you

| What the screen says | What to do |
|---|---|
| "Add a billing address under Setup → Addresses, then send the bill." | Add the address, then send. |
| "Sending a bill needs a seat that sends bills: Accounts Receivable, Finance or Admin." | Ask your Owner for that seat. |
| "Order … has … left and this bill would be …, over by …. …" | Ask your customer to raise the order, or bill fewer weeks. |
| "Bill … was sent a few minutes ago. …" | Wait five minutes. |
| "Recording what a supplier has invoiced belongs to whoever pays them — …" | Ask AP, Finance or an AP clerk. |
| "You assembled this run, so you cannot also release it…" | Ask a second person to approve it. |
| "Your firm's billing is read by its Owner and Finance." | Ask one of them. |
| "Who pays a client's fee is set by the firm's Owner." | Ask your Owner. |
