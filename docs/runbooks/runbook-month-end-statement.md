# Month-end statement and payments

For Etyme's Superadmin: close a month on Etyme's own books and decide payments firms report to Etyme.

Etyme never moves money. There is no automatic charge.

## 1. Write the month's fees

Not live yet. No fee writer runs from a screen or a schedule today. Etyme's own invoices are issued by code (`issueEtymeInvoice`), each once per source key, due in 15 days by default.

A service invoice ($200 an hour to a client, $150 to a partner) goes through the books route only; no button yet.

## 2. Check each tenant's statement

1. Open the Superadmin page (`/dashboard/superadmin`).
2. In the subscriptions panel, press **Open statement** on a firm's row.
3. Read the edition, the trial day, active contractors and what is due.
4. A free user, or an internal proving tenant, reads "Nothing is due."


## 3. Close and lock the month

1. On the Superadmin page, find the panel **Etyme's books**.
2. Pick the **Month**.
3. Read the revenue ledger, the close report and the AI cost reconciliation. A model whose metered cost is more than 2% off the provider's invoice is flagged.
4. Press **Close {month}**, for example **Close 2026-11**.
5. The screen says "{month} is closed." The chip reads **Closed**.

A closed month takes no new entry, invoice or credit note. A correction goes into the current month with a note. Invoices are never edited; a credit note corrects them.

## 4. Confirm reported payments

1. Open **Payments to Etyme** (`/dashboard/invoices/etyme-payments`).
2. The first table lists each reported payment: Invoice, Firm, Amount, Their reference.
3. Check the payment against the bank.
4. Enter the **Bank proof** and the day the bank shows it (YYYY-MM-DD). Confirm.
5. The invoice reads Paid.
6. If the bank shows nothing, enter a **Reason to refuse** and refuse. The invoice reads due again.


| Invoice status | Meaning |
|---|---|
| Due | Issued, not paid |
| Reported | The firm reported a payment; staff have not decided |
| Paid | Staff confirmed it against the bank, or the payment provider matched reference, amount and currency |

## 5. Ask for and decide a refund

1. On **Payments to Etyme**, find the invoice in the **Paid invoices** table.
2. Enter **Refund ($)** and **Reason**. Ask for the refund.
3. The screen says "Refund asked for. Another person approves it."
4. A second staff member opens **Refunds waiting** and decides.

5. On a service invoice, a second person presses **Approve refund**. Nobody approves a refund they asked for, or one on a payment they confirmed. The screen says "Refund approved. A credit note against {number} is issued." The original invoice is never changed: the credit note names it, and Etyme's revenue for the month goes down by the same amount. Etyme does not send the money; send it from the bank as usual.
6. On a month invoice, approval is Not live yet. Its refund also moves the partner's share and the firm's paid-through month, which is not ruled. The row reads **Approval waits on a ruling**.

A second person may refuse any refund; the screen says "Refund refused."

| Refund status | Meaning |
|---|---|
| Waiting | Asked for, not decided |
| Approved | A second person approved it; a credit note was issued against the invoice |
| Refused | A second person refused it |

## 6. Chase at due, pause at 15 days past due

- **Reminder at the due date.** One reminder per invoice, saying how to pay. Nothing is charged. The code exists (`runDunning`). Its schedule is Not live yet.
- **Pause new flow at 15 days past due.** The rule exists in code (`flowPaused`). Nothing calls it yet. Not live yet.

## What stops you

| The screen says | Fix |
|---|---|
| "This is for Etyme's Superadmin only." | Sign in with an address on Etyme's staff list. |
| "Say the month as YYYY-MM." | Pick a month such as 2026-11. |
| "{month} is already closed." | Nothing to do. |
| "{month} is closed. Post it to the current month with a note." | Post the correction to the current month. |
| "Somebody decided {number} a moment ago. Reload to see it." | Reload. |
| "Say the day the bank shows the payment as YYYY-MM-DD." | Enter the day in that form. |
| "Give the payment's reference." | Enter the bank proof. |
| "You reported this payment, so another person confirms or refuses it." | Ask a second staff member. |
| "Only a reported payment is refused." | The invoice is not reported; check its status. |
| "Say why the report is refused." | Fill the reason. |
| "Say why this payment is refunded." | Fill the reason. |
| "{number} was already recorded as paid. Nothing was changed." | Nothing to do. |
| "Only a payment confirmed as paid is refunded." | Confirm the payment first. |
| "A refund is above zero, in whole cents." | Enter a positive amount. |
| "This refund is more than is left of the payment." | Lower the amount. |
| "You asked for this refund, so another person decides it." | Ask a second staff member. |
| "This refund was already decided." | Reload. |
| "This is a month invoice. Its refund would also move the partner's share on that month's receipt and the firm's paid-through month, and how those are matched is not ruled yet, so it is not approved on Etyme. The request stays waiting." | Wait for the ruling. |
| "You recorded this payment, so another person approves its refund." | Ask a staff member who did not confirm the payment. |

## Who can do this

| Who | May |
|---|---|
| Superadmin (Etyme staff list, a real person, not a service) | Read the books and the payment queue (`SUPERADMIN_BOOKS_READ`); close a month, confirm, refuse, ask for a refund (`SUPERADMIN_BOOKS_WRITE`) |
| A second Superadmin | Decide what the first one reported or asked for |
| A firm's own seats | Read only their own statement; never mark their own payment paid |

