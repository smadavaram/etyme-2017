import { describe, it, expect } from 'vitest'
import { checkCommission, accrueCommission, defaultsFrom, type CommissionDraft, type WeekFact } from '@/lib/money/commission-rows'
import { commissionFor } from '@/lib/commission'

/**
 * Three-rule check, rule 3 (Pax 2026-12-13): the commission cap. Whatever
 * the cap is, the total posted under one commission never goes past it,
 * however many periods run, and no period posts a negative amount to make
 * up for one before.
 *
 * The cap VALUE is not Etyme's to set: the owner ruled (2026-12-13) that
 * each firm sets its own commission terms in its settings (Payroll →
 * Commissions defaults: per hour, or a share such as 4% or 8%, and an
 * optional cap). Etyme sets no platform-wide figure; a firm that sets no
 * cap is uncapped.
 */

const sunday = (n: number) => new Date(Date.UTC(2026, 9, 4 + 7 * n))
const week = (n: number, marginCents: number): WeekFact => ({
  weekStart: sunday(n), currency: 'USD', hours: 40, billedCents: 520_000, marginCents,
})
const ok = (v: ReturnType<typeof checkCommission>) => { if (!v.ok) throw new Error(v.says); return v.terms }
const draft = (capCents: number | null): CommissionDraft => ({
  sellContractId: 'sell-1', earnedById: 'marisa', kind: 'SALES', basis: 'SHARE_OF_MARGIN',
  rateBps: 1000, fromDate: '2026-10-01', reason: 'Cap check.', capCents,
})

// A fixed run of margins with big and small weeks and a loss, so the
// running total crosses the cap mid-period, not on a boundary.
const margins = [120_000, 950_000, 40_000, -30_000, 333_333, 1_200_000, 7, 610_000, 88_000, 500_000]

describe('rule 3: the total posted under a commission never passes its cap', () => {
  for (const cap of [1, 5_000, 77_777, 150_000, 10_000_000]) {
    it(`a share-of-margin row capped at ${cap} cents, run period by period`, () => {
      const row = ok(checkCommission(draft(cap)))
      let posted = 0
      for (let i = 0; i < margins.length; i++) {
        const a = accrueCommission(row, [week(i, margins[i])], posted)
        const amount = a.amountCents ?? 0
        expect(amount).toBeGreaterThanOrEqual(0)
        posted += amount
        expect(posted).toBeLessThanOrEqual(cap)
      }
    })

    it(`an agreement on the older run, capped at ${cap} cents, run period by period`, () => {
      for (const type of ['PER_HOUR', 'FIXED_PER_PERIOD', 'ON_PLACEMENT', 'MARGIN_SHARE']) {
        let posted = 0
        for (const m of margins) {
          const r = commissionFor({ type, rate: type === 'MARGIN_SHARE' ? 1500 : 4_000, capCents: cap, alreadyCents: posted, hours: 40, marginCents: m, placementsStarted: 1 })
          expect(r.amountCents).toBeGreaterThanOrEqual(0)
          posted += r.amountCents
          expect(posted, type).toBeLessThanOrEqual(cap)
        }
      }
    })
  }

  it('a cap lowered below what was already paid posts nothing more, and never claws back', () => {
    const row = ok(checkCommission(draft(10_000)))
    const a = accrueCommission(row, [week(0, 900_000)], 25_000)
    expect(a.amountCents).toBe(0)
    expect(commissionFor({ type: 'PER_HOUR', rate: 4_000, capCents: 10_000, alreadyCents: 25_000, hours: 40, marginCents: 0, placementsStarted: 0 }).amountCents).toBe(0)
  })

  it('the period that reaches the cap says so', () => {
    const row = ok(checkCommission(draft(50_000)))
    const a = accrueCommission(row, [week(0, 1_000_000)], 45_000)
    expect(a.capped).toBe(true)
    expect(a.amountCents).toBe(5_000)
  })

  it('a cap is a positive whole number of cents; nothing else is accepted as one', () => {
    for (const bad of [0, -100, 12.5]) {
      const v = checkCommission(draft(bad))
      expect(v.ok, String(bad)).toBe(false)
    }
  })

  it('each firm sets its own terms and cap; with none set, a firm default leaves commission uncapped (owner, 2026-12-13)', () => {
    const defaults = defaultsFrom({ SALES: { basis: 'SHARE_OF_MARGIN', rateBps: 1000 } })
    expect(defaults.SALES?.capCents).toBeNull()
    const row = ok(checkCommission({ ...draft(null), fromDate: '2026-10-01' }))
    const a = accrueCommission(row, [week(0, 1_000_000_000)], 0)
    expect(a.capped).toBeFalsy()
    expect(a.amountCents).toBe(100_000_000)
  })

  it('a firm can set its own default as a share, such as 4% or 8% of the bill, or an amount per hour', () => {
    for (const rateBps of [400, 800]) {
      const d = defaultsFrom({ SALES: { basis: 'SHARE_OF_BILLED', rateBps } })
      expect(d.SALES?.rateBps).toBe(rateBps)
    }
    const h = defaultsFrom({ RECRUITING: { basis: 'PER_HOUR', amountCents: 200, capCents: 400_000 } })
    expect(h.RECRUITING).toMatchObject({ amountCents: 200, capCents: 400_000 })
  })
})
