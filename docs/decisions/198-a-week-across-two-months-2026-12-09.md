# 198. A week across two months is billed by day (Sharath, 2026-12-09)

Asked: a week that crosses a month end (Mon Nov 30 to Fri Dec 4), where
November's bill was already sent before the week was approved.

Ruled: each day is billed in its own month (SPLIT, as decision 46).
- November's bill not sent yet: the Nov 30 hours go on it.
- November's bill already sent: the Nov 30 hours go on the next bill as a
  separate prior-month line, marked as November work. A sent bill is never
  changed.
- Each day is billed exactly once; the lines of one week total the week.

Needs: InvoiceLine.periodStart and periodEnd, unique on
(timesheetId, sellContractId, periodStart), through etyme-architect.
