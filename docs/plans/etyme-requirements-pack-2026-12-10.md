# Etyme — Requirements Pack (Dec 10, 2026)
Status: FOR SHARATH'S FINAL REVIEW — on his approval, this pack is submitted to Forge as one locked set, superseding the individual direction messages sent Dec 10. Source: Sharath's rulings, main chat, Dec 10, 2026. [Note from Pax: Sharath reviewed and approved this pack Dec 10 ~06:05 MT — "Once these are done and green - deploy" — so the status line above is superseded by that approval.]

## 1. Pricing — external (what the world sees)
- One tier system. AppSumo tiers = monthly tiers. Same bands, names, feature gates; only the payment shape differs (lifetime one-time vs monthly recurring).
- Tier 1 — $49 — up to 3 seats. This is the minimum entry price.
- Tier 2 — $99 — up to 10 seats.
- Tier 3 — $199 — up to 25 seats.
- No per-seat charge. The $19/seat price is removed from current pricing.
- No Tier 4. The $499 Partner-Agency tier is removed.
- White-label: OFF. Resell rights: OFF. The product is sold as the Etyme brand.
- Workers, clients, and viewers are free and sit outside the seat count.
- 60 days free (clock rule in §2).
- Implementation is extra (priced separately; shape not yet set).
- AppSumo lifetime = seats and access only, at the buyer's tier. AI and implementation are never included in lifetime.
- Partner program (unchanged): referral/commission under the Etyme brand — 30% of net earnings for 2 years, then 15% for life while active (quarterly activity target: new paying members ≥ 30% of the same quarter last year; payouts monthly after the partner's first 90 days). Net = revenue minus processing costs only. Partners bring customers to Etyme; they do not rebrand it.
- A tenant's own door (subdomain/site) in its own logo and colours is a product feature and is NOT white-labelling; it stays.

## 2. Billing — three layers, never merged
### Layer 1 — Customer billing (AR): the firm bills its customer
- Source of truth: the SO (sell-side rates + bill plan). Customer invoices draw from the SO only.
- A rate or terms change spawns a NEW SO, effective-dated from the change date. The old SO closes the prior day and is never edited.
- Split week (a change or month boundary inside a week): prorate by hours. Example: 32h in the old period / 8h in the new → amounts land 80/20.
- Split month: hours after the boundary go on the next bill as a labelled prior-month line; the earlier month keeps its own fee cap/minimum; an issued invoice is never edited (decision 198).
- Retroactive change: issued invoices are never edited. The difference lands as an adjustment line on the NEXT statement, attributed to the service month. Hours worked but not yet invoiced reprice under the new SO.
- Dunning (overdue invoices/payments only): Day 3 soft nudge · Day 7 soft nudge · Day 14 hard lock.
- Late payment: the fee follows the cash; any difference is billed as an extra line on the next statement.
### Layer 2 — Vendor billing (AP): the firm pays its suppliers
- Source of truth: the PO (buy-side pay rates + terms). Vendor payments draw from the PO only. Neither side reads the other's terms.
- A rate or terms change spawns a NEW PO, effective-dated; the old PO closes the prior day, never edited.
- Three-way match: PO/SO terms ↔ receipt ↔ supplier invoice → vendor open item + ledger entry at receipt.
- Payment run follows the SAP F110 pattern: select due open items by due date + terms → propose → pay → clear against bank clearing.
- A retro sell-side cut does NOT automatically cut resource/vendor pay backwards; the PO side settles as an adjustment in the next payment run.
- Every retro adjustment is ledger-flagged with its reason.
### Layer 3 — Etyme's fee: only when Etyme is the MSP
- Applies ONLY when Etyme itself is the MSP in the flow. It is Etyme-as-MSP's rule set — one configuration, not platform law.
- Client side: 1% of billings, capped per active contractor per month by bill-rate band: ≥ $60/hr → $99 · under $60 → $49 · under $30 → $25.
- Minimum: $199 per client per month — ONE minimum per client, split between agencies by billing share.
- Supplier side: flat 2%.
- Charged only when the client invoice is paid.
- Any MSP that onboards onto Etyme configures THEIR OWN fee and billing rules. The billing engine must be rules-configurable per MSP/tenant; Etyme's 1%/2% ships as Etyme's own configuration, never hard-coded as the only model.
### Platform billing mechanics (all layers)
- 60-day free clock: starts at the LATER of the contract created date and the actual start date. The clock never burns before work starts. From day 61, charging is by the day (prorated).
- Payment recording: staff only. The payer never records receipt.
- Day/month-rate contracts: convert at 8 hours/day for banding.
- Back-pay: fee attributed to the service month; counts toward the minimum only for days actually on site.
- Seat/AI clocks and other mechanics not covered here stay as already ruled in the decision register.

## 3. AI — bundles, routing, the twin
- AI is sold as prepaid bundles, bought INSIDE the app. Never included in the tier price — for monthly and AppSumo lifetime buyers alike. Never loose tokens, never metered billing. BYOK remains the own-key alternative.
- Freemium ladder: every account gets a small free starter allowance on DeepSeek (~$2–3 worth of usage). When it runs out, continued AI requires a paid bundle. Paid bundles unlock the better models — paying buys smarter AI, not just more AI.
- Routing is Etyme's. The customer buys bundles and outcomes and never picks a model. Etyme routes each task to its model behind the scenes.
- The twin: DeepSeek + Claude are the only primary engines. DeepSeek — volume lane: mining, extraction, sorting, first drafts, the free starter tier. Claude — judgment lane: customer-facing work, grading, decisions, money-adjacent work. ChatGPT is out entirely at this point — not a primary, not a spare. Adding it back needs a new ruling.
- One model pinned per workflow. Routing changes happen between workflows, never inside one.
- Memory lives in the Etyme record, never in a model: (1) the ledger (placements, invoices, people, payments), (2) working memory per firm/person stored as structured entries on the record, (3) an action log with provenance. Each call assembles its context from the record; results are written back in structured form; long histories are distilled into maintained summaries. Memory is per-tenant — a firm's agent only ever sees that firm's record.
- The serving model is recorded on every action (Etyme's internal cost/margin record, not a customer-facing choice).
- AI cost on courses is the publishing trainer's (standing rule, unchanged).

## 4. Homepage (etyme.com)
- Rebuild to the Confidence Flow in the final audit (etyme-homepage-ui-audit-2026-12-10): ① Promise → ② Your Door → ③ Pain, Named → ④ Proof of Mechanism → ⑤ Honesty → ⑥ Price, Real → ⑦ Low-Risk First Step → ⑧ One Ask.
- Pricing section: KEEP the audience tabs (For the firm that hires / For suppliers / For contractors) exactly as they are; the numbers inside become THIS pack's pricing (§1). Delete the intro paragraph above the tabs (it repeats the card below).
- Remove internal-state tiles ("Ready, not yet in use" / "Not live yet").
- De-duplicate: demo stats once, in the proof slot; each repeated line appears once.
- LearnAI shrinks to one tile + link.
- FAQ doubled: add setup time, data import, security, leaving.
- Page title: drop "Enterprise".
- Keep: hero line, "Which one are you?" role picker, problem section, "What Etyme doesn't do yet" block.
- Report-back carries screenshot pairs (desktop + phone); acceptance is on the rendered page, verified by Pax on live production.

## 5. Not in this pack (unchanged, not reopened)
- Dec 20 first release: build closed (2a8045824); no deploy before Dec 20; this pack's items land as post-close fixes on the release branch unless they are already in the closed build.
- Sales gate, lane map (Tapin and the second lane, see the lane map), plugin architecture, Trainings/Pods/Websites module specs: unchanged.
- Owner actions are not requirements: Stripe liveness + entity change, keys into Settings/Vercel, staging DB values, Founders Hub LinkedIn sign-in. They stay on Sharath's list separately.

## 6. Open items this pack does NOT decide
- Implementation pricing shape (flat fee vs rate-based) — unruled.
- Forge's three routine questions (seat billing + AI trial on the same clock · refreshed draft bill number · payer-cut flag cap) — Pax answers separately; they do not block this pack.
