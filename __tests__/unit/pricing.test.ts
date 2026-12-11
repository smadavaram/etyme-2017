import { describe, it, expect } from 'vitest'
import { runsOwnBusiness, trialOf, isReadOnly } from '@/lib/money/pricing'
import { statementOf, USAGE_SAYS, FLOW_SAYS } from '@/lib/money/tenant-statement'
import { PRICING } from '@/lib/money/pricing-flow'
import { amount } from '@/lib/money-display'

const D = (s: string) => new Date(s)

describe('one price book', () => {
  it('the statement prices 4 seats at the Tier 2 price of $99 a month from the one price book, never per seat (decision 210)', () => {
    expect('seatCentsPerMonth' in PRICING).toBe(false)
    const s = statementOf({ edition: 'STARTER', activatedAt: D('2026-12-01T00:00:00Z'), paidThrough: null, billingExempt: false, annualPrepaid: false, activeContractors: 15, seats: 4, placements: 1, invoices: 0, now: D('2027-02-05T00:00:00Z') })
    expect(s.charge).toEqual({ seats: 4, monthlyCents: 9900 })
  })
  it('the statement says the client pays 1% and the supplier 2% of flow', () => {
    expect(FLOW_SAYS).toContain('1%')
    expect(FLOW_SAYS).toContain('2%')
  })
  it('the old record-127 price book is gone', async () => {
    const old = await import('@/lib/money/pricing') as Record<string, unknown>
    expect(old.PRICES).toBeUndefined()
    expect(old.editionCharge).toBeUndefined()
  })
  it('a seat count that is not a whole number has no figure', () => {
    const s = statementOf({ edition: 'STARTER', activatedAt: null, paidThrough: null, billingExempt: false, annualPrepaid: false, activeContractors: 0, seats: Number.NaN, placements: 0, invoices: 0, now: D('2027-02-05T00:00:00Z') })
    expect(s.charge).toBeNull()
    expect(s.dueMonthlyCents).toBeNull()
  })
})

describe('the own-business test', () => {
  it('a tenant with a placement as supplier of record pays', () => expect(runsOwnBusiness(1, 0)).toBe(true))
  it('a tenant with an invoice it issued pays', () => expect(runsOwnBusiness(0, 1)).toBe(true))
  it('a tenant with neither is a free user', () => expect(runsOwnBusiness(0, 0)).toBe(false))
})

describe('the 60-day clock', () => {
  const base = { edition: 'STARTER' as const, paidThrough: null, billingExempt: false }
  const on = D('2026-12-01T15:00:00Z')
  it('the day of activation is day 1', () => {
    expect(trialOf({ ...base, activatedAt: on, now: D('2026-12-01T23:00:00Z') })).toEqual({ state: 'TRIAL', day: 1, daysLeft: 59 })
  })
  it('day 60 is still free', () => {
    const t = trialOf({ ...base, activatedAt: on, now: D('2027-01-29T01:00:00Z') })
    expect(t).toEqual({ state: 'TRIAL', day: 60, daysLeft: 0 })
  })
  it('day 61 unpaid is read-only', () => {
    const t = trialOf({ ...base, activatedAt: on, now: D('2027-01-30T01:00:00Z') })
    expect(t).toEqual({ state: 'UNPAID', day: 61 })
    expect(isReadOnly(t)).toBe(true)
  })
  it('day 61 paid through a later date is not read-only', () => {
    const t = trialOf({ ...base, paidThrough: D('2027-03-01T00:00:00Z'), activatedAt: on, now: D('2027-02-15T00:00:00Z') })
    expect(t.state).toBe('PAID')
    expect(isReadOnly(t)).toBe(false)
  })
  it('a payment that has run out puts the tenant back to read-only', () => {
    const t = trialOf({ ...base, paidThrough: D('2027-02-01T00:00:00Z'), activatedAt: on, now: D('2027-02-15T00:00:00Z') })
    expect(t.state).toBe('UNPAID')
  })
  it('a tenant never activated has no clock and is never read-only', () => {
    const t = trialOf({ ...base, activatedAt: null, now: D('2030-01-01T00:00:00Z') })
    expect(t.state).toBe('NO_CLOCK')
    expect(isReadOnly(t)).toBe(false)
  })
  it('a free user is never on a clock', () => {
    expect(trialOf({ ...base, edition: 'USER', activatedAt: on, now: D('2030-01-01T00:00:00Z') }).state).toBe('FREE_USER')
  })
  it('an internal proving tenant is never locked', () => {
    const t = trialOf({ ...base, billingExempt: true, activatedAt: on, now: D('2030-01-01T00:00:00Z') })
    expect(isReadOnly(t)).toBe(false)
  })
})

describe('a tenant’s own statement', () => {
  const i = { edition: 'STARTER' as const, activatedAt: D('2026-12-01T00:00:00Z'), paidThrough: null, billingExempt: false, annualPrepaid: false, activeContractors: 15, seats: 3, placements: 15, invoices: 2 }
  it('says nothing is due during the trial and what its tier comes to after (decision 210)', () => {
    const s = statementOf({ ...i, now: D('2026-12-10T00:00:00Z') })
    expect(s.dueMonthlyCents).toBe(0)
    expect(s.says).toContain('Day 10 of 60, free')
    expect(s.says).toContain('$49.00 a month')
  })
  it('owes the month’s tier charge and says the tenant is read-only on day 61 unpaid (decision 210)', () => {
    const s = statementOf({ ...i, now: D('2027-02-05T00:00:00Z') })
    expect(s.dueMonthlyCents).toBe(4900)
    expect(s.says).toContain('read-only')
  })
  it('a tenant not activated yet owes nothing', () => {
    const s = statementOf({ ...i, activatedAt: null, now: D('2027-06-01T00:00:00Z') })
    expect(s.trial.state).toBe('NO_CLOCK')
    expect(s.dueMonthlyCents).toBe(0)
    expect(s.says).toContain('the 60 free days have not started')
  })
  it('prints AI usage as drawn from prepaid credits, never as zero', () => {
    const s = statementOf({ ...i, now: D('2026-12-10T00:00:00Z') })
    expect(s.usage).toEqual({ cents: null, says: USAGE_SAYS })
  })
  it('owes nothing for a free user or an exempt tenant', () => {
    expect(statementOf({ ...i, edition: 'USER', now: D('2027-06-01T00:00:00Z') }).dueMonthlyCents).toBe(0)
    expect(statementOf({ ...i, billingExempt: true, now: D('2027-06-01T00:00:00Z') }).dueMonthlyCents).toBe(0)
  })
  it('carries the own-business count so the tenant sees why it pays', () => {
    expect(statementOf({ ...i, now: D('2026-12-10T00:00:00Z') }).ownBusiness).toEqual({ placements: 15, invoices: 2, pays: true })
  })
})
