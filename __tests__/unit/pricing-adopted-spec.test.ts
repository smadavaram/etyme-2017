import { describe, it, expect } from 'vitest'
import {
  PRICING, ACTION_CREDITS, PACKAGES, TRIAL_CREDITS, flowCharges, creditsFor, marginFlag, packageOf, mayActOnCredits,
  LIST_MICROS_PER_CREDIT, seatMonthCharge, CLIENT_FEE, contractorFeeCents, clientFeeCapCents, clientMonthFee, supplierAllowanceCredits,
} from '@/lib/money/pricing-flow'
import { CAP_DEFAULTS, CAP_SAYS, bar, limitsFor, localDay, mayRun } from '@/lib/money/ai-caps'
import { PARTNER, PAYOUT_RULES, partnerRateBp, quarterActive, quarterTarget, payoutDue, referralStatement, termsOf, NET_EARNINGS_DEFINITION } from '@/lib/money/partner-tracks'

/**
 * Decision 175: the adopted pricing spec, superseding decision 169's terms.
 * Every money figure exact to the cent; every example labeled as one.
 */

describe('seats (decision 175)', () => {
  it('a team seat is $19 a month after 60 free days', () => {
    expect(PRICING.seatCentsPerMonth).toBe(1900)
    expect(PRICING.freeDays).toBe(60)
    // Example: 5 seats in a billed month = $95.00.
    expect(seatMonthCharge({ startedAt: new Date('2026-01-01T00:00:00Z'), monthStart: new Date('2026-05-01T00:00:00Z'), seats: 5 })).toEqual({ owed: true, amountCents: 9500, seats: 5 })
  })
})

describe('the flow split (Sharath, 2026-12-08: client 1%, supplier a flat 2%)', () => {
  it('owned flow is 1% to the client and 2% to the supplier, to the cent', () => {
    // Example: $10,000.00 settled: $100.00 client (inside its capped client fee), $200.00 supplier.
    expect(flowCharges({ settledCents: 1_000_000, currency: 'USD', origin: 'OWNED' })).toEqual({ ok: true, currency: 'USD', origin: 'OWNED', buyerBp: 100, sellerBp: 200, buyerCents: 10000, sellerCents: 20000 })
  })

  it('flow Etyme brought in is charged the same: 1% client, 2% supplier', () => {
    expect(flowCharges({ settledCents: 1_000_000, currency: 'USD', origin: 'ORIGINATED' })).toEqual({ ok: true, currency: 'USD', origin: 'ORIGINATED', buyerBp: 100, sellerBp: 200, buyerCents: 10000, sellerCents: 20000 })
  })

  it('a line with no origin recorded is the firm’s own flow', () => {
    expect(flowCharges({ settledCents: 1_000_000, currency: 'USD' })).toMatchObject({ origin: 'OWNED', buyerCents: 10000, sellerCents: 20000 })
  })

  it('each side rounds half up to the cent on its own', () => {
    // Example: $1,234.56: 1% = $12.3456 → $12.35; 2% = $24.6912 → $24.69.
    expect(flowCharges({ settledCents: 123456, currency: 'USD', origin: 'OWNED' })).toMatchObject({ buyerCents: 1235, sellerCents: 2469 })
    // Example: $0.50: 1% is half a cent, rounded up to $0.01; 2% is exactly $0.01.
    expect(flowCharges({ settledCents: 50, currency: 'USD', origin: 'OWNED' })).toMatchObject({ buyerCents: 1, sellerCents: 1 })
  })

  it('the total fee is 3% whichever way the flow came', () => {
    for (const origin of ['OWNED', 'ORIGINATED'] as const) {
      const f = flowCharges({ settledCents: 2_500_000, currency: 'USD', origin })
      expect(f.ok && f.buyerCents + f.sellerCents).toBe(75000)
    }
  })
})

describe('AI credits (decision 175, §10.7)', () => {
  it('a completed action draws its class: Quick 1, Work 4, Deep 16', () => {
    expect(ACTION_CREDITS).toEqual({ QUICK: 1, WORK: 4, DEEP: 16 })
    expect(creditsFor({ actionClass: 'QUICK', completed: true, ownKey: false })).toBe(1)
    expect(creditsFor({ actionClass: 'WORK', completed: true, ownKey: false })).toBe(4)
    expect(creditsFor({ actionClass: 'DEEP', completed: true, ownKey: false })).toBe(16)
  })

  it('a failed action draws nothing from the firm', () => {
    expect(creditsFor({ actionClass: 'DEEP', completed: false, ownKey: false })).toBe(0)
  })

  it('the firm’s own key is metered at zero credits', () => {
    expect(creditsFor({ actionClass: 'DEEP', completed: true, ownKey: true })).toBe(0)
  })

  it('a credit is about $0.03: Starter 650 for $20, Growth 3,300 for $99, Agency 13,300 for $399 (Sharath, 2026-12-07)', () => {
    expect(PACKAGES).toEqual({
      STARTER: { credits: 650, cents: 2000, name: 'Starter' },
      GROWTH: { credits: 3300, cents: 9900, name: 'Growth' },
      AGENCY: { credits: 13300, cents: 39900, name: 'Agency' },
    })
    expect(packageOf('GROWTH')).toEqual({ ok: true, key: 'GROWTH', credits: 3300, cents: 9900 })
    // Each package is close to 3 cents a credit: $20/650 ≈ 3.08¢, $99/3,300 = 3.00¢, $399/13,300 = 3.00¢.
    for (const p of Object.values(PACKAGES)) expect(Math.abs(p.cents / p.credits - 3)).toBeLessThan(0.1)
    expect(packageOf('LOOSE')).toEqual({ ok: false, says: 'Choose a package: Starter, Growth or Agency.' })
  })

  it('the trial grants 650 credits, the old 100 scaled to the new credit (proposed)', () => {
    expect(TRIAL_CREDITS).toBe(650)
  })

  it('an action may start only with enough credits for its class', () => {
    expect(mayActOnCredits({ ownKey: false, balanceCredits: 3, actionClass: 'WORK' }).ok).toBe(false)
    expect(mayActOnCredits({ ownKey: false, balanceCredits: 4, actionClass: 'WORK' }).ok).toBe(true)
  })

  it('the margin guardrail flags a class whose cost passes 40% of list, and never changes a rate', () => {
    // One credit lists at $20 / 650 = 30,769 millionths of a dollar.
    expect(LIST_MICROS_PER_CREDIT).toBe(30_769)
    // Example: 10 Work actions list at 10 × 4 × 30,769 = 1,230,760 millionths ($1.23). 40% of that is 492,304.
    expect(marginFlag({ actionClass: 'WORK', completedActions: 10, costMicros: 492_304 })).toEqual({ flagged: false, costShareBp: 4000 })
    expect(marginFlag({ actionClass: 'WORK', completedActions: 10, costMicros: 500_000 })).toMatchObject({ flagged: true })
    expect(ACTION_CREDITS.WORK).toBe(4)
  })
})

describe('AI caps (decision 175, §13)', () => {
  const base = { limits: { daily: 50, weekly: 200 }, usedToday: 0, usedThisWeek: 0, tenantUsedToday: 0, liftedToday: false }

  it('the defaults are 50 a day and 200 a week per person, 500 a day per firm, and a 64-credit chain breaker', () => {
    expect(CAP_DEFAULTS).toMatchObject({ personDaily: 50, personWeekly: 200, tenantDaily: 500, chainBreaker: 64, trialDaily: 25, trialWeekly: 100 })
    expect(limitsFor({ inTrial: false })).toEqual({ daily: 50, weekly: 200 })
  })

  it('a firm in its trial is held to 25 a day and 100 a week', () => {
    expect(limitsFor({ inTrial: true, personSetting: { daily: 999, weekly: 999 } })).toEqual({ daily: 25, weekly: 100 })
  })

  it('the Owner’s setting for a person comes before the role’s, which comes before the default', () => {
    expect(limitsFor({ inTrial: false, personSetting: { daily: 10, weekly: 40 }, roleSetting: { daily: 80, weekly: 300 } })).toEqual({ daily: 10, weekly: 40 })
    expect(limitsFor({ inTrial: false, roleSetting: { daily: 80, weekly: 300 } })).toEqual({ daily: 80, weekly: 300 })
  })

  it('at a person’s day cap the action pauses with a plain sentence', () => {
    expect(mayRun({ ...base, cost: 4, usedToday: 47 })).toEqual({ ok: false, reason: 'PERSON_DAY', says: CAP_SAYS.PERSON_DAY })
    expect(mayRun({ ...base, cost: 4, usedToday: 46 })).toEqual({ ok: true })
  })

  it('at a person’s week cap the action pauses', () => {
    expect(mayRun({ ...base, cost: 16, usedThisWeek: 190 })).toMatchObject({ ok: false, reason: 'PERSON_WEEK' })
  })

  it('the Owner’s one-day lift opens the person’s day and week, never the firm’s safety cap', () => {
    expect(mayRun({ ...base, cost: 4, usedToday: 60, usedThisWeek: 260, liftedToday: true })).toEqual({ ok: true })
    expect(mayRun({ ...base, cost: 4, tenantUsedToday: 498, liftedToday: true })).toMatchObject({ ok: false, reason: 'TENANT_DAY' })
  })

  it('one task chain stops at 64 credits until a person approves it', () => {
    expect(mayRun({ ...base, cost: 16, chainSoFar: 64 })).toMatchObject({ ok: false, reason: 'CHAIN', says: CAP_SAYS.CHAIN })
    expect(mayRun({ ...base, cost: 16, chainSoFar: 48 })).toEqual({ ok: true })
    expect(mayRun({ ...base, cost: 16, chainSoFar: 64, chainApproved: true })).toEqual({ ok: true })
  })

  it('a bar crosses its alert at 80%', () => {
    expect(bar(39, 50)).toEqual({ used: 39, limit: 50, shareBp: 7800, alert: false })
    expect(bar(40, 50)).toEqual({ used: 40, limit: 50, shareBp: 8000, alert: true })
  })

  it('days reset at the firm’s own midnight and weeks on its Monday', () => {
    // Example: 03:00 UTC on Tuesday 2026-12-08 is still Monday evening in New York.
    expect(localDay(new Date('2026-12-08T03:00:00Z'), 'America/New_York')).toEqual({ day: '2026-12-07', weekStart: '2026-12-07' })
    expect(localDay(new Date('2026-12-08T03:00:00Z'), 'UTC')).toEqual({ day: '2026-12-08', weekStart: '2026-12-07' })
    // A Sunday belongs to the week that began the Monday before.
    expect(localDay(new Date('2026-12-13T12:00:00Z'), 'UTC')).toEqual({ day: '2026-12-13', weekStart: '2026-12-07' })
    // An unknown zone reads as UTC.
    expect(localDay(new Date('2026-12-08T03:00:00Z'), 'Not/AZone').day).toBe('2026-12-08')
  })
})

describe('one partner program (Sharath, 2026-12-06; decision 176 as amended)', () => {
  it('a partner earns 30% for the first 24 months of each relationship, then 15%', () => {
    expect(PARTNER).toMatchObject({ firstBp: 3000, firstMonths: 24, afterBp: 1500 })
    expect(partnerRateBp({ month: 24 })).toBe(3000)
    expect(partnerRateBp({ month: 25, active: true })).toBe(1500)
  })

  it('after 24 months the 15% pauses in a quarter below target and resumes at target', () => {
    expect(partnerRateBp({ month: 25, active: false })).toBe(0)
    expect(partnerRateBp({ month: 10, active: false })).toBe(3000)
  })

  it('a quarter is active when new paying members reach 30% of the same quarter last year', () => {
    // Example: 10 last year → 3 is at target, 2 is below.
    expect(quarterActive({ newThisQuarter: 3, newSameQuarterLastYear: 10 })).toBe(true)
    expect(quarterActive({ newThisQuarter: 2, newSameQuarterLastYear: 10 })).toBe(false)
    expect(quarterTarget(10)).toBe(3)
    expect(quarterTarget(7)).toBe(3)
  })

  it('with none last year any new member counts, and none against none is inactive', () => {
    expect(quarterActive({ newThisQuarter: 1, newSameQuarterLastYear: 0 })).toBe(true)
    expect(quarterActive({ newThisQuarter: 0, newSameQuarterLastYear: 0 })).toBe(false)
    expect(quarterTarget(0)).toBe(1)
  })

  it('the first payout comes after 90 days as a partner, then monthly, never under $50.00', () => {
    expect(PAYOUT_RULES).toEqual({ firstAfterDays: 90, minimumCents: 5000 })
    const since = new Date('2027-01-01T00:00:00Z')
    expect(payoutDue({ partnerSince: since, now: new Date('2027-03-31T00:00:00Z'), owedCents: 90000 }).ok).toBe(false)
    expect(payoutDue({ partnerSince: since, now: new Date('2027-04-01T00:00:00Z'), owedCents: 4999 }).ok).toBe(false)
    expect(payoutDue({ partnerSince: since, now: new Date('2027-04-01T00:00:00Z'), owedCents: 5000 })).toEqual({ ok: true })
  })
})

describe('the client fee: 1% of each contractor’s bill, capped by its bill rate (Sharath, 2026-12-07 and 2026-12-08)', () => {
  const h = (rateCents: number, hours = 160) => rateCents * hours
  const fee = (rate: number, origin?: 'OWNED' | 'ORIGINATED') => contractorFeeCents(h(rate), rate, origin)

  it('a $75-an-hour contractor is capped at $99.00 (1% of $12,000.00 is $120.00)', () => {
    expect(fee(7500)).toBe(9900)
  })

  it('a contractor billed at exactly $60.00 an hour takes the $99.00 band (1% of $9,600.00 is $96.00, under it)', () => {
    expect(clientFeeCapCents(6000)).toBe(9900)
    expect(fee(6000)).toBe(9600)
  })

  it('a contractor billed at $59.99 an hour takes the $49.00 band', () => {
    expect(clientFeeCapCents(5999)).toBe(4900)
    expect(fee(5999)).toBe(4900)
  })

  it('a contractor billed at exactly $30.00 an hour takes the $49.00 band (1% of $4,800.00 is $48.00, under it)', () => {
    expect(clientFeeCapCents(3000)).toBe(4900)
    expect(fee(3000)).toBe(4800)
  })

  it('a contractor billed at $29.99 an hour takes the $25.00 band', () => {
    expect(clientFeeCapCents(2999)).toBe(2500)
    expect(fee(2999)).toBe(2500)
  })

  it('under the cap the fee is 1% itself: $5 an hour pays $8.00, 1% of $800.00', () => {
    expect(fee(500)).toBe(800)
  })

  it('work Etyme brought in is charged the same 1%: $10 an hour pays $16.00', () => {
    expect(fee(1000, 'ORIGINATED')).toBe(1600)
  })

  it('a contractor who billed nothing that month is not active and costs nothing', () => {
    expect(contractorFeeCents(0, 7500)).toBe(0)
    expect(clientMonthFee({ contractors: [0, 0], rates: [7500, 2000] })).toMatchObject({ ok: true, active: 0, totalCents: 0 })
  })

  it('a client whose contractors add up to less than $199.00 pays $199.00', () => {
    // Example: $22 an hour: 1% is $35.20, capped at $25.00; $15 an hour: 1% is $24.00. $49.00 in all, raised to $199.00.
    expect(clientMonthFee({ contractors: [h(2200), h(1500), 0], rates: [2200, 1500, 4000] })).toMatchObject({ ok: true, active: 2, perContractorCents: [2500, 2400, 0], subtotalCents: 4900, totalCents: 19900 })
  })

  it('a client above the minimum pays the sum of its contractors', () => {
    // Example: three $75-an-hour contractors: 3 × $99.00 = $297.00.
    expect(clientMonthFee({ contractors: [h(7500), h(7500), h(7500)], rates: [7500, 7500, 7500] })).toMatchObject({ totalCents: 29700 })
  })

  it('a month with a contractor whose bill rate is not recorded is refused, never guessed', () => {
    expect(clientMonthFee({ contractors: [h(7500)], rates: [] }).ok).toBe(false)
  })

  it('the cap and the minimum cover the buyer flow fee only, never the client’s seats or its AI', () => {
    const f = clientMonthFee({ contractors: [h(7500)], rates: [7500] })
    expect(f.ok && f.includes).toEqual(['FLOW_BUYER'])
    expect(f.ok && f.totalCents).toBe(19900)
  })

  it('a supplier’s own allowance is 20 credits a seat a month (proposed)', () => {
    expect(CLIENT_FEE.supplierAllowancePerSeat).toBe(20)
    expect(supplierAllowanceCredits(3)).toBe(60)
    expect(supplierAllowanceCredits(0)).toBe(0)
  })

  it('refuses a billed amount that is not whole cents or is negative', () => {
    expect(clientMonthFee({ contractors: [10.5], rates: [5000] }).ok).toBe(false)
    expect(clientMonthFee({ contractors: [-1], rates: [5000] }).ok).toBe(false)
  })
})

describe('the partner statement: 30% of net earnings (decision 176 as amended)', () => {
  // Example: the firm paid $2,500.00 (seats $570.00, flow fees $1,800.00, AI $130.00); processing $72.55; net $2,427.45.
  const paid = [{ kind: 'SEATS' as const, cents: 57000 }, { kind: 'FLOW' as const, cents: 180000 }, { kind: 'AI_CREDITS' as const, cents: 13000 }]
  const month = (m: number, extra: { kind: 'IMPLEMENTATION' | 'TAX' | 'REFUND'; cents: number }[] = [], active?: boolean) =>
    referralStatement({ month: m, revenue: [...paid, ...extra], paymentFeesCents: 7255, active })

  it('month 24 pays 30%: net earnings of $2,427.45 pay $728.24', () => {
    expect(month(24)).toMatchObject({ ok: true, statement: { revenueCents: 250000, processingCents: 7255, netCents: 242745, rateBp: 3000, shareCents: 72824 } })
  })

  it('month 25 in an active quarter pays 15%: $364.12', () => {
    // 15% of $2,427.45 is $364.1175, rounded half up to $364.12.
    expect(month(25, [], true)).toMatchObject({ ok: true, statement: { rateBp: 1500, shareCents: 36412 } })
  })

  it('month 25 in an inactive quarter pays nothing', () => {
    expect(month(25, [], false)).toMatchObject({ ok: true, statement: { rateBp: 0, shareCents: 0 } })
  })

  it('a refund reverses; taxes and implementation fees never count', () => {
    // A $50.00 refund lowers net to $2,377.45; 30% is $713.235, rounded half up to $713.24.
    const s = month(2, [{ kind: 'IMPLEMENTATION', cents: 300000 }, { kind: 'TAX', cents: 20000 }, { kind: 'REFUND', cents: 5000 }])
    expect(s).toMatchObject({ ok: true, statement: { revenueCents: 250000, refundCents: 5000, netCents: 237745, shareCents: 71324 } })
  })

  it('a rate change after referral leaves an existing firm’s rate unchanged', () => {
    const kept = termsOf({ referralFirstBp: 3000, referralFirstMonths: 24, referralAfterBp: 1000 })
    expect(referralStatement({ month: 25, revenue: paid, paymentFeesCents: 7255, active: true, terms: kept })).toMatchObject({ statement: { rateBp: 1000, shareCents: 24275 } })
    expect(termsOf({})).toEqual({ firstBp: 3000, firstMonths: 24, afterBp: 1500 })
  })

  it('a month with negative net pays $0.00', () => {
    expect(referralStatement({ month: 3, revenue: [{ kind: 'REFUND', cents: 1900 }], paymentFeesCents: 0 })).toMatchObject({ statement: { netCents: -1900, shareCents: 0 } })
  })

  it('every statement prints the published definition of net earnings', () => {
    const s = month(1)
    expect(s.ok && s.statement.definition).toBe(NET_EARNINGS_DEFINITION)
    expect(NET_EARNINGS_DEFINITION).toContain('minus payment processing costs')
  })
})
