import { describe, it, expect } from 'vitest'
import {
  proratedSeats, daysInMonth, monthInvoiceLines, dunningDue, lifecycleOf, creditNoteOk, mayPost, closeReport, reconcile,
  TAX_NOT_CALCULATED, SERVICE_RATES, REFUND_RULE, CURRENCY,
} from '@/lib/money/billing-module'

/** Decision 177: the billing module and Etyme's own books. Every figure exact to the cent; every example labeled. */

const DAY = 86_400_000
const dec = new Date('2026-12-01T00:00:00Z')

describe('proration (decision 177)', () => {
  it('a full month of seats is $19 a seat', () => {
    expect(daysInMonth(dec)).toBe(31)
    expect(proratedSeats({ monthStart: dec, startSeats: 3 })).toEqual({ ok: true, seatDays: 93, days: 31, amountCents: 5700 })
  })

  it('a seat added on the 16th of a 31-day month is charged for 16 days', () => {
    // Example: 2 seats all month (62 seat-days) + 1 added on Dec 16 (16 seat-days) = 78 seat-days.
    // 78 × $19 ÷ 31 = $47.806…, rounded half up to $47.81.
    expect(proratedSeats({ monthStart: dec, startSeats: 2, changes: [{ day: 16, delta: 1 }] })).toEqual({ ok: true, seatDays: 78, days: 31, amountCents: 4781 })
  })

  it('a seat removed on the 11th stops counting that day', () => {
    // Example: 3 seats for 10 days (30) + 2 seats for 21 days (42) = 72 seat-days; 72 × $19 ÷ 31 = $44.129… → $44.13.
    expect(proratedSeats({ monthStart: dec, startSeats: 3, changes: [{ day: 11, delta: -1 }] })).toMatchObject({ seatDays: 72, amountCents: 4413 })
  })

  it('refuses a change on a day the month does not have, or fewer than no seats', () => {
    expect(proratedSeats({ monthStart: new Date('2027-02-01T00:00:00Z'), startSeats: 1, changes: [{ day: 30, delta: 1 }] }).ok).toBe(false)
    expect(proratedSeats({ monthStart: dec, startSeats: 1, changes: [{ day: 5, delta: -2 }] }).ok).toBe(false)
  })
})

describe('the consolidated monthly invoice (decision 177)', () => {
  it('a supplier’s month has prorated seats, its seller flow line, its packages, and a $0.00 tax line', () => {
    const r = monthInvoiceLines({
      seats: { seatDays: 78, days: 31, amountCents: 4781 },
      flow: [{ side: 'SELLER', rateBp: 100, basisCents: 1_000_000 }],
      packages: ['STARTER'],
    })
    expect(r.ok && r.lines.map((l) => [l.kind, l.amountCents])).toEqual([['SEATS', 4781], ['FLOW_SELLER', 10000], ['CREDIT_PACKAGE', 2000], ['TAX', 0]])
    expect(r).toMatchObject({ ok: true, subtotalCents: 16781, taxCents: 0, taxNote: TAX_NOT_CALCULATED, totalCents: 16781 })
  })

  it('a client’s month is its client fee: no separate seats and no buyer flow line', () => {
    // Example: contractors billed $3,520.00 and $12,000.00 → $35.20 + $99.00 = $134.20, raised to the $199.00 minimum.
    const r = monthInvoiceLines({
      seats: { seatDays: 31, days: 31, amountCents: 1900 },
      clientContractorsBilledCents: [352000, 1200000],
      flow: [{ side: 'BUYER', rateBp: 300, basisCents: 1_552_000 }],
    })
    expect(r.ok && r.lines.map((l) => [l.kind, l.amountCents])).toEqual([['CLIENT_FEE', 19900], ['TAX', 0]])
  })

  it('service lines bill implementation at $200 an hour to a client and $150 an hour to a partner', () => {
    expect(SERVICE_RATES).toEqual({ CLIENT_HOURLY_CENTS: 20000, PARTNER_HOURLY_CENTS: 15000 })
    const r = monthInvoiceLines({ services: [{ description: 'Implementation: data import', hours: 2.5, ratePerHourCents: 15000 }], royalties: [{ description: 'Course royalty, November', amountCents: 4350 }] })
    expect(r).toMatchObject({ ok: true, subtotalCents: 37500 + 4350 })
  })

  it('tax is a $0.00 line that says it is not yet calculated; no rate is invented', () => {
    const r = monthInvoiceLines({ packages: ['GROWTH'] })
    expect(r.ok && r.lines.at(-1)).toEqual({ kind: 'TAX', description: 'Tax not yet calculated', quantity: 1, unitCents: 0, amountCents: 0 })
    expect(CURRENCY).toBe('USD')
  })
})

describe('dunning and the subscription lifecycle (decision 177)', () => {
  const due = new Date('2026-12-01T00:00:00Z')

  it('reminders fall at due, +7 and +14 days, each once, and stop when paid', () => {
    expect(dunningDue({ dueAt: due, now: new Date(due.getTime() + 8 * DAY), sentSteps: [], paid: false })).toEqual([0, 7])
    expect(dunningDue({ dueAt: due, now: new Date(due.getTime() + 15 * DAY), sentSteps: [0, 7], paid: false })).toEqual([14])
    expect(dunningDue({ dueAt: due, now: new Date(due.getTime() + 15 * DAY), sentSteps: [], paid: true })).toEqual([])
  })

  it('a firm is in trial for 60 days, active while paid through, past due for 14 days, then read-only, and active again on payment', () => {
    const start = new Date('2026-01-01T00:00:00Z')
    expect(lifecycleOf({ startedAt: start, paidThrough: null, now: new Date('2026-02-15T00:00:00Z') })).toBe('TRIAL')
    expect(lifecycleOf({ startedAt: start, paidThrough: null, now: new Date('2026-03-03T00:00:00Z') })).toBe('READ_ONLY')
    const paidThrough = new Date('2026-04-01T00:00:00Z')
    expect(lifecycleOf({ startedAt: start, paidThrough, now: new Date('2026-03-20T00:00:00Z') })).toBe('ACTIVE')
    expect(lifecycleOf({ startedAt: start, paidThrough, now: new Date('2026-04-10T00:00:00Z') })).toBe('PAST_DUE')
    expect(lifecycleOf({ startedAt: start, paidThrough, now: new Date('2026-04-20T00:00:00Z') })).toBe('READ_ONLY')
    expect(lifecycleOf({ startedAt: start, paidThrough: new Date('2026-05-01T00:00:00Z'), now: new Date('2026-04-20T00:00:00Z') })).toBe('ACTIVE')
  })
})

describe('credit notes, the close and reconciliation (decision 177)', () => {
  it('a credit note takes back no more than the invoice less earlier credit notes, and says why', () => {
    expect(creditNoteOk({ invoiceTotalCents: 19900, creditedBeforeCents: 0, amountCents: 5000, reason: 'Seat billed twice.' })).toEqual({ ok: true })
    expect(creditNoteOk({ invoiceTotalCents: 19900, creditedBeforeCents: 15000, amountCents: 5000, reason: 'More' }).ok).toBe(false)
    expect(creditNoteOk({ invoiceTotalCents: 19900, creditedBeforeCents: 0, amountCents: 100, reason: ' ' }).ok).toBe(false)
  })

  it('a late entry into a closed month is refused in a sentence', () => {
    expect(mayPost({ month: '2026-11', lockedMonths: ['2026-11'] })).toEqual({ ok: false, says: '2026-11 is closed. Post it to the current month with a note.' })
    expect(mayPost({ month: '2026-12', lockedMonths: ['2026-11'] })).toEqual({ ok: true })
  })

  it('the close report is the ledger alone: tax collected and partner shares are liabilities, never revenue', () => {
    const r = closeReport([
      { kind: 'REVENUE', line: 'Seats', amountCents: 5700 },
      { kind: 'REVENUE', line: 'Client fees', amountCents: 19900 },
      { kind: 'COST', line: 'Payment fees', amountCents: 850 },
      { kind: 'LIABILITY', line: 'Partner shares', amountCents: 1710 },
      { kind: 'LIABILITY', line: 'Tax collected', amountCents: 0 },
      { kind: 'LIABILITY', line: 'Unused credits', amountCents: 9900 },
    ])
    expect(r.revenue.totalCents).toBe(25600)
    expect(r.costs.totalCents).toBe(850)
    expect(r.liabilities.lines.map((l) => l.line)).toEqual(['Partner shares', 'Tax collected', 'Unused credits'])
    expect(r.netCents).toBe(24750)
  })

  it('a provider invoice more than 2% away from the gateway’s total is flagged before close', () => {
    // Example: gateway $100.00, invoice $102.00 → 1.96%: not flagged; invoice $103.00 → 2.91%: flagged.
    expect(reconcile({ gatewayMicros: 100_000_000, invoiceMicros: 102_000_000 })).toEqual({ varianceMicros: 2_000_000, varianceBp: 196, flagged: false })
    expect(reconcile({ gatewayMicros: 100_000_000, invoiceMicros: 103_000_000 })).toMatchObject({ varianceBp: 291, flagged: true })
  })

  it('the refund rule waits on the Owner’s confirmation', () => {
    expect(REFUND_RULE).toContain('(Owner to confirm.)')
  })
})
