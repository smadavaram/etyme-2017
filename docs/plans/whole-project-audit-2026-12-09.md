# Whole-project audit: duplicates and wrong links — 2026-12-09

Read only. Nothing was changed. Findings already in
`docs/plans/duplication-sweep-2026-12-09.md` are not repeated here.
Every finding below was checked by a second reader who tried to disprove it.

## Counts

| Kind | High | Medium | Low | Total |
|---|---|---|---|---|
| Duplicate (one thing defined twice or more) | 1 | 7 | 14 | 22 |
| Wrong link (points at nothing, or at the wrong thing) | 1 | 2 | 1 | 4 |
| **Total** | **2** | **9** | **15** | **26** |

## Why duplicates keep appearing

1. **Builders start without a scout step.** Agents build in parallel and write a helper before checking whether one already exists. The 60 free days, the Sunday week start and the consumer email list were each written several times.
2. **A shared helper exists, but nobody is made to use it.** `money-display`, `overtime.weekStart`, `mailLeaves`, `NO_MAIL_HERE`, `tenure-days` and `page-framing` are all there. No test fails when code goes around them.
3. **A decision replaces a decision, and the old code stays.** Pricing record 175 replaced 127, but `pricing.ts` still holds the 127 prices and still claims to be the only price book.
4. **Rules are copied into prose files.** CLAUDE.md, `.claude/context/etyme-business.md` and `model.js` each restate facts (prices, the stack, party names) that already live in the code or the decision records. The copies go stale.
5. **Shared readers sit in the wrong folder.** `standingWith` lives in an API route folder, so other code copies its logic instead of importing it.
6. **Routes promise a link before the page is built.** The share links were written ahead of the pages they point to.

## Findings, by area, high first

### Links that lead nowhere

- **HIGH — A shared document cannot be opened.** `src/app/api/shared/[token]/route.ts:86` gives each document the link `/api/shared/<token>/document/<id>`, but no such route exists. Risk: every shared document opens a 404, and the promised read log row is never written. Fix: build `src/app/api/shared/[token]/document/[id]/route.ts` (serve the file, log the read), or drop the link until it exists.
- **MEDIUM — The share link points at a missing page.** `src/app/api/document-shares/route.ts:185` returns `/shared/<token>`. There is no page at that address. Risk: whoever receives the link sees a 404 once a screen shows it. Fix: add `src/app/shared/[token]/page.tsx`, reading `/api/shared/[token]`.
- **MEDIUM — The business context file describes a stack that is gone.** `.claude/context/etyme-business.md:39` and `:59-63` point to `app/models/contract.rb`, Rails, Devise and Capistrano deploy branches. There is no `app/` folder. Risk: every agent reads this file and is told the wrong stack and wrong deploy steps. Fix: point those lines at `prisma/schema.prisma` and `BUILD.md`; CLAUDE.md stays the one source.
- **LOW — Shell comments name the old demo company.** `src/components/shell/mobile-nav.tsx:44-45` and `src/components/shell/sidebar-props.ts:174-175` still name the demo company retired by decision 152, and one uses a banned word for a role. Comments only. Fix: drop the company name (the code reads it from the session) and say "AP clerk".

### Money and pricing

- **HIGH — Two price books.** `src/lib/money/pricing.ts:14-24` holds the old record-127 prices ($19.99 per contractor, $1,000 fee, $20 Enterprise). `src/lib/money/pricing-flow.ts:25-35, 131-138` holds the record-175 prices ($19 seats, 1% capped, 2% supplier). The Plan & billing statement (`tenant-statement.ts`, used by `api/settings/plan`, `api/payroll/statement`, `api/superadmin/subscriptions`) reads the old one; `billing-module.ts:18` reads the new one. Risk: the Owner's statement and the bill disagree on what a tenant owes. Fix: keep `pricing-flow.ts`; make the statement read it; retire `PRICES`.
- **MEDIUM — The end of the 60 free days is worked out four ways.** `pricing.ts:21,121`, `pricing-flow.ts:27,78`, `billing-module.ts:147`, `tenant-fee.ts:104`. Two constants hold the same 60; only one rounds to the day. Risk: for up to a day a tenant reads "read-only" on one screen and "free" on another, or entirely different if one constant changes. Fix: one helper in `pricing-flow.ts` (with day rounding); the others call it.
- **MEDIUM — Amounts formatted by hand instead of by the one formatter.** `src/lib/gl.ts:385-391`, `src/lib/one-person.ts:478-481`, `src/lib/money/pricing-flow.ts:295-298`, `src/app/dashboard/purchase-orders/page.tsx:97-99`, `src/app/dashboard/program/org/page.tsx:93-97`, `src/app/dashboard/submissions/rate-words.ts:8-11`, `src/app/dashboard/compliance/checklists/bodies.ts:13`. Risk: a non-dollar amount prints with "$" and two decimals on one screen and correctly on Reports. Fix: call `amount` / `compact` from `@/lib/money-display` with the row's currency.
- **LOW — "Open payment run" statuses typed four times.** `src/app/api/ap/payment-runs/route.ts:418, :601`, `src/app/api/ap/bills/[id]/cancel/route.ts:88`, `src/lib/money/receipts-read.ts:78`. Risk: a new run status added to one place lets a receipt be cancelled or put in two runs. Fix: one `OPEN_RUN_STATUSES` beside `receipts-read.ts`.
- **LOW — "Paid or cancelled, nothing left to decide" typed three times.** `src/app/api/ap/bills/route.ts:821`, `src/app/api/ap/bills/[id]/match/override/route.ts:108-113, :293-295`. Agree today. Fix: one `receiptIsClosed` beside `mayPayInvoiceReceipt`.
- **LOW — Sunday week start re-done in nine files** instead of `src/lib/overtime.ts:160 weekStart`: `twin/supplier-run.ts:63-67`, `agents/confirmation-tracker.ts:178`, `agents/census-keeper.ts:37`, `money/commission-rows.ts:255`, `skills/checkers/census-classify.ts:32`, `skills/performance.ts:27`, `outreach/outcome-mining.ts:18`, `periods.ts:331` (`commission-accrual.ts:52` is a different calculation). Agree today; drift if the week rule changes. Fix: import `weekStart`.
- **LOW — CLAUDE.md still prints the replaced prices in full** (record 127 and 169 beside 175). Labeled as superseded, but an agent may quote them. Fix: cut 127 and 169 to a pointer.

### Tenure and matching

- **MEDIUM — The governance horizon counts tenure its own way.** `src/app/api/governance/horizon/route.ts:84-94` divides days by 30.44 per contract and adds them, instead of `src/lib/tenure-days.ts`. Risk: overlapping contracts through two suppliers are counted twice, and the forecast shows a different month count from the tenure page and the time-limit gate. Fix: use `daysOnSite` and `monthsOf` from `lib/tenure-days`.
- **MEDIUM — Two match scorers.** `src/lib/match-engine.ts:632` (half credit for a near skill) and `src/lib/candidate-fit.ts:61-115` (exact skills only, adds rate). Risk: the same person on the same job gets two scores on two screens. Fix: keep `match-engine.ts`; make `assessFit` read its result.

### Sign-in, staff and companies

- **MEDIUM — Four lists of consumer email domains that disagree.** `src/lib/company-domains.ts:67`, `src/lib/onboarding.ts:185`, `src/lib/supplier-list.ts:140`, `src/lib/auth.ts:37` (the old 2017 list, used by `api/companies/route.ts:71`). Risk: a live.com or googlemail.com person can found a company while sign-in calls her a candidate. Fix: keep `isConsumerDomain` in `company-domains.ts` (union of all lists); delete the `auth.ts` list.
- **MEDIUM — Staff checked a second way that lets in any etyme.com address.** `src/app/api/market/leads/route.ts:53-61` and `src/app/api/market/events/route.ts:23-28` admit the whole domain, including support@etyme.com; `src/lib/alerts.ts:30` re-reads the staff list. Risk: a mailbox refused everywhere else passes these two routes. Fix: use `caller.staff` / `isStaffAddress` from `src/lib/api-context.ts`.
- **LOW — `standingWith` lives in an API folder, and its filter is copied.** `src/app/api/companies/positions.ts:100`; copies at `src/app/api/requisitions/send.ts:379` and `requisitions/[id]/distribute/route.ts:249`. Fix: move it to `src/lib/counterparty.ts`; both routes call it.
- **LOW — "Not classified" typed by hand.** `src/app/dashboard/companies/page.tsx:1296`, `src/components/inline-add/rules.ts:31`, `src/lib/outreach/audience-rules.ts:51` (`parties.ts:185` is a different label on purpose). Fix: import `NOT_CLASSIFIED` from `src/lib/counterparty.ts`.
- **LOW — The list of company kinds is written seven times; four leave out "not classified".** `nav-table.ts:134`, `console-home.ts:35`, `company-defaults.ts:29`, `onboarding.ts:43`, `directory-scope.ts:55`, `components/session-provider.tsx:23`, `seed-scale/types.ts:31`. Fix: one type from the database enum, exported from `nav-table.ts`.

### Email

- **MEDIUM — The readiness page decides "can email leave" its own way.** `src/lib/readiness-facts.ts:32` ignores the second mail provider that `src/lib/notify/mail-leaves.ts:24-27` accepts. Risk: mail is sending, yet `/ready` says the email edge is missing. Fix: call `mailLeaves()`.
- **LOW — The "set these keys" sentence is written in nine places, two ways.** `alerts.ts:44, :242`, `readiness.ts:248, :262, :319, :412`, `senders.ts:104` versus `public-site/leads.ts:651`, `data-request.ts:1476`. Fix: one `MAIL_SETUP_FIX` in `mail-leaves.ts`.
- **LOW — `NO_MAIL_HERE` retyped instead of imported** at about fifteen sites, including `inline-add/rules.ts:202`, `bench-filter.ts:1127, :1134`, `notify/learner-sequence.ts:116`, the two outreach pages, `supplier-list.ts:615, :639`, `access-grant.ts:573, :1029, :1065`. Fix: import the constant.

### Words and screens

- **LOW — Submission stage words differ.** `src/app/dashboard/submissions/words.ts:17-26` says "Turned down"; Ask Etyme (`src/app/api/conversations/twin/ask.ts:4586-4593`) says "Not selected" and blurs a rejection with a stand-down. Fix: one map in `lib`, used by both.
- **LOW — A second and third empty-state component.** `src/components/settings/panel-bits.tsx:31-33` and `src/app/site/[slug]/site-view.tsx:496` beside `src/components/ui/states.tsx:48`. Fix: `panel-bits.Empty` calls `EmptyState`; rename the public-site one.
- **LOW — Five eyebrows typed by hand.** `dashboard/affiliate/page.tsx:34,37`, `dashboard/founder/page.tsx:79` ("Founder course", on no menu), `dashboard/superadmin/page.tsx:131`, `superadmin/grading/page.tsx:36`, `superadmin/bank-checks/page.tsx:41`. Fix: framing entries in `lib/page-framing`.
- **LOW — `model.js` and the context file still use the banned name for an MSP** and keep their own copy of the party definitions, shown to readers by `dash.js`. Fix: regenerate from `lib/positioning` or retire; file names may stay.
- **LOW — The public door list is written twice in one file.** `src/lib/public-site/skeleton-words.ts:55-61` and `:72-77`. Fix: build the footer from `DOORS`.

## Guards to add

| Class | Test that stops it coming back |
|---|---|
| Wrong links | Every internal `href` and every link string a route returns resolves to a page or route under `src/app`. |
| Second price book | Price figures (`19.99`, `$1,000` fee, `trialDays`) appear only in `pricing-flow.ts`. |
| Named helper redefined | A list of one-door helpers (`weekStart`, `mailLeaves`, `isConsumerDomain`, `isStaffAddress`, `standingWith`, money formatter, free-days end) is defined once; inline patterns such as `getUTCDate() - getUTCDay()` and `/ 30.44` fail outside the door. |
| Hand-made money formatting | No `Intl.NumberFormat` or `'$' +` in `src/lib/money`, `src/lib` or `src/app/dashboard` outside `money-display`. |
| Copied sentences and labels | The text of `NO_MAIL_HERE`, `NOT_CLASSIFIED` and the mail setup sentence appears only where the constant is defined. |
| Literal eyebrows | No `eyebrow="..."` literal in `src/app/dashboard`. |
| Duplicate types | `CompanyKind` is declared once. |
| Library depends on a route | No file in `src/lib` imports from `src/app/api`. |
| Stale prose | The context file names no path that does not exist; banned words are checked in `model.js` and `docs-*.html`. |
| Process | Every work package runs the `etyme-scout` step ("does this already exist") before building. |
