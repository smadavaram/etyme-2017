# Purchase orders and sales orders on a contract

For account managers, contract managers and Finance: how an order and its lines hold the rates and terms you bill and pay on.

## How an order is built

One document, a header and its lines.

| Part | What it holds |
|---|---|
| Header (the order) | The two firms, the authorized amount (the ceiling), dates and terms |
| Sell line | One person at one rate, billed to the customer |
| Buy line | One person at one rate, paid to a supplier |

| You are | You read it as | Short |
|---|---|---|
| The buyer, who raised it | Purchase order | PO |
| The seller, who bills on it | Sales order | SO |
| Neither firm | Work order | WO |

- The sales order on a sell line holds the customer's agreed rates and bill plan. Bills draw from it.
- Your purchase order on a buy line holds the supplier's rates and pay terms. Supplier payments draw from it.
- Neither side reads the other side's order.

## A W2 line has no order

A buy line that employs the person (W2 or 1099) takes no purchase order. Payroll, or their own invoice, pays it. The screen says: "[Name] is paid by payroll or on their own invoice on this line, so it takes no purchase order."

## Raise a purchase order

1. Open **Accounting › Payables**, then the **POs** tab. A supplier finds **POs** under **Contracts**.
2. Press **Raise one**. The panel **Raise a purchase order** opens.
3. Give the number your Finance team will recognize.
4. Pick the supplier, and give the authorized amount and the dates.
5. Set the bill rhythm and the net days, or leave them to the agreement.
6. If a term differs from your agreement, give the reason.
7. Save.

## Add an order to a contract line (+ Add)

**Not live yet.** The rule and the route are built. No screen draws the **+ Add** icon yet.

What the route does today:

1. On a sell line, it offers **Add sales order**. The customer raises it to your firm.
2. On a buy line to a supplier, it offers **Add purchase order**. Your firm raises it to the supplier.
3. You pick an open order, or add a new one.
4. The line's copy of the rhythm and net days is set to match the order. The dates are never changed.
5. The plan shows as badges, such as "Monthly" and "Net 30".

## Add a one-time charge to a sales order

A one-time charge is a fixed sum on a sales order: a set-up fee, a laptop, a background check passed through.

1. Open the contract. On the sell line's sales order, press the **+** icon, **Add a one-time charge**.
2. Give the **Charge amount**, the day under **Charge on**, and **What it is for**.
3. Press **Add charge**.

- The charge bills once, on the next bill drawn on its own sales order from that day.
- Where nothing else is due, the bill holds the charge alone.
- The bill carries exactly the amount on the sales order. Any other amount fails the check.
- A charge counts against its own order's amount. A charge over what is left is not drafted.
- A charge on a closed or cancelled order is not billed.
- A purchase order is never one time.

## Agreed rates and terms

- **The agreement comes first.** Terms are read through one door (`termsFor`). The agreement between the two firms is read first, then the order, then the line.
- A term the order does not state is the agreement's.
- A term stated differently needs a recorded reason. Without one, the save is refused.
- Where the two firms signed no agreement, the order is their agreement.

## Order dates beside a line

The order's dates are shown beside a line and never applied to it. A line keeps its own start and last day.

## What stops you

| The screen says | Fix |
|---|---|
| "A purchase order needs the number your finance team will recognize" | Type the number. |
| "A purchase order needs an authorized amount above zero" | Give an amount above zero. |
| "A purchase order cannot end before it starts" | Fix the end date. |
| "Say which supplier this authorizes" | Pick the supplier. |
| "We could not find that client. Add them from Companies first; they do not need to be on Etyme." | Add the client under **Network › Companies**. |
| "[Number] already exists — it authorizes [amount] to [supplier]." | Use a new number, or use that order. |
| A sentence naming each term that differs from the agreement | Give the reason the terms differ. |
| "No purchase order of yours with that id. Only the company that raised one can change it." | Ask the firm that raised it. |
| "This line is already on an order." | Nothing to add. |
| "This line names no customer, so there is nobody to give it a sales order." | Name the customer on the line. |
| "[Number] is closed, so nothing more can be paid on it. Raise a new one to [supplier]." | Raise a new order. |
| "[Short] [ref] is in [currency] and this line is in [currency], so its ceiling could not apply. Pick an order in [currency], or add a new one." | Pick an order in the line's currency. |

If you record an order for a client that is on Etyme, you are refused. The order is the client's to raise. The sentence names who at the buyer may raise it.

## Who can do this

| Act | Permission |
|---|---|
| See orders | `invoices.read` |
| Raise or change an order | `orders.raise` |
| Add an order to a line | `orders.raise` |

A refusal to record an order for another firm is logged before it is sent.
