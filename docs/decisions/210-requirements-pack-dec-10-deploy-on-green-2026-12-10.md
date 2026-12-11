# 210. The Dec 10 requirements pack, deployed on green (Sharath, approved via Pax, 2026-12-10)

Sharath, after reviewing the pack (~06:05 MT): "Once these are done and green - deploy." Pax, Architect, relayed it at 15:07 with the pack text.

- The full pack is `docs/plans/etyme-requirements-pack-2026-12-10.md`. It supersedes the separate direction messages of Dec 10; where they differ, the pack governs.
- It supersedes earlier pricing where they differ: decision 175's $19 seat and the $499 Partner-Agency tier are gone; three tiers $49 / $99 / $199 (3 / 10 / 25 seats); white-label and resell off.
- It supersedes the 60-day clock of decision 209 item 1: the clock starts at the later of the contract's created date and its actual start date.
- Etyme's 1% / 2% fee applies only when Etyme is the MSP, as Etyme's own configuration; every MSP configures its own rules.
- ChatGPT is out of the model routing; DeepSeek (volume) and Claude (judgment) are the two engines; one model pinned per workflow.
- The homepage drops "Ready, not yet in use" and "Not live yet" tiles and "Enterprise" from the title.
- **Deploy:** on the full validation pipeline green (walk twice, unit and integration whole suites, named scenarios with failure paths), deploy. The owner's word is given for these items; this overrides "no deploy before Dec 20" for this deploy only. The held database changes ship with it.
- Not decided: implementation pricing shape (hook only, no number).

## As built: §4 home page and §1 public price (etyme-market, 2026-12-10, not committed)
- Home sections now run: hero, roles, pain, Ask Etyme, proof, "What Etyme doesn't do yet" (own block), price (tiers in the three tabs, no paragraph above), compliance check, resources with one LearnAI tile, questions (7), start.
- Gone: hero stats strip, chat-door tiles and their state labels, the LearnAI band (component kept, unused), the price paragraph, per-seat/flow/credit cards. Title: "Etyme | Contingent workforce management".
- /pricing: Tier 1–3 lines, free 60 days, workers/clients/viewers free, AI bundles, implementation priced separately (no number), partner 30%/24 months then 15%.
- Screens: docs/screens/pack-dec10/ (home and pricing at 1440 and 390).

## Independent review of the money build (2026-12-10, not committed)
Five defects were confirmed against the pack and fixed, each with a test that failed first.
- **The fee was charged where Etyme is not the MSP.** `settleFlowFee` (the supplier's 2%) and `issueClientCycle` (the client's 1% and $199 minimum) charged every pair of firms on Etyme; `fee-rules` was built and called by nothing. Now both read `fee-rules-db`: the fee applies only where Etyme's own record (`etyme-tenant`) holds the client's whole-program `ProgramSeat` on the day the payment settled. No MSP, another MSP, or a seat ended before that day: no fee, in a sentence. A client's days on site count toward the minimum only inside that seat.
- **The clock burned on a line nobody started.** `firstOwnBusinessOn` counted every line past draft (waiting on papers, verified, called off) from its planned start. Now only a line somebody activated counts.
- **The day written at activation was the day the first bill was sent**, later than the pack's day. `startTrialClockIfRunning` now writes the later of the contract's created date and its start (or the first bill's day), and writes nothing while no line has started and no bill is issued. `feeClockInUse` is gone: it read the same day.
- **A client past 25 seats was billed its seats at $0.00 by silence.** The cycle is now refused in the tier's own sentence until a person decides it.
- **Two integration tests still asserted superseded rules and were red on the build**: the reminder at the due date (`etyme-dunning-credited`, now day 3 and day 14) and 78 seat-days at $19 (`billing-module-scenarios`, now the Tier 1 price).
- **A type error would have failed the build**: `isExcludedProvider` refused a register entry whose base-address variable is null (`model-gateway/twin`).
Tests: `__integration__/pack-210-fee-follows-the-msp-and-the-clock-waits-for-work.test.ts` (10), one new line in `client-cycle-statement.test.ts`; fixtures that tell a fee story seat Etyme as the MSP first (`__integration__/etyme-msp-seat.ts`).
Not settled, for Pax: which company record is Etyme as MSP (tenant #0 is read today); a seat scoped to one unit charges nothing; fees billed before this rule are credited when an earlier cycle is worked out again; the payer of a sub-vendor's bill is the prime, which has no seat, so that rung carries no 2%.

## Independent review of the home page and public price (2026-12-11, not committed)
Two defects were confirmed against the pack and fixed, each with a test that failed first.
- **The demo totals were said three times on the open page.** The Ask panel opened on the pay question, whose answer said "25 suppliers" and the month's spend, and its total row said them again, before the proof. The test checked one figure of three. The panel now opens on the held invoices (the question the hero shows); the pay answer is one click away. All three figures are tested: once, after the proof heading.
- **The About page still sold editions.** "Enterprise is free for 60 days. Every edition is on the price page." Now: "Free for 60 days. Every tier is on the price page."
- CLAUDE.md: the citation rule no longer says the home page has a LearnAI section.
Not settled, for Pax: the hero offer "Free for the first five firms" beside "Free for 60 days"; "Suppliers and contractors join at no cost" beside the supplier tiers; "we do the setup with you" (four places) beside "Implementation is priced separately"; "once for life" on etyme.com with no way to buy it there; "clients are free" under the tab "For the firm that hires".

## Deployed (2026-12-11, on Pax's word relaying Sharath's)
- Production commit 1ca3896 on etyme2040 main, the replay of branch commit 8b23bba94 (decisions 210 and 211 with the Dec 20 build). DB_PUSH_ON_BUILD=1 set by Pax for this build; to be unset now.
- Health serves 1ca38962; database reachable, schema present.
- Read-only verify against www.etyme.com: health, home, pricing, billing, LearnAI, founder course, tenant site, tenant hosts and learner flow all GREEN. The pricing check was updated to the pack's words (it still asserted decision 169's copy).
- Not done here: the Tapin live-name correction (scripts/fix-run-together-211.ts) needs the production database; routed to Sharath.
