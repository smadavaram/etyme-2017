# 199. One accrual ledger; cash basis is a view of it (lead, 2026-12-09)

Asked by Sharath: do we support accrual and cash accounting?

Settled from the record (decisions 196, 197; one ledger per party, 134):
- The ledger is kept on accrual, always: delivery and GR/IR at approval,
  AR at the bill, AP at the invoice receipt (196). One set of books, never two.
- Cash basis is a report view of the same ledger: revenue when the payment
  is received, cost when the payment is made, read from the payment
  postings. A company setting picks which basis its reports and its export
  show (default accrual); the books underneath never change.
- Both views tie: the difference between them is exactly open AR, open AP,
  GR/IR and unbilled at the date, shown as a reconciliation line.
- Built with the accountant pack (A7), after Dec 20. The Dec 20 owner view
  shows earned, cost, margin and owed; cash received and paid join it in A7.
