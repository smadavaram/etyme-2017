# Duet progress (branch duet/first-cut-2026-12-12)

| Package | State | Tests | Walks (twice) | Screens |
|---|---|---|---|---|
| Sales playbook draft | Written, with Pax's four rulings (2026-12-12): `docs/plans/sales-playbook-draft.md` | n/a | n/a | n/a |
| Growth loops, ranked | Written, with Pax's four rulings (2026-12-12): `docs/plans/virality-loops-draft.md`. The partner page's stale "then 10%" comment is fixed to 15% | n/a | n/a | n/a |
| 1 Bill as a PDF | **Built, ready for the lead session's review.** `GET /api/invoices/[id]/pdf` | 12 unit + 8 integration pass; the two bill-link integration files (13) still pass; 15 route-wide rule files (446) pass | Not run: no test browser on this machine | None from a browser. A rendered sample of the PDF itself was checked with a PDF reader |
| 2 Candidate to an off-Etyme client | **Built, ready for the lead session's review.** `POST /api/submissions/[id]/client-email` and the page `/shared/[token]`. No schema change | 8 unit + 7 integration pass; the whole unit and rule suite (1281 files, 23430 tests) passes | Not run: no test browser here; Forge runs them | None from a browser |
| 3 Three staff screens | **Built, ready for the lead session's review.** The Owner's absorb panel on Plan & billing; the staff payments queue drawn on Superadmin. The three walks now press the screens | 6 unit + 7 integration (the walks' saves through the real routes) pass; the walk world was built three times on a scratch local database | Not run: no test browser here; Forge runs them twice | None from a browser |
| 4 Worker home address | **Built, local schema only** (decision 220 hand-off, 2026-12-14). New table PersonHomeAddress with dated history (a move adds a row, nothing is edited); `lib/home-address`; `GET/POST /api/me/home-address` (only the person, for themselves); "Your home address" section on My work with an "I moved" form. The payroll file carries `workState` and `homeState` on each line (home = the address in force on the period's last day; a remote site's work state is home); the GENERIC file adds `work_state,home_state`; ADP adds `Worked In State,Lived In State` and Paychex adds `Work State,Resident State` on every record (Pax, 2026-12-14: "withholding breaks without the pair"; neither file is limited to one state column, so nothing is dropped). A wage line with no home state, or working in one state and living in another, gets a note; no figure changes and nothing is skipped. Schema row in STATE.md; db push held | `worker-home-address` invariants (21), integration (5); payroll invariants 11 files / 242; seat and payroll integration 4 files / 30 | Screen walk and 1440/390 pairs parked (needs a browser) | Column names are from each provider's own vocabulary, not checked against a firm's live import template: confirm on the first real run. Strongest-model review owed before cut |
| 5 Search terms and NAICS | **Built, ready for the lead session's review.** Schema change applied locally only, row in STATE.md's schema queue, push held | 25 unit (search-terms-and-naics) + 18 (link-and-reading-211, its exact field list updated to six) + 7 integration pass; 19 route, schema and matcher rule files (316) pass | Not run: no test browser here; Forge runs them | None from a browser |
| 6 Trainings integration and the learner loop | **Built, ready for the lead session's review.** No schema change applied; one row queued in STATE.md | 13 unit (training profile, search and job gaps) + 271 integration (28 training files) pass; whole unit suite 23,583 pass | The learner loop walk (`__integration__/learner-loop.test.ts`) runs twice on fresh data through the real routes: 20 of 20 | None from a browser |
| 7 AppSumo redemption | **Built, ready for the lead session's review.** Owner redeems on Plan & billing; staff load codes; 25-seat cap on the role and invite doors. Schema change applied locally only, row in STATE.md's schema queue, push held | 9 unit + 16 integration (appsumo-redemption) pass; 30 integration files touching billing, seats, access and partners (321) pass; whole unit and rule suite 1313 files / 23725 tests pass; type check clean | Not run: no test browser on this machine | Lifetime panel on Plan & billing |
| 8 Contracts and their orders | **Built, ready for the lead session's review.** A rate or terms change moves the line to a new order under the same contract; the old order shows closed and "replaced by"; the orders list names each order's contracts, past ones as "(now on X)"; All orders stays the flat filter. Schema change (ContractOrderLink) applied locally only, row in STATE.md's schema queue, push held | 8 unit (order-replace) + 10 (lineage) + 9 integration (contract-order-replace); contract-order, review-c2 and one-time-charge files pass | Not run: no test browser on this machine | Order panel: "Rate or terms changed: new order" |
| 9 Three-rule check | **Rules 1 and 2 built; rule 3's check built, its cap value open for the owner.** | 5 unit (resume-next-current) + 14 (commission-cap-check) + 6 integration (three-rule-check); 25 integration files near the change (381) pass; whole unit and rule suite passes except one guide test that came with the lead branch | n/a | CV delete message names the new current CV |

## Package 1: what was built

- `src/lib/notify/bill-pdf.ts`: the bill as a plain PDF 1.4, written by hand (one built-in font, text only, no new library). It prints the bill page view (`billPageView`), so every figure is one the one money formatter already wrote; it does no arithmetic.
- `src/lib/notify/bill-delivery.ts`: the link page's shaping moved into `pageViewOf`, shared by the link page and the new `readBillToPrint`. The link page's output is unchanged (its integration tests pass as before).
- `src/app/api/invoices/[id]/pdf/route.ts`: only the firm that issued the bill and the firm that pays it (bill-to, else client); the payer only once the bill was sent. Anybody else gets a plain 404. Every print is an access-log row written before the file goes out (503 if it cannot be written); every refusal is written before the refusal is sent.
- `src/lib/access-log.ts`: a new action name, `BILL_PDF_VIEW`.
- Pay-to: the row `payToOnBill` returns (checked only, last four digits). A payer not on Etyme gets "Confirm these details with [supplier] by phone before your first payment." Unchecked details print `PAY_TO_BEING_CONFIRMED`; none print `PAY_TO_NONE`.
- Not built: a button on the bill screens that opens the PDF. The brief named the route only.

## Package 5: what was built (decision 212)

- `src/lib/naics.ts`: Etyme's NAICS list (2022 edition, 26 codes for the nature of staffing and services work), and the one reader of a save: a code off the list is refused by name, at most six codes, 40 search terms, 10 industries, each word at most 60 characters, duplicates dropped regardless of case.
- Schema (additive, all `String[] @default([])`): the person's own `searchTerms`, `naicsCodes`, `industriesServed` on ConsultantProfile; the firm's own copy on BenchListing (`firm…`), kept apart from hers; the same three on Company; `naicsCodes` and `industriesServed` on Requirement (a job is found by its description, so it has no search terms).
- Résumé reading: the model is asked for search terms, codes and industries, with the rule that a code names the nature of her work and never the client's industry. Only codes on the list survive. On the card each code is its own tick, and codes start unticked, so a person confirms each one. Lane C still reaches no model; her paper is still read only on her yes.
- Saves: `PATCH /api/me/portfolio` (her own), the firm's bench view (`firmViewPatch`), `GET/PATCH /api/settings/search-terms` (a company's; reading open to its seats, changing takes `settings.manage`) and `GET/PATCH /api/requirements/[id]/terms` (a job's; another firm gets a plain 404, changing takes `requirements.write`). Both new routes are wrapped so an error reaches staff.
- Matching: the rules score gains a "Nature of Work" factor (weight 0.10) only when the job names codes: 100 when she holds one of them, 30 when she holds only others, 50 when she holds none. A job with no codes scores exactly as before. The model-scored path does not read codes, by ruling (Pax, 2026-12-12): NAICS counts once, in the rules score.
- Not built: the screens that edit a company's or a job's codes (the routes are there). The brief named the data and the saves.

## Package 2: what was built (decisions 214 and 215, Pax 2026-12-12)

- `src/lib/candidate-to-client.ts`: the six NDA-safe fields (name, title, skills, experience, education, certifications), taken by name so a field added to her record later cannot reach a client by accident; never rate, phone, email, work authorization or notes. Her yes (`consentStands`): the representation at this client with a consent day, held or asked, not ended, not run out. The email's words, the one-address check, and the lines the link page prints.
- `POST /api/submissions/[id]/client-email`: `draft` shows the email and the profile and makes nothing; `send` is the one person's yes. Only the firm that put her forward (another firm gets a 404, logged); only to a client not on Etyme; her yes first; nothing is made where no email can leave (`mailLeaves()`). It makes a private link (a `DocumentShare` with one `CANDIDATE_PROFILE` item, 7 days, Pax 2026-12-12), writes `DOCUMENTS_SHARED_EXTERNALLY` on her record before the mail goes, sends through the mail door, and withdraws the link at once if the mail did not leave. The firm withdraws a sent link with the existing `POST /api/document-shares/[id]/revoke`.
- The résumé file never leaves, not even by link: the file carries her phone and email. The client reads the six fields on the link page.
- `GET /api/shared/[token]` now returns the safe profile for a candidate share (only for the person the share is about), and leaves it out of the file list. Every open was already logged on her record.
- `src/app/shared/[token]/page.tsx`: the page the link opens. It did not exist, so document-share links (`/shared/...`) opened a 404 before this; the same page now serves them too.
- Pax's rulings (2026-12-12): the résumé file never travels, the link is the delivery; the link runs 7 days; the email is plain and short: it introduces her by name and title, carries the link, and says the link is private to that client, expires in 7 days, closes if she withdraws consent, and every open is recorded. Nothing else of hers is in the email itself, so a withdrawal really takes her profile away.
- **Email to client** button (Pax: "the action belongs on the screen"): on Candidates, on a row the firm sent, drawn only where the route's first checks pass (`clientEmailDoor` in `row-doors`: the firm that put her forward, a seat with `submissions.create`, a client not on Etyme). The dialog (`client-email-dialog.tsx`) opens on the route's draft, shows the email as it will go, takes the client's address, and Send is the one yes. Her yes and whether mail can leave are said in the route's own sentence. The list route reads the client's `claimedAt` for the door and never sends it to the screen. Tests: unit email-to-client-button (9), candidate-to-client unit (11); 38 integration files touching submissions and shared links (572) pass; whole unit and rule suite 1283 files / 23448 pass. Screen walk not run: no test browser here.
- Review fix (2026-12-12, Pax: "her yes is the whole basis for that link"): `GET /api/shared/[token]` now checks her yes at every open of a candidate link. Once it no longer stands (declined, released, run out, ended), the link closes for good (`revokedAt` set) and answers 410 as withdrawn, with nothing of hers shown and no open written. New integration test: "closes a sent link for good the moment her yes no longer stands" (fails without the fix). Ran: candidate-to-client 8 and a-shared-document-opens-and-is-recorded 4 integration pass; whole unit and rule suite 1282 files / 23436 tests pass.
- Also fixed here, left red by packages 1 and 5: two rule checks. `lib/naics` had no owning domain, and `docs/security-posture.md` still counted the access-logging routes before packages 1, 2 and 5 (now 153 of 559).

## Package 3: what was built (decision 189, rules 2 and 6)

- `src/components/settings/absorb-panel.tsx`, on Settings → Plan & billing: the clients the firm bills on a contract, who pays each one's 1% fee, the last change with its reason, and a form (Client, Who pays the fee, Reason for the change, **Save who pays**). It uses the existing Owner-only route, which writes one ledgered row per change. Any other seat sees no panel.
- `src/components/staff/etyme-payments-queue.tsx`: the staff queue (confirm a reported payment against the bank's proof, refuse a report, ask for a refund, refuse another person's refund) moved out of its page so it is drawn on `/dashboard/superadmin`, where the walks open it, and still on `/dashboard/invoices/etyme-payments`. Its words are unchanged; one field test now reads the component instead of the page.
- The walk world (`scripts/walk-world/local-world.mjs`, SETUP only) makes two Etyme invoices per run: one the supplier's Owner reported paid, one already paid. Each run makes its own, so a second run never finds the first run's already decided. It also hands the walks the client to change and the words to type.
- `walk-absorb`: changes who pays for the client whichever way it stands, so it passes on a second run. `walk-confirm-payment`: confirms the Owner's report. `walk-refund`: asks for a refund of $25.00, and checks the person who asked is offered no way to decide it.
- What a walk cannot prove yet: approving a refund (see below). Its old gap line also named "a client payment"; a firm's own client-payment refund is not on this screen.
- Refund approval (Pax's ruling, 2026-12-12: a refund is a credit note against the original invoice, never an edit; the fee and any partner share reverse in the same entry; one person asks, a different person approves). `decideRefund` now approves in one transaction under the invoice's lock: every maker-checker gate, the refund turns APPROVED, and a credit note for its amount is issued against the original invoice (`refund:<id>` key) with the negative revenue line that reverses Etyme's fee. A closed month or any refusal rolls the whole entry back. `issueCreditNote` was split into `writeCreditNote` (takes the caller's transaction) and `emitCreditNote`; its behaviour is unchanged. The queue offers **Approve refund** to a second person on a service invoice.
- Service invoices only. A partner's share is earned only on a month's subscription receipt, never on implementation work, so a service invoice's refund has no share to reverse. A month invoice's refund is still refused in a sentence: no record links an Etyme month invoice to the subscription receipt its partner share sits on, a part refund's split between that receipt's contractor and fee amounts is not ruled, and the firm's paid-through month would move.
- Also fixed: five type errors in `__integration__/etyme-billing-staff-screens.test.ts` (the absorb route's types allow no response); `tsc --noEmit` is clean.
- Ran: type check clean; integration staff-payments-scenarios 24, etyme-billing-staff-screens 7, billing-module-scenarios 6, etyme-dunning-credited 3 pass; whole unit and rule suite 1282 files / 23437 tests pass. Walks not run here (no test browser). walk-refund still proves the request and the maker-checker line, not an approval: walking an approval needs a second staff seat in the walk world.

## For Pax

- **Month invoice refunds.** How should a refund of a month invoice reach the partner's share: which subscription receipt it matches, how a part refund splits between that receipt's contractor and fee amounts, and whether the firm's paid-through month moves back?
- **walk-refund and approval.** Walking an approval needs a second Etyme staff seat in the walk world. Should Forge add it?
- **Test browser.** This machine cannot download Playwright's browser (the download is switched off here, and overriding it was refused). Screen walks and screenshots cannot run on this machine; the lead session's machine would have to run them. Package 3 is all walks.
- **The NAICS list (answered 2026-12-12).** Pax: the 26 codes cover the lanes Etyme works and are enough; loading the full official list is a later data job, noted in STATE.md under Backlog.
- **The model-scored match (answered 2026-12-12).** Pax: no. NAICS counts once, as the rules score's Nature of Work part; the model score must not read the codes, or the same signal would count twice.
- **Buttons.** Package 1 built the route but no "Download PDF" button on the bill screens. Should it be built now or later? ("Email to client" is built, Pax 2026-12-12.)

## Package 6: Trainings integration and the learner loop (Pax, 2026-12-12)

What was built:
- Candidate record: `GET /api/training/people/[personId]` (assigned, in progress, finished, certificates, adopted courses, what the firm may assign; `?job=` adds the job's gaps). Drawn on the learning site at `/learn/<firm>/manage/people/<id>` with Assign, Put on a path and Get job-ready. The core reaches it only through the Training door (`/dashboard/training?person=&job=`), per record 134.
- Job to path: `jobGaps` (only the job's skills she lacks); the paths route refuses a job with no gaps (422 NO_GAPS). The job's match list links "Get job-ready" through the door.
- Bench card: shown completions as chips, and a door link (Training record, or Put on a path when her listing is GRANTED). The bench availability letter takes shown completions as proof.
- Bench invite: her invite page links the firm's onboarding course while she hasn't answered (`learnHref` on the core bench-invite API). No email.
- Learner loop: "Your trainings" on My work (`/api/me/trainings`), assigned courses and paths on her learning home, course search across own firm, named firms and the full directory (`/api/learn/search`), joining a course (`/api/learn/enroll`), completions back onto her record, the assigner's notifications, proof and the bench card.
- Adopt a course: assign under an existing adoption; an adopted course's enrollments, paths and completions sit on the adopter; the creator's ledger carries no learner name, and the creator reads counts only.

Gaps the walk found and fixed: a confirmed grade did not finish an adopted course (refreshFinish used the adopter as tenant); an adopted path was not found at the creator's site; the creator's ledger carried the learner's name; the mentor's path notice was skipped when a path finished in one step.

## For Pax (package 6)

1. **Paid courses (ruled by Pax, 2026-12-12: keep "Paid" with no price until course charging opens, about Feb 2027; no screen implies a charge; joining still records the intent; built that way).** You asked for the price to show and to be recorded on a paid enrolment. Records 133 and 181 forbid any amount on the learning site and its routes until the owner opens pricing (about Feb 2027), and the rule tests enforce it. So a paid course shows "Paid", side by side with "Free"; joining one records the intent (`PAID_COURSE_INTENT`, charged false) with no amount and no money. Showing the price needs your ruling to change those records.
2. **Record 134.** The core never draws a plugin, so the profile, bench card and job match link through the Training door to a learning-site page that draws the training section and its buttons.
3. **Decision queue.** Per 181, completions are notifications to the assigner and mentor, not decision-queue cards.
4. **Named firms.** Search takes the firms the searcher names. A course published to named firms only needs a Course field: queued in STATE.md, not applied.
5. **One-login seam (lead session).** The dashboard and the learning site share the sign-in on the same host and etyme.com subdomains today. A firm's own domain and decision 161 seating are the lead session's one-login work.
6. **Flow map.** I could not read trainings-full-flow-2026-12-12; the build traces to your three messages. Please check it against the map.
7. **Defaults taken where the record was silent.** Job-ready paths stay proposed until the mentor's yes; consent to show a completion is her own "show" on the credential plus a GRANTED listing (the other choice is a per-profile field, which needs schema); the onboarding offer is a link on her invite page, not an email; proof is shown finished tracks plus this firm's unexpired certificates; adoption assigns only to people whose listing is GRANTED.
8. **No route publishes a LearnAI track course** to another firm; the walk seeds the creator's public course directly.
9. **No test browser** here: the walk goes through the real routes, not the screens.

## Package 7: AppSumo redemption (Pax, 2026-12-13)

- **Redeem.** `POST /api/settings/billing/lifetime` { code, partnerCode? }: the firm's Owner enters a code once and the firm gets the matching lifetime tier, Tier 1, 2 or 3, for 3, 10 or 25 team seats (the same three structures as $49, $99, $199 a month). One transaction under the code's row lock: a code redeems exactly once, two firms racing for one code get one winner, and a firm with a plan can't stack a second code (the second code stays good). Invalid, used, already-lifetime, unknown-partner, not-the-Owner and read-only each get a kind sentence; refusals are logged first, and ten refused tries in an hour pause redeeming for that firm. `GET` returns the plan and seats in use.
- **Codes.** `POST /api/billing/appsumo-codes` (Etyme staff only) loads a batch { batch, tierKey, codes[], netCents?, partnerCode? }. A code already loaded is kept as it was and counted.
- **Seat cap.** A new team seat on a lifetime firm is refused past the plan's limit, at both doors that give a desk: changing a role (`POST /api/access`) and inviting (`inviteOne`). The sentence: "Your lifetime plan covers up to 25 team seats, and all 25 are in use. To add more, your firm moves to a monthly subscription. Ask Etyme to set it up." No subscription billing was built. A seat already counted can still change role; workers, clients and Viewers never count.
- **Partner.** When the batch names a partner, or the buyer types one, the grant carries the partner and the net Etyme received, and the firm is attributed through the one writer (`writeActivation`) with source APPSUMO and the partner rates. A house code writes no attribution. The payout itself is not touched.
- **Billing.** A lifetime firm owes no seat month (the reason is the purchase, never free days), the client cycle skips the tier refusal for it, and the seats card on Plan & billing says "Lifetime plan · up to N team seats" in place of the free-days line. No "60 days free" words anywhere in this flow; a unit check reads the screen, route and words for it.
- **Records.** New tables `AppSumoCode` and `LifetimeGrant`, kept through a demo rebuild like the affiliate ledger. Applied locally only; production push held for release day (STATE.md schema queue).
- **Also fixed on the way:** four screens that came in with the lead-branch merge set 10px text, which the small-text floor refuses; raised to 11px. Security-posture route count updated (156 of 565).

## For Pax (package 7)

- **Past 25 on the lifetime plan.** The monthly tiers also stop at 25 seats, so "moves to a monthly subscription" points at a price that doesn't exist yet. I wrote "Ask Etyme to set it up". Is that the wording you want?
- **Tier 1 and Tier 2 limits.** I cap each lifetime tier at its own size (3, 10, 25), so a Tier 1 firm's 4th seat gets the same message. Should a smaller tier instead be able to grow to 25 on the lifetime plan?
- **Where the partner comes from.** The batch AppSumo exports can name the partner, or the buyer can type a partner code on the redeem screen; the batch wins when both are given. Is that right, and should partner sales come as their own batches?


## The public candidate profile, reachable (Pax, 2026-12-13)

- **Why it read as a 404:** on this branch `/c/<address>` already serves once she says yes on her own page; before her yes it answers "not found" by design (decision 211 addition 3). A candidate whose link 404s has no yes on her record yet: the firm presses "Ask to make public" on her record and she answers on her page.
- **The link on the firm's screen:** already on her record on Candidates (`PublicLinkRow`): the link and Copy link show only while her yes stands. Now covered by tests.
- **Six safe fields only:** the page and `/api/c/<address>` both go through `publicPageOf`: name, title, skills, experience (by sector), education, certifications, each section only while she shows it. Taken off: her free-text intro (it can carry a phone number or email; the test proves the old page showed one), location, availability, photo, the work location on each engagement, and the separate courses list (a confirmed course still shows as a Verified certification). The page's search description no longer carries her intro.
- **The link dies on her no:** page and data address read fresh on every request (`force-dynamic`, `no-store`) and answer "not found" at once; the firm's screen drops the link.
- **Tests:** `__integration__/public-profile-reachable.test.ts` (10, red on the old page for the leaks), `__tests__/unit/public-page-fields.test.ts` (one per field and per forbidden value). Two older source checks now look for `publicPageOf` instead of the per-section lines, and the API no longer sends courses.

## For Pax (public profile)

1. Whether the courses list, her location and her availability should come back on the public page. They are not on your six-field list, so they are off.


## Candidate and job pieces, piece 1: apply form and profile fields (Pax, 2026-12-13)

Branch `duet/candidate-job-pieces-2026-12-13`. Legacy parity B8, B9, B10 and B15.

- **B8, Apply.** The Apply form on a firm's public job now also asks, all optional: available from, expected hourly rate and currency, years of experience, years in this kind of work, and work type. `readApply` (`lib/public-site/apply-body`) refuses a wrong one in a sentence before anything is written. The firm reads them under the application on Questions, marked as the applicant's own answers, not checked. The public page prints no rate.
- **B9, experience.** Each role is its own row on her profile: job title, employer, start month, end month, what she did. A line typed the old way is still read. An end before a start is refused.
- **B15, certificates.** Each certificate is its own row: name, issued by, issued on, expires on. Beside it a badge: "Self-reported, no proof on file", "Arrived, not examined" once a certification paper from the same issuer is on her paperwork, "Examined" once that paper is cleared. Typing a certificate never reads as verified.
- **B10, preferences.** Time zone (prefilled from her device), open to relocation, work type, LinkedIn (prefilled from her résumé's text where it names one). A prefilled value says where it came from and is saved only by her own Save.
- **Records.** Three nullable columns on ConsultantProfile and six on PageAsk (STATE.md schema queue). Applied locally only.
- **Tests.** `__tests__/unit/profile-entries-parity-b9-b10-b15.test.ts` (52, one sentence per field), `__tests__/invariants/site-apply-asks-what-its-form-draws.test.ts` (28, the form and route contract), `__integration__/apply-form-and-profile-fields-parity-b8-b10-b15.test.ts` (12, through the routes and the record).

## For Pax (piece 1)

1. **The Apply consent sentence** still names only her name and email. I left its wording alone and added one line under the optional answers saying they go to the firm with the application. Should the ticked sentence itself name them?
2. **Not built here, on purpose:** the new experience and preference fields on the firm's candidate drawer (the candidate-loop builder is working on that screen), and filling experience rows from a résumé read.
3. **The certification paper form** asks for an expiry day but not an issue day, so a typed certificate and its paper are matched by issuer alone. Two certificates from one issuer share one badge.
4. **Edited outside my own files:** `lib/page-asks.ts` (architect's) gained the six Apply columns on its writer and reader, and `app/dashboard/page-asks/page.tsx` prints them.


## Candidate and job pieces, piece 2: one contract's timeline (Pax, 2026-12-13)

Legacy parity B11 (completion list row 30). Branch `duet/candidate-job-pieces-2026-12-13`.

- The placement page's "What is due" station now lists every cycle under its type (Hours, Pay, Bill) with a badge for where it stands: Overdue, To do or Done. A row of filter chips with counts reads one state at a time. A done row says the day it was done. A type shows six rows until the reader asks for all.
- The line under the title counts what is overdue before it names the next thing.
- New pure rules in `src/lib/placement-timeline.ts`; the placement route calls them in place of its inline code. The answer keeps `hours`, `pay`, `bill` and `next` and adds `state`, `doneOn` and `counts`.
- Who sees pay is unchanged and still decided in the route: pay rows go only to the supplier who may see pay. A reader sent no pay rows sees no Pay heading.
- It stays a station on the placement page, not a screen of its own, as the page's recorded decision says.
- Checks: `__tests__/unit/placement-timeline-parity-b11.test.ts` (38), `__integration__/placement-timeline-states-parity-b11.test.ts` (6), and the existing `__integration__/placement-timeline.test.ts` still passes untouched.

## For Pax (piece 2)

1. Overlap: I edited `src/app/api/placements/[id]/route.ts` and `src/app/dashboard/placements/[id]/page.tsx`, which the contracts builder may also be editing. My edit is one block in each (the timeline) plus one import, so a merge should be mechanical.
2. Not built: completing a cycle from this list. The list reads; the screens that do the work (hours, payroll, billing) still complete their own cycles.
3. A cycle of an old kind that is none of the three types is in no list and no count, as before, but can still be named as the next thing.

## Candidate and job pieces, piece 3: a firm's job feed and its job-posting data (Pax, 2026-12-13)

Legacy parity B12 (completion list row 31). Branch `duet/candidate-job-pieces-2026-12-13`.

- A firm's public jobs now read as a feed at `/api/site/<slug>/jobs`: JSON Feed 1.1, no sign-in, the same jobs in the same order as the firm's public page. It reads through `publicSite`, so the public flag, the open status and the firm's page being live decide it and nothing else does.
- The firm's page now carries one `application/ld+json` JobPosting block for each real opening the Owner said yes to, and a link to the feed in its head where it has jobs. Each block's address points at that job's card on the page (`#job-<id>`).
- A pool role gets no JobPosting block, since it is not a named opening. A flagged job with no dated yes on the record gets none either, since the block needs a posted date and the page never makes one up. Both are still in the feed and on the page.
- Neither the feed nor the blocks carry a rate, a person or the client. The hiring organization is always the firm.
- A feed read that throws is written down for staff before the 500 leaves, through the same wrapper other routes use.
- New pure rules in `src/lib/public-site/job-posting.ts`; route `src/app/api/site/[slug]/jobs/route.ts`; page part `src/app/site/[slug]/job-posting-data.tsx`. `BoardJob` gained `remote`.
- Checks: `__tests__/unit/job-feed-and-posting-parity-b12.test.ts` (36), `__integration__/tenant-job-feed-and-posting-parity-b12.test.ts` (18).

## For Pax (piece 3)

1. The client is never named in the feed or the JobPosting data, even for a job whose page card may name it. A feed is copied onward by machines, so I kept the narrower reading. Say if the feed should follow the page.
2. A job's address in the feed and the data is the firm's platform address (`https://<slug>.<platform host>`). A firm's own custom domain is not used yet.
3. The place is sent as the firm typed it, with no country, because the job record holds free text. Search engines accept it but may rank it lower than a structured address.
4. The feed is JSON Feed, not RSS or Atom. The completion list says "feed route" and names no format.
5. I added one line to `__tests__/invariants/every-route-has-a-door.test.ts` (the public route's reason) and changed the two route counts in `docs/security-posture.md`, as those rules require for a new route.

## Candidate and job pieces, piece 4: decline a job invitation with a short message (Pax, 2026-12-13)

Legacy parity B13 (completion list row 32). Branch `duet/candidate-job-pieces-2026-12-13`.

- A supplier's decline box already took a reason, and its help text said "The client sees this". The client did not: the words went out in one notice and were kept nowhere either side could read again. Now they are kept and read back.
- The message is one paragraph of up to 500 characters. A longer one is refused in a sentence and never cut. The box has a counter and its send button says why it is off.
- The client reads it on the job page, on that supplier's row: the day it declined and its words, or that it sent none. The supplier reads its own words back on its own card.
- Kept on the `INVITATION_DECLINED` line of the client's activity log (`payload.message`). No schema change. Both decline routes (`respond` and `decline`) write the same line. Older lines are read from their reason.
- Each reader is narrowed in the query: the client by its own job, the supplier by its own id. A second supplier on the same job is shown nothing of it.
- New pure rules in `src/lib/invitation-decline.ts`; readers in `src/app/api/invitations/decline-read.ts`.
- Checks: `__tests__/unit/decline-invitation-message-parity-b13.test.ts` (42), `__integration__/decline-invitation-message-parity-b13.test.ts` (17).

## For Pax (piece 4)

1. I read "decline an invitation" as the completion list words it: a supplier firm declining a job invitation. A candidate declining a bench ask or an interview still sends no note (`answerBody('DECLINE')` in `lib/consultant-portfolio/forms.ts`). Say if that one is wanted too.
2. These files belong to the demand domain, not to me: the two invitation routes, the inbox route, the job route and both screens. My edits are small blocks in each.
3. The `decline` route now writes an activity-log line where it wrote none. No screen calls that route today; the screen uses `respond`.
4. `respond` still lets a firm that already accepted change its answer to a decline, and `decline` does not. I left both as they were.
5. A decline message cannot be edited or taken back once sent.

## Candidate and job pieces, piece 5: candidate groups, and adding many at once (Pax, 2026-12-13)

Legacy parity B14 (completion list row 33). Branch `duet/candidate-job-pieces-2026-12-13`.

- **What a person can do now.** On the candidates screen a firm keeps its own named groups. Select rows in the table, press "Add to a group", and choose a group or name a new one: everybody selected goes on it in one call. A chip for each group filters the list to it. Inside a group, selected rows can be taken off it. "Groups" opens a small dialog to create, rename and delete.
- **Rules** (`src/lib/candidate-groups.ts`, pure): a name is 1 to 60 characters after tidying, unique within the firm without regard to case; up to 500 candidates a call; up to 200 groups a firm; a list holding anything but plain ids is refused whole.
- **Routes** (`src/app/api/candidate-groups`): `GET` and `POST` on the list, `PATCH` and `DELETE` on one group, `POST` and `DELETE` on its members. Reading needs `consultants.read`; every change needs `consultants.write`. The firm is always the caller's own.
- **A group never widens who a firm may read.** Each candidate named is asked of the same two ways the candidates list reads a record (a live bench listing to the firm, or a live seat at it). Anyone else is left out and counted, never named, and a real person at another firm is answered exactly like a made-up id. A member the firm can no longer read is not sent to the screen; the row is kept, so they come back if the listing does.
- **Schema** (queued in STATE.md, applied locally only): `CandidateGroup` and `CandidateGroupMember`, both additive. Registered in the seed rebuild's delete order and as written-at-runtime in the seed matrix.
- **Checks:** `__tests__/unit/candidate-groups-parity-b14.test.ts` and `__integration__/candidate-groups-bulk-add-parity-b14.test.ts`.

## For Pax (piece 5)

1. Groups belong to the firm and are shared by every seat that may read its candidates. There is no private, per-person group. Say if you want one.
2. The tables carry no "who made it" or "who added her" column. I left them off so the two tables stay additive and need no link rules in the seed rebuild. Say if you want that trail and I will add it.
3. Selecting many rows works in the table view only; the card view has no tick boxes. That is how the shared list component works today.
4. A candidate's own record does not yet show which groups she is on. The chips are the only way in.
5. Overlap to know about: `src/app/dashboard/consultants/page.tsx` is the same file the candidate-loop build is changing. My edit there is about 20 lines (two imports, five lines of state, six props on the list, three lines of dialogs); everything else is in the new file `groups.tsx` beside it.
6. Three new route files move the count in `docs/security-posture.md` from 566 to 569. None writes an access-log row, so the 156 stands.

## Sprint leftovers: mail retries (Pax's ruling, 2026-12-13)

Pax ruled: three attempts with backoff (minutes, then half an hour, then a couple of hours), then stop and surface the failure on the decision queue; never drop a mail silently. Branch `duet/candidate-job-pieces-2026-12-13`.

- **What happens now.** When an email notice does not leave, Etyme holds it and tries again after 5 minutes, then 30 minutes, then 2 hours. If a try leaves, the notice is settled and nothing else happens. If the third try fails too, Etyme stops and opens a card for the firm's Owner: who was not reached, which notice, and what to do. The notice itself stays in the person's Etyme inbox throughout.
- **Rules** (`src/lib/notify/mail-retry.ts`, pure): the waits, the three states (`WAITING`, `SENT`, `GAVE_UP`), what counts as worth another try (an email that failed; never a demo address, never a sender that is not set up), and the card's words.
- **The queue** (`src/lib/notify/mail-retry-queue.ts`): holds a failed notice once, claims each due notice before sending so two passes never send one twice, and opens one card a person a firm. A give-up that cannot go on a queue (the notice has no firm, or the firm has nobody in an Owner seat) is reported to Etyme's staff instead.
- **Route** `GET /api/cron/retry-mail` (cron secret): tries what is due, 25 a pass. It is on the daily job's list.
- **Nothing new is kept about a letter.** The notice is rebuilt from its own Notification row at each try. No body and no address is stored by the retry (record 110 stands).
- **Schema** (queued in STATE.md, applied locally only): `MailRetry`, additive.
- **Checks:** `__tests__/unit/mail-retries-three-tries-then-the-queue.test.ts` (47) and `__integration__/mail-retries-three-tries-then-the-queue.test.ts` (33).

## For Pax (mail retries)

1. **This fights something already built: the only timer runs once a day.** `vercel.json` has one cron, at 6 AM, which calls the daily job. So today the waits are the soonest a try may go, not when it goes. I added one helper: each time a notice does leave, Etyme also tries up to two that are due. Keeping the waits to the minute needs a timer that calls `/api/cron/retry-mail` every few minutes. That is a deploy setting, so it is yours and Forge's; I did not touch it. The webhook retry has the same limit today.
2. **Only email notices are retried.** I did not retry the other letters (sign-in links, invitations, résumé shares, course confirmations). Each of those already tells its sender on screen at once when it fails, and several withdraw a one-time link when the send fails, so a later resend would carry a dead link. Say if you want any of them retried and I will take them one at a time.
3. I read "three attempts" as three more tries after the first send, so four sends at most. Say if you meant three in all.
4. Every kind of failure is retried the same way, including a refusal for a bad address, which will fail all three. The card then says to check the address on the person's record.
5. Each refused try still raises the existing staff incident ("email: the provider refused a send"), so one notice that fails four times makes four of those.
6. One open card a person a firm. A second notice to the same person that gives up while the card is open adds no card.
7. Overlap: I edited `src/lib/notify.ts`, which belongs to the messaging domain (about 40 lines: the hold after a failure, the nudge after a success, and `deliverAgain`), and added a back-relation on `Notification`.
8. One new route file moves the count in `docs/security-posture.md` from 569 to 570. It writes no access-log row, so the 156 stands.

## Sprint leftovers: branches and a moved address (2026-12-13)

The owner's words on 2026-12-13: a company with several addresses means branches, and sometimes a company switches its address.

- **Branches were already built.** A company's Sites (Settings, Sites) are its branches: several per company, each with its own address, exactly one primary, and the primary is where a new job, an award and a bill open by default. Nothing new was needed for "several addresses, one primary".
- **Added: a site that moves keeps its old address.** When a person changes a site's address, the form shows one tick box: "This site moved here. Keep the old address as a past address." With the tick, the old address is kept under the site as a past address, with the day it was left and who saved it. Without the tick, the change is a correction and nothing is kept. A past address is never a branch.
- **Added: a company always has a primary site.** Unmarking the primary site is refused with a sentence that says to make another site primary instead.
- **Schema** (queued in STATE.md, applied locally only): `SitePastAddress`, additive.
- **Checks:** `__tests__/unit/site-moved-keeps-the-old-address.test.ts` (19) and `__integration__/site-moved-keeps-the-old-address.test.ts` (17). The existing `sites.test.ts` and `site-address.test.ts` still pass.

## For Pax (branches and a moved address)

1. **"The primary is the default everywhere" has one gap I did not change.** The postal line on outreach letters reads the separate legal or billing address (`CompanyAddress`) and does not fall back to the primary site. About eight outreach files read it. That line is a legal footer, so I left it for a ruling.
2. A move is the person's own word (the tick). There is no way yet to remove a past address that was kept by mistake.
3. Deleting the primary site through the API is still allowed with a warning, as before; the screen hides that button. I did not change it.
4. Overlap: I edited `src/lib/site-rules.ts`, `src/lib/sites.ts`, `src/app/api/settings/locations/route.ts` and the Sites screen, which belong to another domain. No new route file, so the counts in `docs/security-posture.md` stand.
5. The screen change was not checked in a browser. Browser checks are parked.
6. **Not from this change, but new on 2026-12-14:** `__integration__/client-cycle-writer.test.ts` (3 checks) and `__integration__/the-payer-matches-its-own-acceptance.test.ts` (1 check) fail on this branch and on the commit before it (d3d8d6c), where they passed on 2026-12-13. Nothing in them touches sites. My guess, not proven: they depend on today's date, and the UTC day turned during the run. Worth a look before the gate.

## Sprint leftovers: tenure is computed, never typed (2026-12-14)

Pax's ruling on 2026-12-14: tenure is computed, never typed. Derive it from the dates already on the record. Do not add a stored tenure field someone has to maintain.

- **Most of it already was.** The Tenure page, the award, the extension and Ask Etyme all read contract start and end dates through one calculation (`lib/tenure-days`). No tenure field was added.
- **Fixed: deciding two records are one person saved a typed figure.** `POST /api/identity` saved whatever month count the request carried and read it back as the person's tenure. The server now works the figure out from both people's contract dates at this client, and a figure in the request is not read. It is worked out again each time the pair is decided.
- **Fixed: the duplicate check added months instead of counting days.** Two records over the same twelve months read 24, and a contract still running read as nothing. It now counts the days once, to today, with the ledger's calculation. A stint no longer carries a month count at all.
- **Fixed: the horizon kept its own sum.** "What is about to go wrong" added one figure per contract, so a prime's line and its sub-vendor's line over the same months counted twice, and a cancelled contract with no end date kept counting for ever. It now reads the same counted days as the Tenure page: running, paused and ended contracts only, overlaps once, and a served break starts the count again where the client has a break rule.
- **Schema:** none.
- **Checks:** `__tests__/unit/tenure-is-computed-from-dates.test.ts` (20) and `__integration__/tenure-is-computed-from-dates.test.ts` (8). The existing identity, horizon and tenure checks still pass.

## For Pax (tenure)

1. **CLOSED 2026-12-15, see "One person, one tenure" below.** A confirmed "same person" link still changes nothing on the Tenure page. Nothing reads `IdentityMatch` except the identity route itself. So after a client confirms two records are one person, the ledger, the award and the extension still count them as two. The Identity screen's note says "tenure reads the link", which is not true today. Making the ledger read the link can block a real person at a limit, so I left it for a ruling. I did change the sentence after confirming so it no longer says "their tenure here now reads".
2. `IdentityMatch.monthsIfSame` stays as a record of the figure at the decision, written by the server only. It is not a field anyone maintains. Say if you would rather drop the column and work it out on read; that is a schema change for the queue.
3. The same route still saves `confidence`, `score` and `signals` from the request. They are not tenure, so I left them, but they are typed by the browser too.
4. The horizon now leaves out contracts that are draft, waiting on checks, verified but not started, or cancelled, for the tenure figure only. Its "break ends" line still reads every contract as before; I did not change that.
5. With no time limit rule the horizon still assumes 18 months, as before. With no break rule it no longer resets the count after a gap.
6. "Placement and employment start and end dates": tenure reads the sell contract's dates, which are the placement dates. I found no separate employment-date record that feeds tenure, so nothing else was wired in.
7. Overlap: I edited `src/lib/identity-resolution.ts`, `src/app/api/identity/route.ts`, `src/app/api/people/route.ts` (one line), `src/lib/governance-horizon.ts` and `src/app/api/governance/horizon/route.ts`, which belong to other domains, and removed the typed month counts from the fixtures in `__tests__/invariants/identity-resolution.test.ts`. No new route file.
8. No screen changed, so there is no screenshot pair for this piece.

## Sprint leftovers: company fields and the Companies import (2026-12-14)

Pax's ruling on 2026-12-14: follow the same pattern as the existing candidate import, the same field set as the company record on screen, the same validation, the same duplicate check by name.

- **A Companies sheet on Import records.** It is one more kind on the engine the candidate sheet uses (`lib/importable`, `api/imports/sheets`): choose a CSV, see what it would do, then load. Offered only to a seat with `vendors.manage`, the permission Add a company asks for.
- **Fields: the three boxes Edit shows on Companies.** Company name (required), Domain, Entity type. No new column, no schema change.
- **Validation: the screen's own readers.** Name two to 120 letters and never a reserved one; the domain through `readTypedDomain`, so an email address gives its domain and anything unreadable is refused for the row; a personal mail domain is not kept and the reply says so; entity type trimmed to 60. Bad rows show in the preview with their reason, and good rows beside them still load.
- **Writing: the screen's own door.** Each row runs the same look before recording and the same `writeRecord` that Add a company and Add contact run (`api/imports/sheets/company-row.ts`). So a row lands as not classified yet: no position, no agreement, nobody seated, nothing emailed, no domain claimed, one activity-log row per company and one for the load.
- **Duplicates: the screen's twin rule, answered the import's way.** Same domain is the same company whatever the name; with no domain on either side the name decides, without capitals, spaces or punctuation. Where the screen refuses a twin, the sheet makes no second record, fills a box that was empty and overwrites nothing. A name twice in one file is recorded once. Loading the same sheet twice changes nothing.
- **A firm on Etyme is never copied.** A row that matches one is refused in the screen's sentence and written to the access log first; the firm's own company is refused; a name alone that a firm on Etyme holds is refused with how to tell the two apart.
- **The page sentence.** Import records said "A Companies import is not built yet." It now says a sheet of companies loads there, worded for a seat that may and one that may not.
- **Checks:** `__tests__/unit/companies-load-from-a-sheet.test.ts` (29) and `__integration__/companies-load-from-a-sheet.test.ts` (19).

## For Pax (Companies import)

1. **No screenshot pair.** Import records changed (one sentence, one more kind of data to choose). This machine has no test browser, as noted above under "Test browser", so the pair has to be taken on the lead machine: `/dashboard/data` as an Owner, before and after, and once with the Companies kind chosen.
2. **"Company fields" added no new field.** The ruling says the same field set as the record on screen, and the record shows name, domain and entity type. The description, specialty and markets fields from the older list were not added. Say if you want them; they are a schema change for the queue.
3. **A row carries no position and no contact.** "What are they to you?" and the contact boxes on Add a company are not columns. Every row is not classified yet and is extended to Supplier or Customer on Companies, one at a time. Suppliers in bulk are still pasted on Suppliers.
4. **A twin is filled, never corrected.** A row for a company already on the list never changes its name, its domain or an entity type somebody typed. Correcting stays on Edit. Say if a sheet should be allowed to overwrite.
5. **The preview's "updated" count is by name only.** It counts a row as not new when its name is on the list in any capitals. The load itself uses the full twin rule (domain first), so a same-domain row under another name shows as new in the preview and is then answered "already on your list". The counts after loading are exact.
6. **A sheet can be used to ask, row by row, whether a domain is a firm on Etyme.** The screen answers the same question one company at a time, and each refused row is written to the access log as the screen's refusal is. A load is capped at 5,000 rows. Say if a sheet should stop after a number of such rows.
7. **Etyme address is not a column.** Add a company has a box for "their Etyme address"; the sheet looks a firm up by domain and name only.
8. Overlap with other domains: `src/app/api/companies/record.ts` (a second entrance, `lookBeforeRecordingAmong`, beside `lookBeforeRecording`, so the sheet reads the firm's list once and not once per row; both end in the same piece), `src/lib/team-structure/directory/words.ts` (the word "companies"), `src/components/settings/settings-says.ts`, and the pinned sentences in `__tests__/invariants/settings-says-why.test.ts` and `__tests__/invariants/team-structure.test.ts`. No new route file, so the counts in `docs/security-posture.md` stand.

## One person, one tenure (Pax's ruling, 2026-12-14; built 2026-12-15)

Pax's ruling: "when two records are confirmed as the same person, they merge into ONE person record, and since tenure is computed from the placement dates on the record, never typed, the merged record's tenure spans all of that person's placements automatically. There is no separate tenure to combine; if the merge leaves two placement sets on one record, the computed tenure must read across both."

What is built:

- `src/lib/same-person.ts`, new. It answers one question: which records are this person, at this client. It reads the client's own CONFIRMED rows in `IdentityMatch` and nothing else. Links chain, so A with B and B with C is one person. It stores nothing and adds nothing up.
- Every reader that works out tenure at a client now hands the placements of all of a person's records to the one calculation in `lib/tenure-days`. So 270 days on one record and 290 on the other read 560, and two contracts over the same weeks are those weeks once.
- The readers changed: the Tenure page, a person's own page, the register list, the award and activation check, the extension check, the submission door, the forecast (horizon), the nightly warnings, the twin's time-limit rule, the list of people who worked here before, the ask-back door, the regions page, the team structure page, and the screening list's "worked here before".
- The Tenure page shows one row for the person and says "Counted across 2 records confirmed as one person." The person's page says the same under the months.
- Taking the confirmation back on the Identity screen puts both records back exactly as they were, because nothing was rewritten.

Checks: 33 unit checks in `__tests__/unit/two-records-one-person.test.ts`, 22 end-to-end checks in `__integration__/two-records-one-tenure.test.ts`, and 4 at the submission door in `__integration__/a-second-record-is-no-way-past-the-time-limit.test.ts`.

## For Pax (one person, one tenure)

1. **The two rows in the database are not fused into one.** Your ruling says "merge into ONE person record". I built the result you asked for, one tenure read across both sets of placements, by reading the two records as one person. I did not rewrite two person rows into one. Three reasons. A person record carries a sign-in, so fusing two is an account-security change. The same record is read by every other firm it was sent to, and a confirmation is one client's decision from what that client was shown. And a fused record cannot be pulled apart again if the confirmation was wrong, while the link can be taken back on the same screen. The Identity screen has always said "Nothing is merged. Confirming links these as one person; both records stay, and tenure reads the link", and that sentence is now true. If you want the rows truly fused, that needs your ruling on whose sign-in survives, whether one client's confirmation may change what other firms see, and how a wrong merge is undone.
2. **The link is the confirming client's only.** Tenure at another client is not changed by it. There is a check for this.
3. **This can block a real person.** After a confirmation, the award, the extension and the submission door hold the person to the limit across both records. That is the point of the ruling, and it is also the cost of a wrong confirmation. The way back is the Identity screen: say they are not the same person, with a reason.
4. **Places that still read one record:** the worker's own Ask Etyme answer about her time limit reads only her own record, because showing a signed-in worker dates from another record would be a read of somebody else if the confirmation was wrong. The sandbox census page is not changed, because no Identity screen exists there. A person's data export stays per record.
5. **Rows are not merged on two lists.** The list of people who worked here before, and the register list, still show one row a record. Each row now reads the whole person's time and standing. Only the Tenure page and the forecast fold the two into one row.
6. **Who is asked back.** The ask-back door now refuses when the person is on site through the other record. Which supplier hears an ask still goes by the one record's own contracts.
7. The row on the Tenure page goes by the record with the earliest placement, so its name is that record's name. The access log records a read of both records.
8. Overlap: I edited files that belong to other domains: `src/lib/governance.ts`, `src/app/api/submissions/route.ts`, `src/app/api/tenure/route.ts`, `src/app/api/people/route.ts`, `src/app/api/people/[id]/route.ts`, `src/app/api/governance/horizon/route.ts`, `src/lib/agents/compliance-watch.ts`, `src/lib/twin/rules/tenure.ts`, `src/app/api/alumni/route.ts`, `src/app/api/alumni/ask-back/route.ts`, `src/app/api/program/regions/read.ts`, `src/lib/team-structure/read.ts`, `src/app/api/requirements/[id]/screen/route.ts`, and the two screens `src/app/dashboard/tenure/page.tsx` and `src/app/dashboard/people/[id]/page.tsx`. No schema change and no new route file.
9. Two screens gained one line of text each. There is no screenshot pair, because this machine has no test browser.

## Fuse with undo (owner's ruling, 2026-12-15; built 2026-12-16)

The owner chose "Fuse with undo" over leaving two records read as one. Until this, the product's rule was "the decision is recorded rather than the merge performed; nothing merges". That rule is now reversed for one case, and kept for the other.

What happens when a client confirms two records as one person on the Duplicate check:

- **Nobody signs in to either record.** The two are joined into one record, in one transaction. The older record stands. Every row in every table that names the newer record is moved to name the older one (read from the data model, so a table added later is covered without a change here). The newer record is not deleted. It is emptied, its address is parked on `fused.invalid`, and it stays as the hidden copy.
- **Somebody signs in to either record.** Nothing is joined. The pair stays two records, read as one for tenure exactly as built on 2026-12-15, and the page says the join waits for that person's own yes.

The undo: the Duplicate check now lists "Joined records". "Split into two records" asks for a reason, moves every row the join moved back to the record it came from, puts the address back, and records the pair as two people. Rows written after the join stay on the record they were written to.

Nothing is blended. A fact is never copied from one record onto the other. Where both records hold something only one may hold (a profile, a submission to the same job), the standing record's stays and the copy keeps its own, listed in the hidden copy.

Never moved: the link rows themselves, the access log and the event log.

Files: `src/lib/person-fuse.ts` (new), `src/app/api/identity/route.ts`, `src/app/dashboard/identity/page.tsx`, `src/lib/same-person.ts` (a joined pair reads as one record, not two read as one), `prisma/schema.prisma` (one proposed table). Checks: `__integration__/two-records-fuse-and-split.test.ts` (27), `__tests__/unit/two-records-fuse.test.ts` (16).

## For Pax (fuse with undo)

1. **One new table, proposed, not agreed: `PersonFusion`.** The schema is the architect's and I did not have a ruling for it. The hidden copy has to live somewhere that is not caller-supplied (`IdentityMatch.signals`), not delivered to tenants (`Event`) and not refused on update (`SecurityEvent`). It is one self-contained table with plain id columns, no relations, and no change to any other model. It is marked PROPOSED in the schema. If the architect wants it shaped differently, only `src/lib/person-fuse.ts` reads it.
2. **A client's click alone joins only records nobody signs in to.** A record somebody signs in to shows that person its pay and papers. Joining it on a wrong match would show one person another person's record, and a split cannot un-show it. Your 2026-11-28 rule (`lib/identity/linked-address`) says a sign-in joins a record only with the person's own yes. So that pair waits. **That screen is now built (2026-12-16, owner: "Build it"); see "The person's own yes" below.**
3. **A join is global.** There is one person record, so one client's confirmation changes what every other firm and client sees: the name and address of the record that stands, and one row where another client's Tenure page had two. The earlier build kept one client's decision at that client. The owner's ruling was put to him with this risk stated. Say if a join should need more than one client's confirmation.
4. **The copy's profile facts are hidden, not merged.** If both records had a profile, the standing record's headline, skills, phone and work authorization stay, and the copy's are not shown anywhere. Rates do not travel and firm notes stay with the firm that wrote them: the rows move to the one record, still owned by the same firm.
5. **Two submissions to one job stay two.** One job takes one submission a person, so the copy's submission stays on the copy and the client still sees both suppliers' submissions, the second under the copy's name. That is true history, and the existing first-timestamp rule already ranks them.
6. **Plain id columns that are not relations still name the copy** (for example who granted a seat, or team arrays of person ids). The join moves what the data model declares as a link to a person. I did not hunt loose id columns in 167 places.
7. **Logs stay where they were written.** The access log and event log still name the record that was read or acted on at the time.
8. **The parked address.** If a firm adds the copy's old address again, that makes a third record. The join does not make the old address a sign-in for the standing record, because that would be linking an address without the person's proof.
9. **Erasure.** The hidden copy stores the copy's old address so a split can put it back. Erasing a joined person should scrub it there too. That is `etyme-regulatory`'s file and I did not touch it.
10. **First sign-in after a join.** If a joined person later signs in for the first time, they see both histories. On a wrong match that is the remaining risk. The split is still available and puts the rows back.
11. **No screenshot pair.** There is no test browser on this machine, so the Duplicate check's new "Joined records" section has no before-and-after picture. It is parked with the other browser-only checks.
12. **Files of other owners that I edited:** `prisma/schema.prisma` (one table appended, and four lines added to the comment on `IdentityMatch`), `src/lib/domains.ts` (one line), `src/lib/seed-rebuild.ts` (the new table named in the delete order and its six id columns declared, as its own check demands of whoever adds a table), `__integration__/seed-covers-the-matrix.test.ts` (the new table named as written only when a person acts), the Duplicate check's route and page, and one earlier check of mine (`two-records-one-tenure`) whose people now sign in so that it still walks the read-as-one case.
13. **A public profile page on the copy.** If the copy had a public page switched on, its address still opens the copy's own profile. Records nobody signs in to should not have one, and I did not find a case, but nothing in the join switches it off.

## The person's own yes (owner's ruling, 2026-12-16: "Build it")

The owner was asked whether to add a step where the person agrees to a join, with "if both people sign in, both would be asked, and a no keeps the records apart". He answered "Build it".

What now happens when a client confirms a pair and somebody signs in to either record:

1. Nothing is joined. Each record somebody signs in to gets one question (`PersonJoinAsk`), and an in-app notice that names the asking company and opens the account page. No email is sent.
2. The person sees the question on their account page (`/dashboard/settings/password`), and a line for it in the account menu on desktop and phone. They are shown the company that asked and the other record's name. Nothing else of the other record is read before the yes: no address, no pay, no papers.
3. Every record somebody signs in to must say yes. Then the join runs, in the same transaction as the last yes. One no keeps the two apart.
4. The client's Duplicate check lists the pair under "Waiting on the person", says who it waits on or who said no, and can take the question back by recording the pair as two people. The staff member who asked gets an in-app notice of each answer.
5. The yes is read inside `fuseRecords`, from the table, for that exact question. No caller can hand in "the person agreed".

Which record stands: where one record is signed in to and the other is not, the signed-in one, whatever its age, so the person's sign-in, address and password are untouched. Where both are, the older one; the other record's sign-ins move to it and its address becomes a verified second sign-in address of the standing record (the 2026-11-28 `LinkedSignInAddress` mechanism, on the person's own yes). A split takes all of that back.

Checks: `__integration__/two-records-the-persons-yes.test.ts` (24) and `__tests__/unit/two-records-the-persons-yes.test.ts` (13).

## For Pax (the person's own yes)

1. **A second new table, proposed, not agreed: `PersonJoinAsk`.** Same shape of request as `PersonFusion`: self-contained, plain id columns, no relations, no change to another model, marked PROPOSED in the schema. The architect accepts it or says where the question should live instead.
2. **A no stands.** A client that confirms the same pair again does not put the question again, and the person has no screen to change a no into a yes. I chose this so a company cannot nag a person into a join. Say if a no should expire, or if the person should be able to change it.
3. **A no does not change the client's own count.** After a no the two records stay apart, but the client's link still reads CONFIRMED, so that client's Tenure page still counts them as one person until the client records them as two. The page says so beside the no. A person's "that is not me" is strong evidence the match is wrong, and a wrong match counts tenure against somebody who did not earn it. Rule on whether a no should also undo the client's confirmation. I did not make that call: it changes a compliance number on one person's word.
4. **One sign-in can say yes for a record nobody signs in to.** Where only one of the two is signed in to, that person's yes joins the other record, and they then see what is on it. If the match was wrong and they said yes anyway, they see another person's history. The split still puts the rows back; it cannot un-show them. Say if this case should need more proof, for example a link sent to the other record's address.
5. **Passwords after a join of two signed-in records.** The password door looks a person up by the record's own address, so after the join the second address signs in through Google, Microsoft or LinkedIn only. With a password the person uses the standing record's address. The copy's password stays on the hidden copy and comes back on a split. Changing that means editing `lib/auth`, which is not mine.
6. **The session of the record that did not stand ends working at the join.** Its address is parked, so its open session no longer finds a record. The answer tells the person to sign in again and the panel gives a button for it.
7. **No email to the person.** They learn of the question by the in-app notice and the account menu line. A person who rarely signs in will not see it soon. An email is a small addition if you want it, and then the mail's wording is yours.
8. **The question is on the password page.** It is the only account page every signed-in person has. If there is a better home, the panel is one component (`components/shell/join-ask`).
9. **No screenshot pair.** No test browser on this machine. The new panel, the menu line and the "Waiting on the person" section are parked with the other browser-only checks.
10. **Files of other owners that I edited:** `prisma/schema.prisma` (one table appended), `src/lib/seed-rebuild.ts` and `__integration__/seed-covers-the-matrix.test.ts` (the new table declared, as their checks demand), `src/lib/domains.ts` (one route registered), `__tests__/invariants/every-route-has-a-door.test.ts` (the new door listed with its reason), `src/app/api/identity/route.ts` and `src/app/dashboard/identity/page.tsx` (the ask and the waiting list), `src/app/dashboard/settings/password/page.tsx` (one panel placed), `src/components/shell/header.tsx` and `mobile-nav.tsx` (one menu line each), `docs/security-posture.md` (the route-file total moved from 570 to 571, as its check demands; the count of routes that log a read is unchanged at 156).
## The candidate loop, piece 1: onboarding papers land on her record (Pax, 2026-12-13)

Decision 215, release 2, "Document upload in onboarding fixed".

- **Found:** a paper she filed on her own page during onboarding (license, certification, degree, education evaluation) stayed on her own page only. It went to a firm only when a contract line asked for it, and a candidate being onboarded has no line, so the firm that asked her to onboard never saw it. Her résumé, I-9 Section 1 and background consent already landed.
- **Fixed:** the paper now also goes to each firm whose onboarding she accepted and that still holds her bench yes (`firmsOnboardingHer`), as a paper about her that arrived and nobody examined: on that firm's Paperwork, its examiners told, and its open request for it answered. The same file twice is one paper. Once she takes back her bench yes, nothing new goes.
- **On her card at the firm:** after her yes, each paper shows beside the I-9 and consent chips, as a link to the firm's existing paperwork door (`/api/documents/:id/file`), which already allows only the paperwork seat and logs every read.
- **Checks:** `__integration__/onboarding-papers-land.test.ts` (5, red without the fix), `__tests__/unit/onboarding-papers.test.ts` (13).
- **Not done:** no screen walk (no test browser here). Papers she filed before accepting stay with her; she files them again after her yes.

## The candidate loop, piece 2: each hop approved by her, on the record (Pax, 2026-12-13)

Decision 215, release 2, "She approves each upward hop, for one named next firm and one job, with an expiry; the bench recruiter can ask, never approve for her."

- **Rule:** a new table `HopApproval` (her, the firm sending, the next firm or address, the job, ASKED / APPROVED / DECLINED, who asked, when she answered, when it runs out, the submission it let through). `lib/hop-approval`.
- **Where it holds:** `POST /api/submissions` (a bench firm to the job's buyer; for a supplier's person a prime adopts, both hops) and `POST /api/submissions/:id/forward` (every onward and emailed hop). No live yes: nothing is sent, she is asked once, the firm reads "has been asked… Send again once they say yes." Her no holds and is not asked again.
- **Her answer:** her own page (panel "Where firms ask to send you", `GET/POST /api/me/hop-approvals`) or, with no sign-in, the mailed link `/hop-approval/:token` (signed, one ask; opening it changes nothing, the buttons answer). One door for both (`answerHop`). No firm seat can answer: another person's ask reads as not there.
- **Expiry:** a yes lasts 14 days, then the firm asks again. A yes already used cannot be changed.
- **Exception:** her own employer (a live EMPLOYEE seat at the firm sending) staffs her without an ask: the employment is that consent. For Pax to confirm.
- **Checks:** `__integration__/hop-approval.test.ts` (12), `__integration__/prime-to-client.test.ts` (forward held), `__tests__/unit/hop-approval.test.ts` (19). 23 older walk files now give her yes first (`herYes`, `herYesOnward`, `herYesAdopted` in the harness); no assertion loosened.
- **Schema:** STATE.md schema queue. Applied locally only.
- **Not done:** no screen walk (no test browser here).
## The candidate loop, piece 3: her profile masked until her yes (Pax, 2026-12-13)

Decision 215, release 2, "Her profile stays masked until her yes."

- **Rule:** a firm reading another firm's person (its supplier's or trading partner's bench, a match on its job, a listing a partner shared to it) reads a masked profile until she approves a hop to it or has already been sent to it: "A consultant at <firm>", her title (dropped where it carries her name), her skills and when she is free. Not her name, place, work authorization, public page or a handle to reach her. `lib/masked-profile` (`maskedProfile`, `saidYesTo`).
- **Where it holds:** matches (`GET /api/requirements/:id/matches`, rows from a supplier or trading partner; a buyer also gets no person id), the client's ask to a supplier (`.../matches/ask`: the answer, the thread message and the dashboard line), the partner bench (`GET /api/bench?scope=network`), Share to a partner's bench (the listing holds the masked name, title and skills), and Add to bench off a partner's bench (asks under the masked name).
- **Unmasked by:** an approved hop to that firm still live, or used; any submission of her that firm received; on the partner bench, somebody already the reader's own. A no or a yes that ran out masks her again.
- **Checks:** `__tests__/unit/masked-profile.test.ts` (8); new walks in `bench-reach` (3) and `bench-matching` (1). Six older walk files now find her by id or match, not by name, and assert the masked row; two source checks updated to the masked writes. No assertion loosened.
- **Not covered:** the scorer's own sentences on `POST .../matches` (a rerun) are returned to a buyer as written; the screen reads GET. A prime that holds her id still reads her name in one submission refusal (a missing pay rate). No screen walk.

## The candidate loop, piece 4: a résumé leaves only as a private link (Pax, 2026-12-13)

Built. The firm a submission went to opens her résumé at `/api/resumes/:id/file`, signed in, for seven days from the send (`Submission.resumeLinkUntil`, `lib/resume-link`). After that, or once taken back, it is refused with a sentence naming the firm to ask. She, or the firm that sent her, takes it back at `POST /api/submissions/:id/resume-link` (REVOKE); only the firm that sent her sends it again for seven more days (RENEW), and not after she took it back herself. Every open, refusal and move is on her record (RESUME_READ, RESUME_LINK_MOVED). A firm it was sent to never gets a stored file address: the bytes come through the door. A bench ask she has not answered no longer reads her résumé (it did: any listing, in any state). No mail attaches a résumé (checked: none did).

Checks: `__tests__/unit/resume-link.test.ts`, `__integration__/resume-private-link.test.ts` (7). 37 integration files that create submissions pass.

Not covered: no screen button yet for Take back / Send again; the route exists. A send from before the rule closes seven days after it was made, so an old submission's client loses the file once this deploys.

## The candidate loop, piece 5: the non-solicit on a hop across business layers (Pax, 2026-12-13)

Built, on the owner's trigger. A submission carries the non-solicit (`Submission.nonSolicitRequired`, `lib/non-solicit`) when it goes from one firm to another that has no relationship of its own with her: not on its bench by her yes, not her employer. It never fires inside one firm or where that relationship exists. Set on every hop: POST /api/submissions (both rungs of an adoption), the forward route, and the two invitation answers. Until the receiving firm accepts, it reads her as "A consultant at <sender>" on its submissions list, the submission, the requisition and the Place sentence, and her résumé does not open. One tick and one press on the submissions screen (POST /api/submissions/:id/non-solicit) accepts it; who and when are on the submission, and the terms are on her record (NON_SOLICIT_ACCEPTED). Matching keeps her masked to that firm until then.

How long it lasts (Sharath, 2026-12-13: "Let firms decide with default to 12 months"): each firm sets it on its settings page (`Company.nonSolicitMonths`, /api/settings/non-solicit), 12 months by default, any whole number of months with no upper limit, or no end date (null; Sharath: "Remove the cap"). Past 24 months, or with no end date, the firm gets a note, for information only, that some states limit how long they enforce a non-solicit; the setting saves as set, and nothing nudges a firm to shorten it (Sharath: Etyme protects recruiters and their firms for as long as they want). The length is copied onto each submission when it is sent, so terms already sent or accepted never change.

Where the work is in a state that may not enforce a no-hire promise (California, North Dakota, Oklahoma for now), the firm that sent her gets a suggestion on its submissions list and its settings page to check the terms there (the state is the job's site, else its location, else, for a remote job, the candidate's home state from her profile; with none, nothing shows); nothing is blocked or changed, and the first showing per firm and state is in the automation log (Sharath, 2026-12-13: "Let ai suggest to employers and they can fix when they want").

Checks: `__tests__/unit/non-solicit.test.ts`, `__integration__/non-solicit.test.ts`; three older walks now accept first (`acceptNonSolicits` in the harness).

Not covered: the interviews list still names her to the receiving firm (a round comes after a shortlist, so the firm has normally accepted by then); placing her is not blocked before the accept, since the award pays through the firm that sent her. "Pod submissions" are read as hops where the firm already holds her; the Pods plugin is parked and sends no submissions.

### The reveal lasts for the life of the submission chain (owner's ruling, Pax 2026-12-13 15:17 UTC)

- Once the firm she was sent up to across a layer has accepted the non-solicit, it reads her name and opens her résumé link only while that submission chain runs. When the hop, a hop before it, or every hop after it ends (rejected, withdrawn, not selected), she reads masked again and the résumé link closes ("This submission has ended…"). Placed is not an end: she works there.
- Her yes is the only thing that opens a reveal. An approved hop she has not been sent on yet reveals until it runs out; once used, the submission chain decides.
- One reader of the name for the receiving firm (`namesFor` in lib/non-solicit, `chainsOpen` in lib/masked-profile), now used by the submissions list and detail, the job's candidates, the interviews list and one round, a submission's rounds, and the screen.
- Not covered: a hop where the receiving firm already held her (no non-solicit) keeps her name, as before; so do sends made before piece 5 that carry no non-solicit.

## Package 8: contracts and their orders (Pax, 2026-12-13)

- A sell line's order panel lists its sales orders, a buy line's its purchase orders, oldest first, each with its dates; every order on the orders list names the contract it serves (decision 213 had the panel and the column; this adds the move).
- "Rate or terms changed: new order" on a line's panel: say what changed (rate or terms), why, and when the new order starts; raise a new order or pick an open one between the same two firms. The line moves to it in one step; the old order ends the day before and shows "replaced by X · rate change".
- A rate change also goes through the rate door, with its approval, from the new order's start date.
- The old order closes only when no other contract is still on it (decision 47: one order can serve many contracts). Otherwise it stays open and the move is still recorded.
- All orders stays the flat cross-contract list for billing runs.

## Package 9: the three-rule check (Pax, 2026-12-13)

- Rule 1, CV current: deleting the current CV makes the newest one left current, and the message says which. Deleting the last one still says the person now has no CV on file.
- Rule 2, no rate change after the candidate accepts: the candidate's own door already refused it; the thread's message door did not, so a rate offer posted on the thread reopened an agreed rate. Both doors now ask the same question and refuse with 409.
- Rule 3, commission cap: the cap was already applied on both commission runs. The new check runs many periods with several caps and proves the total never passes the cap, never goes negative, and never claws back when a cap is lowered.

## For Pax (packages 8 and 9)

1. Cap value: ruled by the owner (2026-12-13): each firm sets its own commission terms and cap in its settings (Payroll → Commissions defaults: per hour, or a share such as 4% or 8%, and an optional cap). Etyme sets no platform figure; no cap set means uncapped.
2. Rule 1 wording: built as "the newest CV becomes current when the current one is deleted". If you meant a check on deleting a submission, say so.
3. The rate record still reopens if somebody counters after an accept; both doors now refuse that counter, so it can't be written.
4. The past-25 seats message names only the $8 per extra seat a month, because whether a lifetime firm also pays $199 is still open.
5. One guide test fails on the lead branch: docs/guides/etyme-statement-and-fees.md changed in 499fcc4 but the published guide text was not refreshed.

## Round-5 screen defects, one at a time (Pax queue item 4, 2026-12-13)

| Defect | Commit | What changed | Checks |
|---|---|---|---|
| On-site counts disagree | 5630904 | People register counts people on live sell lines with no submission; one person with no offers reads Placed | `__integration__/on-site-count-agrees.test.ts` (6) |
| '/' hint contrast | e31c7d8 | Crumb slash and idle sort marks use the 5.4:1 faint ink; `text-etyme-rule` never used for text | `ui-213-contrast.test.ts` |
| Ask Etyme queue drawn twice | 5cf3e82 | With the strip showing, the reply says the items are on the card above | `ui-213-r5-queue-once.test.ts` |
| "token" on sign-in settings | cf8e603 | Panel says "directory key" | `sign-in-settings-says.test.ts` |
| Two dead anchors | d71a58d | Hero and empty states point only at sections the page draws | `ui-213-r5-anchors-land.test.ts` (every template × audience) |
| Portal 401 and empty "Your book" | a7812f5 | Signed out: no fetch, one line and a sign-in link | `ui-213-signin-tenant.test.ts` |
| Extra filled buttons | 816067e | Row and repeated-card actions are outlined; one fill per screen | `ui-213-r5-one-filled-button.test.ts` |
| 26 tap targets under 24px | 087737a | Every button min 24×24 in the shared styles; 12 standalone small links min-h 24px | `ui-213-r5-labels.test.ts` |
| Placeholder-only inputs, missing h1 | 043778f | 97 fields named (aria-label from the words beside them); Training, Proposals, Project teams head their refusal | `ui-213-r5-fields-named.test.ts` (parser over every screen) |
| 10–11px labels | 485e0d9 | Every text-[11px]/[11.5px] is 12px; eyebrow, lbl, stat-label, pill, th 12px; Tailwind small sizes 12px | `small-text-floor.test.ts` (floor now 12px) |
| Phone tables cut | 973d378 | 20 tables on 14 screens sit in the shared sideways-scroll box | `ui-213-r5-phone-tables.test.ts` (parser over every table) |
| Tenant door dates, repeat rows | ec7755a | "On the record since" is the earlier of the page going live and the first placement; neighbouring identical rows fold into "6 placements started" with the span | `ui-213-r5-tenant-door-dates.test.ts` (8) |
| Explainers above tables | b8d8022 | Alumni, supplier invoices, bench to bill, our bench, your commissions, program queue, approvers: each explainer kept word for word behind the "?" beside its heading. Bench and Timesheets were already fixed on this branch | `ui-213-r5-explainers-behind-tip.test.ts` (7) |
| Compliance notes, spec number on screen | a448758 | Compliance's two section notes behind the "?"; supplier trust signals no longer print "Addendum D §D.3.3", a plain sentence sits behind the "?" | same check (11), plus no spec section number in screen text |
| Jobs count changes with the tab | 61384ee | Route returns counts over every job the reader may see; Published, Archived and Matches tiles read them; footer says "Showing 20 of N" where the tab holds more | `__integration__/jobs-count-every-tab.test.ts` (3); 14 jobs integration files (310) and 19 unit files (439) still pass |
| Menu says Training, decision 181 says Trainings | c0cd243 | Menu label, refusal heading and could-not-open line say Trainings; route unchanged; CLAUDE.md Supplier row updated | sidebar-nav, refusal-names-the-page, fields-named, plugin-switch, deskless-one-door |
| Jammed login button at 390 | not changed | No browser on this seat and Pax's report is not in the repo, so I could not reproduce it. By the code at 390: logo 79px, Menu, Sign in and the outlined Start free fit with about 35px to spare, with no wrap set. Needs a seat with a browser | — |
| Candidate public link | 827411f | Card and bench already drew it on this branch (if Pax saw it missing, production may predate 7aa8beb/a4c5cd9). The Candidates list's Public chip now opens her page | `candidate-public-link-opens.test.ts` (3); `public-profile-reachable` now 13 (bench row before, with and after her yes) |
| Notices above the table (clarity pass) | this batch | Candidates: "N people are on your payroll, not here" was a panel above the table; now an "On your payroll" tile in the stats row that opens the bench. Payables: the note on why no days-to-pay figure shows sits behind the "?" beside the owed line | `ui-213-r5-explainers-behind-tip.test.ts` (13) |
| Client Payables: tile and line disagree on "open" (R5-6, Sharath's yes 2026-12-13) | this commit | Each line now carries the tile's own test of open and its word from it (`payableLine` in lib/money/supplier-invoices). A line cleared by a credit note reads "Settled by credit", one paid to the cent "Paid", one stored as paid with money still owed "Part paid" and counted; open lines show as attention chips | `payables-tile-and-line-agree.test.ts` (5); payables integration 11 files / 142 |
| Seat ruling: company-email employees billed like staff (Sharath, 2026-12-13) | 7ecb51d | One rule (`lib/money/seat-rows` + `isBillableSeat`) feeds the seat charge, the Plan & billing seat count, the lifetime plan's seats in use and the AppSumo 25-seat cap. An employee on one of the firm's own claimed domains (or a subdomain) is a seat even with no desk; free mail and Etyme's own domain never count. Placed workers (own-work reads only), viewers, consultants and client contacts stay free. Before, only a seat holding a desk counted, so a deskless company-email employee was free in the charge and the cap. Open for Pax: a placed W2 worker on a company email stays free | `company-email-seats` unit (10) and integration (3); related seat tests 8 files / 377, 4 integration files green |
| Seat ruling refined: own domain AND internal role (Sharath, 2026-12-14) | this batch | `isBillableSeat` now needs both: an address on the firm's own **proved** (verified) domain, and an internal role (any role beyond own-work reads, Viewer excepted); a worker the firm placed (EMPLOYEE or CONSULTANT, own-work reads) on the own domain is a seat too. Personal email, a client's domain, another firm's domain, an unproved claim, clients and viewers: free. Same rule in the seat charge, Plan & billing count, lifetime seats in use and AppSumo cap. Changed from before: staff with a role on personal email were seats, now free; own-domain employees with no role (Member) were seats, now free, so the join door no longer refuses on a full lifetime plan and the cap bites when a role is given; placed workers on the own domain were free, now seats. Guide line updated. Public pages still say "workers are never seats": left for the homepage work | `company-email-seats` unit (11) and integration (3), `lifetime-plan-holds` and `appsumo-redemption` integration updated; full rule and unit suite 1327 files green |
| Client 1% only when Etyme is the client's MSP (decision 220, money lane 2) | this batch | Already in the code: the client statement writer keeps a payment's fee only where Etyme's own record runs the client's whole program on the day it settled, and clips the $199 minimum to those days (`client-cycle-db` with `fee-rules`). Nothing proved it, so a new integration test does: the same paid bill carries the fee with Etyme as MSP, and none with no MSP, with another firm as MSP, or for a cycle after Etyme's seat ended. Noted, not changed: months before a cycle that were never written are billed late on it, at that month's own MSP | `client-fee-msp-only` integration (4), `client-cycle-writer` (7) green |
| Seats past 25 at $8 a seat a month (decision 220, money lane 3) | this batch | No Tier 4 still: a monthly firm past 25 seats stays on Tier 3, and its month is $199 plus $8 for each seat past 25 (`seatMonthPriceCents` in `pricing-flow`). It used to refuse the whole client cycle at 26 seats. Changed in one place and read by the client statement (its seat line names the seats past 25), the day-prorated statement, the tenant statement, the founder workbook and the billing panel's words. Lifetime plans are unchanged: no seat line, capped at 25 where a seat is given. Charging: the seat count is read when the cycle is written, so a seat taken during the month is charged that whole month; the day-prorated statement prices the extra seats by the day like the tier. Flagged: the public pricing and home pages still say up to 25 seats (pinned to decision 210 by rule tests) | rule and unit suite 1327 files green; money and seat integration 9 files (76) green |

Rule set after the last: 1174 files, 21179 tests green; unit 2611 green but the known guide test; integration over the public pages 104 green.

## For Pax (round-5 defects)

1. No old/new screenshot pairs: this seat has no browser (the Playwright download stays refused, and the cloud browser cannot open a local build). Every fix above is held by a test that reads the code; the pairs for decision 219 need a seat with a browser.
2. Left to the lead's decision-219 work (ce48ea8): door pages' hero ask and free line, the lead form timing refusal, the homepage sample table.
3. Tables below the fold and prose paragraphs: the explainers and notices that sat between a main screen's heading and its table are moved (b8d8022, a448758, this batch). Checked by reading the code on Candidates, Companies, Jobs, Submissions, Contracts, Timesheets, Expenses, Receivables, Payables and Bench; whether each table now starts above the fold needs a browser (parked).
4. Completion item 26 (decision 208), checked by reading, nothing built: a sent bill is the customer's open item and a payment row clears it without editing the bill (walk: `a-client-fourteen-days-late-pauses-new-work`); dunning 3/7/14 is built; a supplier receipt books its ledger entry at receipt (`ap/bills` via `bookEvent`); the payment run proposes, needs a second approver and writes a payment row per receipt (`recordKeyedPayment`), and the receipt's own Pay goes through the same write. No door marks a bill paid without a payment row. The screen walk needs a browser.

## Parked (needs a browser)

Per the owner's usage cuts (2026-12-13): not attempted on this seat.

- Old/new screenshot pairs at 1440 and 390 (decision 219 gate) for every screen change above.
- Jammed login button at 390.
- LearnAI look (track and lesson pages): a visual pass that needs to be seen.

## Take back and Send again for a sent résumé link (Dec 14)

- The firm that sent a résumé link now sees, on its sent submissions list, whether the link is open, taken back or ran out, with a Take back or Send again button when it may press one (needs the right to send submissions).
- The candidate sees the same on her own page under "Where your résumé is open", and may take any open link back. Only the firm can send it again, and not after she took it back.
- The receiving firm never sees these buttons.
- Tests: 4 unit tests on how the link reads, 1 integration walk (firm takes back, she reads it, firm sends again, she reads it open).

## Completion list, Dec 14 pass: stood down on B8, B11, B12

Items #29 (B8 apply fields), #30 (B11 contract timeline) and #31 (B12 job feed) were built on this branch on Dec 14, then reverted here: `duet/candidate-job-pieces-2026-12-13` already holds fuller versions (a68b15e B8 to B10 and B15, 0f650cd B11, ac5d3a2 B12, plus 0fe76e6 B13 and 43a5004 B14) that touch the same files. Two versions would only give Forge a conflict to settle. Forge's gate takes those from that branch. Still on this branch from Dec 14: seats past 25 at $8 a seat (8e5b9f3), the MSP-only client fee proof (2b29265), ADP and Paychex with both states, and the two-part seat test.

## Each hop in the submission chain approves on the record (Dec 14, Pax)

- New record, `HopSignoff`, one row per approval per hop: who approved, when, at which hop (1 = the first firm sending her). Rows are only ever added.
- Three parties can approve a hop: the sending firm (the seat that pressed send; a supplier's standing network offer; a key), the candidate (her yes to that one hop; her employer where her employer sent her; her yes to being put forward, for an email to a client off Etyme) and the receiving firm (its non-solicit click-accept, where the hop carries one).
- Written on all six ways a hop is made: put forward, send on, email to a client off Etyme, non-solicit accept, answering a job signed in, answering a job from its emailed link.
- `GET /api/submissions/:id/chain` reads the chain back from that record alone, hop by hop, in plain words, naming any approval that is not on the record and any non-solicit still to be accepted. She reads her whole chain; each firm reads only the hops it sent or received.
- Fixed on the way: when a prime adopted a supplier's person, her yes to the lower hop was written on the upper hop. Each yes now sits on its own hop.
- Flag for Pax: answering a job (signed in, or from its emailed link) sends her without asking her own yes to that hop; the firm asserts her consent. The record shows those hops with "the candidate's yes" as not on the record. Pax ruled 2026-12-15: ask her first (below).

### Answering a job asks her first (Dec 15, Pax)
- Pax: "Nothing goes out under a candidate's name without their yes; it's the same consent rule as the masked profile. If they say no, the answer doesn't go."
- Both doors (signed in, and the emailed link) now ask her for this firm, this client and this job before the submission is made: 409 HOP_ASKED until she says yes, 409 HOP_DECLINED on her no. Her own employer is the exception, as on every other hop.
- Her email is now required on an answer (422 NEED_HER_EMAIL), because it is how she is asked.
- On her yes the submission goes, her yes is tied to it, and hop 1 records HER_YES beside the sender (PERSON signed in, SIGNED_LINK by link).
- Known gap: her person, profile and resume made on the first, asked attempt stay on the firm's side while she decides.
- Tests: __integration__/answer-asks-her-first.test.ts (7), unit NEED_HER_EMAIL_SAYS.
- Submissions made before this read with their approvals named as not on the record; no backfill.
- Tests: 8 unit, 7 new integration checks across hop-approval, prime-to-client and candidate-to-client.
