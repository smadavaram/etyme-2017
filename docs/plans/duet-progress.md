# Duet progress (branch duet/first-cut-2026-12-12)

| Package | State | Tests | Walks (twice) | Screens |
|---|---|---|---|---|
| Sales playbook draft | Written, with Pax's four rulings (2026-12-12): `docs/plans/sales-playbook-draft.md` | n/a | n/a | n/a |
| Growth loops, ranked | Written, with Pax's four rulings (2026-12-12): `docs/plans/virality-loops-draft.md`. The partner page's stale "then 10%" comment is fixed to 15% | n/a | n/a | n/a |
| 1 Bill as a PDF | **Built, ready for the lead session's review.** `GET /api/invoices/[id]/pdf` | 12 unit + 8 integration pass; the two bill-link integration files (13) still pass; 15 route-wide rule files (446) pass | Not run: no test browser on this machine | None from a browser. A rendered sample of the PDF itself was checked with a PDF reader |
| 2 Candidate to an off-Etyme client | Not started. Pax ruled (2026-12-12): a private, expiring, revocable link that logs every open; never an attachment | — | — | — |
| 3 Three staff screens | Not started. Pax ruled (2026-12-12): build it; Forge runs the walks and screenshots at review | — | — | — |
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

## For Pax

- **Test browser.** This machine cannot download Playwright's browser (the download is switched off here, and overriding it was refused). Screen walks and screenshots cannot run on this machine; the lead session's machine would have to run them. Package 3 is all walks.
- **The NAICS list.** census.gov cannot be reached from this machine, so Etyme's list is 26 hand-picked codes for staffing and services work, and any other code is refused. Should someone with access load the full official 2022 list later, or is a short list the intent?
- **The model-scored match.** Only the rules score reads a job's codes so far. Should the model's score read them too?
- **A PDF button.** Should the bill screens get a "Download PDF" button in this package, or later?
