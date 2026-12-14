/**
 * Tenure is computed, never typed.
 *
 * The ruling (2026-12-14): derive tenure from the dates already on the
 * record; no stored figure somebody has to maintain. The ledger already
 * did this (`lib/tenure-days`). Two readers kept a figure of their own:
 *
 *   - the duplicate check added one month count per stint, handed in by
 *     its caller, so two records over the same months read double and a
 *     stint still running read as nothing;
 *   - the horizon added one figure per contract, so a prime's rung and
 *     its sub-vendor's rung over the same months read double, and a
 *     cancelled contract with no end date kept counting for ever.
 *
 * Both now read the dates through the ledger's one calculation.
 */

import { describe, it, expect } from 'vitest'
import { compare, monthsTogether, ifConfirmed, type Candidate } from '@/lib/identity-resolution'
import { projectTenure, tenureFactFrom, TENURE_COUNTS_STATES } from '@/lib/governance-horizon'
import { daysOnSite, monthsOf, standingAgainstLimit, DAYS_PER_MONTH } from '@/lib/tenure-days'

const d = (s: string) => new Date(`${s}T00:00:00Z`)
const NOW = d('2026-12-14')

function record(over: Partial<Candidate> = {}): Candidate {
  return {
    personId: 'p1',
    name: 'Rohan Menon',
    mobile: '303 555 0100',
    email: null,
    location: 'Dallas, TX',
    skills: ['Java'],
    stints: [],
    ...over,
  }
}

// ── Two records of one person ───────────────────────────────────────

describe('the months two records would have as one person come from their dates', () => {
  it('counts the same twelve months on both records as twelve, where a sum read twenty-four', () => {
    const a = record({ stints: [{ start: d('2025-01-01'), end: d('2025-12-31'), vendorName: 'the prime' }] })
    const b = record({ personId: 'p2', stints: [{ start: d('2025-01-01'), end: d('2025-12-31'), vendorName: 'the bench firm' }] })
    expect(monthsTogether(a, b, NOW)).toBe(12)
  })

  it('counts a stint still running to today, where it used to count as nothing', () => {
    const a = record({ stints: [{ start: d('2026-06-14'), end: null, vendorName: 'the prime' }] })
    const b = record({ personId: 'p2' })
    expect(monthsTogether(a, b, NOW)).toBe(6)
  })

  it('adds two stints that do not overlap, because those are different days', () => {
    const a = record({ stints: [{ start: d('2024-01-01'), end: d('2024-12-31'), vendorName: 'the prime' }] })
    const b = record({ personId: 'p2', stints: [{ start: d('2025-06-01'), end: d('2025-11-30'), vendorName: 'the bench firm' }] })
    expect(monthsTogether(a, b, NOW)).toBe(18)
  })

  it('counts a partial overlap once: January to June and April to September is nine months, not twelve', () => {
    const a = record({ stints: [{ start: d('2025-01-01'), end: d('2025-06-30'), vendorName: 'the prime' }] })
    const b = record({ personId: 'p2', stints: [{ start: d('2025-04-01'), end: d('2025-09-30'), vendorName: 'the bench firm' }] })
    expect(monthsTogether(a, b, NOW)).toBe(9)
  })

  it('is the ledger’s own count of the same dates, so the two screens cannot disagree', () => {
    const a = record({ stints: [{ start: d('2024-03-10'), end: d('2025-02-20'), vendorName: 'the prime' }] })
    const b = record({ personId: 'p2', stints: [{ start: d('2025-01-05'), end: null, vendorName: 'the bench firm' }] })
    const ledger = monthsOf(daysOnSite([
      { startDate: d('2024-03-10'), endDate: d('2025-02-20') },
      { startDate: d('2025-01-05'), endDate: null },
    ], NOW))
    expect(monthsTogether(a, b, NOW)).toBe(ledger)
  })

  it('reads nought for two records with no time on site', () => {
    expect(monthsTogether(record(), record({ personId: 'p2' }), NOW)).toBe(0)
  })

  it('a stint that has not started yet is not tenure', () => {
    const a = record({ stints: [{ start: d('2027-02-01'), end: d('2027-12-31'), vendorName: 'the prime' }] })
    expect(monthsTogether(a, record({ personId: 'p2' }), NOW)).toBe(0)
  })

  it('the match carries that figure, and so does the sentence about the limit', () => {
    const a = record({ stints: [{ start: d('2024-01-01'), end: d('2024-12-31'), vendorName: 'the prime' }] })
    const b = record({ personId: 'p2', stints: [{ start: d('2025-06-01'), end: null, vendorName: 'the bench firm' }] })
    const m = compare(a, b, NOW)
    expect(m.confidence).toBe('CERTAIN')
    // Twelve months ended, and eighteen running from June 2025 to today.
    expect(m.monthsIfSame).toBe(30)
    expect(ifConfirmed(m, 18).overCap).toBe(true)
    expect(ifConfirmed(m, 18).says).toContain('30 months here against a cap of 18')
  })

  it('a stint has no month count to hand in at all', () => {
    const a = record({ stints: [{ start: d('2025-01-01'), end: d('2025-03-31'), vendorName: 'the prime' }] })
    // A caller that still sends a figure is not believed.
    ;(a.stints[0] as any).months = 99
    expect(monthsTogether(a, record({ personId: 'p2' }), NOW)).toBe(3)
  })
})

// ── What is about to go wrong ───────────────────────────────────────

const WHO = { personId: 'p1', personName: 'Rohan Menon' }
const RULES = { capMonths: 18, breakDays: 90 }

describe('the horizon reads tenure from the contract dates, through the ledger’s calculation', () => {
  it('counts a prime’s rung and its sub-vendor’s rung over the same ten months once', () => {
    const fact = tenureFactFrom(WHO, [
      { startDate: d('2026-02-14'), endDate: null, state: 'IN_PROGRESS' },
      { startDate: d('2026-02-14'), endDate: null, state: 'IN_PROGRESS' },
    ], RULES, NOW)
    expect(Math.round(fact.monthsAccrued)).toBe(10)
    expect(fact.accruing).toBe(true)
  })

  it('so somebody ten months in on two rungs is told when they reach the limit, not that they are past it', () => {
    const fact = tenureFactFrom(WHO, [
      { startDate: d('2026-02-14'), endDate: null, state: 'IN_PROGRESS' },
      { startDate: d('2026-02-14'), endDate: null, state: 'IN_PROGRESS' },
    ], RULES, NOW)
    const item = projectTenure(fact, NOW, 365)
    expect(item).not.toBeNull()
    expect(item!.headline).toContain('reaches the 18-month time limit on')
    expect(item!.headline).not.toContain('is past')
    expect(item!.daysAway).toBeGreaterThan(200)
  })

  it('does not count a cancelled contract, which with no end date used to count for ever', () => {
    const fact = tenureFactFrom(WHO, [
      { startDate: d('2024-01-01'), endDate: null, state: 'CANCELLED' },
      { startDate: d('2026-11-14'), endDate: null, state: 'IN_PROGRESS' },
    ], RULES, NOW)
    expect(Math.round(fact.monthsAccrued)).toBe(1)
  })

  it('does not count a draft, a contract waiting on its checks, or one verified and not started', () => {
    for (const state of ['DRAFT', 'PENDING_VERIFICATION', 'VERIFIED']) {
      const fact = tenureFactFrom(WHO, [{ startDate: d('2025-01-01'), endDate: null, state }], RULES, NOW)
      expect(fact.monthsAccrued, state).toBe(0)
      expect(fact.accruing, state).toBe(false)
    }
  })

  it('counts the three states the Tenure page counts, and no others', () => {
    expect([...TENURE_COUNTS_STATES].sort()).toEqual(['ENDED', 'IN_PROGRESS', 'PAUSED'])
  })

  it('a paused contract is still a line: the person is still accruing', () => {
    const fact = tenureFactFrom(WHO, [{ startDate: d('2026-06-14'), endDate: null, state: 'PAUSED' }], RULES, NOW)
    expect(fact.accruing).toBe(true)
    expect(Math.round(fact.monthsAccrued)).toBe(6)
  })

  it('somebody with only ended contracts is not accruing, so nothing is projected for them', () => {
    const fact = tenureFactFrom(WHO, [{ startDate: d('2025-01-01'), endDate: d('2025-12-31'), state: 'ENDED' }], RULES, NOW)
    expect(fact.accruing).toBe(false)
    expect(projectTenure(fact, NOW, 365)).toBeNull()
  })

  it('starts the count again after a break served, where the client has a break rule', () => {
    const fact = tenureFactFrom(WHO, [
      { startDate: d('2024-01-01'), endDate: d('2025-06-30'), state: 'ENDED' },
      { startDate: d('2026-09-14'), endDate: null, state: 'IN_PROGRESS' },
    ], RULES, NOW)
    // Eighteen months before, more than ninety days away, three months since.
    expect(Math.round(fact.monthsAccrued)).toBe(3)
  })

  it('keeps every month where the client wrote no break rule, because nothing resets the count', () => {
    const fact = tenureFactFrom(WHO, [
      { startDate: d('2024-01-01'), endDate: d('2025-06-30'), state: 'ENDED' },
      { startDate: d('2026-09-14'), endDate: null, state: 'IN_PROGRESS' },
    ], { capMonths: 18, breakDays: null }, NOW)
    expect(Math.round(fact.monthsAccrued)).toBe(21)
    expect(projectTenure(fact, NOW, 365)!.headline).toContain('is past the 18-month time limit')
  })

  it('is the Tenure page’s own counted days, turned into months', () => {
    const lines = [
      { startDate: d('2025-03-01'), endDate: d('2025-10-15'), state: 'ENDED' },
      { startDate: d('2025-09-01'), endDate: null, state: 'IN_PROGRESS' },
    ]
    const standing = standingAgainstLimit(
      lines.map((l) => ({ startDate: l.startDate, endDate: l.endDate, live: l.state !== 'ENDED' })),
      RULES, NOW
    )
    expect(tenureFactFrom(WHO, lines, RULES, NOW).monthsAccrued).toBe(standing.countedDays / DAYS_PER_MONTH)
  })

  it('reads past the limit on the same day the ledger blocks', () => {
    // 548 days is where an eighteen-month limit is enforced.
    const start = new Date(NOW.getTime() - 548 * 86_400_000)
    const at = tenureFactFrom(WHO, [{ startDate: start, endDate: null, state: 'IN_PROGRESS' }], RULES, NOW)
    expect(projectTenure(at, NOW, 365)!.headline).toContain('is past the 18-month time limit')
    const before = tenureFactFrom(WHO, [{ startDate: new Date(start.getTime() + 2 * 86_400_000), endDate: null, state: 'IN_PROGRESS' }], RULES, NOW)
    expect(projectTenure(before, NOW, 365)!.headline).toContain('reaches the 18-month time limit')
  })
})
