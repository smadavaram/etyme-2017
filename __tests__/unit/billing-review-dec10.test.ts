import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { clientCycleStatement, ratesAt, siteSpans, type ClientCycleFacts, type SellLineFact } from '@/lib/money/client-cycle'
import type { RateFact, Settlement } from '@/lib/money/tenant-fee'

/**
 * The independent review of B1/B2 and M4 (Dec 10): each defect it kept, as
 * the sentence that would have caught it. Client activated 2026-01-15;
 * cycle 3 runs 2026-04-15 to 2026-05-14, cycle 4 2026-05-15 to 2026-06-14.
 */
const D = (s: string) => new Date(`${s}T00:00:00Z`)
const hr = (d: number): RateFact => ({ rateCents: d * 100, unit: 'HOUR', currency: 'USD' })
const pay = (contractorId: string, cents: number, on = '2026-04-20'): Settlement => ({ contractorId, agencyId: 'A', cents, currency: 'USD', on: D(on), serviceOn: D(on) })
const five = ['a', 'b', 'c', 'd', 'e']
const ratesOf = (dollars: number) => Object.fromEntries(five.map((id) => [id, hr(dollars)]))
const base = (over: Partial<ClientCycleFacts> = {}): ClientCycleFacts => ({
  clientActivatedAt: D('2026-01-15'), cycleIndex: 4,
  settlements: five.map((id) => pay(id, 1_000_000)),
  rates: ratesOf(62),
  consultants: five.map((contractorId) => ({ contractorId, from: D('2026-01-15'), to: null })),
  agencyOf: Object.fromEntries(five.map((id) => [id, 'A'])), agencyIds: ['A'], absorbOf: {},
  seats: null, earlier: [], ...over,
})
const line = (over: Partial<SellLineFact>): SellLineFact => ({
  personId: 'a', companyId: 'A', state: 'IN_PROGRESS', billRate: 5800, rateUnit: 'HOUR', statedHoursPerUnit: null,
  startDate: D('2026-01-15'), endDate: null, ...over,
})

describe('an earlier month is worked out again at the rate it was worked at', () => {
  it('a raise that moves five contractors into a higher band this month adds no extra line to last month, which was invoiced at last month’s rates', () => {
    // Cycle 3 at $58/h: five caps of $49 = $245.00, invoiced. In cycle 4 every rate is $62/h (cap $99).
    const r = clientCycleStatement(base({
      earlier: [{ cycleIndex: 3, invoicedCents: 24500, creditedBeforeCents: 0, extraBilledBeforeCents: 0, absorbed: false, rates: ratesOf(58) }],
    }))
    if (!r.ok) throw new Error(r.says)
    expect(r.clientLines.filter((l) => l.description.includes('[service month'))).toEqual([])
    expect(r.credits).toEqual([])
  })

  it('a cut that moves them into a lower band this month credits nothing on last month', () => {
    const r = clientCycleStatement(base({
      rates: ratesOf(58),
      earlier: [{ cycleIndex: 3, invoicedCents: 49500, creditedBeforeCents: 0, extraBilledBeforeCents: 0, absorbed: false, rates: ratesOf(62) }],
    }))
    if (!r.ok) throw new Error(r.says)
    expect(r.credits).toEqual([])
  })

  it('the rate in force is read at the end of the month asked about, not the end of this one', () => {
    const lines = [
      line({ billRate: 5800, state: 'ENDED', endDate: D('2026-05-14') }),
      line({ billRate: 6200, startDate: D('2026-05-15') }),
    ]
    expect(ratesAt(lines, D('2026-05-14')).a.rateCents).toBe(5800)
    expect(ratesAt(lines, D('2026-06-14')).a.rateCents).toBe(6200)
  })
})

describe('the $199 minimum is for a consultant who started, never for a line nobody activated', () => {
  it('a line waiting on its papers, a line verified and not started, and a line called off put nobody on site', () => {
    expect(siteSpans([
      line({ personId: 'p', state: 'PENDING_VERIFICATION' }),
      line({ personId: 'v', state: 'VERIFIED' }),
      line({ personId: 'x', state: 'CANCELLED' }),
      line({ personId: 'd', state: 'DRAFT' }),
    ])).toEqual([])
  })

  it('a line running, paused or ended puts its person on site for its own days', () => {
    expect(siteSpans([
      line({ personId: 'r' }), line({ personId: 'h', state: 'PAUSED' }), line({ personId: 'e', state: 'ENDED', endDate: D('2026-03-01') }),
    ]).map((s) => s.contractorId)).toEqual(['r', 'h', 'e'])
  })

  it('a client whose only contractor is still waiting on her I-9 owes no minimum', () => {
    const lines = [line({ state: 'PENDING_VERIFICATION' })]
    const r = clientCycleStatement(base({ settlements: [], rates: ratesAt(lines, D('2026-06-14')), consultants: siteSpans(lines) }))
    if (!r.ok) throw new Error(r.says)
    expect(r.totalCents).toBe(0)
  })

  it('a newer line nobody activated never sets the cap band of the line she is working on', () => {
    const lines = [line({ billRate: 5800 }), line({ billRate: 6200, state: 'PENDING_VERIFICATION', startDate: D('2026-05-01') })]
    expect(ratesAt(lines, D('2026-06-14')).a.rateCents).toBe(5800)
  })

  it('a person paid on a line since called off still has her rate, so her payment’s fee is worked out', () => {
    expect(ratesAt([line({ state: 'CANCELLED', billRate: 4500 })], D('2026-06-14')).a.rateCents).toBe(4500)
  })
})

const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

describe('a second person can agree to an over-bill exception on the bill’s own page', () => {
  const page = src('src/app/dashboard/invoices/[id]/page.tsx')
  const route = src('src/app/api/invoices/[id]/route.ts')
  it('the bill’s page sends the second approver’s yes to the route that takes it', () => {
    expect(page).toMatch(/match\/override[^\n]*\n?[^\n]*method: 'PATCH'/)
  })
  it('the bill’s route says which exception waits for a second person, and whether the reader recorded it', () => {
    expect(route).toMatch(/awaitingSecond: match\.awaitingSecond/)
    expect(route).toMatch(/awaitsSecond:/)
    expect(route).toMatch(/recordedByYou:/)
  })
  it('the page shows the waiting sentence and offers Agree only to somebody who did not record the exception', () => {
    expect(page).toMatch(/awaitingSecond/)
    expect(page).toMatch(/!waiting\.recordedByYou/)
    expect(page).toContain('Agree to this exception')
  })
})

describe('the seed signs nobody’s name', () => {
  it('a week on a line with no hiring manager gets no client signature from the seed', () => {
    const seed = src('prisma/seed.ts')
    const block = seed.slice(seed.indexOf('for (const w of signedWeeks)'), seed.indexOf("number: 'IN_BRIM01_004'"))
    expect(block).toMatch(/if \(!hiringManagerId\) continue/)
    expect(block.indexOf('if (!hiringManagerId) continue')).toBeLessThan(block.indexOf('workAssertion.create'))
  })
})
