# 200. W-2 wages accrue on the buy side; the sales order only charges the customer (Sharath, 2026-12-09)

Sharath: "Charged to sales order is on the billing side where you charge
customer. To payroll W2 - it should be accrued wages on the buy side."

Corrects the wording of 196 (which put "Dr COGS on the sales order / Cr
Accrued wages" under the sales side):

| Line | At approval | Later |
|---|---|---|
| Sell line (sales order) | Charges the customer only: Dr Unbilled revenue 1150 / Cr Revenue 4000, always (the ledger is accrual, 199) | Bill: Dr AR 1100 / Cr Unbilled 1150 (revenue is not credited twice) |
| Buy line, own W-2 | Dr Consultant pay 5000 / Cr Accrued wages 2150, tagged to the buy line and the person | Payroll: Dr Accrued wages 2150 / Cr Payroll payable 2400 at gross |
| Buy line, supplier (PO) | Dr Contract labor / Cr GR/IR 2160 | Invoice: Dr GR/IR / Cr AP, variance to 5910/5920 |

A cost is never charged to the sales order; it sits on the buy line. The
sales order and the buy line meet only in margin reports (decision 197).
The code already posts W-2 to 5000 / 2150; what changes is the line each
posting is tagged to and every word that called it "COGS on the sales order".

Found on review (lead, 2026-12-09): the code accrues the W-2 and supplier
cost at approval but posts revenue only when the bill is sent. Cost then
lands a period before its revenue and margin reads low for approved,
unbilled work. Fixed in the next run: revenue earned posts at approval,
the bill moves it from unbilled to AR, a void or credit note reverses
from AR, and a withdrawn approval reverses the unbilled entry.
