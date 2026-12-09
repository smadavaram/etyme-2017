# 196. Delivery (COGS) on the sales side, GR/IR on the PO side (Sharath, 2026-12-09)

Sharath, on the ledger entries drawn from the code: "Almost all your accounting
entries are wrong." Then: "Won't there be a delivery posting every time
timesheet is approved" and "Delivery/cogs posting on sales side and GR/IR
posting on the PO side."

The accounting model, one approval event at a time, in each firm's own books:

| Event | Sales side (the firm selling the hours) | PO side (the firm buying the hours) |
|---|---|---|
| Week approved / accepted | Delivery: Dr COGS (labor, on the sales order) / Cr GR/IR (sub-supplied) or Cr Accrued wages (own W-2) | Goods receipt: Dr Contract labor (cost center or sales order) / Cr GR/IR |
| Bill / supplier invoice | Dr AR / Cr Revenue | Dr GR/IR / Cr AP; any difference is a variance, never absorbed |
| Payment | Dr Bank / Cr AR | Dr AP / Cr Bank |
| Approval withdrawn | Reversal of the delivery posting, then a new one | Reversal of the receipt, then a new one |
| Correction | Credit note: Dr Revenue (or sales deductions) / Cr AR | Supplier credit memo |
| W-2 payroll | Payroll clears Accrued wages: Dr Accrued wages + Dr Employer taxes / Cr Net pay payable / Cr Withholdings / Cr Employer taxes payable | — |
| Month end | GR/IR balance is the accrual for delivered, not yet invoiced | Same |

Rules: one posting per approval event at accepted hours × the rate in force
on each day worked (PO rate on the buy side); partial acceptance posts only
accepted hours; never an edit, always a reversal; every entry tagged with
whose books it is in. Replaces the code's current postings (supplier
invoice to Accrued wages, payroll Dr Accrued wages / Cr Cash, no delivery
posting at approval), which are a known money defect until rebuilt.
