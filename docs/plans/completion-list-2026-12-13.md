# Completion list, 2026-12-13 (for Pax, decision 216 item E)

Read-only scout. Sources: the Dec 20 WBS, the two-week sprint WBS, the legacy parity audit (Dec 11), the Duet brief (Dec 12), decisions 205–216, the round-5 audit (23 entries: 20 defects, 1 audit-basis note, 1 pass list, 1 not checkable here), STATE.md and git to c4d228bdc / 46ceb3825.

**There is no "Jan 8 plan" file in the repo.** The run order below comes from decision 215 (money path first, then the candidate loop) and decision 216 (debugging first, then partials, then not-started items).

Status is read from commits and files, not from a retest. "Built on branch" counts as PARTIAL until it is in production and has passed the retest (216 standing test). Estimates are for one builder. Tokens are in millions.

**Update after the same run (lead, 2026-12-13):** #2, #3 and #4 are done on the branch (seed fix with tests, payment-link wording, refund term). #1 is diagnosed: no code bug in production; the cause is configuration and data (owner steps a–c in the report); the sidebar switcher ships with the next cut.

## In run order

| # | ID | Title | Status | What remains | Hours | Tokens (M) | Depends on | Blocker / owner step |
|---|---|---|---|---|---:|---:|---|---|
| 1 | 216-D | Workspace switcher + Superadmin do not render (161; `components/shell/workspace-switcher.tsx`, in 1ca3896) | PARTIAL | Find the root cause (menu, footer label, /choose → /setup → Tapin), fix it, save a walk, take desktop and phone pairs | 4–6 | 4 | none | A production read needs Sharath's release word for the fix; blocks the platform keys |
| 2 | 216-1a | Seed fix: IN_BRIM01_001 paid within its total; check IN_NORTHBEND01_001; a seed test that no bill is ever paid above its total | NOT STARTED | Fix `prisma/seed.ts`, add the test; also clears audit #6 "Paid twice" | 1–2 | 1 | none | none (ruled) |
| 3 | 216-1b | "A payment link for every charge" everywhere; remove "Pay by bank transfer" from Plan & billing | NOT STARTED | Change the copy, add a test that /pricing and Plan & billing match | 1 | 0.5 | none | none (ruled) |
| 4 | 216-1c | Credits refund term: remove the "(Owner to confirm.)" mark (`lib/money/billing-module.ts` hides the rule while it carries the mark) | NOT STARTED | Change the string, update the test | 0.5 | 0.3 | none | none (ruled) |
| 5 | R5-6 | Client Payables: the tile and the line disagree on "open" | NOT STARTED | Both read one definition (`lib/money/order-ledger`) | 2 | 2 | 2 | Money read: Pax/Sharath must say yes (needsSharath=true) |
| 6 | S3 / 215-site | Test site: its own address and database, email off (`scripts/staging-env.sh` exists) | PARTIAL | Provision the database, point the site at it, smoke it | 2 | 1 | none | **Sharath: staging DB password through the secure form; Vercel env** |
| 7 | Keys | Payment key and model keys in Settings / Vercel | NOT STARTED | Set the keys, then the first live payment-link charge | 1 | 0.5 | 1 | **Sharath: keys** (blocked by #1, per 216) |
| 8 | 215-R1 / 6.1 | 10,000 varied simulated cases on the test copy (`scripts/simulate`): run-together names, weeks across two months, late approvals, mid-month rate changes, deliverable billing, three-firm chains, rejected weeks filed again | PARTIAL | The mixed case generator, the run, and fixes for what fails; the billing Fable findings re-checked | 10–14 | 25 | 6 | Staging DB (#6) |
| 9 | T4 | Dry run of the Dec 27 payroll cycle with Tapin-shaped data | NOT STARTED | Run on the test site, compare the payroll file by hand | 2 | 2 | 6, 8 | Staging DB |
| 10 | 215-walk / V4 / V5 | 17-screen hire-to-pay walk in a browser, three cycles, run twice by a non-builder; then the production retest on Tapin and the second tenant | PARTIAL (walk reaches 17 locally) | Run on the test site, three cycles, twice; production retest after the release | 6–8 | 12 | 6, 8 | Staging DB; **Sharath: release word** for the production half |
| 11 | C1 / 213-orders | Contracts as parents of SO/PO; customer PO on the sell side, our PO on the buy side; rates and bill plan on the order | PARTIAL | Finish the parent → orders screens and the read of rates from the orders; C2 review | 6 | 8 | 8 | none |
| 12 | Duet-3 | Etyme billing staff screens: absorb setting, confirm a reported payment, approve a refund (walks red) | PARTIAL | Make `walk-absorb`, `walk-confirm-payment`, `walk-refund` pass twice unedited | 6 | 6 | 1 (Superadmin surface) | none |
| 13 | Duet-1 / parity A2 | Bill as a PDF for a client not on Etyme (`GET /api/invoices/[id]/pdf`) | NOT STARTED | Route from the one bill reader and formatter, pay-to line, logged reads, walk | 5 | 5 | none | none |
| 14 | Duet-4 / parity A1 | Worker home address with dated history, read by the payroll file (state of work and of home) | NOT STARTED | Schema (through etyme-architect), form, payroll file read, Fable review | 6 | 6 | 13 order free; schema queue | db push held to release day (**Sharath: release word**) |
| 15 | parity A5 | Check three rules: the next résumé becomes current on delete; no rate change after your own accept; commission cap | NOT STARTED | Three tests; fix whatever fails | 2 | 2 | none | Commission cap value is a money question to Pax if unset |
| 16 | 207 | Start waits on I-9 Section 1, a background check, degree and experience (`start-waits-on.ts`) | PARTIAL | Schema is local only; confirm every activate path reads it; walk | 3 | 3 | db push | **Sharath: release word** (db push held) |
| 17 | 211 | Candidate profile, onboarding ask, public link, résumé reading, source partner | PARTIAL (built, schema not pushed) | Ship the held columns; production check; Sharath to say whether the live public link and résumé reading stay on (215 note) | 2 | 1 | db push | **Sharath: ruling on 211 live features; release word** |
| 18 | R5 UI defects (Pax to sequence, one defect per agent) | 20 open: '/' hint contrast; 108 prose paragraphs; tables below the fold; Ask Etyme queue drawn twice; on-site counts disagree (4 readers); door pages lack a hero ask and the free line; two filled buttons per page; tenant door dates and repeat rows; portal 401 and empty "Your book"; extra filled buttons; 26 tap targets under 24 px; phone tables cut; missing h1 and placeholder-only inputs; two dead anchors; "token" on sign-in settings; 10–11 px labels; demo door unseeded locally; lead form timing refusal; proof video src null; sign-in providers unverifiable locally | PARTIAL | Each as its own package with its check; the on-site count reader first (trust) | 30–40 | 40 | 1–3 | Proof video and demo door are demo work (wait); provider check needs the keys (#7) |
| 19 | 215-R2a | Document upload in onboarding fixed | BUILT, NOT WALKED | Reproduce, fix, walk | 3 | 3 | 10 | none |
| 20 | 215-R2b | Her approval per upward hop: one named next firm, one job, an expiry; the recruiter asks, never approves | BUILT, NOT WALKED | Schema, rule, screens, walk, Fable review | 10 | 12 | 19 | Schema queue |
| 21 | 215-R2c | Profile masked until her yes | PARTIAL (`firmReadsAt` exists) | Prove on every new reader the hop adds | 3 | 3 | 20 | none |
| 22 | 215-R2d | Résumés leave by private links: expiry, revoke, every open logged | NOT STARTED | Link table, routes, log, walk | 6 | 6 | 20 | Schema queue |
| 23 | 215-R2e | NDA or non-solicit accepted by click, recorded on the hop | NOT STARTED | Build after the condition is defined | 4 | 4 | 20 | **Sharath: define when the condition applies** |
| 24 | Duet-2 / parity A3 | Send a candidate to a client not on Etyme (NDA-safe fields, one yes, `mailLeaves`, consent) | NOT STARTED | Draft, send, log, walk | 8 | 8 | 22 | Mail must be able to leave on the test site |
| 25 | Duet-5 / 212 | Search terms and NAICS on candidates, companies and jobs; AI suggests, a person confirms each code | NOT STARTED | Schema, card, three forms, tests | 10 | 12 | 20–24 | Schema queue; model key (#7) for suggestions |
| 26 | 208 | Open items and clearing, AP/AR dunning | PARTIAL (dunning 3/7/14 built) | Clearing screen checked against 208 text; walk | 4 | 4 | 8 | none |
| 27 | parity B6 | Pay additions and deductions on a contract, by company-kept type | NOT STARTED | Money build + Fable review | 10 | 12 | 8 | Money rules to Pax first |
| 28 | parity B7 | Salary advance recovered from later pay; balance carried forward | NOT STARTED | Money build + Fable review | 8 | 10 | 27 | Money rules to Pax first |
| 29 | parity B8–B10, B15 | Apply form fields; work experience entry; time zone, relocation, work type, LinkedIn; outside certificates (partly in 211) | PARTIAL | Close the fields 211 did not add; a unit test per field | 6 | 6 | 17 | none |
| 30 | parity B11 | One contract's timeline: cycles by type, overdue, to-do, done | NOT STARTED | Reader + screen | 6 | 6 | 11 | none |
| 31 | parity B12 | Tenant job feed (public-flag jobs) and JobPosting data for search engines | NOT STARTED | Feed route, ld+json, test | 4 | 4 | none | none |
| 32 | parity B13 | Decline a job invitation with a short message | NOT STARTED | Route, screen, test | 3 | 3 | none | none |
| 33 | parity B14 | Candidate groups; add many at once | NOT STARTED | Schema, screen | 6 | 6 | none | Schema queue |
| 34 | 2.2 / 2.3 / 4.1 / 4.2 / 4.3 | Sprint leftovers: reveal window and shares; tenure display; mail outbox with retries; one person several addresses; company fields and import | PARTIAL / NOT STARTED (not confirmed in commits) | Scout each against code, then build what is missing | 20 | 20 | 8 | 4.2 needs Fable; none from Sharath |

**Totals (approx.):** about 200–225 hours and about 250M tokens. Items 1–17 (money path, release 1): about 65 hours, 80M tokens. Items 19–25 (candidate loop, release 2): about 45 hours, 50M tokens. The rest (UI defects and parity month-one items): about 100 hours, 120M tokens.

## Parked (not in the build list)

| Item | Why parked |
|---|---|
| Pods end to end, team matching | Live-deal rule (184, 216) |
| WP 7.1–7.10 product skills (book import, link action, compliance radar, background-check rail, signing rail, trust pack, COI watch, contract events, payroll cycle, cross-submit) | Dec 20 freeze (191, 216) |
| Demo tenant seeding; demo runbook and scenarios; hire-to-pay video re-cut (audit #9 proof video, #10 demo door) | Demo work, after app completion (216); seeded last |
| Tapin and the second tenant: any operations work | Test beds only (216) |
| Kill list of the Dec 20 WBS: enterprise sign-in, pen test, Layer 9 connectors, Websites, Trainings, proposals, advanced outreach, makeover, marketplace partner tiers, LearnAI stitching, the try-it branch merge | Frozen until Dec 20 ships (191) |
| 215 "later": watermarks, AI résumé reading, public profile link, e-sign | Decision 215 places them later |
| Sales playbook and virality drafts (Duet §6) | Thinking work, not build; no loop goes live (214) |
| Parity C: references, job custom fields | "Configure rarely" until a paying client asks |

## Blockers (owner steps)

1. **Sharath: staging database password** through the secure form, and the Vercel settings for the test site. Blocks #6, #8, #9, #10.
2. **Sharath: payment and model keys.** Blocks #7, then the sign-in provider check and NAICS suggestions. 216 puts it after the switcher fix.
3. **Sharath: release word** for the switcher fix and the held schema pushes (207, 209, 211, home address). A production deploy needs it.
4. **Sharath: ruling** on whether the live public profile link and résumé reading (211, live since 1ca3896) stay on until release 2 (215 note).
5. **Sharath: the condition for an NDA or non-solicit on a hop** (215). Blocks #23.
6. **Pax: the money read of "open"** on client Payables (audit #6), and the rules for pay additions, deductions and advances (#27, #28).
7. **Pax: sequence the one-defect-per-agent UI plan** (#18), per 216.
8. **No Jan 8 plan file exists.** Pax to confirm the order proposed here.
