import { describe, it, expect } from 'vitest'
import {
  PRICING, ACTION_CREDITS, PACKAGES, TRIAL_CREDITS, flowCharges, creditsFor, marginFlag, packageOf, mayActOnCredits,
  LIST_MICROS_PER_CREDIT, seatMonthCharge, CLIENT_FEE, contractorFeeCents, clientMonthFee, supplierAllowanceCredits,
} from '@/lib/money/pricing-flow'
import { CAP_DEFAULTS, CAP_SAYS, bar, limitsFor, localDay, mayRun } from '@/lib/money/ai-caps'
import { TRACKS, trackRateBp, trackShare, referralStatement, termsOf, HOSTING_SHARE_BP, DIRECT_COST_DEFINITION } from '@/lib/money/partner-tracks'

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

describe('the flow split (decision 175)', () => {
  it('flow the firm owns is 3% to the buyer and 1% to the seller, to the cent', () => {
    // Example: $10,000.00 settled on owned flow: $300.00 buyer, $100.00 seller.
    expect(flowCharges({ settledCents: 1_000_000, currency: 'USD', origin: 'OWNED' })).toEqual({ ok: true, currency: 'USD', origin: 'OWNED', buyerBp: 300, sellerBp: 100, buyerCents: 30000, sellerCents: 10000 })
  })

  it('flow Etyme originated is 2% to each side', () => {
    expect(flowCharges({ settledCents: 1_000_000, currency: 'USD', origin: 'ORIGINATED' })).toEqual({ ok: true, currency: 'USD', origin: 'ORIGINATED', buyerBp: 200, sellerBp: 200, buyerCents: 20000, sellerCents: 20000 })
  })

  it('a line with no origin recorded is the firm’s own flow', () => {
    expect(flowCharges({ settledCents: 1_000_000, currency: 'USD' })).toMatchObject({ origin: 'OWNED', buyerCents: 30000, sellerCents: 10000 })
  })

  it('each side rounds half up to the cent on its own', () => {
    // Example: $1,234.56 owned: 3% = $37.0368 → $37.04; 1% = $12.3456 → $12.35.
    expect(flowCharges({ settledCents: 123456, currency: 'USD', origin: 'OWNED' })).toMatchObject({ buyerCents: 3704, sellerCents: 1235 })
    // Example: $0.50 owned: 1% is half a cent, rounded up to $0.01; 3% is $0.015, rounded up to $0.02.
    expect(flowCharges({ settledCents: 50, currency: 'USD', origin: 'OWNED' })).toMatchObject({ buyerCents: 2, sellerCents: 1 })
  })

  it('the total fee is 4% whichever way the flow came', () => {
    for (const origin of ['OWNED', 'ORIGINATED'] as const) {
      const f = flowCharges({ settledCents: 2_500_000, currency: 'USD', origin })
      expect(f.ok && f.buyerCents + f.sellerCents).toBe(100000)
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

describe('partner tracks (decision 175)', () => {
  it('a referral partner’s rate is 30% for the first 24 paid months, then 15% (decision 176)', () => {
    expect(TRACKS.REFERRAL).toEqual({ firstBp: 3000, firstMonths: 24, afterBp: 1500 })
    expect(trackRateBp({ track: 'REFERRAL', month: 24 })).toBe(3000)
    expect(trackRateBp({ track: 'REFERRAL', month: 25 })).toBe(1500)
  })

  it('a client partner earns 25% of the net flow fee for 24 months, then 10% while agency of record', () => {
    // Example: a $400.00 net flow fee earns $100.00 in month 24 and $40.00 in month 25.
    expect(trackShare({ track: 'CLIENT_PARTNER', month: 24, basisCents: 40000 })).toEqual({ ok: true, rateBp: 2500, shareCents: 10000 })
    expect(trackShare({ track: 'CLIENT_PARTNER', month: 25, basisCents: 40000 })).toEqual({ ok: true, rateBp: 1000, shareCents: 4000 })
  })

  it('a client partner that onboards and supports the client earns 30% for 24 months', () => {
    expect(trackRateBp({ track: 'CLIENT_PARTNER', month: 1, onboardsAndSupports: true })).toBe(3000)
    expect(trackRateBp({ track: 'CLIENT_PARTNER', month: 25, onboardsAndSupports: true })).toBe(1000)
  })

  it('a client partner no longer agency of record earns nothing after month 24', () => {
    expect(trackShare({ track: 'CLIENT_PARTNER', month: 30, basisCents: 40000, agencyOfRecord: false })).toEqual({ ok: true, rateBp: 0, shareCents: 0 })
  })

  it('a share rounds down once and refuses a negative or fractional basis', () => {
    // Example: 25% of $0.03 = 0.75 cent, rounded down to $0.00.
    expect(trackShare({ track: 'CLIENT_PARTNER', month: 1, basisCents: 3 })).toEqual({ ok: true, rateBp: 2500, shareCents: 0 })
    expect(trackShare({ track: 'REFERRAL', month: 1, basisCents: -100 }).ok).toBe(false)
    expect(trackShare({ track: 'REFERRAL', month: 1, basisCents: 10.5 }).ok).toBe(false)
  })
})

describe('the client fee (Sharath, 2026-12-07, decision 175)', () => {
  const h = (rateCents: number, hours = 160) => rateCents * hours

  it('a $22-an-hour contractor at 160 hours costs the client $35.20 (1% of $3,520.00)', () => {
    expect(contractorFeeCents(h(2200))).toBe(3520)
  })

  it('a $15-an-hour contractor at 160 hours costs $25.00, the floor', () => {
    // 1% of $2,400.00 is $24.00, below the $25.00 floor.
    expect(contractorFeeCents(h(1500))).toBe(2500)
  })

  it('a $75-an-hour contractor at 160 hours costs $99.00, the cap', () => {
    // 1% of $12,000.00 is $120.00, above the $99.00 cap.
    expect(contractorFeeCents(h(7500))).toBe(9900)
  })

  it('a contractor who billed nothing that month is not active and costs nothing', () => {
    expect(contractorFeeCents(0)).toBe(0)
    expect(clientMonthFee({ contractors: [0, 0] })).toMatchObject({ ok: true, active: 0, totalCents: 0, aiAllowanceCredits: 0 })
  })

  it('a client whose contractors add up to less than $199.00 pays $199.00', () => {
    // Example: $35.20 + $25.00 + $0 (not active) = $60.20, raised to the $199.00 minimum.
    expect(clientMonthFee({ contractors: [h(2200), h(1500), 0] })).toMatchObject({ ok: true, active: 2, perContractorCents: [3520, 2500, 0], subtotalCents: 6020, totalCents: 19900 })
  })

  it('a client above the minimum pays the sum of its contractors', () => {
    // Example: three $75-an-hour contractors: 3 × $99.00 = $297.00.
    expect(clientMonthFee({ contractors: [h(7500), h(7500), h(7500)] })).toMatchObject({ totalCents: 29700 })
  })

  it('the cap is all-in: it covers the client’s seats, its buyer share of the flow fee and its AI allowance', () => {
    const f = clientMonthFee({ contractors: [h(7500)] })
    expect(f.ok && f.includes).toEqual(['SEATS', 'FLOW_BUYER', 'AI_ALLOWANCE'])
    // Example: that contractor's $12,000.00 settles as owned flow; the 3% buyer share would be $360.00,
    // but the client pays only its fee (the $199.00 minimum here), with the buyer share inside it.
    const flow = flowCharges({ settledCents: h(7500), currency: 'USD', origin: 'OWNED' })
    expect(flow.ok && flow.buyerCents).toBe(36000)
    expect(f.ok && f.totalCents).toBe(19900)
  })

  it('the AI allowance is 5 credits per active contractor a month, at least 50', () => {
    expect(clientMonthFee({ contractors: [h(2200)] })).toMatchObject({ aiAllowanceCredits: 50 })
    expect(clientMonthFee({ contractors: Array(12).fill(h(2200)) })).toMatchObject({ aiAllowanceCredits: 60 })
  })

  it('a supplier’s own allowance is 20 credits a seat a month (proposed)', () => {
    expect(CLIENT_FEE.supplierAllowancePerSeat).toBe(20)
    expect(supplierAllowanceCredits(3)).toBe(60)
    expect(supplierAllowanceCredits(0)).toBe(0)
  })

  it('refuses a billed amount that is not whole cents or is negative', () => {
    expect(clientMonthFee({ contractors: [10.5] }).ok).toBe(false)
    expect(clientMonthFee({ contractors: [-1] }).ok).toBe(false)
  })
})

describe('the referral statement: 30% of profit (decision 176)', () => {
  // Example figures, chosen so the profit is $2,207.45 under the 5% hosting rule:
  // the firm paid $2,500.00 (seats $570.00, flow fees $1,800.00, AI credits $130.00);
  // AI provider cost $167.55; payment fees $0.00; hosting 5% of $2,500.00 = $125.00.
  const paid = [{ kind: 'SEATS' as const, cents: 57000 }, { kind: 'FLOW' as const, cents: 180000 }, { kind: 'AI_CREDITS' as const, cents: 13000 }]
  const month = (m: number, extra: { kind: 'IMPLEMENTATION' | 'TAX' | 'REFUND'; cents: number }[] = []) =>
    referralStatement({ month: m, revenue: [...paid, ...extra], aiProviderMicros: 167_550_000, paymentFeesCents: 0 })

  it('the hosting share is 5% of what the firm paid that month', () => {
    expect(HOSTING_SHARE_BP).toBe(500)
    const s = month(1)
    expect(s.ok && s.statement.costs).toEqual({ aiProviderCents: 16755, paymentFeesCents: 0, hostingShareCents: 12500 })
  })

  it('month 24 pays 30%: a profit of $2,207.45 pays $662.24', () => {
    const early = month(24)
    expect(early.ok && early.statement).toMatchObject({ revenueCents: 250000, costCents: 29255, profitCents: 220745, rateBp: 3000, shareCents: 66224 })
  })

  it('month 25 pays 15%: the same profit pays $331.12', () => {
    // 15% of $2,207.45 is $331.1175, rounded half up to $331.12.
    const late = month(25)
    expect(late.ok && late.statement).toMatchObject({ profitCents: 220745, rateBp: 1500, shareCents: 33112 })
  })

  it('a rate change after referral leaves an existing firm’s rate unchanged', () => {
    // A firm referred while the after-rate was 10% keeps it; today's 15% applies only to new referrals.
    const kept = termsOf({ referralFirstBp: 3000, referralFirstMonths: 24, referralAfterBp: 1000 })
    const s = referralStatement({ month: 25, revenue: paid, aiProviderMicros: 167_550_000, paymentFeesCents: 0, terms: kept })
    expect(s.ok && s.statement).toMatchObject({ rateBp: 1000, shareCents: 22075 })
    // A row written before rates were kept reads today's terms.
    expect(termsOf({})).toEqual({ firstBp: 3000, firstMonths: 24, afterBp: 1500 })
  })

  it('a month with negative profit pays $0.00 and never claws back', () => {
    const s = referralStatement({ month: 3, revenue: [{ kind: 'SEATS', cents: 1900 }], aiProviderMicros: 50_000_000, paymentFeesCents: 0 })
    expect(s.ok && s.statement).toMatchObject({ profitCents: 1900 - 5000 - 95, shareCents: 0 })
  })

  it('an implementation fee never enters profit, nor do taxes or refunds', () => {
    const s = month(2, [{ kind: 'IMPLEMENTATION', cents: 300000 }, { kind: 'TAX', cents: 20000 }, { kind: 'REFUND', cents: 5000 }])
    expect(s.ok && s.statement).toMatchObject({ revenueCents: 250000, profitCents: 220745, shareCents: 66224 })
    expect(s.ok && s.statement.revenue.filter((r) => !r.counted).map((r) => r.kind)).toEqual(['IMPLEMENTATION', 'TAX', 'REFUND'])
  })

  it('every statement prints the published definition of direct costs', () => {
    const s = month(1)
    expect(s.ok && s.statement.definition).toBe(DIRECT_COST_DEFINITION)
    expect(DIRECT_COST_DEFINITION).toContain('5% of what the firm paid')
    expect(DIRECT_COST_DEFINITION).toContain('implementation fees are never part of it')
  })
})
