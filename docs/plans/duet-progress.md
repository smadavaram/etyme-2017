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
- Matching: the rules score gains a "Nature of Work" factor (weight 0.10) only when the job names codes: 100 when she holds one of them, 30 when she holds only others, 50 when she holds none. A job with no codes scores exactly as before. The model-scored path does not read codes yet.
- Not built: the screens that edit a company's or a job's codes (the routes are there). The brief named the data and the saves.

## Package 2: what was built (decisions 214 and 215, Pax 2026-12-12)

- `src/lib/candidate-to-client.ts`: the six NDA-safe fields (name, title, skills, experience, education, certifications), taken by name so a field added to her record later cannot reach a client by accident; never rate, phone, email, work authorization or notes. Her yes (`consentStands`): the representation at this client with a consent day, held or asked, not ended, not run out. The email's words, the one-address check, and the lines the link page prints.
- `POST /api/submissions/[id]/client-email`: `draft` shows the email and the profile and makes nothing; `send` is the one person's yes. Only the firm that put her forward (another firm gets a 404, logged); only to a client not on Etyme; her yes first; nothing is made where no email can leave (`mailLeaves()`). It makes a private link (a `DocumentShare` with one `CANDIDATE_PROFILE` item, 14 days), writes `DOCUMENTS_SHARED_EXTERNALLY` on her record before the mail goes, sends through the mail door, and withdraws the link at once if the mail did not leave. The firm withdraws a sent link with the existing `POST /api/document-shares/[id]/revoke`.
- The résumé file never leaves, not even by link: the file carries her phone and email. The client reads the six fields on the link page.
- `GET /api/shared/[token]` now returns the safe profile for a candidate share (only for the person the share is about), and leaves it out of the file list. Every open was already logged on her record.
- `src/app/shared/[token]/page.tsx`: the page the link opens. It did not exist, so document-share links (`/shared/...`) opened a 404 before this; the same page now serves them too.
- Not built: the Send button on the submission screen. The route is there.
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
- **The NAICS list.** census.gov cannot be reached from this machine, so Etyme's list is 26 hand-picked codes for staffing and services work, and any other code is refused. Should someone with access load the full official 2022 list later, or is a short list the intent?
- **The model-scored match.** Only the rules score reads a job's codes so far. Should the model's score read them too?
- **Buttons.** Packages 1 and 2 built the routes but no buttons: "Download PDF" on the bill screens, and "Email to client" on a submission to a client off Etyme. Should they be built now or later?
- **The client link's length.** It runs 14 days. Is that right?
