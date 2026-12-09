# One-time charges and bonus pay

For Accounts Receivable, payroll and Owners: bill a customer once for something that is not hours, and pay an employee a bonus outside the run.

## Two different things

| | One-time charge | Bonus |
|---|---|---|
| Who it is for | The customer, on a bill | Your own W-2 employee, through payroll |
| Where you add it | The contract's sales order | The person's row on the Payroll page |
| How often it moves | Once, on the next bill | Once, on the day you name |
| Needs | `orders.raise` | `payroll.run` |

## Add a one-time charge

1. Open the contract, then its sell line's order panel.
2. Press the **Add a one-time charge** icon.
3. Fill **Charge amount**, **Charge on** and **What it is for**.
4. Press **Add charge**.
5. The panel says: "One-time charge added to SO [number]. It bills once, on the next bill from [day]."

Each charge shows a badge: **Bills from [day]**, then **Billed**.

A new sales order can also bill by one-time charges alone. Pick **One time** as its bill rhythm and name its first charge. Only a sales order offers it, never a purchase order.

## How a charge reaches a bill

- It rides on the next bill drawn on its own sales order, on or after its day.
- A charge dated after today waits, even where the bill covers later days.
- A charge on another sales order waits too. The bill says: "Raise a bill for its day alone."
- The bill line reads "[order] — one-time charge: [what it is for]".
- A charge counts against its own order's amount, and no other order's.
- A withdrawn draft or a voided bill releases the charge. The next bill carries it once.

## Pay a bonus

1. Open **Payroll**.
2. On the person's row, press the **Pay [name] a bonus** icon.
3. Fill **Bonus**, **Paid on** and **Reason, in a sentence**.
4. Press **Record bonus**.

Recording the bonus is its release. It writes:

- a pay stub with no hours, the whole amount and its reason;
- a row on that period's pay file under "Paid already", so the payroll provider never pays it twice;
- a line on the activity log.

Pressing **Record bonus** twice for the same person, day and reason records one bonus. The second press is told it was recorded already.

## Who can have a bonus

| Person's line | Bonus |
|---|---|
| W-2 or contract to hire, paid by your payroll | Yes |
| 1099, paid on their own invoice | No. Add the amount to their next invoice. |
| Corp-to-corp, paid through their company's invoice | No |
| Paid through another firm's invoice | No |

## What stops you

| The sentence | The fix |
|---|---|
| "Say what the one-time charge is for." | Fill **What it is for**. |
| "Keep what the charge is for under 200 characters." | Shorten it. |
| "Give the one-time charge an amount above zero." | Type an amount. |
| "Give the day the charge falls on." | Pick a real day. |
| "A one-time charge goes on a sales order. Put this sell line on one first." | Add the sales order first. |
| "This sales order is [closed or cancelled], so nothing more is charged on it." | Use an open order. |
| "Give the bonus an amount above zero." | Type an amount. |
| "Give the day the bonus is paid." | Pick the day. |
| "A bonus needs its reason in a sentence, such as "For closing the year-end audit early." ..." | Write the reason as a sentence. |
| "[name] is an independent contractor on a 1099 line, paid as a supplier on their own invoice and never through payroll. Add the amount to their next invoice instead." | Add it to their invoice. |
| "[name] has no pay line in force on that day, so there is nothing to pay a bonus on. Check the contract dates." | Pick a day inside the contract. |
| "This assignment has no project order, so a payment against it has nowhere to land. ..." | Put the contract on an order first. |

## Not live yet

- A one-time payment to a supplier on a purchase order.
- Taking a bonus back. An off-cycle payment is always a positive amount.

## Who can do this

| Act | Needs |
|---|---|
| Add a one-time charge | `orders.raise`, on an open sales order |
| Send the bill that carries it | `invoices.issue` |
| Pay a bonus | `payroll.run` |
