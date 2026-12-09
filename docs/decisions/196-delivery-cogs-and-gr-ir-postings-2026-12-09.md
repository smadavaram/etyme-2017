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

## Built 2026-12-09 (M8), and the lead's readings of the table

- A firm that buys the hours and sells them on (a prime) books one cost per
  acceptance: Dr COGS on its sales order / Cr GR/IR. That entry is both its
  sales-side delivery and its PO-side goods receipt; booking both would count
  the cost twice. An end client books Dr Contract labor (5050) / Cr GR/IR.
- The entries are derived from the order postings each acceptance already
  writes (`lib/money/acceptance-journal`), so the books and the margin screen
  read one source. A seller's REVENUE posting books nothing at acceptance;
  revenue is booked when the bill is sent.
- Employer burden stays a margin estimate and books no entry. Employer taxes
  are booked at payroll release, only from the provider's figures; until then
  gross goes Dr Accrued wages / Cr Payroll clearing (2400).
- Invoice receipt: quantity variance = (hours billed - hours accepted) x the
  PO rate the receipt was valued at (5920); the rest is price variance (5910).
  Weeks with no goods receipt on the books (booked before M8) go to Contract
  labor and the line says so.
- New accounts: 2160 GR/IR, 2250 Sales tax payable, 2400 Payroll clearing,
  2410 Net pay payable, 2420 Withholdings payable, 4900 Sales deductions,
  5050 Contract labor, 5910 and 5920 variances.
- A voided bill reverses its revenue entry (the void's own credit note books
  nothing, as before, so it is not reversed twice).
- Reports gains Books (owner) and Journal (accountant). A client reads its own
  Journal, never Books, because a client's Reports never shows a margin.
- Not yet: a schema column for the sell and buy line on `JournalLine` (the line
  is derived from the posting at read time); existing journal rows from
  before M8 are not rebuilt.
