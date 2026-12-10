# 191. The Dec 20 first release is frozen — 2026-12-08

Sharath's voice rulings, 08:14–08:26 MT, relayed by Pax. Answers Forge's
"Shall I freeze this scope and start on Dec 9?" with yes.

1. Scope frozen. IN: money integrity (12 days), Etyme billing (8), papers (5),
   Tapin first payroll (4), safety (5), proof (8), release (3): 45 agent-days.
   OUT until after Dec 20: enterprise sign-in for client firms, penetration
   test, connectors and accounting feed, Websites, Trainings, Pods, proposals,
   the makeover, every other missing item.
2. Rhythm: build complete by Dec 12–13. Dec 14–19 is validation and live
   training of Tapin's and the second live tenant's operators (walkthroughs
   and runbooks, not the Trainings module). Release Dec 20 on Sharath's word only.
3. First firms: Tapin (a whole hire-to-pay month, its Dec 27 payroll on the
   release) and the second live tenant. Etyme bills both.
4. The three billing cases are closed with Forge's recommendations:
   - One $199 minimum per client per month, on the tenant's record, split
     between supplying agencies by settled billing share; an absorbing agency
     pays only its own slice, on its own statement, never on the client's invoice.
   - Back pay: the fee triggers on settlement and is attributed to the service
     month, which keeps its own cap and minimum; back pay counts toward the
     minimum only for days on site; the payment still earns its fee.
   - Late payment: the fee follows the cash; a difference is an extra line on
     the next statement, labelled with its month; an issued invoice is never edited.
5. One task-level WBS for the frozen scope only, with a kill list and a create list.
6. Every task names its model and credit estimate; totals roll up to one buy.
7. A $500 capacity buy is approved; Sharath buys it on his own account. Work
   then runs continuously: parallel tracks Dec 9–13, overnight validation Dec 14–19.

Pax returns as validator for this release (the WBS names "Pax validation");
rulings and the release word stay Sharath's (190).

WBS: docs/plans/wbs-dec-20-first-release.md

## Rulings added the same day (Sharath, relayed by Pax)

- A. Approved: the icon and data-first sweep joins as an eighth track,
  starting Dec 13 (shared icon action, a build check against paragraphs and
  text action columns, a sweep of the screens).
- B. Deferred: PO/SO on contracts (WP 6.5) stays out of the Dec 20 release;
  revisit after Dec 20.
- Capacity: a $1,000 usage bundle is bought on the account; the build resumes
  without waiting for the weekly reset.
- B reversed (Sharath, 11:32 MT): PO/SO on contracts (WP 6.5) is IN the
  Dec 20 release. "We need PO and SO to bill the customer." The PO/SO carries
  the agreed rates and the bill plan; invoices draw their rates and billing
  schedule from the PO/SO. (The PO/SO is the order header with its lines, as
  in the money rules: WorkOrder plus SellContract or BuyContract lines.)
- Second addition (Sharath, 11:32 MT): the PO/SO carries both the
  bill-customer terms and the pay-vendor terms; invoices draw from the sell
  side, vendor payments from the buy side. Read with 188: the SO on the sell
  contract holds the customer's rates and bill plan; our PO on the buy
  contract holds the vendor's rates and pay terms; neither side reads the other.

## Ruling: when a pay stub is fixed (Sharath, 2026-12-08)

Asked: a replaced pay file rewrote an issued stub, while the pay-stub
invariant says a stub never changes. Answer: **a stub is written only
when the pay is released.** Before release a replaced pay file changes
only the draft; she never sees a stub that later changes. Once written,
a stub is never updated, upserted or deleted.

## Ruling: pay frequency is always the company's choice (Sharath, 2026-12-08)

"The paydays are always configurable by that company. They could be
bi-weekly, weekly, monthly. So you should allow for that options."
Every pay path (stored pay periods, pay stubs, the payroll file, the
dry run) supports all four company settings: WEEKLY, BIWEEKLY,
SEMIMONTHLY, MONTHLY, with the company's own pay day. Tapin's schedule
is set in its Settings by its payroll seat; T1 is no longer a ruling.
Found gap: stored pay periods (M5) refused SEMIMONTHLY and MONTHLY;
queued as task T5.

## A pay stub is written per release (lead's ruling, 2026-12-08)

A stub is written by each release of pay, never per period alone. A late
week paid by a second release in the same period gets its own stub. Stubs
are never changed, and her stubs together equal what she was paid. A
repeat of the same release writes nothing. The release is the payroll
run's `AutomationLog` row; `PayStub` is unique on period, person, line and
release (`releaseStubs` in `lib/money/stored-pay-periods-db`).

## Review of T5, T6 and the stub per release (money review, 2026-12-09)

Six defects were confirmed with a failing test and fixed.

- **Once a month has one definition.** The Payroll page runs the calendar
  month and pays it on the first pay day on or after the month ends
  (record 95). A line's own pay days ended each period on the pay day
  instead. With the 5th, a run for November settled the pay day of Nov 5
  and left Dec 4 open. The cycle generator now writes the calendar month
  for a once-a-month firm. The 28th (month end) writes the same rows as
  before. Lines written earlier keep their rows until they are regenerated.
- **The person paid is the person on the assignment.** The off-cycle door
  took any person id beside an assignment. A bonus could be recorded and
  stubbed for a 1099 worker on a colleague's W-2 line. It is refused now,
  for every off-cycle reason.
- **The same bonus sent twice at the same moment** answered the second
  press with an error. It now says the bonus is already recorded, and
  writes no second log row or stub.
- **The payroll draft checker** worked a whole month out again on a
  twice-a-month firm and failed a correct half-month draft. It now asks
  for the period the agent drafted.

- **A bonus paid in a period not written yet lost its stub for good.** A
  bonus is most often paid in the period still open, which no run has
  written. The period is now written first, as the run does.
- **Twice a month and once a month run by the company's own periods only
  once somebody answered in Settings**, the mark the cycle writer already
  reads. T5 ran them for any company whose record said monthly, with a pay
  day nobody chose. That left two protecting test files red (nine tests:
  the month's pay file after a late week, and the pay day a month's file
  names). Both pass again with no assertion changed.

Three more protecting tests were red after the build and pass again with
no assertion changed: the demo rebuild's list of loose columns now names
`PayStub.releaseId`; the dry-run world no longer deletes pay stubs by
name; and the run's log write keeps the shape its dry-run guard reads.

Open, for the lead to rule:

- A switch of pay schedule: the first period under the new schedule that
  overlaps a written period is never written, so pay released in it gets
  no stub.
- A worker's own page on a twice-a-month or once-a-month firm still reads
  the line's own pay days, not the company's periods.
- Twice a month accepts two pay days one to three days apart, or the 1st
  with month end. That gives a period of one to three days, whose pay day
  can move to before the period starts.
- The one-time bill is not built, so "never billed twice" is not proven.

## Review of the one-time bill and the bonus (money review, 2026-12-09)

The one-time bill is built now (T6 part 1). An adversarial review read
the commits after c9395eeda. Nine defects were confirmed with a failing
test and fixed. Five protecting tests that were red pass again, and no
assertion in a protecting test was changed.

- **A bill holding a one-time charge could never be sent.** The three-way
  check knew hours, expenses and milestones only. A charge line failed
  "no approved timesheet behind it" and "0h × $0.00", and nobody may
  waive either. The check now reads a charge line against the charge on
  its sales order.
- **Nothing held the line to the sales order's amount.** The check now
  refuses a charge line at any other amount, naming both amounts, and
  nobody may waive it. The same charge on two lines fails as billed twice.
- **A bill of a charge alone took its order from other work.** It could
  be drawn on another sales order of the same engagement, and count
  against that order's ceiling. A charge now rides only on a bill drawn
  on its own order; one on another order waits and is said.
- **A charge on a cancelled or closed order was still billed.** Only a
  charge on an open order is billed now.
- **A charge could be billed before its day.** A bill raised today for
  dates that run past today carried a charge dated later in them. A
  charge dated after today now waits.
- **A charge dated on a day that does not exist** (Feb 31) was moved to
  March. It is refused under the day now.
- **Two protecting tests were red**: the guard that lets a bill hold only
  expenses, or only milestones, had been rewritten. The guard's line is
  back as it was; a charge that is due is asked inside it.
- **The demo rebuild did not know the new table.** `OrderCharge` is in
  its delete order and its loose column is declared. Two protecting tests
  pass again.
- **The bonus was a column on the payroll table with no export value.**
  It is an act beside the row's status now, so the table export carries
  data only. One protecting test passes again.

The bonus rule held under attack: a 1099 line, a corp-to-corp line and a
worker who became a 1099 contractor are each refused, with nothing paid
or stubbed. Two tests were added as proof.

Open, for the lead to rule:

- **Who may put a charge on an order the buyer raised.** A supplier adds
  a charge to a sales order from its own side alone. Where the buyer is
  on Etyme and raised the order, the buyer took no part. Until ruled, the
  supplier may send the bill, and the paying firm's own check holds the
  charge in a sentence: nothing is paid on the supplier's word. There is
  no screen yet for the buyer to agree a charge, and none to remove one.
- A credit note line for a voided charge names no charge, because
  `CreditNoteLine` has no column for it. The schema change is queued, not
  made.
- The bill letter draws a charge line as an hours line with 0 hours.
- The order door accepts ONE_TIME on any order typed straight at it; the
  contract screen refuses it on a purchase order.
- Not in the tree, still owed as the matrix says: the seed still writes
  bills with no lines, approved weeks with no client approval time and
  bills paid beyond their total; Timesheets does not yet read acceptance
  through the one reader Payables uses.

## Review of M1 to M6, money integrity (strongest-model review, WBS M7, 2026-12-10)

A reader who did not build M1 to M6 read them by five lenses: arithmetic,
rules of record, security, ledger integrity, screens against routes. Each
finding was attacked twice, once by tracing the code and once against the
rulings. Five were confirmed and fixed, each with a test that failed
first. One was confirmed and waits on the schema. Three split and go to
Pax. Seven were refuted.

Fixed:

- **A bill could sit in two live payment runs.** Two presses of Assemble
  at the same moment both read the bill as free. The database's key holds
  only inside one run. The write now waits its turn for the payer and asks
  again; the second press is refused, naming the bill.
- **An applied credit note did not reduce what a payment could pay.** The
  receivables book read the debt after credits. The one payment write, the
  payment run and a receipt placed on a bill read the whole total. A bill
  for 1,000 with 200 credited took a payment of 1,000, or stayed part paid
  for good at 800. All of them now read what is owed after applied credits.
- **The same receipt recorded twice at the same moment was written
  twice.** Recording or placing a receipt checked the bill before its
  transaction and never locked it, so two presses overpaid the bill and a
  receipt could land on a bill voided a moment before. The bill row is
  now locked and asked again, as the void and the credit note do.
- **A written pay day moved on three screens when a holiday was added
  later** (record 92). The period shown on Payroll read the written row.
  The list of periods beside it, the payroll run's answer and the worker's
  own page worked the day out again. All three now read the written row.
- **A payment run read a bill sent through Etyme by multiplying by 100.**
  A yen bill would enter a run at a hundred times what is owed. It is read
  in the currency's own minor units now.

Confirmed, not fixed (schema changes are held for Dec 20):

- **The second approver on an over-bill (M4) does not hold for a bill a
  supplier sent through Etyme.** `InvoiceMatchOverride` has no column for
  the second person, and decision 205 now pays those bills through the
  payment run. One person can still waive "over the order balance" or
  "more hours than accepted" on such a bill. The column is queued through
  `etyme-schema-change`.

Split, for Pax:

- May a credit note be issued for more than is still unpaid on a bill,
  for example on a bill paid in full? The route's own sentence calls that
  a refund, and the void refuses it. Two existing tests credit a paid bill.
- A confirmation's paid date one day ahead of today is accepted, for time
  zones. The rule says a paid date that has not happened is refused.
- A twice-a-month period ends on its own pay day, so pay is worked out
  before the period's last days are worked. Is that the intended shape?

Also noted, not ruled: a payer's books carry no entry for a supplier's
credit note (the credited part stays on 2100); the flow fee's basis is the
bill's whole total, credits not taken off; a held credit note has no door
that applies it later; the run proposal's "exclude with a reason" columns
are not read by any route.

## Review of C1, the order on a contract (strongest-model review, WBS C2, 2026-12-10)

A reader who did not build C1 read the order door on the contract screen,
the one order door it forwards to, and its form, by five lenses. Each
finding was attacked twice, once by tracing the code and once against the
rulings. Three were confirmed and fixed, each with a test that failed
first. Three split. Three were refuted.

Fixed:

- **An order took net days below zero, and dropped a fraction without a
  word.** Net -30 was saved, shown as "Net -30" and copied onto the line,
  so a bill would be past due the day it was raised. Net 30.5 was saved as
  the default net 30. The order door now reads net days by the rule an
  agreement's are read by: a whole number from 0 to 180, refused under the
  field otherwise. Blank is not said, and the agreement answers.
- **A seat that sees no money read what a one-time charge bills.** The
  order on a line answered any staff seat with each charge and its amount.
  A Recruiter read a 5,000.00 charge. The charges are now read by a seat
  that reads bills or adds the charge, the permission the orders list
  asks for. The order's number and plan are read as before.
- **A refusal naming a field the form does not draw was silent.** A
  supplier whose customer is on Etyme pressed Save on a new sales order
  and saw nothing: the order door names the customer field, which the
  contract form does not have. Such a refusal is now shown above Save.

Split, for the lead:

- A date that is not a date, typed straight at the order door, ends in an
  error with no sentence. No screen sends one.
- The same one-time charge sent twice is written twice, and each bills.
  Two equal charges on one day may also be meant.
- A one-time charge may be larger than what is left on its order. The
  bill is then refused at the ceiling until the buyer raises it, and a
  supplier that recorded its customer's order has no door to raise it.

For Pax:

- A running line billed weekly, net 15, with no agreement, joins a new
  sales order whose rhythm and net days were left as "As agreed". The
  order takes the shipped monthly and net 30, and the line now bills on
  those. The header wins by the terms rule, and the answer says the new
  plan. Should an order that states nothing, with no agreement, take the
  line's own terms instead?

Refuted: an order amount typed with a third decimal place is rounded as
every typed amount is (M1); a line joining an order keeps its own stored
cycle dates by design; an order raised and then not joined is named in
the refusal with the step that finishes it.
