# Bank details, the bank check and masking

For supplier Owners, client Finance and AP clerks: how payment details are entered, checked and kept hidden.

## What Etyme holds

| Item | What is stored |
|---|---|
| Bank account | Bank name, account name, last four digits |
| Routing number | Last four digits only |
| Tax ID | Masked on every reply and bill: dots and the last four |
| Full account number | Never stored |

## Task 1: A supplier enters its payment details

1. Go to **Settings → Payment details** (or **Setup → Bank details** during setup).
2. Enter the legal name that goes on the bill. It is often not your trading name.
3. Choose the payment method: ACH, WIRE or CHECK.
4. Enter the bank name, account name and the last four digits.
5. Save. The screen says "[legal name] saved."

Payments use your default row, else the first one entered.

## Task 2: A supplier changes its bank

1. Edit the details in **Settings → Payment details** and save.
2. A change to the bank, the account or the routing clears every client's check.
3. The screen says: "Bank details changed; your client's Finance checks them again before paying."
4. A change to a label, an address or the default flag clears nothing.

## Task 3: A client checks a supplier's bank

1. Open the held invoice receipt. It reads **Held: bank details not checked**.
2. If you are the seat that checks, it says "Bank details not checked. Check them, then pay."
3. Check the bank, the account name and the last four digits, then confirm.
4. The receipt then says who checked and that the supplier can be paid.

Each client checks for itself. Another client's check never opens your payment.

## Task 4: A client confirms a changed bank by call back

1. After a supplier change, payment to that supplier is held for your company.
2. Your checking seat confirms the change with a call back.
3. Payment opens 72 hours (three days) after the call back.
4. If the supplier's Owner says the change was not theirs, nothing is paid. The supplier enters its details again.

The screen where the call back is recorded: Not live yet in the files this guide was written from.

## What a bill prints

| Payer's standing | The bill prints |
|---|---|
| Checked and open for this payer | The account: bank, name, last four |
| Entered, not checked, or waiting | "Payment details are being confirmed, so no account is printed on this bill yet." |
| Nothing entered | "No payment details are on this bill yet." |

A payment run's file prints only rows that are open for that payer.

## Task 5: An Owner reveals a full tax ID

1. Ask to show the full tax ID on the company or on a set of payment details.
2. Pass a fresh second check.
3. The number shows. The reply is never cached.
4. Every reveal and every refusal is written to the security log. The number is never in the log.

Asking the Owner for a time-limited view: Not live yet. Revealing bank numbers: not possible, since only four digits are stored.

## What stops you

| Sentence | Fix |
|---|---|
| "Payment details are a company's, and you are not signed in at one." | Sign in at your company. |
| "Only the last four digits are stored here. Etyme never holds a full account number — the payment happens in your bank, not in this system." | Enter four digits only. |
| "[name] is on [n] bill(s) already sent. Removing it would leave those bills pointing at nothing." | Keep the row; add a new default instead. |
| "Nobody at [client] pays suppliers yet, so nobody can check their bank details. Give a seat the AP Clerk or Finance role first." | Give a seat that role. |
| "[names] checks a supplier's bank details at [client]." | Ask that person. |
| "[supplier] has not entered its bank details yet, so there is nothing to check. It enters them under Setup → Bank details." | The supplier enters them. |
| "[supplier] changed its bank details, so payment to [supplier] is held. … Payment opens 72 hours after that call back." | Make the call back. |
| "Only an Owner of [company] can show the full tax ID. Ask an Owner to read it to you; asking for a time-limited view in Etyme is not built yet." | Ask an Owner. |
| "Check it is you first: the full number shows only after a fresh second check." | Pass the second check. |
| "There is no full number to show: none was saved, or this deployment cannot open it." | Enter the tax ID again. |

Writing payment details also waits for a verified Owner, refused in a sentence naming that step.

## Who can do this

| Act | Who |
|---|---|
| See payment details | A seat with `invoices.read` |
| Add, change or remove payment details | A seat with `settings.manage`, at a company with a verified Owner |
| Check a supplier's bank | A seat with `payments.record` (the AP clerk or Finance). An Owner holds every permission, so an Owner may check too, and is named last. |
| Confirm a change by call back | The same checking seat |
| Reveal a full tax ID | An Owner of that company, signed in as themselves, after a second check |

Note: the routes read permissions, not role names. An Admin is kept out only where the Admin's role lacks `settings.manage` or `payments.record`.
