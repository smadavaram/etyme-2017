# 205. Build all the first release needs; no hypercare backlog (Sharath, 2026-12-09)

"I don't want to focus on hyper care post 20th - so build all we need for first release test
and then push for sales."

Ruling (lead, from the record): everything a firm needs to run its first hire-to-pay month on
Etyme is built and proven before Dec 13, not left for after Dec 20. That pulls in:
- the money path end to end: invoice receipt booked and paid through the payment run, bank
  clearing wired (Etyme file and ERP paths), decision 198's split by day, a books-closed-through
  date per company (decision 203 row 3);
- every screen gap the walks found (insurance upload, timesheet days, bill Send, receipt week
  choice, payment run, payroll period row), the M7 buttons, absorb, confirm payment, refund;
- expenses: the company list of expense types and decision 203's pay-back timing (billable
  paid back when the client pays, the rest on approval);
- the audit's serious findings (one price list, shared-document links) and the pay-date duplicates;
- the user runbooks for Tapin and the second tenant (DOC3) and the missing guides (DOC2).
Still after the release, because they need an outside party: live ERP and payroll-provider
connections, an outside expense-pay or payables service, company cards.
After the release test passes, the work turns to sales.

## Resolve them the way an enterprise ERP does (Sharath, 2026-12-09)

1. Invoice receipt = invoice verification: posting it clears GR/IR into the supplier's payable
   (Dr 2160 / Cr 2100) at the PO rate x accepted hours; a price or quantity difference goes to
   5910 / 5920. A difference past tolerance sets a payment block with its reason; a person
   releases it. Posted and unblocked is "open item due". No separate "approved" status.
2. Payment run = the ERP payment program: pick the run date and next run date; the proposal
   takes every open item due before the next run date, not blocked, bank confirmed; the
   proposal can be edited (exclude with a reason); a second person approves; the run posts
   Dr 2100 / Cr 1210 per supplier and writes the bank file; the bank statement import clears
   1210 into 1200. On the ERP path the open items go out as a file and the ERP's answer clears them.
3. Billing by service period: each bill line carries the service period it covers; the bill
   run takes accepted days up to the period end; a day whose month's bill was already sent goes
   on the next bill as its own line with its own service period. Nothing already sent changes.
4. Posting periods: each company has open and closed months. A posting dated in a closed month
   is posted in the first open month, keeping the date worked as the document date. Finance or
   the Owner closes a month; reopening is logged.
5. GR/IR at month end is listed by PO and person as the accrual; nothing extra is posted.
6. Expense types map to a GL account in a company table, as the ERP's expense-type-to-account
   mapping; the default list is a starting set.
