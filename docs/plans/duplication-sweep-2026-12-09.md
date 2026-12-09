# Duplication sweep, 2026-12-09

15 confirmed (each survived a refutation attempt), 6 refuted. Merge after the current run, tests before and after.

## 1. Settings' first pay period is worked out by a second loader that can disagree with the Payroll page

- A: src/lib/payroll-settings.ts:211-223 payPeriodAt: reads the company row, calls rhythmFrom and policyFrom, loads holidays for years y to y+1 itself, then calls payPeriodHolding (week schedules only). It does not read stored pay_period rows.
- B: src/lib/money/company-pay-periods.ts:34-58 companyPayPeriods reads the same row (rhythmFrom plus policyFrom, holidays for y-3 to y+3). The Payroll page, me/work, cash-flow, payroll-run and the dec27 dry run (dec27-dry-run-db.ts:176) then read the period through periodHolding or periodFor (stored-pay-periods.ts:157), which prefers the written row.
- How they can disagree: (1) If a holiday is added after periods are written, Settings (api/settings/payroll/route.ts:62) shows the first period's pay day moved by the new holiday. Payroll shows the written day, which decision 92 says never moves. (2) For a twice-a-month or monthly company, payPeriodAt returns null, so Settings shows no first period, while companyPayPeriods and periodHolding give one. (3) The holiday year windows differ.
- Keep: Keep companyPayPeriods with periodFor (stored row first, then periodHolding). payPeriodAt should become a thin call to them. The file's own comment at company-pay-periods.ts:5 already says the two are 'the same pieces'.

## 2. The day-off rule (holidays, pay direction, days off) is built in three places

- A: src/lib/payroll-settings.ts:234-249 dayOffRuleFor: holidays for the given years, policyFrom(row).pay and daysOff. It feeds the Settings preview (api/settings/payroll/route.ts:67).
- B: src/lib/money/company-pay-periods.ts:48-57 builds the same rule. src/lib/payroll-settings.ts:219-222 (payPeriodAt) builds it a third time.
- How they can disagree: Each copy picks its own holiday year range: caller-given, y-3 to y+3, and the start year to the next year. Each also has its own handling of daysOff (dayOffRuleFor drops undefined daysOff, the others pass it through). So a typed Sunday's preview pay day in Settings can differ from the day the Payroll page uses.
- Keep: Keep companyPayPeriods' rule as the one door: let it take a year range, and have dayOffRuleFor return its rule plus the company name.

## 3. movedOff (moving a pay day off a non-working day) is copied word for word

- A: src/lib/pay-dates.ts:491-496 movedOff(key, rule), used by payPeriodHolding (weekly and two-week schedules).
- B: src/lib/money/pay-periods.ts:83-87 movedOff(key, rule), used by monthShapeHolding (twice-a-month and monthly schedules).
- How they can disagree: They are identical today. If one is changed (default direction, local versus UTC day keys, how daysOff is read), weekly pay days and monthly pay days would be moved by different rules. The rule of record is that pay dates move to the nearest working day by one company setting.
- Keep: Keep the copy in src/lib/pay-dates.ts, exported. pay-periods.ts already imports from pay-dates, so it should import movedOff rather than redefine it.

## 4. The weekly and two-week period anchor (first Sunday plus whole steps) is computed twice

- A: src/lib/pay-dates.ts:513-523 payPeriodHolding: checks the first Sunday (dayMs plus getUTCDay()===0), sets step 7 or 14, n = floor((day-first)/step), and start = first + n*step.
- B: src/lib/cycle-generator.ts:702-709 companyFirstSunday (its own regex, Date.parse and Sunday check) and :784-788, which repeat the same floor arithmetic to set the anchor that writes SALARY_CALC and SALARY_PAY cycles.
- How they can disagree: The generator writes the pay days on a contract line. The Payroll page settles those days against periodHolding. If either copy's validation of the first day changes, or its rounding changes (for example a time-of-day or timezone value), the line's pay days stop matching the periods payroll runs, and a period reads unpaid or paid twice.
- Keep: Keep payPeriodHolding (with checkFirstPeriodStart) as the one door. The generator should take start and end from it, or from a shared exported periodIndex helper, and should not re-validate the Sunday.

## 5. Stored-period lookup by day is done without the frequency filter in some callers

- A: src/lib/money/stored-pay-periods.ts:157-174 periodFor: reads the written row only where its frequency equals the company's current schedule AND its dates match the computed period. Otherwise it falls back to the computed period.
- B: src/lib/money/stored-pay-periods.ts:330 (dryRunCycle), :295 (finalPayCheck) and src/lib/money/final-pay.ts:87 each call storedHolding(day, written) with no frequency, and take the first row that covers the day.
- How they can disagree: After a company switches schedule (for example two-week to monthly), an old row and a new row can both cover the same day. The dry run and the final-pay check can then pick the old row's pay day, while the Payroll page (periodFor) picks the current schedule's. The dec27 dry run would then prove a different period than the one payroll runs.
- Keep: Keep periodFor as the one reader of 'the period holding this day'. dryRunCycle and both final-pay checks should call it, or at least pass rhythm.payPeriod to storedHolding.

## 6. Credit-reason check written twice (bill void vs credit note)

- A: src/lib/money/bill-void.ts:100-105 (voidVerdict: reasonCode must be in CREDIT_REASONS; OTHER_SAY_WHY needs note >= 10 chars)
- B: src/lib/ar-ageing.ts:1391-1407 (checkCreditNote: same two rules, used by src/app/api/ar/credit-notes/route.ts:246)
- How they can disagree: Both re-implement the reason rule over the shared CREDIT_REASONS list. If the note minimum, trimming or the 'say why' code changes in one, a void and a credit note on the same bill accept different reasons. The screen's contract test (voidBody) only covers the void copy.
- Keep: checkCreditNote's reason part in lib/ar-ageing. Split it into one exported reason checker and have voidVerdict call it.

## 7. Tenant statement balance computed by two readers with different credit treatment

- A: src/lib/money/billing-module.ts:235-255 (monthlyStatement: balance = charges - partner earnings - payments, no credit notes)
- B: src/lib/money/etyme-statement.ts:85-127 (firmStatement: net = total - credit notes, amountDue = 0 once paid; the one used by app/api/settings/billing/route.ts:46)
- How they can disagree: For the same month, a credited invoice shows a lower amount due in firmStatement than monthlyStatement's balance. monthlyStatement also builds its own line wording ('Flow fee: <client>'), separate from STATEMENT_LINE_WORDS. No route calls monthlyStatement today, so it is a second definition waiting to be used.
- Keep: firmStatement in etyme-statement, which is the one on screen. Retire monthlyStatement or rebuild it from firmStatement.

## 8. Final pay's next regular pay day and sentence are worked out twice

- A: src/lib/money/final-pay.ts:79-91 finalPayDeadline: storedHolding(lastDay, written) then holding.payDate as nextPayDay, plus the lead sentence. The /api/payroll/final-pay route uses this one (route.ts:91).
- B: src/lib/money/stored-pay-periods.ts:290-301 finalPayCheck: the same storedHolding plus payDate lookup, its own lead sentence, and FINAL_PAY_DEADLINE_NOT_CONFIRMED (281). No route calls it; only __tests__/unit/stored-pay-periods.test.ts:118,125,200 do.
- How they can disagree: The wording already differs ('no pay period holding it is written yet' against 'no written pay period holds it'). finalPayCheck always returns deadline null with a fixed sentence, while finalPayDeadline gives a deadline once a state rule is confirmed. The tests prove a copy that no screen uses, so a change to the live one is never tested.
- Keep: Keep finalPayDeadline in lib/money/final-pay.ts. Delete finalPayCheck and FINAL_PAY_DEADLINE_NOT_CONFIRMED, and move their tests onto finalPayDeadline.

## 9. The written pay period that holds a day is found two ways (bonus stub against storedHolding/periodFor)

- A: src/lib/money/stored-pay-periods.ts:147-173: storedHolding filters on frequency, and periodFor reads a stored row only when its dates match the current rhythm's period (decision 92).
- B: src/lib/money/one-time-pay-db.ts:39-42 releaseOneTimeStub: its own prisma.payPeriod.findFirst with periodStart <= day <= periodEnd and orderBy periodStart desc, and no frequency or rhythm check.
- How they can disagree: Suppose a company changed its pay frequency or its first Sunday and the old rows are still stored. The bonus stub can land on an old-frequency period that payroll-run and periodFor would never pick. The stub's period dates and pay date then differ from those of the run's stubs for the same person.
- Keep: Keep the stored-pay-periods reader. releaseOneTimeStub should load storedPeriods(companyId) and pick the row through storedHolding with the company's rhythm frequency, or through periodFor. The same applies to finalPayDeadline (final-pay.ts:87), which calls storedHolding without a frequency.

## 10. Which pay rows get no stub is decided twice

- A: src/lib/money/stored-pay-periods.ts:251 stubsFor: skips a row when !(hours > 0) && !(grossCents > 0).
- B: src/lib/money/stored-pay-periods-db.ts:130 releaseStubs: filters stubsFor's output again with hours !== 0 || grossCents !== 0.
- How they can disagree: For non-negative rows the second filter is redundant. With a negative correction, for example negative gross and zero hours, stubsFor already drops the row, so the second rule never applies. A later change to either rule changes the outcome without notice, and dryRunCycle (stored-pay-periods.ts:332) uses only the first rule.
- Keep: Keep the rule in stubsFor and remove the extra filter at stored-pay-periods-db.ts:130, so that the dry run and the real release decide the same way.

## 11. Whole currency to cents is worked out twice, and the rail copy ignores the currency's decimals

- A: src/lib/money/rail-match-db.ts:38-41 amountToCents: new Prisma.Decimal(amount).mul(100), and it returns null when the result is not a whole number. Used at :79 to get askedCents for railMatch.
- B: src/lib/money.ts:98-102 minorFromWhole(d, currency) uses decimalsFor(currency) and rounds half away from zero. src/lib/money/whole-cents.ts (sumMinor, rollUpFigures) uses it for Payment.amount.
- How they can disagree: Take a payment in a currency with no decimals (JPY 5000). amountToCents gives 500000 and minorFromWhole gives 5000, so a provider report of 5000 minor units fails the rail match while whole-cents sums the same payment correctly. A 3-decimal currency is refused (null) in the rail copy but rounded in the other.
- Keep: Keep minorFromWhole in lib/money (through whole-cents). amountToCents should call it with pay.currency. If the null-on-fraction refusal is wanted, it should be a check on minorFromDigits returning null, not a second conversion.

## 12. The pay gate's status refusal and three-way-check refusal are written twice, once for each kind of receipt

- A: src/lib/invoice-match.ts:718-741 receiptStateRefusal and :746-765 matchRefusal, combined in payGate :777-782. matchRefusal does not take awaitingSecond.
- B: src/lib/money/keyed-receipt.ts:916-927 keyedStateRefusal and :929-958 keyedPayGate. These handle awaitingSecond, the 'Nobody can wave this through' wording, and the not-waivable case. 'Already paid' is decided as totalCents - paidCents <= 0 here, but by status === 'PAID' alone in invoice-match.
- How they can disagree: Two receipts can carry the same over-bill waiver that is waiting for its second approver. On a typed-in receipt the gate says a second person must agree. On a supplier-sent invoice, matchRefusal only says 'record an exception', even though liveWaivers (keyed-lines.ts:180) returns awaitingSecond for both. Separately, an invoice whose paid amount equals its total but whose status was not flipped reads as payable on one gate and already paid on the other. There are two 'NOT_CHECKED' code paths too: the keyed gate says NOT_CHECKED, the invoice gate says MATCH_FAILED.
- Keep: Keep the keyed-receipt.ts form, which is the more complete one (state, check, waivable, awaitingSecond). Make it one generic function over {number, status, totalCents, paidCents} plus check facts, and have mayPayInvoiceReceipt in invoice-match.ts stay the named one door (CLAUDE.md: mayPayInvoiceReceipt) that calls it. mayPayKeyedReceipt should become a branch of it, not a second gate.

## 13. Plan & billing counts 'to pay' with its own status test, missing REPORTED invoices

- A: src/app/dashboard/settings/billing/page.tsx:50 — `open = d.invoices.filter(i => i.status === 'ISSUED')` drives the '{n} to pay' chip (line 53)
- B: src/lib/money/billing-status.ts:7-12 — UNPAID_INVOICE = {ISSUED, REPORTED}; invoiceStillUnpaid/payLinkShown, used by src/app/api/settings/billing/route.ts:51 to decide which rows carry a Pay link
- How they can disagree: An invoice the payer reported as paid (REPORTED) but staff have not confirmed is still unpaid under Rule 6: the route keeps its Pay link, but the header chip does not count it, so the page shows a Pay button while the chip says nothing is to pay (or a smaller count). The page's Inv type (line 15) also omits REPORTED.
- Keep: lib/money/billing-status.ts (invoiceStillUnpaid). The page should use it, or the route should return the count.

## 14. Payroll chart colors and contract-type chip colors are hand-picked in two places on one page

- A: src/app/dashboard/payroll/page.tsx:211-218 — contractTypeChipClass: W2 action, C2C attention, IND_1099 passive
- B: src/app/dashboard/payroll/page.tsx:940-944 — inline colors map for the gross-pay bar: W2 bg-etyme-action, C2C bg-etyme-attention, IND_1099 bg-etyme-faint (fallback bg-etyme-muted vs chip--passive)
- How they can disagree: Two separate maps decide the color for each contract type, and they already differ: 1099 is 'passive' on the chip and 'faint' on the bar, and the fallbacks differ too. CLAUDE.md says a chart's colors are computed, never chosen (lib/chart-colors).
- Keep: lib/chart-colors for the bar. Keep one type-to-tone map, and have both the chip and the bar read it.

## 15. Contract-type words (incl. 1099) relabelled locally instead of from the shared label

- A: src/app/dashboard/payroll/page.tsx:199-208 — contractTypeLabel: IND_1099 '1099', C2H_W2 'C2H', W2 'W-2'
- B: src/lib/import-mapper.ts:366 (W2 'W2', C2C 'Corp-to-corp', IND_1099 '1099', C2H_W2 'Contract to hire (W2)') and src/lib/award/hire-terms.ts:62 (IND_1099 'Independent contractor (1099)')
- How they can disagree: Each map names the same contract type on its own, so one type reads differently on different screens: 'W-2' vs 'W2', and 'C2H' vs 'Contract to hire (W2)'. Only a display-word duplicate: the 1099 classification decision itself was not found computed twice in the files changed this week.
- Keep: One shared contract-type label map in lib, e.g. the one in lib/award/hire-terms.ts or lib/import-mapper.ts:366 moved out to its own module. payroll/page.tsx should import it.

## Refuted

- The dec27 dry run hard-codes the pay dates the code is supposed to compute
- Etyme credit-note ceiling decided three ways
- Proration half-up formula and days-in-month copied
- Statement month key defined twice
- The bank check inside the pay gate is reached by two routes
- Superadmin books panel and founder page each format money themselves