import { describe, it, expect } from 'vitest'
import {
  AFFILIATE_TERMS, monthFromActivation, rateBpFor, accrualOf, clawbackOf, statementMonthOf, buildStatement, selfReferral,
  monthsCovered, sliceStatementMonth, meetsPayoutMinimum, PAYOUT_MINIMUM_CENTS,
} from '@/lib/money/affiliate-commission'

/** Records 127, 129 and 140, rate changed by decision 175 (the referral track): 30% for the first twelve paid months, 10% after, on subscription receipts a tenant paid. Integer cents; no sample here is a real firm. */

const ACTIVATED = new Date('2026-12-15T00:00:00Z')
const at = (iso: string) => new Date(`${iso}T00:00:00Z`)

describe('the months since a tenant was activated', () => {
  it('counts the day of activation as the first day of month 1', () => {
    expect(monthFromActivation(ACTIVATED, at('2026-12-15'))).toBe(1)
  })
  it('keeps month 12 through the day before the first anniversary and starts month 13 on it', () => {
    expect(monthFromActivation(ACTIVATED, at('2027-12-14'))).toBe(12)
    expect(monthFromActivation(ACTIVATED, at('2027-12-15'))).toBe(13)
  })
  it('moves a 31st to the last day of a shorter month and never skips a month', () => {
    const jan31 = at('2027-01-31')
    expect(monthFromActivation(jan31, at('2027-02-27'))).toBe(1)
    expect(monthFromActivation(jan31, at('2027-02-28'))).toBe(2)
    expect(monthFromActivation(jan31, at('2027-03-30'))).toBe(2)
    expect(monthFromActivation(jan31, at('2027-03-31'))).toBe(3)
  })
  it('says nothing for a date before the tenant was activated', () => {
    expect(monthFromActivation(ACTIVATED, at('2026-12-14'))).toBeNull()
  })
})

describe('the rate', () => {
  it('is 30 percent in each of months 1 to 24 and 15 percent from month 25 for as long as it pays (decision 176)', () => {
    expect(AFFILIATE_TERMS.firstYearBp).toBe(3000)
    expect(AFFILIATE_TERMS.afterBp).toBe(1500)
    for (const m of [1, 12, 24]) expect(rateBpFor(m)).toBe(3000)
    for (const m of [25, 36, 120]) expect(rateBpFor(m)).toBe(1500)
  })
})

describe('what a paid receipt earns (record 140)', () => {
  const month = (iso: string) => ({ periodStart: at(iso), periodEnd: new Date(Date.UTC(at(iso).getUTCFullYear(), at(iso).getUTCMonth() + 1, at(iso).getUTCDate())) })
  const year = (iso: string) => ({ periodStart: at(iso), periodEnd: new Date(Date.UTC(at(iso).getUTCFullYear() + 1, at(iso).getUTCMonth(), at(iso).getUTCDate())) })

  it('earns 30 percent of a one-month receipt in the first paid month, to the cent', () => {
    const a = accrualOf({ paidMonthsBefore: 0, ...month('2026-12-15'), contractorCents: 29985, platformFeeCents: 0 })
    expect(a).toMatchObject({ ok: true, basisCents: 29985, commissionCents: 8995 })
    expect(a.ok && a.slices).toEqual([expect.objectContaining({ paidMonth: 1, rateBp: 3000, commissionCents: 8995 })])
  })
  it('the 30% runs for twenty-four paid months from the first paid month', () => {
    for (const before of [0, 11, 23]) expect(accrualOf({ paidMonthsBefore: before, ...month('2027-06-01'), contractorCents: 10000, platformFeeCents: 0 })).toMatchObject({ commissionCents: 3000 })
    expect(accrualOf({ paidMonthsBefore: 24, ...month('2027-06-01'), contractorCents: 10000, platformFeeCents: 0 })).toMatchObject({ commissionCents: 1500 })
  })
  it('a month nobody paid for does not use up the thirty: a tenant paying again after a gap is still on its paid month count', () => {
    // Paid three months, stopped for six, came back: the fourth paid month is still at 30%, though it is month 10 from activation.
    expect(accrualOf({ paidMonthsBefore: 3, ...month('2027-09-15'), contractorCents: 10000, platformFeeCents: 0 })).toMatchObject({ commissionCents: 3000 })
  })
  it('commission is rounded down to the cent before tax, once on the full payment', () => {
    expect(accrualOf({ paidMonthsBefore: 0, ...month('2026-12-20'), contractorCents: 12347, platformFeeCents: 0 })).toMatchObject({ commissionCents: 3704 })
    expect(accrualOf({ paidMonthsBefore: 25, ...month('2028-01-20'), contractorCents: 12347, platformFeeCents: 0 })).toMatchObject({ commissionCents: 1852 })
    // A year of 100,001 cents at 30% is 30,000.3: thirty thousand cents across the year, not twelve slices each rounded down.
    const y = accrualOf({ paidMonthsBefore: 0, ...year('2027-01-01'), contractorCents: 0, platformFeeCents: 100001 })
    expect(y).toMatchObject({ ok: true, commissionCents: 30000 })
    expect(y.ok && y.slices.reduce((s, x) => s + x.commissionCents, 0)).toBe(30000)
  })
  it('a yearly fee earns commission a month at a time', () => {
    const y = accrualOf({ paidMonthsBefore: 0, ...year('2027-01-01'), contractorCents: 0, platformFeeCents: 100000 })
    expect(y.ok).toBe(true)
    if (!y.ok) return
    expect(y.slices).toHaveLength(12)
    expect(y.slices.map((s) => s.paidMonth)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    expect(y.slices[0].sliceStart.toISOString().slice(0, 10)).toBe('2027-01-01')
    expect(y.slices[11].sliceStart.toISOString().slice(0, 10)).toBe('2027-12-01')
    expect(y.commissionCents).toBe(30000)
    expect(sliceStatementMonth(y.slices[5].sliceStart, at('2027-01-10'))).toBe('2027-06')
    expect(sliceStatementMonth(y.slices[0].sliceStart, at('2027-03-10'))).toBe('2027-03')
  })
  it('a yearly fee that crosses the twenty-fourth paid month earns 30 percent before it and 15 percent after', () => {
    const y = accrualOf({ paidMonthsBefore: 18, ...year('2027-07-01'), contractorCents: 0, platformFeeCents: 120000 })
    expect(y.ok && y.slices.map((s) => s.rateBp)).toEqual([3000, 3000, 3000, 3000, 3000, 3000, 1500, 1500, 1500, 1500, 1500, 1500])
    expect(y).toMatchObject({ commissionCents: 6 * 3000 + 6 * 1500 })
  })
  it('counts the months a period covers: a month or less is one, a year is twelve', () => {
    expect(monthsCovered(at('2027-02-14'), at('2027-03-14'))).toBe(1)
    expect(monthsCovered(at('2027-02-14'), at('2027-02-28'))).toBe(1)
    expect(monthsCovered(at('2027-01-01'), at('2028-01-01'))).toBe(12)
    expect(monthsCovered(at('2027-01-01'), at('2027-01-01'))).toBe(0)
  })
  it('never counts usage or consulting, because the receipt has no place for them', () => {
    const plain = accrualOf({ paidMonthsBefore: 1, ...month('2027-01-15'), contractorCents: 29985, platformFeeCents: 100000 })
    const withUsage = accrualOf({ paidMonthsBefore: 1, ...month('2027-01-15'), contractorCents: 29985, platformFeeCents: 100000, usageCents: 99999, consultingCents: 500000 } as never)
    expect(withUsage).toEqual(plain)
  })
  it('earns nothing on a free tenant whose receipt is zero, and says so', () => {
    expect(accrualOf({ paidMonthsBefore: 0, ...month('2027-01-15'), contractorCents: 0, platformFeeCents: 0 })).toMatchObject({ ok: true, commissionCents: 0 })
  })
  it('refuses a receipt that is not whole cents, or negative, rather than guess', () => {
    expect(accrualOf({ paidMonthsBefore: 0, ...month('2027-01-15'), contractorCents: 10.5, platformFeeCents: 0 }).ok).toBe(false)
    expect(accrualOf({ paidMonthsBefore: 0, ...month('2027-01-15'), contractorCents: -1, platformFeeCents: 0 }).ok).toBe(false)
  })
  it('refuses a period that ends before it starts', () => {
    expect(accrualOf({ paidMonthsBefore: 0, periodStart: at('2027-02-01'), periodEnd: at('2027-01-01'), contractorCents: 100, platformFeeCents: 0 }).ok).toBe(false)
  })
})

describe('the payout minimum (record 140)', () => {
  it('a balance under fifty dollars rolls forward', () => {
    expect(PAYOUT_MINIMUM_CENTS).toBe(5000)
    expect(meetsPayoutMinimum(4999)).toBe(false)
    expect(meetsPayoutMinimum(5000)).toBe(true)
    expect(meetsPayoutMinimum(-100)).toBe(false)
    const march = buildStatement({ carriedInCents: 0, entries: [{ commissionCents: 3000 }] })
    expect(meetsPayoutMinimum(march.netCents)).toBe(false)
    const april = buildStatement({ carriedInCents: march.netCents, entries: [{ commissionCents: 2500 }] })
    expect(april.netCents).toBe(5500)
    expect(meetsPayoutMinimum(april.netCents)).toBe(true)
  })
})

describe('a refund or chargeback', () => {
  const earned = 4938
  const basis = 12347

  it('claws back exactly what the whole receipt paid', () => {
    const c = clawbackOf({ earnedCents: earned, receiptBasisCents: basis, reversedBasisBeforeCents: 0, clawedBeforeCents: 0, reversalBasisCents: basis })
    expect(c).toEqual({ ok: true, clawbackCents: earned })
  })
  it('claws back in proportion for part of a receipt and never more than was earned across several parts', () => {
    const one = clawbackOf({ earnedCents: earned, receiptBasisCents: basis, reversedBasisBeforeCents: 0, clawedBeforeCents: 0, reversalBasisCents: 6173 })
    expect(one).toEqual({ ok: true, clawbackCents: 2468 })
    const two = clawbackOf({ earnedCents: earned, receiptBasisCents: basis, reversedBasisBeforeCents: 6173, clawedBeforeCents: 2468, reversalBasisCents: 6174 })
    expect(two).toEqual({ ok: true, clawbackCents: 2470 })
    expect(2468 + 2470).toBe(earned)
  })
  it('refuses to reverse more than the receipt held', () => {
    const c = clawbackOf({ earnedCents: earned, receiptBasisCents: basis, reversedBasisBeforeCents: 6173, clawedBeforeCents: 2468, reversalBasisCents: 6175 })
    expect(c.ok).toBe(false)
  })
  it('claws back nothing from a receipt that earned nothing', () => {
    const c = clawbackOf({ earnedCents: 0, receiptBasisCents: basis, reversedBasisBeforeCents: 0, clawedBeforeCents: 0, reversalBasisCents: 100 })
    expect(c).toEqual({ ok: true, clawbackCents: 0 })
  })
})

describe('the monthly statement', () => {
  it('names the month a day falls in', () => {
    expect(statementMonthOf(at('2027-02-01'))).toBe('2027-02')
  })
  it('adds earnings, takes off clawbacks and shows both', () => {
    const s = buildStatement({ carriedInCents: 0, entries: [{ commissionCents: 51994 }, { commissionCents: 2469 }, { commissionCents: -2468 }] })
    expect(s).toEqual({ earnedCents: 54463, clawedBackCents: 2468, carriedInCents: 0, netCents: 51995, entryCount: 3 })
  })
  it('carries a negative month into the next so a clawback after payout is taken off later pay, never collected', () => {
    const march = buildStatement({ carriedInCents: 0, entries: [{ commissionCents: -3000 }] })
    expect(march.netCents).toBe(-3000)
    const april = buildStatement({ carriedInCents: march.netCents, entries: [{ commissionCents: 5000 }] })
    expect(april.netCents).toBe(2000)
  })
})

describe('an affiliate never earns on a tenant it owns or sits at', () => {
  it('refuses where the tenant is the affiliate\'s own company', () => {
    expect(selfReferral({ affiliateOwnCompanyId: 't1', affiliateSeatCompanyIds: [], tenantCompanyId: 't1' })).toBe(true)
  })
  it('refuses where the affiliate\'s own person holds a seat at the tenant', () => {
    expect(selfReferral({ affiliateOwnCompanyId: null, affiliateSeatCompanyIds: ['t9', 't1'], tenantCompanyId: 't1' })).toBe(true)
  })
  it('allows a tenant the affiliate has nothing to do with', () => {
    expect(selfReferral({ affiliateOwnCompanyId: 'a', affiliateSeatCompanyIds: ['b'], tenantCompanyId: 't1' })).toBe(false)
  })
})
