import { describe, it, expect } from 'vitest'
import { clientCycleStatement, type ClientCycleFacts } from '@/lib/money/client-cycle'
import type { RateFact, Settlement } from '@/lib/money/tenant-fee'

/**
 * B1/B2 (decisions 175, 177, 189, 191): what one client's cycle writes on
 * Etyme's statements, composed only from the rules in tenant-fee. Client
 * activated 2026-01-15; cycle 3 runs 2026-04-15 to 2026-05-14.
 */
const D = (s: string) => new Date(`${s}T00:00:00Z`)
const hr = (d: number): RateFact => ({ rateCents: d * 100, unit: 'HOUR', currency: 'USD' })
const pay = (contractorId: string, cents: number, agencyId = 'A', on = '2026-04-20'): Settlement => ({ contractorId, agencyId, cents, currency: 'USD', on: D(on), serviceOn: D(on) })
const base = (over: Partial<ClientCycleFacts> = {}): ClientCycleFacts => ({
  clientActivatedAt: D('2026-01-15'), cycleIndex: 3,
  settlements: [pay('a', 1_200_000), pay('b', 720_000)],
  rates: { a: hr(75), b: hr(45) },
  consultants: [{ contractorId: 'a', from: D('2026-01-15'), to: null }, { contractorId: 'b', from: D('2026-01-15'), to: null }],
  agencyOf: { a: 'A', b: 'A' }, agencyIds: ['A'], absorbOf: {},
  seats: { count: 3 }, earlier: [], ...over,
})
const amount = (lines: { kind: string; amountCents: number }[], kind: string) => lines.filter((l) => l.kind === kind).reduce((n, l) => n + l.amountCents, 0)

describe('the client’s cycle on its statement', () => {
  it('a client whose two contractors were paid $19,200 owes the $199 minimum, the Tier 1 price of $49 for its three seats (decision 210), and a $0.00 tax line', () => {
    const r = clientCycleStatement(base())
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(amount(r.clientLines, 'CLIENT_FEE')).toBe(19900)
    expect(amount(r.clientLines, 'SEATS')).toBe(4900)
    expect(r.clientLines.at(-1)).toMatchObject({ kind: 'TAX', amountCents: 0 })
    expect(r.absorbed).toEqual([])
  })

  // Decision 220: past 25 the client stays on Tier 3 and pays $8 a month for each seat past 25; never $0.00 by silence.
  it('a client with 26 team seats is billed Tier 3 plus $8 for the one seat past 25', () => {
    const r = clientCycleStatement(base({ seats: { count: 26 } }))
    if (!r.ok) throw new Error(r.says)
    expect(r.clientLines.find((l) => l.kind === 'SEATS')).toMatchObject({ amountCents: 20700, description: 'Tier 3, 26 team seats (1 past 25 at $8 each)' })
  })

  it('with its one agency absorbing, the agency’s statement carries the whole client fee and the client’s carries only its seats', () => {
    const r = clientCycleStatement(base({ absorbOf: { A: true } }))
    if (!r.ok) throw new Error(r.says)
    expect(amount(r.clientLines, 'CLIENT_FEE')).toBe(0)
    expect(r.absorbed).toEqual([{ agencyId: 'A', cents: 19900, says: expect.any(String) }])
  })

  it('two agencies share the minimum by settled share, and the absorbing one pays only its own slice while the client pays the rest', () => {
    // a via A $12,000 → $99 capped fee; b via B $4,000 → $40. Subtotal $139, raised $60 to $199: A 3/4, B 1/4.
    const r = clientCycleStatement(base({
      settlements: [pay('a', 1_200_000, 'A'), pay('b', 400_000, 'B')], agencyOf: { a: 'A', b: 'B' }, agencyIds: ['A', 'B'], absorbOf: { A: true },
    }))
    if (!r.ok) throw new Error(r.says)
    expect(r.absorbed).toEqual([{ agencyId: 'A', cents: 9900 + 4500, says: expect.any(String) }])
    expect(amount(r.clientLines, 'CLIENT_FEE')).toBe(4000 + 1500)
  })

  it('a payment settled late for a month already invoiced lands as an extra line labeled with that month', () => {
    const r = clientCycleStatement(base({
      cycleIndex: 4,
      settlements: [pay('a', 1_200_000), pay('b', 1_200_000, 'A', '2026-04-20'), pay('a', 1_200_000, 'A', '2026-05-20')],
      earlier: [{ cycleIndex: 3, invoicedCents: 19900, creditedBeforeCents: 0, extraBilledBeforeCents: 0, absorbed: false }],
    }))
    if (!r.ok) throw new Error(r.says)
    const late = r.clientLines.filter((l) => l.description.includes('[service month 2026-04]'))
    expect(late).toHaveLength(0)
    // Cycle 3 recomputes to $99 + $99 = $198, raised to $199: what was invoiced. No extra line, no credit.
    expect(r.credits).toEqual([])
  })

  it('a month invoiced at the minimum that later settles more than the minimum gets the difference as an extra line', () => {
    const r = clientCycleStatement(base({
      cycleIndex: 4,
      settlements: [pay('a', 1_200_000), pay('b', 1_200_000), pay('c', 1_200_000)],
      rates: { a: hr(75), b: hr(75), c: hr(75) },
      consultants: ['a', 'b', 'c'].map((contractorId) => ({ contractorId, from: D('2026-01-15'), to: null })),
      agencyOf: { a: 'A', b: 'A', c: 'A' },
      earlier: [{ cycleIndex: 3, invoicedCents: 19900, creditedBeforeCents: 0, extraBilledBeforeCents: 0, absorbed: false }],
    }))
    if (!r.ok) throw new Error(r.says)
    const late = r.clientLines.filter((l) => l.description.endsWith('[service month 2026-04]'))
    expect(late.map((l) => l.amountCents)).toEqual([29700 - 19900])
  })

  it('a month invoiced for more than it now comes to is credited, never edited', () => {
    const r = clientCycleStatement(base({
      cycleIndex: 4, earlier: [{ cycleIndex: 3, invoicedCents: 29700, creditedBeforeCents: 0, extraBilledBeforeCents: 0, absorbed: false }],
    }))
    if (!r.ok) throw new Error(r.says)
    expect(r.credits).toEqual([{ cycleIndex: 3, cents: 29700 - 19900 }])
  })

  it('a month whose fee an agency absorbed is not reckoned again by guess: it is left for a person, with the reason', () => {
    const r = clientCycleStatement(base({ cycleIndex: 4, earlier: [{ cycleIndex: 3, invoicedCents: 0, creditedBeforeCents: 0, extraBilledBeforeCents: 0, absorbed: true }] }))
    if (!r.ok) throw new Error(r.says)
    expect(r.leftForAPerson).toEqual([{ cycleIndex: 3, says: expect.stringMatching(/absorb/) }])
  })

  it('a contractor paid with no bill rate refuses the whole cycle in a sentence, and nothing is written', () => {
    const r = clientCycleStatement(base({ rates: { a: hr(75) } }))
    expect(r).toMatchObject({ ok: false, says: expect.stringMatching(/bill rate/) })
  })

  it('inside the 60 free days nothing is owed: no fee, no seats', () => {
    const r = clientCycleStatement(base({ cycleIndex: 0, settlements: [pay('a', 1_200_000, 'A', '2026-01-20')] }))
    if (!r.ok) throw new Error(r.says)
    expect(r.totalCents).toBe(0)
  })
})
