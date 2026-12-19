import { describe, it, expect } from 'vitest'
import { trialOf, isReadOnly } from '@/lib/money/pricing'
import { statementOf } from '@/lib/money/tenant-statement'
import { planCardFor, planLineFor } from '@/app/api/conversations/twin/plan-clock'
import { audienceOf } from '@/lib/model-gateway/routing-policy'

/**
 * A lifetime buyer has the tier for life (Pax, 2026-12-13; decision 210:
 * seats and access). The 60 free days are a direct-sale term, so day 61
 * never turns a lifetime firm read-only and nothing is owed for its seats.
 */
const DAY = 86_400_000
const now = new Date('2027-03-15T12:00:00Z')
const day = (n: number) => new Date(now.getTime() - (n - 1) * DAY)
const firm = { edition: 'STARTER' as const, paidThrough: null, billingExempt: false, now }

describe('a lifetime plan and the 60-day clock', () => {
  it('a firm with no lifetime plan and nothing paid is read-only on day 61', () => {
    expect(isReadOnly(trialOf({ ...firm, activatedAt: day(61) }))).toBe(true)
  })

  it('a lifetime firm is never read-only on day 61 or after: its seats and access are bought', () => {
    for (const n of [61, 75, 400]) {
      const t = trialOf({ ...firm, activatedAt: day(n), lifetime: true })
      expect(t).toEqual({ state: 'LIFETIME' })
      expect(isReadOnly(t)).toBe(false)
    }
  })

  it('a lifetime firm inside its first 60 days is not counted down to a plan choice', () => {
    const t = trialOf({ ...firm, activatedAt: day(58), lifetime: true })
    expect(t).toEqual({ state: 'LIFETIME' })
    expect(planLineFor(t)).toBeNull()
  })

  it('the Owner of a lifetime firm gets no "Your account is read-only" card', () => {
    expect(planCardFor(trialOf({ ...firm, activatedAt: day(90), lifetime: true }), 'c1', true)).toBeNull()
  })

  it('the statement of a lifetime firm on day 90 owes nothing for seats and says why', () => {
    const s = statementOf({ ...firm, activatedAt: day(90), lifetime: true, annualPrepaid: false, activeContractors: 4, seats: 12, placements: 3, invoices: 2 })
    expect(s.dueMonthlyCents).toBe(0)
    expect(s.says).toBe('A lifetime plan: seats and access are bought. Nothing is due for seats.')
  })

  it('a lifetime firm’s agents keep running after day 60, on the paid route', () => {
    expect(audienceOf({ signedIn: true, company: { edition: 'STARTER', activatedAt: day(90), paidThrough: null, billingExempt: false, lifetime: true }, now })).toBe('PAID')
    expect(audienceOf({ signedIn: true, company: { edition: 'STARTER', activatedAt: day(90), paidThrough: null, billingExempt: false }, now })).toBeNull()
  })
})
