import { describe, it, expect } from 'vitest'
import { flowFeeFor, cycleIndexOn, trialClockStart } from '@/lib/money/flow-fee-db'
import { contractClockStart } from '@/lib/money/tenant-fee'

// Decisions 175, 177, 189: the supplier pays a flat 2% of every client
// invoice settled through Etyme, from day 61, invoiced once a cycle.
const day = (s: string) => new Date(`${s}T00:00:00.000Z`)

describe('the supplier’s flow fee settles from the payment', () => {
  it('a $4,400 bill paid on day 61 or later earns Etyme a flow fee of $88, 2% of what settled', () => {
    expect(flowFeeFor({ settledCents: 440_000, settledOn: day('2026-03-02'), supplierActivatedAt: day('2026-01-01') })).toEqual({ feeCents: 8_800, free: false })
  })

  it('a bill paid inside the supplier’s 60 free days earns nothing, and says it is free rather than leaving the fee out', () => {
    // Activated Jan 1: day 60 is Mar 1, day 61 is Mar 2.
    expect(flowFeeFor({ settledCents: 440_000, settledOn: day('2026-03-01'), supplierActivatedAt: day('2026-01-01') })).toEqual({ feeCents: 0, free: true })
  })

  it('the fee is whole cents, rounded half up, never a fraction of a cent', () => {
    expect(flowFeeFor({ settledCents: 12_345, settledOn: day('2026-06-01'), supplierActivatedAt: day('2026-01-01') }).feeCents).toBe(247)
  })

  it('a payment counts in the cycle its day falls in, cycles anchored on the activation day', () => {
    const at = day('2026-01-31')
    expect(cycleIndexOn(at, day('2026-01-31'))).toBe(0)
    expect(cycleIndexOn(at, day('2026-02-27'))).toBe(0)
    // February has no 31st: the cycle starts on its last day.
    expect(cycleIndexOn(at, day('2026-02-28'))).toBe(1)
    expect(cycleIndexOn(at, day('2026-03-31'))).toBe(2)
  })

  // Decision 209, answer 1: the clock starts at the firm's own business, never at sign-up.
  it('the 60 free days start at the firm’s first own-business act, never on the day it signed up', () => {
    expect(trialClockStart({ activatedAt: null, firstOwnBusinessOn: day('2026-05-01') })).toEqual(day('2026-05-01'))
  })

  it('a firm with no activation date and no own business yet has no clock, so nothing it settles is charged', () => {
    expect(trialClockStart({ activatedAt: null, firstOwnBusinessOn: null })).toBeNull()
  })

  it('a recorded activation date is the clock, ahead of any own-business date read later', () => {
    expect(trialClockStart({ activatedAt: day('2026-04-01'), firstOwnBusinessOn: day('2026-05-01') })).toEqual(day('2026-04-01'))
  })

  // Decision 210, platform mechanics: the clock never burns before work starts.
  it('the 60 free days start on the later of the contract’s created date and its actual start date', () => {
    expect(contractClockStart({ createdAt: day('2026-05-01'), actualStartOn: day('2026-06-15') })).toEqual(day('2026-06-15'))
    expect(contractClockStart({ createdAt: day('2026-07-01'), actualStartOn: day('2026-06-15') })).toEqual(day('2026-07-01'))
  })

  it('a contract nobody has started yet starts no clock', () => {
    expect(contractClockStart({ createdAt: day('2026-05-01'), actualStartOn: null })).toBeNull()
  })
})
