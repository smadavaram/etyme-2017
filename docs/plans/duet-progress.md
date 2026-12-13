# Duet progress (branch duet/first-cut-2026-12-12)

| Package | State | Tests | Walks (twice) | Screens |
|---|---|---|---|---|
| Sales playbook draft | Written, with Pax's four rulings (2026-12-12): `docs/plans/sales-playbook-draft.md` | n/a | n/a | n/a |
| Growth loops, ranked | Written, with Pax's four rulings (2026-12-12): `docs/plans/virality-loops-draft.md`. The partner page's stale "then 10%" comment is fixed to 15% | n/a | n/a | n/a |
| 1 Bill as a PDF | **Built, ready for the lead session's review.** `GET /api/invoices/[id]/pdf` | 12 unit + 8 integration pass; the two bill-link integration files (13) still pass; 15 route-wide rule files (446) pass | Not run: no test browser on this machine | None from a browser. A rendered sample of the PDF itself was checked with a PDF reader |
| 2 Candidate to an off-Etyme client | **Built, ready for the lead session's review.** `POST /api/submissions/[id]/client-email` and the page `/shared/[token]`. No schema change | 8 unit + 7 integration pass; the whole unit and rule suite (1281 files, 23430 tests) passes | Not run: no test browser here; Forge runs them | None from a browser |
| 3 Three staff screens | **Built, ready for the lead session's review.** The Owner's absorb panel on Plan & billing; the staff payments queue drawn on Superadmin. The three walks now press the screens | 6 unit + 7 integration (the walks' saves through the real routes) pass; the walk world was built three times on a scratch local database | Not run: no test browser here; Forge runs them twice | None from a browser |
| 4 Worker home address | Waiting: UI pack 213 is still red on the lead branch (ea91ce1) | — | — | — |
| 5 Search terms and NAICS | **Built, ready for the lead session's review.** Schema change applied locally only, row in STATE.md's schema queue, push held | 25 unit (search-terms-and-naics) + 18 (link-and-reading-211, its exact field list updated to six) + 7 integration pass; 19 route, schema and matcher rule files (316) pass | Not run: no test browser here; Forge runs them | None from a browser |
| 6 Trainings integration and the learner loop | **Built, ready for the lead session's review.** No schema change applied; one row queued in STATE.md | 13 unit (training profile, search and job gaps) + 271 integration (28 training files) pass; whole unit suite 23,583 pass | The learner loop walk (`__integration__/learner-loop.test.ts`) runs twice on fresh data through the real routes: 20 of 20 | None from a browser |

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
- What a walk cannot prove yet: approving a refund. Every approval is refused in a sentence until the books rule for a refunded Etyme invoice is made (`REFUND_NOT_RULED`), so walk-refund proves the request and the maker-checker line, not an approval. Its old gap line also named "a client payment"; a firm's own client-payment refund is not on this screen.

## For Pax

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
