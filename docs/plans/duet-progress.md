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
