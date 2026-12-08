<!-- Decision 187 applies: every transaction below is clicked on a screen, never written. Built from an inventory of the real screens and routes, 2026-12-07. -->

# Screen test plan: 10,000 transactions

Every transaction runs in a browser on the local seeded world. A person types, clicks and presses Save. Nothing is written to the database directly.

Each transaction is proven three ways:
1. **Sentence:** the words on screen match the route's sentence.
2. **Reload:** the record shows on the page after a reload.
3. **Row:** a read-only check of the database row. A refusal also needs its AccessLog row, written before the refusal was sent.

## Summary by area

| Area | Cases | Transactions |
|---|---|---|
| 0. Staffing contracts, created on screen first | 3 | 800 |
| A. Timesheets | 5 | 2,300 |
| B. Bills (Receivables) | 6 | 1,900 |
| C. Invoice receipts and payment (Payables) | 5 | 2,300 |
| D. Payroll and commissions | 2 | 600 |
| E. Expenses | 2 | 700 |
| F. Bank and remit-to details | 1 | 300 |
| G. Etyme's own billing | 7 | 850 |
| H. Refusal checks across every area | 1 | 250 |
| **Total** | **32** | **10,000** |

About 6,000 transactions test money arithmetic: hours × rate, overtime, partial amounts, proration and cycle dates. About 3,400 test refusals.

## Why contracts come first (Sharath, 2026-12-07)

A timesheet is filed against a contract line. If the walk starts from seeded
contracts, the chain is never clicked end to end. So every money case below
runs on contracts the walk created on screen in area 0, and seeded contracts
are used only as SETUP, tagged per decision 187.

**Pods are not in this plan.** A pod bills by accepted milestone, not by
timesheet, and the Pods flow (decision 184) is not built. Its contract and
milestone cases join this plan when Pods stage 1 is built.

## Cases

| ID | Seat | Screen | Steps | Expected result | Variations | Transactions |
|---|---|---|---|---|---|---|
| 0.1 | Client hiring manager; supplier recruiter | /dashboard/requisitions → /dashboard/submissions | Raise a job, send it to approved suppliers, submit a candidate with her yes | Submission listed; Submission row; first submission wins on a duplicate | A candidate with no bench listing (refused); a firm's own W-2 (INTERNAL, told not asked); a supplier not approved at the site (refused, names Procurement) | 250 |
| 0.2 | Client approver | /dashboard/submissions (award dialog), /submissions/[id]/terms | Award: the order header and its first line are written together | Order and sell/buy lines on reload; rates closed at every rung | W-2, 1099, corp-to-corp; a chain of client → prime → sub; rate per hour and per day; start and end dates outside the order window (a sentence, not a correction); no "New sell contract" button anywhere | 300 |
| 0.3 | HR; compliance officer | /dashboard/contracts (papers), activate | Collect papers, then activate | Active on reload; start refused without I-9 or right to work, lapsed insurance (BLOCK); the rest warn with a reason | International student without CPT or OPT (never started); a degree warning; a reason captured and logged | 250 |


| ID | Seat | Screen | Steps | Expected result | Variations | Transactions |
|---|---|---|---|---|---|---|
| A1 | Worker; AP & Payroll filing for her | /dashboard/timesheets | Pick a week, type hours per day, press Save | "Filed again: N hours. Send it for approval when it is right."; the week is listed; Timesheet row | 0, 0.25, 8, 12 and 24 hours a day; weekend hours not flagged; weeks running Sunday to Saturday across a month end and a year end; leave taken on a day with no hours (refused); no rate on record (refused); filing twice; double-click Save | 800 |
| A2 | Worker | /dashboard/timesheets, /dashboard/my-work | Press Send for approval | "Sent to <client>."; status SUBMITTED | An empty week; a week sent twice; a week of another worker; a week past the due day | 300 |
| A3 | Client approver, then each firm down the chain | /dashboard/timesheets (accept fewer, decide overtime) | Approve; accept fewer hours with a reason; decide overtime | "Accepted, and the client has approved it." / "Approved, and the supplier has accepted it."; acceptance row; timesheet.approved event | Fewer hours, never more; overtime on hours over 40 billed at 1× and 1.5×; a W-2 week over 40 for a person not marked exempt is held; a rung that tries to accept out of turn (refused); a person approving their own week (refused); the books-failure sentence | 800 |
| A4 | Approver | /dashboard/timesheets | Send the week back with a reason | Status rejected on reload | No reason given; sent back after approval; seat without approve rights | 200 |
| A5 | AP & Payroll | /dashboard/weeks/[id] | Attach the client's approval as a link or a file | Approval listed on reload; WeekApproval row | Neither a link nor a file (refused); a file that cannot be read; the same person also accepts the week | 200 |
| B1 | Seat with invoices.issue | /dashboard/invoices | Generate bills from accepted weeks | Drafts listed; Invoice rows | Bill only accepted hours; a cut week drops overtime first; contract rate in force on each day worked; net days from the agreement; due date moved to a working day (Saturday back, Sunday forward); a split month; no billing address (refused); seat without invoices.issue (refused) | 500 |
| B2 | invoices.issue | /dashboard/invoices (bill this week) | Press "Bill this week" | Draft bill appears on the Bills list | A week not yet accepted; billing the same week twice; first confirm the route path | 200 |
| B3 | invoices.issue; Owner only where no other seat holds it | /dashboard/invoices, /invoices/[id] | Send one bill, send in bulk, resend | Status SENT; sentAt set | Sent at the same moment by two seats ("sent a moment ago by somebody else"); a seat at no company (refused); bulk with mixed currencies | 400 |
| B4 | invoices.issue | /invoices/[id], duplicate drafts | Withdraw a draft | Draft gone from the list on reload | Withdrawing a bill already sent (refused); a duplicate draft; withdrawing twice | 150 |
| B5 | Accounts Receivable (payments.record) | invoice-money panel | Record a payment received | Amount still open drops; Payment row | Full, partial and cent-level amounts; more than is still open (refused); no payment method chosen; a paid date in the future (refused); two partial payments that settle it exactly | 400 |
| B6 | Accounts Receivable | /dashboard/ar | Credit notes, mark payments, dunning, collections note | Rows on reload | The empty-state sentence; short payment; a reminder at the due date; flow paused 15 days past due | 250 |
| C1 | AP clerk / Finance | /dashboard/ap (receipt form) | Preview the invoice receipt, then Save | "It passes the check. Record it, and it can be paid on its due date."; receipt row | Lines vs header totals (giving both is refused); within and outside the 0.5% hours tolerance; a PO that is not ours; a firm we do not pay; invoicing yourself; MATCH_FAILED; OWNER_NOT_VERIFIED; a week the payer has not accepted (blocked); double Save | 800 |
| C2 | Payer | /invoices/[id] match | Record or withdraw an exception with a reason | The check shows waived on reload | No reason given; the fallback sentence; withdrawing it | 250 |
| C3 | AP clerk / Finance where it may check the bank | BankCheck panel | Confirm the supplier's bank details with a call back | Pay panel is no longer held for the bank; bank-check row | Wrong firm checking (refused); the 3-day hold after a bank change; an Admin trying it (refused) | 250 |
| C4 | AP clerk / Finance | /dashboard/ap receipts | Waive a check, cancel a receipt, pay through the gate, check the bank | Toast with the route's message; paidAt set | A paid date in the future; bank not checked; MATCH_FAILED; OWNER_NOT_VERIFIED; paying twice | 400 |
| C5 | payments.record, with a verified Owner | /dashboard/ap, payment-run file | Assemble, approve, cancel and mark paid a run; pick file columns; record the bank's answer | "Cancelled. Every invoice receipt in it is payable again."; PaymentRun row; file download | BANK_NOT_CHECKED; missing reference; missing date; changed while open; run totals to the cent; mixed currencies | 600 |
| D1 | AP & Payroll (payroll.run) | /dashboard/payroll | Run a period; mark a line exempt; repair the pay window | Period state on reload; payroll rows | Every other week; monthly in arrears; first Sunday Dec 27; a raise dated in the past put forward, never paid silently; a held over-40 week; a holiday added later does not move pay days; seat without payroll.run | 300 |
| D2 | payroll.run | /dashboard/payroll/commissions | Pay commissions; set default rates | Commission rows on reload | No project order behind the placement; seat without payroll.read; seat at no firm; accrued from accepted weeks only | 300 |
| E1 | Worker or firm raising it | /dashboard/expenses, my-work | Raise an expense | Listed on reload; Expense row | Raised on someone else's placement (refused); amounts and currencies; double Save | 300 |
| E2 | Employer, then each firm above | /dashboard/expenses | Accept or send back; bulk actions | "Your <category> expense was accepted at $X by every firm that pays for it."; acceptance row | Accepting your own (refused); an unknown act; no such expense; a firm that does not pay for it; client first in order | 400 |
| F1 | Owner or Admin of a supplier | /dashboard/settings/setup (bank item) | Enter or change bank details | Masked bank and last four digits on reload; bank check cleared | No company (refused); empty details; an Admin's limits; change then pay (held) | 300 |
| G1 | Owner | /dashboard/settings/billing | Buy a credit package | LINK_STATE_SAYS sentence plus a payment link; 201; charge row | Not the Owner; Owner not verified; missing key ("Press Buy again."); unknown package; double Buy; charge type switched off | 300 |
| G2 | Owner | /dashboard/settings/billing | Lift a person's cap for today | "Lifted for today. It resets at midnight." or "Already lifted for today."; lift row | A person with no seat; no person chosen; not the Owner; lifted just before and after midnight | 150 |
| G3 | Owner, Finance | /dashboard/settings/billing | Read the month's statement | The statement renders; figures match the rows; proration to the day | Bad month format; a month just before and after a month end; another seat (refused, logged) | 100 |
| G4 | Owner | /dashboard/settings/usage | Read usage | The table renders; only completed actions draw credits | Bad month; not the Owner | 50 |
| G5 | Superadmin | /dashboard/superadmin (books) | Close and lock a month | "<month> is closed."; AccessLog row | Already closed; bad month; not on the staff list | 100 |
| G6 | Superadmin | /dashboard/superadmin (billing) | Switch a charge type on or off with a reason | The route's sentence; state on reload; AccessLog row | No reason; no kind; not staff | 100 |
| G7 | Superadmin | Subscriptions, usage, bank-check queue | Read the lists | The lists render; read rows logged | Not staff; bad month | 50 |
| H1 | Every seat above | Every screen above | Repeat key Saves as a seat from another tenant, as a seat without the permission, and in a closed month | One sentence per refusal; nothing written; AccessLog row written before the refusal | Another tenant's id in the URL; a sub-vendor's name never shown to the client; masked tax ID and bank | 250 |

## Gaps: actions no screen can drive today

| Action | Route | Gap |
|---|---|---|
| Set a daily or weekly AI cap | POST /api/settings/billing/caps {act:'SET'} | No field on the panel. The screen and route contract breaks here. |
| Credit note, match a wire, mark paid, provider invoice, issue a service invoice | POST /api/superadmin/platform-books {act:…} | No buttons on books-panel. |
| A paid charge reported by the payment provider | POST /api/billing/webhook | No screen, by design. Test it with a signed request at the route. |
| Seats, the client's flow fee, reminders for unpaid bills, read-only from day 61 | None found | Nothing to press. Test it at the code level. |
| Read or set the remit-to account | GET/POST /api/settings/remit-to | No screen calls this route. |
| Bill this week | POST /api/contracts/weeks/[timesheetId] | The route was not found at that path. Find it before B2 runs. |

The cases that depend on these gaps (the payment-provider report, the cap setting and the Superadmin book acts) are left out of the 10,000. They stay out until a screen exists.