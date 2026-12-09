# 201. Unbilled revenue is the timesheet's "inventory"; milestones hold cost as WIP (lead, 2026-12-09)

Asked by Sharath: what is the equivalent of inventory for a timesheet on a
sales order or project, as an enterprise ERP treats it?

Settled from 196, 199 and 200:
- Hourly (time and materials) lines: the approved, unbilled week is the
  stock. It sits as Unbilled revenue (1150) at hours x the sales order rate
  (200). The bill moves it to AR. Cost goes straight to expense at approval.
  No work-in-process account.
- Milestone and fixed-fee lines (milestone-only lines exist): cost accrued
  before the milestone is accepted is held as work in process
  (Dr WIP / Cr the cost) and moved to cost when the milestone is accepted
  and billed, so margin does not swing month to month. After Dec 20, with
  the accountant pack (A7); Tapin's first lines are hourly W-2.
- Results analysis by percent of completion is not built; a fixed-fee
  project that needs it is asked about first (money arithmetic).
