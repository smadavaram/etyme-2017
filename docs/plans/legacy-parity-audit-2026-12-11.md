# Legacy (2017–2024) vs current: parity audit, 2026-12-11

Read-only audit of the Rails app in git history (6533964a2^) against the current build.

## Ranked

ADVICE: legacy vs current gaps, ranked (read-only; built from the 63-row parity table alone. I did not open any code, so every "not found" is a claim from that table, not something I checked.)

## Rows taken out (a decision dropped them on purpose)
- Job widget/iframe: dropped by decisions 72, 157 and 170.
- Open share link for an application: dropped by 75 and 77.
- Hard-lock unlock screen, reCAPTCHA, "work email" refusal: dropped by 13, 22 and 23.
- Profile date of birth, plain SSN/passport, gender: dropped by the Papers rules and 99.
- Impersonation and staff record browser: dropped by 138.
- In-app bank balance and paying from inside the app: dropped by 46, 85 and 86.
- Mailbox address-book import: dropped because Etyme never reads a mailbox.
- Public reviews, comments, public bench feed: dropped by 75, 79 and 157.
- uscis_rate on the rate line: moved by 114.
- Five-step salary chain, second payment term, legacy clear cycles: replaced under 188.
- One-firm-at-a-time bench: dropped by the bench consent rule.

## A. Before Dec 20 (only what a firm's first week needs)
| # | Gap | Why the first week needs it | Effort |
|---|---|---|---|
| 1 | Worker home address (street, city, state, zip, with history) | Tapin's first W-2 payroll needs the state for tax | S (schema) |
| 2 | Bill as a PDF a client not on Etyme can open | Tapin's clients are off Etyme; a bill must leave as a file | S-M |
| 3 | Candidate packet sent to a client not on Etyme (resume plus terms, one yes) | Recruiters submit to outside clients in week one | M |
| 4 | Phone number on the worker profile (no verification yet) | A recruiter's first act is to call | S |
| 5 | Check three rules: next resume becomes current on delete; no rate change after your own accept; commission cap | Each is cheap to confirm; a wrong rate is worse than a delay | S |

## B. First month after
| # | Gap | Effort |
|---|---|---|
| 6 | Pay additions and deductions on a contract, by company-kept type, applied at payroll | M (money; needs etyme-money and the adversarial review) |
| 7 | Salary advance: a negative item recovered from later pay, plus the balance carried to the next period | M (money) |
| 8 | Apply form fields: when available, expected rate, years total and relevant, work type | S |
| 9 | Work experience list: title, employer, dates (end after start), description | S-M |
| 10 | Profile: time zone, relocation yes/no, onsite/remote/hybrid, LinkedIn URL | S |
| 11 | One contract's timeline: its cycles by type, with overdue, to-do and done | M |
| 12 | Job feed per tenant (public-flag jobs only) plus job-posting data for search engines | S-M |
| 13 | Decline a job invitation with a short message (supplier and candidate) | S |
| 14 | Candidate groups and adding many people to a group at once | M |
| 15 | Outside certificates the worker enters: issuer, dates, proof as a paper | S |

## C. Later
- References and past-client history.
- Job custom fields and custom applicant questions. Wait until a paying client asks ("configure rarely").
- E-signature connector with templates (layers 7-10).
- Notification digest with a cap, and per-person notification settings (80).
- Expected hours per line, and a late-billing cutoff.
- Contract document download.
- Auto-archive of stale jobs. Check first whether it already exists.
- Downloadable import templates.
- Daily timesheet rhythm and review cycle: only if a client needs them.
- Phone verification, video intro, online presence.

## Top 15: one-line build briefs
1. **Home address.** Add address lines, city, state, zip and country to the worker's record, with dated history. The payroll file reads the state of work and the state of home.
2. **Bill PDF.** Add `GET /api/invoices/[id]/pdf`, printed from the same bill reader and money formatter. The pay-to line comes from `payToOnBill`, with the "confirm by phone" line.
3. **Outside packet.** On a submission to a client not on Etyme, draft an email with the resume and terms. A person's one yes sends it. Behind `mailLeaves` and consent, logged.
4. **Phone.** Add phone and country code to the profile, entered by the person. It is masked for firms before her yes (`firmReadsAt`).
5. **Three rule checks.** Write English-sentence tests: the resume promotes on delete, the rate is locked after your own accept, the commission cap holds. Fix whichever fails.
6. **Pay add/deduct.** Company-kept types, each marked add or deduct. A row on the buy line per pay period. The payroll draft shows it, a person approves, it is ledgered.
7. **Advances.** An advance is a negative item. Recovery is a scheduled deduction. The unrecovered balance carries to the next period and shows on the stub.
8. **Apply fields.** Add available-from, expected rate with currency, years of experience and work type to the site apply route and its form. Add a contract test between the form and the route.
9. **Experience list.** Add an experience entry to the portfolio: title, employer, start, end (refused if before start), description. It can be read from the resume with a quote and confirmed by her.
10. **Profile prefs.** Add time zone, relocation, work type and LinkedIn URL. Defaults come from the site and the resume, and each says where it came from.
11. **Contract timeline.** A tab on the placement page listing its cycles, filtered by kind, with chart colors computed. Overdue, due in 90 days, and done.
12. **Job feed.** A tenant-scoped JSON/RSS feed of public-flag jobs, plus job-posting structured data on `/site` job pages. No names, no rates.
13. **Decline note.** An optional free-text reason on invitation decline, shown to the sender and ledgered.
14. **Groups.** Per-company named groups of candidates, with bulk add from the list surface (`list-surface`). They are filters only and grant nothing.
15. **Certificates.** A worker-entered certificate list (issuer, issued, expires). Proof attaches as a document-type paper, and it reads "Arrived, not examined" until someone checks it.

## What the current build already does far better
| Area | Legacy | Now |
|---|---|---|
| Consent | Bench feed public, no consent | Her yes, logged, before any submission |
| Rates | Every rung's rate travelled freely | Closed at every rung; each rate band private to its recipient |
| Pricing hours | Today's rate | Rate in force on the day worked, in cents |
| Timesheets | Copied up the chain | One week, signed at top, accepted down the chain; partial acceptance with a reason |
| Payment | App paid from its own balance | Three-way match, one pay gate, checked bank details, a file for the client's own system |
| Papers | Expiry not enforced | BLOCK on I-9, work authorization and insurance; editions checked; nothing "On file" without the file or verdict |
| Interviews | Date as text, printed twice | Real time, several slots, rounds, three confirmations |
| Matching | Bare match | Factors, basis, confidence and unknowns; existing suppliers first |
| Offers | No offer record | Offer record with reasons, ledgered |
| Access | Unscoped, unlogged search | Every read logged; refusal logged before it is sent |
| Sign-in | Password only | Google, Microsoft, magic link, directory, passkey/TOTP, seat end dates |
| Payroll | Total overwritable by a typed amount | Pay periods, back pay for approval, final pay, overtime hold, year-end file |
| Contracts | Loose contract record | One order with sell and buy lines; terms read from the agreement |
| Imports | Fixed templates | Column mapping with a preview before saving |

Uncertain, so asking the lead: items 1, 6 and 7 touch the schema and money arithmetic. They queue through etyme-architect and etyme-money; do not build them by guessing. Item 3 is an outside send, so it is the owner's yes.

## Every row

| Feature | Grade | Gap | Dropped by |
|---|---|---|---|
| 1. Sign up / sign in / confirm / reset / unlock | BETTER NOW | Consumer-domain rule carried (now routing, not refusal). Lost: reCAPTCHA (failures slow the door instead), account-unlock screen. Legacy 'work email' refusal message is deliberately gone: page never says whether an address has an account. | CLAUDE.md sign-in section (13, 22, 23) |
| 2. Profile wizard | WORSE NOW | Missing: phone + verification, time zone, relocation yes/no, work type onsite/remote/hybrid, video intro, social/LinkedIn URL fields on profile, industry/department/category, display name, step progress flags. Deliberately dropped: dob (never ask date of birth), plain ssn/passport (masked, papers only, decision 99), gender. | Papers rule (date of birth banned); 99 (masking) |
| 3. Resumes, one primary, parse | BETTER NOW | Current-one enforced by a unique index; soft delete keeps copies already sent. Parse is by rules and confirmed by the person (no silent write). Check: auto-promotion of the next resume on delete of current was not verified in route. |  |
| 4. Education | SAME | Better: read from resume with quote, person corrects, firm cannot edit, provider verifies. Missing: grade, start year, description, proof attachment per line on profile (proof now a paper), no dedicated add/delete form. |  |
| 5. Work experience | MISSING | No structured experience table (title, employer, dates, description) a candidate enters; only years verified/claimed and Etyme-recorded engagements. End-after-start rule has no home. |  |
| 6. Certificates | WORSE NOW | No candidate-entered outside certificate list with issuer and dates; can be stored as a document type paper only. |  |
| 7. Client history with references | MISSING | No reference contacts or past-client history entered by the candidate; reference email was off in legacy anyway. |  |
| 8. Employers verified by recruiter | WORSE NOW | No outside-recruiter verification of a past employer by link. Unauthenticated verify link rightly not carried; a third-party verdict is recorded, not rendered by Etyme. | Papers: third-party verdicts (CLAUDE.md) |
| 9. Portfolio | BETTER NOW | Missing: hand-made project items with cover photo; page facts come from the record instead. | 170 |
| 10. Personal documents locker | BETTER NOW | Expiry and edition enforced; nothing 'On file' without file or verdict; numbers masked. |  |
| 11. Document requests / signing | BETTER NOW | Answer-by-URL option gone; ownership checked; AccessLog on reads. |  |
| 12. Browse and apply for jobs | WORSE NOW | No in-app job search for the candidate across firms; apply form lacks availability window, expected rate, total/relevant experience, custom question answers with required flags, cover letter. Company actions in candidate namespace rightly gone. | Bench rule: matching brings bench to a job (CLAUDE.md Parties) |
| 13. Rate negotiation and interviews | SAME | Candidate cannot propose an interview slot (only respond). Verify the 'no change after own accept' rule is in rate route. Rate is now the pay rate with her own firm, not the sell rate. |  |
| 14. Job invitations | SAME | Reject with a free-text response message not confirmed. |  |
| 15. Bench membership | BETTER NOW | Ownership checked, consent on record. Candidate-initiated 'ask a firm to bench me' and one-firm-at-a-time exclusivity not carried (several firms allowed by her consent). | CLAUDE.md bench: by her own consent for as long as each chooses |
| 16. Addresses | WORSE NOW | No street, city, state, zip or change history for the worker's home address (needed for W-2 state tax). |  |
| 17. Dashboard | BETTER NOW | Lost: job search card, online presence, groups. Global feed rightly removed. | 130, 108 |
| 18. Other modules (chats, timesheets, expenses, contracts, notifications, API) | BETTER NOW | Notifications page and email timesheets deliberately dropped; no public candidate JSON API. | CLAUDE.md Ask Etyme (Notifications deleted); Tapin (no timesheet by email) |
| Jobs: create/edit, statuses, cancel-not-delete | BETTER NOW | Current adds budget, hours a week, overtime, site by id, a required cancelReason, archivedAt kept apart from status, approval routing, and email/feed parsing. No payment wall. Fields that are gone: job_category, job_type, industry, department as plain text (orgUnit/site cover part of this), education_list, end_date (months is used instead), files, video and comp_video. Also gone: listing_type Blog/product/service/training. Storefront and plugin decisions (79, 94, 157) moved those listing types out of jobs on purpose. work_type is now isRemote on the site, not a field on the job. |  |
| Jobs: custom fields (name, value, required) | MISSING | A firm can no longer add its own job fields or mark one required. No decision drops this on purpose. It runs into 'Default aggressively, configure rarely' and 'never a form whose answer is thrown away', so it would be added when a paying client asks. |  |
| Jobs: automatic matching on save | BETTER NOW | Each score now carries its factors, confidence and unknowns, and existing suppliers come first. A firm's people outside the chain show without name or rate. |  |
| Jobs: sub-job chain (re-sell up the chain) | BETTER NOW | Forwarding is still there. The sub-vendor's name and every rung's rate are now closed (Addendum D/E, decisions 2026-09-17 and 119). |  |
| Jobs: share by email, public link preview, job widget/iframe | WORSE NOW | No embeddable job widget for an outside site, and no one-click 'email these jobs'. Decisions 72, 157 and 170 replaced the widget with the tenant's own storefront, so this was dropped on purpose. Email sharing now runs through outreach with one yes per batch (116). |  |
| Jobs: per-job chat | SAME | Threads exist, but a supplier answers a thread and never starts one, and there is no thread from a sub to the client (deliberate, NDA rule). |  |
| Bulk import (jobs, candidates, companies, contacts) | BETTER NOW | Imports now map columns and show a preview before saving. Downloadable fixed templates per object were not confirmed. |  |
| Job invitations to vendors | BETTER NOW | Each rate band is private to its recipient, and sending is limited to suppliers approved at the site. Sending to many happens through sendToSupplierIds. Gone: a free-text response_message on accept or decline, inviting a plain email address that is not a supplier (an unapproved firm is refused by design, under the site rules), and bulk-importing invitations. |  |
| Job invitations to candidates / bench invitation, hot candidate | BETTER NOW | Consent is now required and logged, and the bench has tiers. A 'hot candidate' toggle exists only as a BenchTier. No separate 'make hot / make normal' shortcut was confirmed. |  |
| Applications / submissions pipeline | BETTER NOW | A submission now needs a live bench listing (consent) unless the firm employs the person, and its kind comes from the server. The legacy statuses are grouped into a few milestones (zero-training rule). Gone: the cover letter, the job's custom applicant questions (job_applicant_reqs) and previous/next navigation between applications. The public-page apply route keeps some of the applicant data. |  |
| Submissions: submit many candidates to one job | SAME | The same bulk act exists, and each person is checked for consent. |  |
| Submit to client by emailing the job's source address | WORSE NOW | No outbound email of a candidate packet to a client who is not on Etyme was confirmed. The email intake door is closed until the founder says yes (EMAIL_INTAKE_LIVE, Papers rules). |  |
| Share an application with other companies | WORSE NOW | There is no open share link for an application. Decisions 75 and 77 drop this on purpose: nothing of hers moves before her yes, and data crosses firms only with consent. |  |
| E-signature (DocuSign templates, request signatures) | WORSE NOW | Decision 192 has each company choose Etyme's sealed signing or its own e-signature app per document type. A working outside e-signature connector with template management was not found in src/lib (layers 7-10, decision 80). |  |
| Rate negotiation / offer | BETTER NOW | There is now a real offer record with currency, start date, decline reasons and a ledger entry for every act. It is a person's act only; no agent writes it (decision 112). |  |
| Interviews | BETTER NOW | Real date and time, several proposed slots, rounds, and a third confirmation from the consultant. The date/time bug is gone. A client's interview notes stay inside the client. |  |
| Candidates pool: groups, bulk assign groups, request info, reminders, impersonate | WORSE NOW | No candidate groups and no bulk group assignment were found. Impersonating a candidate's profile is gone on purpose: the hat is a view, every read is logged, and Superadmin is metadata only (138). A request for more information survives as ask-by-email / document requests. Reminders survive as chases. |  |
| Consultants (employees): profile fields, auto docs, invite, import | BETTER NOW | Work authorization now has start rules per worker type that block where the law requires it. Required papers come from DocumentRequirement. Relocation preference, max working hours and custom fields on the profile were not confirmed. Salary moved to the buy line on purpose. |  |
| Contracts from a hired application | BETTER NOW | The award checks tenure, work authorization, insurance and the I-9 before anyone starts (BLOCK rules). Contract types are fewer: there is no C2H 1099/independent and no separate third-party C2C or C2H C2C value. Third party is now the chain position, by design (147). There is no 'New sell contract' button (rule). |  |
| Contract schedules: timesheet, invoice, expense and review cycles | BETTER NOW | Rhythm and net days come from the agreement, and dates move to the nearest working day. The week is fixed Sunday to Saturday (company setting). A daily timesheet frequency and a performance-review cycle were not confirmed. Monthly in arrears is allowed (95). |  |
| Contract commission | BETTER NOW | Adds placement fee and margin share, accrued from accepted weeks. A per-commission maximum cap was not confirmed. |  |
| Contract acts: approvers, extend, change invoice date, download, reminders | SAME | Extend and end are now people-only acts with a ledger entry and pay-window moves (78). No hard delete of a contract with work behind it. A 'download contract' document export was not confirmed. |  |
| Users and sign-in (sign up, confirm, sign in, reset, invite, remember, tracking) | BETTER NOW | Current adds OAuth doors, magic link, directory/SCIM, passkey/TOTP, seat end dates, domain-proof ownership. Legacy kept sign-in count and last sign-in IP (current keeps only lastSignInAt); legacy had an explicit unlock-account email flow, where current slows failures instead of hard lock. Online presence status (ActionCable) has no counterpart. | 13, 22, 23, 53, 76, 78, 145 (sign-in policy); presence not decided |
| Super-admin (ActiveAdmin) | BETTER NOW | Deliberately no staff edit of tenant candidates/contacts/jobs or raw sensitive fields; staff screens are metadata only, masked, logged. Lost: a staff-editable free-email-provider list (now in code), and a general staff record browser. | 138, 99, 120 |
| RSS/JSON feeds (jobs, products, services, training, bench, blog, per-company, per-job) | MISSING | No machine-readable job feed for job boards/aggregators, per company or per job; no product/service/training/blog feeds. The public bench feed is correctly gone (consent, no names). Job feed is not forbidden by any decision; a tenant-scoped feed of jobs with the public flag would fit 157. | Bench feed: 79, 157 (consent, no names). Job/blog/product feeds: not deliberately dropped; blog covered by 'no separate blog' (Tapin section, 72) |
| Static/public pages and widgets (company home, legal pages, public job browse/apply, apply without registering, via recruiter, iframe apply, post job/question, comments, candidate public profile, reviews, client reference ack, job widgets, GoogleJobs structured data) | WORSE NOW | Missing: JobPosting structured data for search engines (no ld+json found); embeddable job widget/iframe for a firm's own website; open public apply-without-account on any public job (apply is by token); recruiter-on-behalf apply; public comments; public candidate reviews; client-reference acknowledgement link; per-company legal pages from blog posts. Current wins on consent-gated resume /c, tenant door with own branding. | Reviews/comments/public profile with names: 75, 79, 157, 170. Job widget and JobPosting SEO: not dropped (13-11 'every party's page can be found' supports it). References: not decided |
| JSON API (contract cycles, resumes, owner, jobs, applications) | BETTER NOW | Every route goes through a door and logs refusals. No public/partner API keys were found for outside systems beyond integrations; legacy had none either. |  |
| Emails (mailers) | BETTER NOW | Gone: emailing a bench hot-list to arbitrary addresses, bulk job list by bcc, sending as the user's own address, mailing an application to a free-text source address, share-a-message-to-outside-email. Replaced by outreach with one yes per task, unsubscribe, recorded contacts only. A bulk 'share these jobs with my suppliers' email is narrower now (only via outreach batches). | 112, 116, 117, 79; exceptions to staff alerting per guardrails |
| Background jobs and cron | BETTER NOW | Address-book import from outside providers (mailbox contacts) is gone; replaced by file import. No auto-archive of stale jobs found by name (verify). Chat/notification digest email every 2 hours has no direct counterpart found. | Mailbox import: 'Etyme never reads a mailbox' (Papers; 29). Digest: 80 (cap warns) not yet seen built |
| Notifications | BETTER NOW | Notifications page deleted by design; decisions owed drive the count; Teams channel for business users. Not found: a per-user notification preference setting and a periodic email digest with cap. | Notifications page: 'The Notifications page is deleted' (Ask Etyme; 24, 32); cap: 80 |
| Search and type-ahead | BETTER NOW | Tenant-scoped and logged. Legacy's cross-platform company search for finding existing firms is now narrowed to join/domain lookup; signer/commission-user pickers exist only per feature. No loss of a permitted capability identified. | 75, 77, 119, 147 |
| Contract header + sell/buy sides | BETTER NOW | The header is now a WorkOrder with independent sell and buy lines, an optional master contract, terms read from the agreement (order-terms), and an extension that moves the pay window. Still missing: create_sub_contract and the tree_view screen as their own acts. The chain is modeled per rung instead. The 'start date cannot be in the past' rule is not carried over; current shows the order's dates beside the line and does not apply them. | Decision 188 (2017 contract code is not a model). The award writes the header and first line together, with no 'New sell/buy contract' (CLAUDE.md Money). |
| Cycle engine (19 cycle types, prefix date families) | BETTER NOW | The 19 types are cut to six money kinds on purpose. Due dates now come from the document (Invoice.dueAt, VendorBill.dueAt), and reminders moved to the verification watch. The weekend move is now a company setting (Saturday back, Sunday forward), and holidays come from the site. Dropped from legacy: the per-step day/date_1/date_2/end_of_month/2day_of_week fields for every step, the twice-a-month frequency per step, and the performance-review (pr) cycle. Legacy also deleted cycles when it regenerated them; current does not. | Code comment in cycle-kinds.ts; decision 41 (nothing left to port from 2017). |
| Cycle timeline screen (filter by type, color per type; overdue/todo/completed scopes) | WORSE NOW | Current has no screen that shows one contract's cycles as a timeline filtered by type and colored by type. Due work goes to the decision queue and Today instead, and the overdue and to-do lists are spread across those cards. Nothing in the current build replaces the legacy 'todo within the next 3 months' horizon view or change_invoice_date. | Not explicitly dropped. Decisions 130 (one job, one card) and 159 (no paragraphs, data speaks) shape the replacement. |
| Timesheets: pre-created week, daily hours, submit/approve/reject, chain copy upward | BETTER NOW | Current: one week filed once by the worker, signed at the top and accepted down rung by rung without copies. It supports partial acceptance with a reason, a Sunday-to-Saturday week, approval by email link or by evidence, an overtime hold, and the rule that nobody signs their own week. Legacy had list tabs and frequency/contract/cycle filters (current lists use list-surface filters). Legacy also had max_day_allow_for_timesheet and first_date_of_timesheet settings; current has the due-day and approve-by settings instead. Legacy's daily-row pre-creation is not mirrored. | Decision 188; CLAUDE.md Money ('One week, filed once'). |
| Client invoices (generate from weeks, submit/accept/pay/reject, PDF, term info per department) | BETTER NOW | Current prices each hour at the rate in force on the day it was worked, where legacy used today's rate. The bill period is the service period, not today plus one month. A bill is billed only on accepted hours, voided rather than edited, and carries the client's coding block. Legacy's PDF download is not clearly matched: current has statement-document.ts but no invoice PDF route under api/invoices. Per-department invoice term info is replaced by agreement terms. | Decision 188; termsFor (order-terms). |
| Receive payment (partial, reference, deposit_to, discount, attachment) | BETTER NOW | Current handles PAID/PARTIALLY_PAID in integer cents, refuses overpayment and duplicates, and adds credit notes, dunning and ageing. One legacy field has no clear match: posted_as_discount (a short-pay written off as a discount). Current uses a credit note instead. deposit_to (the bank account deposited into) is not kept, by design. | 'Etyme never moves money' (CLAUDE.md Money, decision 46). |
| Salaries / payroll steps (calculate, commission, process, aggregate, clear, CSV, final salary) | BETTER NOW | Current works by pay period, at the rate in force each day, in cents, and never overwrites the total with a typed amount. It adds off-cycle and final pay, back pay, stubs and a year-end CSV. The legacy five-step chain (calculate, process, aggregate, clear) is reduced to draft, run and paid. Missing from current: salary advances (a negative item recovered from pay), and the carry-forward of a balance into the next period's pending amount. Legacy's even split of a company expense across named salaries is replaced by the bench-profit admin cost share; it is no longer a pay deduction. | Advances: no decision found, so treat this as a gap. The split: CLAUDE.md Money (bench profit) and decision 47. |
| Contract expense types (deductible/addable) deducted at salary clear | MISSING | Legacy recorded per-contract, per-cycle amounts that were added to or deducted from the worker's pay at clear, with types the company maintained. Current has no general pay deduction or addition line on a contract. Bonus (bonus-form.ts) and one-time pay (one-time-pay.ts) cover additions only. | No decision found. |
| Commissions (per buy contract: user, rate, frequency, limit; running account; queue to salary) | BETTER NOW | Current: a commission row on the line it is earned on (sales on sell, recruiting on buy), accrued from accepted weeks, with a cap, firm defaults, and payment through Payroll > Commissions. A person reads only their own. All the legacy options are matched (per hour/fixed/percent, cap). The legacy commission frequency is replaced by the pay period. | CLAUDE.md Money (commission rule), decision 47. |
| Client expenses (worker reimbursable billed to client: submit/approve/bill/invoice/paid) | BETTER NOW | Current: accepted like a week, by the employer and then each firm above, client first. Billability comes from the agreement between each pair, there is a currency, and expenses go onto bill drafts. Legacy's own approve and invoice cycles (ce/ce_ap/ce_in) are gone, and expenses ride the bill instead. Legacy's is_client_expense switch on the sell contract is replaced by agreement billability. | CLAUDE.md Money ('An expense is accepted like a week'). |
| Expense bills and pay-bill with in-app bank balance | SAME | Dropped on purpose: the app keeping its own bank balances, refusing on 'Insufficient balance', and paying from inside the app. Current builds a payment run as a list and file for the client's own system, behind the pay gate with checked bank details. Company-expense bills split across salaries are not carried over. A salary-advance bill type has no counterpart (see Salaries). | 'Etyme never moves money' and 'One account pays, only once checked' (CLAUDE.md Money; decisions 46, 85, 86). |
| Vendor bills / invoice receipts on buy contract (ir, vb, cb, cp, ven_clr cycles; two payment terms) | BETTER NOW | Current adds a three-way match (order, signed week, invoice receipt), a hold while the payer has not accepted the week, and a due date from receivedAt. Legacy's second payment term (payment_term_2/term_no_2) is replaced by one agreement term per pair. The separate clear cycles are dropped. | Decision 188; cycle-kinds.ts comment; termsFor. |
| Rates and rate history (payrate, uscis_rate, customer rate history, rate_on(date)) | BETTER NOW | Current applies the rate in force on each day for both bills and pay, puts back pay forward for approval, and versions orders. Legacy had a separate uscis_rate (the wage stated on the visa petition) field. Current has no separate field for it; the petition and public access files sit with regulatory (decision 114), not on the rate. | Decision 114 (petitions are HR's and the compliance officer's). |
| Other buy/sell settings (show_accounting_to_employee, expected_hour, first_date_of_invoice, max_day_allow_for_invoice, SSN on contract) | SAME | Show-accounting is replaced by pay-visibility rules: a worker reads 'owed to you' after acceptance and never sees the bill rate. The SSN moved off the contract to masked, reveal-logged storage. Missing: expected_hour as a per-line expected-hours figure, and max_day_allow_for_invoice as a late-billing cutoff. | Decision 99 (masked identifiers); CLAUDE.md Money ('Who reads what'). |
