# Payment runs and the fresh second check

For Finance, AP clerks and Owners: how to build a payment run, approve it after a second check, send its file, and record it paid.

## What a run is

- A run is a list of invoice receipts to pay. Etyme never moves money.
- The approved run leaves as a file for your own payment system.
- Two people take part. One builds the run; somebody else approves it.
- Each approval needs its own fresh second check.
- When the money has left, you bring back the answer. That is reconciliation, and it is logged.

## 1. Set up your second check (once)

1. Open the **Second check** page (`/dashboard/settings/second-check`).
2. Press **Add a passkey**, and follow your phone or computer.
3. Where a passkey does not work, press **Add an authenticator app**. Enter the six digits under **Code from the app**.
4. Lost your device? An Owner uses **Reset a colleague's second check**. Every Owner and the person are told.

## 2. Build a run

1. Go to **Accounting › Payables**, then the **AP** tab.
2. Choose the **Paying on** date.
3. Read **What would go**: the total, the suppliers and the invoice receipts.
   A typed-in invoice receipt goes in once it passes the three-way check. Nobody approves it first: the match is the approval.
4. Read **Looked at and left out**. Each receipt left out says why.
5. Press **Assemble a draft run**. The run appears under **Runs** as a draft.

## 3. Approve the run

1. A second person opens the draft under **Runs**.
2. They make a fresh second check, then press **Approve it**.
3. The check must be under 5 minutes old, made by them, for this run.
4. One check approves one run.
5. The approved run shows a **checked** badge: "Approved after a fresh second check".

## 4. Download the file

1. Press **Download for your payment system**.
2. To change the columns, press **Choose columns**. Use **Move up**, **Move down** and **Remove**.
3. The file holds the bank name, the account name and the last four digits only.

| Default columns | |
|---|---|
| `etyme_payment_reference`, `supplier`, `supplier_invoice_number` | Which payment it is |
| `etyme_receipt_id`, `order_number` | The invoice receipt and order |
| `amount`, `currency`, `due_date` | What to pay and when |
| `bank_name`, `account_name`, `account_last4` | The checked account |

When you record the run paid, every invoice receipt is checked again. One that no longer passes stops the whole run. So does a supplier whose bank details nobody checked.

## 5. Record it paid

Pick one way, after your system has paid:

- **Paid from your system? Bring back the confirmation.** Upload the file your system wrote.
- **Or one reference for the whole run.** Type it with the day the money left.
- **Paid already? Mark it paid.** Enter your bank's reference and the paid date.

A confirmation file needs these columns (any one name in each row):

| Column | Names it accepts |
|---|---|
| Reference | `etyme_payment_reference`, `etyme_reference`, `reference` |
| Amount | `amount`, `amount_paid`, `paid_amount` |
| Paid date | `paid_date`, `payment_date`, `paid_on` |
| Your reference | `payer_reference`, `bank_reference`, `payment_reference`, `system_reference` |
| Currency (optional) | `currency` |

Each supplier paid is told, in the app and by email where email can leave. At the supplier, the person told is whoever sends its bills, else whoever records its payments.

## What stops you

| The screen says | The fix |
|---|---|
| "You assembled this run, so you cannot also release it. ..." | Ask somebody else to approve it. |
| "Check it is you first: a payment run is approved only after a fresh second check." | Make the second check, then approve. |
| "That second check is more than 5 minutes old. Check again, then approve." | Check again. |
| "That second check already approved another payment run. One check approves one run; check again." | Check again. |
| "Approving a payment run needs a fresh second check, and this deployment does not offer that check yet. ..." | Write to support@etyme.com. |
| "This run was approved without a fresh second check, so nothing leaves on it. ..." | Cancel it and assemble it again. |
| "This run is a draft. Somebody other than whoever assembled it approves it first; ..." | Get it approved, then download. |
| "This run is not released: one invoice receipt in it no longer passes the three-way check. ..." | Cancel the run and assemble it again. |
| "This run is not released. ... Cancel the run and assemble it again without them, or check their details first." | Check the supplier's bank details, or assemble again without them. |
| "[Number] went into another run a moment ago, so this run was not assembled. ..." | Open Payment runs again. The receipt is already in a run. |
| "Enter the reference your bank or payment system gave this payment, then mark it paid." | Type the reference. |
| "Enter the day the money left, then mark it paid." | Type the paid date. |
| "...has not happened yet. A confirmation says the day money left." | A future paid date is refused. Use the real day. |

An unverified Owner also stops approving and paying. The sentence names the step to take.

## Who can do this

| Act | Needs |
|---|---|
| Assemble, approve, download, mark paid | `payments.record` |
| Approve a run, mark it paid | A verified Owner at the company, and a fresh second check to approve |
| Run payroll (`/api/payroll/run`) | `payroll.run`; approving and processing also wait for a verified Owner |
| Reset a colleague's second check | An Owner |

Payroll runs pay your own employees, not suppliers. A payroll run asks for no second check today.

## The payment program (record 205, 2026-12-09)

- **Run date and next run date.** Given both, the proposal takes every open
  item due before the next run date. The next run date is taken by the route
  only; on screen: Not live yet. See "The payment program".
- **What is proposed.** Invoice receipts typed in, and bills suppliers sent through
  Etyme, side by side. Each passes the one payment gate. A blocked receipt, an
  unchecked bank, a week not accepted: each is left out with its reason.
- **Bills sent through Etyme** show in the proposal and are on your books as
  invoice receipts. A draft run holds them beside typed-in receipts. The same
  approval, file, Mark it paid and confirmation pay them, and the supplier is told.
- **The books.** Paid from Etyme's bank file: Dr 2100 Accounts payable / Cr 1210
  Bank clearing per line, then the bank's confirmation clears 1210 into 1200 Cash.
  Paid by your own system: no cash entry; its answer marks the receipt paid.
