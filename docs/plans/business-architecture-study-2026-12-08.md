# Etyme business architecture study, 2026-12-08

Built from six area maps checked against the code and decisions, then one synthesis. Estimates, not measurements.

# Etyme business architecture study (2026-12-08)

Sources: the verified capability map (111 capabilities) and two plans, read only: `/home/user/etyme-2017/docs/plans/wbs-two-week-sprint-2026-12-07.md` and `/home/user/etyme-2017/docs/plans/completion-timeline-2026-12-07.md`. Agent-days come from reviewers. They are not measurements. Every token and cost figure is an estimate.

**Status words:** LIVE = live, not retested in production · PART = partly built · MISS = not started · BRANCH = built, on a branch only · DNB = decided, not built.

---

## 1. Business architecture

### 1a. Value streams (columns) by capability area (rows)

| Area | Source to contract | Contract to onboard | Work to approve | Approve to invoice | Approve to pay | Expense | Record to report | Govern and protect | Grow |
|---|---|---|---|---|---|---|---|---|---|
| **Demand** | Job requests LIVE · Send job LIVE · Matching PART · Submissions LIVE · Interviews LIVE · Offer PART · Pods DNB | Award LIVE · Contracts LIVE · POs PART · Agreements PART | – | Date warning / bill across parties MISS | – | – | – | Sites LIVE · Supplier qualification LIVE | – |
| **Money (tenant)** | – | – | Timesheet LIVE · Overtime PART · Cycle dates LIVE | Bills LIVE · Whole cents MISS · Void/credit note MISS · Over-bill MISS | Pay gate LIVE · Bank check LIVE · Remit-to PART · Payment run PART · Pay periods PART · Monthly arrears PART · Payroll export LIVE · Pay card rule MISS · Commissions LIVE · Client codes PART | Expenses LIVE | Reports LIVE · Ledger row PART · Accounting feed (Layer 9) DNB · Platform billing BRANCH | – | – |
| **Etyme billing** | – | – | – | Price rules BRANCH · Proration PART · Client fee PART · Billing run MISS | Credit packages BRANCH · Pay link MISS · Remit-to / "Bill this week" MISS | – | Invoices and credit notes PART · Statement MISS · Plan screen PART · Superadmin books PART · Provider cost PART | AI draw PART · Dunning PART · Day 61 PART · 10k test MISS | Partner program PART |
| **Platform** | – | Onboarding LIVE | – | – | – | – | Company fields / import MISS | Sign-in LIVE · Tenant stack PART · Several addresses MISS · Seat by date LIVE · One-login PART · Owner ladder LIVE · Second check PART · Grants LIVE · Role request DNB · Team tree LIVE · Setup gates LIVE · Settings LIVE · Mail LIVE · Outbox MISS · Teams PART · Access log LIVE · Door LIVE · Masking LIVE · Reveal window MISS · Attestation MISS | Plugins tab BRANCH · Integrations PART |
| **Ask Etyme and agents** | Chains 1, 2, 3, 5 LIVE | – | – | – | Chain 4/5 money agents BRANCH | – | Ask at 90% PART · Pack batch 1 MISS | One-card LIVE · Queue home PART · Approval route LIVE · Role contracts LIVE · Runner/meter PART · Chain 6 BRANCH · Activity spec PART · Model gateway BRANCH · Ask routing BRANCH · Cost ledger BRANCH | Recruiter mail DNB |
| **Grow** | – | – | – | – | – | – | – | – | Tenant door LIVE · Three-layer door BRANCH · Tenant pages PART · Site editor LIVE · Websites DNB · Portal LIVE · Resume /c LIVE · Basic outreach LIVE · Advanced outreach DNB · Plugins in Settings PART · LearnAI LIVE · $7.99 link MISS · Founder course BRANCH · Trainings DNB · Train-to-bench LIVE · Pods PART · Proposals PART · Employer of record DNB · Bench LIVE |

**Papers.** The papers trust flow has no row of its own in the map. Two papers packages are in the sprint WBS but not in the map: WP 2.1, the insurance-expiry block, and WP 2.3, tenure display. Both are carried into the WBS below as R1 and R2.

### 1b. Layers (top to bottom)

| Layer | What it is | State |
|---|---|---|
| Parties and doors | Client, MSP, Integrator, Supplier (prime, sub-vendor, bench), one-person firm, worker. Public doors: `/site`, `/portal`, `/c`, LearnAI | Doors live, not retested. Party pages not built |
| Screens and Ask Etyme | The Dashboard menu per party; Ask Etyme with one job, one card | One-card screen live. Queue-as-home waits on the Vision UI file |
| Rules and gates | Pay gate, setup gates, verified-Owner gates, BLOCK/WARN papers, role contracts, the door on every route | Live but not retested. Money-integrity gaps: cents, void, over-bill, maker/checker |
| One ledger | Record ledger, TwinAction, AccessLog, AutomationLog | Partial: not every money act writes a row yet (M3) |
| Plugins | Train-to-bench, website, outreach, pods, proposals. Off by default | Switch built. Tab under Settings is on a branch only |
| Connectors | Accounting feed (Layer 9), Teams, directories, payroll file | Payroll file live. Layer 9 decided, not built. Teams and directories partial |
| Model gateway | Tiered by data class; Lane C never sent; cost ledger | On a branch only. Waits on the model key and the data processing agreement |

---

## 2. Status by area

| Area | LIVE | PART | MISS | BRANCH | DNB | Total | Agent-days |
|---|---:|---:|---:|---:|---:|---:|---:|
| Demand | 8 | 4 | 1 | 0 | 1 | 14 | 18 |
| Money (tenant) | 9 | 7 | 4 | 1 | 1 | 22 | 41.5* |
| Etyme billing | 0 | 10 | 5 | 2 | 0 | 17 | 20.5 |
| Platform | 12 | 5 | 5 | 1 | 1 | 24 | 28.5 |
| Ask Etyme and agents | 4 | 4 | 1 | 5 | 1 | 15 | 33.5 |
| Grow | 8 | 4 | 1 | 2 | 4 | 19 | 48 |
| **All** | **41** | **34** | **17** | **11** | **8** | **111** | **about 184** |

\* Money's figure includes "platform billing" (6 days). Those 6 days repeat the Etyme billing row, so they are counted once in the total.

**Nothing has passed a production retest.** 41 items wait mainly on the tester.

**Top gaps:**
1. Money integrity: whole cents, void and credit note, a ledger row per money event, the over-bill second approver, stored pay periods, maker and checker on the payment run.
2. Etyme cannot charge yet. Nothing calls the billing run, and the 43 Fable findings (3 of them blockers) are open.
3. Tapin's payroll inputs: the four pay defaults, the overtime rule and the first pay period on Dec 27.
4. Keys not pasted (model, Microsoft, LinkedIn, second-check backup, payment provider). These block sign-in doors, Teams, the gateway and pay links.
5. The record 105 rulings block the mail outbox and company fields.
6. No security attestation path is started.

---

## 3. WBS (work packages)

**Token estimate:** about 2M tokens per agent-day (range 1.5–3M), for the builder plus tests and the walk. A Fable review adds about 6M per money or security area.

**Columns:** L = in the launch cut, F = follows launch. Gate: Fable = Fable review required. Person = needs a person's answer or key.

**Demand**

| # | Package | Days | Tokens | Depends on | Gate | L/F |
|---|---|---:|---:|---|---|---|
| D1 | Saved walks and retest: jobs, send job, interviews, sites, contracts list | 2.5 | 5M | Tester | – | L |
| D2 | Submissions consent; WP 3.2 availability, tier, consent | 1 | 2M | – | – | L |
| D3 | Offer record finished (WP 3.1) | 1 | 2M | – | – | L |
| D4 | Award clicked first, job to activate (WP 6.4) | 1 | 2M | Walk harness | – | L |
| D5 | POs shown and added on the contract (WP 6.5, screen part) | 1 | 2M | – | – | L |
| D6 | Agreements on each contract; `BuyContract.msaId` | 1 | 2M | Architect; ruling 123 | Person | F |
| D7 | Order/line date warning; bill across parties (WP 3.3) | 2 | 4M | M-fixes | Fable | L |
| D8 | Supplier qualification, four roles walked | 1 | 2M | Demo seats filled | Person | L |
| D9 | Matching turned on with the model | 1.5 | 3M | Model key | Person | F |
| D10 | Pods contracts and milestones | 6 | 12M | Sprint end | Fable | F |

**Papers (from the sprint WBS; not in the map)**

| # | Package | Days | Tokens | Depends on | Gate | L/F |
|---|---|---:|---:|---|---|---|
| R1 | Insurance-expiry block with renewal (WP 2.1) | 1 | 2M | – | Fable | L |
| R2 | Tenure display (WP 2.3) | 1 | 2M | – | – | L |

**Money (tenant)**

| # | Package | Days | Tokens | Depends on | Gate | L/F |
|---|---|---:|---:|---|---|---|
| M1 | Whole cents audit (WP 1.1) | 1 | 2M | – | Fable | L |
| M2 | Void; credit note releasing lines (WP 1.2) | 1.5 | 3M | Possible schema change | Fable | L |
| M3 | Ledger row for every money event (WP 1.3) | 2 | 4M | – | Fable | L |
| M4 | Over-bill second approver (WP 1.4) | 1 | 2M | – | Fable | L |
| M5 | Stored pay periods (WP 1.5) | 2 | 4M | Architect schema slot | Fable, Person | L |
| M6 | One money rule on the Ask pay card (WP 1.6) | 1 | 2M | M7 | Fable | L |
| M7 | Payment run, maker and checker, approvals screen (WP 1.7) | 3 | 6M | Second-check key | Fable | L |
| M8 | Timesheet walk; Tapin timesheet on import (WP 5.1) | 1.5 | 3M | Tester | – | L |
| M9 | Overtime at a changed base | 1.5 | 3M | Day-1 item 5 | Fable, Person | L |
| M10 | Monthly pay in arrears for Tapin | 1.5 | 3M | Day-1 item 3 | Person | L |
| M11 | Walks: expenses, bills, receipts, commissions, reports | 5.5 | 11M | Tester | – | L |
| M12 | Bank check retest; seal key; non-Owner reveal | 1.5 | 3M | Seal key | Fable, Person | L |
| M13 | Cycle dates: close the record 41 items | 1 | 2M | Money answers | Person | L |
| M14 | Payroll export proven once | 0.5 | 1M | Dec 27 cycle | – | L |
| M15 | Supplier remit-to per customer (WP 6.3) | 1 | 2M | – | Fable | L |
| M16 | Client codes on bill lines | 2 | 4M | After Tapin payroll | – | F |
| M17 | Layer 9 accounting feed | 8 | 16M | Billing done; client's chosen system | Fable, Person | F |

**Etyme billing (WP 6.1 and 6.3)**

| # | Package | Days | Tokens | Depends on | Gate | L/F |
|---|---|---:|---:|---|---|---|
| B1 | Price rules and client fee, one rule | 1 | 2M | Pricing ruling | Fable, Person | L |
| B2 | Seat proration to the day | 1 | 2M | CLIENT_CONTACT seat ruling | Fable | L |
| B3 | Month-end billing run | 2 | 4M | B1, B2 | Fable | L |
| B4 | Credit packages: ledger, webhook in one transaction | 1.5 | 3M | Payment key | Fable, Person | L |
| B5 | Invoices and credit notes; Net 30; numbering | 1.5 | 3M | – | Fable | L |
| B6 | Statement screen; plan screen shows the adopted price | 2.5 | 5M | B3 | – | L |
| B7 | Pay link; dunning; day-61 rule | 2.5 | 5M | Payment key; Pax ruling | Fable, Person | L |
| B8 | Superadmin books, segregation of duties | 2 | 4M | Second staff person | Fable, Person | L |
| B9 | Widen the cost columns to 64-bit | 0.5 | 1M | Architect | – | L |
| B10 | 10,000-transaction screen test; re-audit | 2 | 4M | All of B; D4 | Fable | L |
| B11 | AI draw on every agent act | 1.5 | 3M | Cost ledger | – | F |
| B12 | Partner program accrual | 1.5 | 3M | B3; payouts ruling | Person | F |

**Platform**

| # | Package | Days | Tokens | Depends on | Gate | L/F |
|---|---|---:|---:|---|---|---|
| P1 | Walks and retest of the 12 live platform items | 6.5 | 13M | Tester | – | L |
| P2 | Second-check backup; passkey proven | 1 | 2M | Key | Fable, Person | L |
| P3 | Sensitive-number reveal window (WP 2.2) | 1.5 | 3M | P2 | Fable | L |
| P4 | Mail outbox with retries (WP 4.1) | 1.5 | 3M | Ruling 105 | Person | L |
| P5 | Company fields and import (WP 4.3) | 2.5 | 5M | Ruling 105 | Person | L |
| P6 | Security attestation evidence | 2 | 4M | Provider chosen | Person | L |
| P7 | One person, several addresses (WP 4.2) | 2 | 4M | Architect | Fable | F |
| P8 | Tenant directory sign-in proven | 2 | 4M | Real client; Microsoft secret | Person | F |
| P9 | One-login seating (161) | 1 | 2M | Production access | Person | F |
| P10 | Plugins tab deployed | 1 | 2M | Pax | – | F |
| P11 | Integrations under Settings | 4 | 8M | Layer 9 | – | F |
| P12 | Teams proven | 1.5 | 3M | Microsoft secret | Person | F |
| P13 | Three-person role request | 2 | 4M | Schema | – | F |

**Ask Etyme and agents**

| # | Package | Days | Tokens | Depends on | Gate | L/F |
|---|---|---:|---:|---|---|---|
| A1 | One-card retest; fill the demo seats | 1 | 2M | Tester | Person | L |
| A2 | Approval route retest | 0.5 | 1M | Tester | – | L |
| A3 | Role contracts: refusals name who may act | 1 | 2M | – | – | L |
| A4 | Chain 4/5 money agents | 4 | 8M | B fixes | Fable | F |
| A5 | Decision queue as the signed-in home | 2 | 4M | Vision UI file | Person | F |
| A6 | Runner caps and meter | 2 | 4M | Credits live | – | F |
| A7 | Chains 1, 2, 3, 5 retest and rest | 3 | 6M | Ruling 105; item 10 | Person | F |
| A8 | Chain 6 compliance watch | 2 | 4M | Regulatory | – | F |
| A9 | Reconcile the activity spec in STATE | 1 | 2M | – | – | F |
| A10 | Model gateway and Ask routing proven | 3 | 6M | Model key; data processing agreement | Fable, Person | F |
| A11 | Ask Etyme at 90% | 4 | 8M | Model key | – | F |
| A12 | Cost ledger and credits live | 2 | 4M | Charges switched live | – | F |
| A13 | Pack batch 1 | 3 | 6M | Ruling 105 | Person | F |
| A14 | Recruiter mail; worker's own agent | 5 | 10M | Company agents | – | F |

**Grow**

| # | Package | Days | Tokens | Depends on | Gate | L/F |
|---|---|---:|---:|---|---|---|
| G1 | Tenant door fix deployed (cut-learn2) | 0.5 | 1M | Pax | – | L |
| G2 | Three-layer door; tenant pages | 4 | 8M | Pax visual grade | – | F |
| G3 | Site editor; portal; /c; LearnAI; founder course; bench retests | 6 | 12M | Pax; tester | – | F |
| G4 | Basic outreach behind its plugin switch | 3 | 6M | Day-1 item 10 | Person | F |
| G5 | Plugins under Settings | 1.5 | 3M | Navigation test | – | F |
| G6 | LearnAI $7.99 link | 1.5 | 3M | Billing live | Fable | F |
| G7 | Websites module | 6 | 12M | App complete | – | F |
| G8 | Trainings module | 7 | 14M | App complete | – | F |
| G9 | Pods (full) and proposals | 12 | 24M | D10 | Fable | F |
| G10 | Advanced outreach | 6 | 12M | G4 | – | F |
| G11 | Employer of record | 0 | – | Ruling 186 | Person | F |

---

## 4. Launch cut (selling to paying firms)

**Must be done first: the trust flows.**
- **Papers:** R1 insurance block, R2 tenure display, D3 offer, D4 award to activate, D8 supplier qualification.
- **Money:** M1–M15 and D7.
- **Etyme charging its tenants:** B1–B10.
- **First week of a real firm:** P1–P6, D1, D2, D5, A1–A3, G1.

| Launch cut | Days |
|---|---:|
| Demand and papers | 11.5 |
| Money (tenant) | 25.5 |
| Etyme billing | 16.5 |
| Platform | 15 |
| Ask Etyme | 2.5 |
| Grow | 0.5 |
| **Total** | **about 71.5 agent-days** |

**Can follow launch (about 114 agent-days):** matching with the model, Ask Etyme at 90%, the gateway proven, the agent chains, the queue home, Layer 9, client codes, directories, Teams, several addresses, role requests, every Grow module (websites, Trainings, Pods, proposals, outreach), the partner program, and employer of record.

**Outside any token budget:**
- The tester's 41 production retests.
- Pax's deploy word.
- The keys.
- Real firms signing up.

---

## 5. Token and cost total (estimates)

**Rates used (blended):** builders about $1.60 per million tokens; Fable reviews about $3.10 per million.

| Scope | Builder tokens | Fable reviews | Read-only checks | Total tokens | Cost |
|---|---|---|---|---|---|
| Launch cut (71.5 days) | ~143M ($229) | 8 × 6M = 48M ($149) | 6 × 1.6M ≈ 10M ($15) | **~200M (range 140–290M)** | **~$395 (range $280–580)** |
| Full list (~186 days) | ~372M ($595) | 14 × 6M = 84M ($260) | 12 × 1.6M ≈ 19M ($31) | **~475M (range 330–680M)** | **~$885 (range $620–1,270)** |
| Sprint WBS, for comparison (37.5 days) | | | | 60–115M | $120–220 |

**Checks on these figures:**
- The launch rate works out to about 2.8M tokens per agent-day. That sits inside the sprint WBS range of 1.6–3M per day, so the two plans agree.
- On a plan, usage limits bind before dollars do. A pause has already cost a day once.

---

## 6. Team structure (RACI)

**Key:** R = does the work · A = accountable, makes the call · C = consulted · I = informed.

| Work | Sharath (owner) | Pax (architect) | Tester | Forge (coordinator) | Agents |
|---|---|---|---|---|---|
| Money, signing, people, outside sends, keys | A | C | I | I | – |
| Architecture, batching, deploy word, sprint exceptions | I | A | C | R | etyme-release C |
| Acceptance (production retest) | I | C | A/R | I | etyme-retest-intake skill R |
| Schema changes (one at a time) | – | A | – | C | etyme-architect R |
| Building a package | – | I | – | A | domain agent R via etyme-work-package |
| Money and security review | – | I | – | A | Fable review R (a model that did not build it) |
| Screen walks (run twice) | – | C | C | A | etyme-screen-walk R, by a non-builder |
| Daily cut and release | – | A (word) | I | R | etyme-daily-cut, etyme-daily-release |
| "Does this exist?" | – | – | – | C | etyme-scout R (read only) |
| Propose decisions | A | C | – | R | etyme-flow R (proposes, never closes) |

**Which agent owns which area:**

| Area | Agent |
|---|---|
| Money (M, B) | etyme-money |
| Papers and sensitive numbers (R1, P3) | etyme-regulatory |
| Mail, outreach, Ask Etyme wording | etyme-conversation |
| D packages | etyme-demand |
| Bench and Tapin (M8, pack batches) | etyme-supply |
| Public words and doors (G) | etyme-market |

---

## 7. Two-week plan (Dec 9 to Dec 22)

**Capacity:**
- At most 4 agents at once, one per code area. The schema queues through the architect, so M5, B9, D6 and M2's column run one at a time.
- Ceiling: 4 × 10 weekdays = 40 agent-days.
- Realistic: **25–30 agent-days**, after retest fixes, Fable rework and usage pauses.
- That is about 35–40% of the launch cut.

**Daily rhythm (decision 188):**
- Packages that passed all five gates join the daily cut.
- The cut releases the same day on Pax's word.
- The tester retests in Tapin production.
- A failed item becomes the next morning's first package.

| Day | Money stream | Demand / papers stream | Platform / conversation stream | Billing stream |
|---|---|---|---|---|
| Tue Dec 9 | Sharath's day-1 answers. M1 whole cents | D3 offer | P1 walks (sign-in, seats, owners) | B1 price rule, B5 invoices |
| Wed Dec 10 | M2 void and credit note (schema slot 1) | D2 submissions consent | P1 walks continued | B2 proration |
| Thu Dec 11 | M10 monthly arrears; M9 overtime | D4 award clicked first | P4 mail outbox (if 105 is ruled) | B3 billing run |
| Fri Dec 12 | Fable review: M1, M2 | R1 insurance block | P2 second check | Fable review: B1–B3, B5 |
| Sat–Sun Dec 13–14 | Fixes from Fable; release | Release | Release | Fixes |
| Mon Dec 15 | M5 stored pay periods (schema slot 2) | D5 POs on the contract | P3 reveal window | B4 credits ledger (needs payment key) |
| Tue Dec 16 | M3 ledger row per event | D1 walks | P5 company fields (schema slot 3, if 105 is ruled) | B6 statement and plan screen |
| Wed Dec 17 | M3 continued | D7 bill across parties | P5 continued | B7 pay link, dunning, day 61 |
| Thu Dec 18 | M7 payment run, maker and checker | R2 tenure display | A1–A3 retest prep | B8 Superadmin books |
| Fri Dec 19 | Fable review: M3, M5, M7 | Fable review: D7, R1 | Fable review: P2, P3 | B10 10,000-transaction test, first run |
| Sat–Sun Dec 20–21 | Fixes; release | Release | Release | B10 second run; re-audit |
| Mon Dec 22 | Final retest list; report; payroll freeze to Dec 27 | | | |

**What Sharath must answer on day 1 (Dec 9):**
1. Paste the keys yourself, in Settings, never in chat: model, Microsoft, LinkedIn, second-check backup, payment provider, and the seal key.
2. Send one test invitation to confirm the sending domain.
3. Set the four monthly-pay defaults for Tapin.
4. Say how to count work done before Dec 27.
5. A long W-2 week at a changed base: hold the whole week, or only the premium?
6. The Vision UI file: does the queue replace the signed-in home?
7. The tester's list of screens that overclaim.
8. The cookie line for page analytics.
9. The record 105 rulings 1–5.
10. May an agent send outreach or a final notice?
11. Which pricing rule stands everywhere.
12. A second staff person for credit notes and month close.

**Realistically does NOT fit in two weeks:**
- M4 over-bill, M6 pay card, M11–M15 money walks, B9 cost columns.
- D8 supplier qualification (it needs filled demo seats).
- P6 attestation (it needs an outside provider).
- Everything marked F.
- Real firms going live.

The rest of the launch cut runs about 6 more weeks at this pace, which is close to the completion timeline's Feb 14 date. There is no slack: every failed retest takes the next day's slot.

---

## 8. Open decisions for Sharath (one line each, with a recommendation)

1. **Pricing rule (1% client capped, $199 minimum, supplier 2%; or decision 175's 3/1 and 2/2):** record one rule. I recommend the newer 1%/2% rule, written into decision 175's record.
2. **Day 61 for unpaid seats:** lock only when a charge is owed and unpaid. Do not use the 14-day grace.
3. **Second staff person for credit notes and month close:** require one before the first real invoice.
4. **Client contact seats billed at $19:** no. Viewers stay free.
5. **Monthly arrears defaults:** set Tapin's four values on day 1, or Tapin's payroll slips.
6. **Work before Dec 27:** count it in the first period, paid on that period's pay day.
7. **Long week at a changed base:** hold only the premium, and pay the base hours on time.
8. **105 rulings:** rule all five on day 1. They block the mail outbox, company fields and pack batches.
9. **May an agent send outreach or a final notice:** outreach after one yes per batch; a final notice never without a person.
10. **Vision UI file:** the queue replaces the signed-in home only.
11. **Payment key and charge types:** paste the key now, and switch charges live only after B10 passes.
12. **Layer 9 first connector:** wait for the first paying client's choice. Do not guess one.
13. **Security attestation:** pick the penetration-test provider this month. It is Phase 1 work.
14. **Signing where a non-employee worker is a party (decision 123):** rule before D6. Until then, sign through the client's e-signature app.
15. **Employer of record (186):** park it until after launch.
16. **Grow work in the sprint:** no exception. The app is completed before anything new is built.
17. **Partner payouts:** stay off until payouts are safe (decision 181).
18. **Platform billing before money integrity:** ship them together, in the same weekly cut, after both pass Fable.