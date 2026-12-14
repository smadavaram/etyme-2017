import * as billingModule from '@/lib/money/billing-module'
import { describe, it, expect } from 'vitest'
import { firmStatement } from '@/lib/money/etyme-statement'
import {
  DUNNING_STEPS, proratedSeats, daysInMonth, monthInvoiceLines, dunningDue, lifecycleOf, creditNoteOk, mayPost, closeReport, reconcile,
  TAX_NOT_CALCULATED, SERVICE_RATES, REFUND_RULE, CURRENCY,
  FLOW_TERMS, flowPaused, originOf, taxCollects, recognitionEvents, recognitionCsv,
} from '@/lib/money/billing-module'

/** Decision 177: the billing module and Etyme's own books. Every figure exact to the cent; every example labeled. */

const DAY = 86_400_000
const dec = new Date('2026-12-01T00:00:00Z')

describe('proration (decision 177)', () => {
  it('a full month of 3 seats is the Tier 1 price, $49, never a per-seat sum (decision 210)', () => {
    expect(daysInMonth(dec)).toBe(31)
    expect(proratedSeats({ monthStart: dec, startSeats: 3 })).toEqual({ ok: true, seatDays: 93, days: 31, amountCents: 4900 })
  })

  it('a seat added inside the same tier changes nothing, and one that crosses into the next tier is charged by the day (decision 210)', () => {
    // 2 seats, then 3 from Dec 16: Tier 1 all month, $49.
    expect(proratedSeats({ monthStart: dec, startSeats: 2, changes: [{ day: 16, delta: 1 }] })).toEqual({ ok: true, seatDays: 78, days: 31, amountCents: 4900 })
    // 3 seats, then 4 from Dec 16: 15 days of Tier 1 ($49) and 16 of Tier 2 ($99): $2,319 cent-days ÷ 31 = $74.806… → $74.81.
    expect(proratedSeats({ monthStart: dec, startSeats: 3, changes: [{ day: 16, delta: 1 }] })).toEqual({ ok: true, seatDays: 109, days: 31, amountCents: 7481 })
  })

  it('a seat removed on the 11th stops counting that day, and dropping back a tier is charged by the day (decision 210)', () => {
    // 4 seats for 10 days (Tier 2) + 3 seats for 21 days (Tier 1): (10 × $99 + 21 × $49) ÷ 31 = $65.129… → $65.13.
    expect(proratedSeats({ monthStart: dec, startSeats: 4, changes: [{ day: 11, delta: -1 }] })).toMatchObject({ seatDays: 103, amountCents: 6513 })
  })

  it('past 25 seats there is no Tier 4: each seat past 25 adds $8 a month, by the day like the tier (decision 220)', () => {
    // 25 seats for 19 days ($199) + 26 seats for 12 days ($207): (19 × $199 + 12 × $207) ÷ 31 = $202.096… → $202.10.
    expect(proratedSeats({ monthStart: dec, startSeats: 25, changes: [{ day: 20, delta: 1 }] })).toEqual({ ok: true, seatDays: 787, days: 31, amountCents: 20210 })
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

  it('a client’s month is its seats at the standard price plus its capped client fee, with no separate buyer flow line', () => {
    // Example: one working seat for the month, $19.00; contractors billed $3,520.00 and $12,000.00
    // at $22 and $75 an hour → $25.00 + $99.00 = $124.00, raised to the $199.00 minimum. Total $218.00.
    const r = monthInvoiceLines({
      seats: { seatDays: 31, days: 31, amountCents: 1900 },
      clientFee: { totalCents: 19900, activeOnChargedDays: 2 },
      flow: [{ side: 'BUYER', rateBp: 300, basisCents: 1_552_000 }],
    })
    expect(r.ok && r.lines.map((l) => [l.kind, l.amountCents])).toEqual([['SEATS', 1900], ['CLIENT_FEE', 19900], ['TAX', 0]])
    expect(r).toMatchObject({ ok: true, totalCents: 21800 })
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

  it('an overdue invoice gets a soft nudge on day 3 and day 7 past due, once each, and none when paid (decision 210)', () => {
    expect(DUNNING_STEPS).toEqual([3, 7])
    expect(dunningDue({ dueAt: due, now: new Date(due.getTime() + 2 * DAY), sentSteps: [], paid: false })).toEqual([])
    expect(dunningDue({ dueAt: due, now: new Date(due.getTime() + 3 * DAY), sentSteps: [], paid: false })).toEqual([3])
    expect(dunningDue({ dueAt: due, now: new Date(due.getTime() + 7 * DAY), sentSteps: [3], paid: false })).toEqual([7])
    expect(dunningDue({ dueAt: due, now: new Date(due.getTime() + 20 * DAY), sentSteps: [3, 7], paid: false })).toEqual([])
    expect(dunningDue({ dueAt: due, now: new Date(due.getTime() + 20 * DAY), sentSteps: [], paid: true })).toEqual([])
  })

  it('a client’s flow invoice is Net 30, and new flow is hard-locked on day 14 past due until it is paid (decision 210)', () => {
    expect(FLOW_TERMS).toEqual({ netDays: 30, pauseAfterDays: 14 })
    expect(flowPaused({ dueAt: due, now: new Date(due.getTime() + 13 * DAY), paid: false })).toBe(false)
    expect(flowPaused({ dueAt: due, now: new Date(due.getTime() + 14 * DAY), paid: false })).toBe(true)
    expect(flowPaused({ dueAt: due, now: new Date(due.getTime() + 40 * DAY), paid: true })).toBe(false)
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

  it('the refund rule stands as the Owner confirmed it, with no internal mark (decision 216)', () => {
    expect(REFUND_RULE).toBe('Credits never expire and are not refunded, except where the law requires it.')
    expect(REFUND_RULE).not.toContain('Owner to confirm')
  })
})

describe('the simplified bill (Pax and Sharath, 2026-12-07)', () => {
  // Duplication sweep #7: one statement reader, firmStatement (lib/money/etyme-statement); the unused second one is retired.
  it('there is one monthly statement reader: billing-module no longer offers a second one', () => {
    expect('monthlyStatement' in billingModule).toBe(false)
  })

  it('one statement a month: seats in one line, a flow line per client, then what is due, in dollars and never credits', () => {
    // Example: 3 seats $57.00; flow fees $300.00 and $120.00; a Starter package $20.00; nothing paid yet.
    const s = firmStatement({ number: 'ETY-7', periodStart: '2026-12-01T00:00:00Z', currency: 'USD', subtotalCents: 49700, taxCents: 0, totalCents: 49700, status: 'ISSUED', creditNotes: [],
      lines: [{ kind: 'SEATS', description: 'Seats: 3', quantity: 3, amountCents: 5700 }, { kind: 'FLOW_BUYER', description: 'Flow fee: Brightwater Foods', quantity: 1, amountCents: 30000 }, { kind: 'FLOW_BUYER', description: 'Flow fee: Kessel Tools', quantity: 1, amountCents: 12000 }, { kind: 'CREDIT_PACKAGE', description: 'AI package: Starter', quantity: 1, amountCents: 2000 }] })
    if (!s.ok) throw new Error(s.says)
    expect(s.lines.map((l) => [l.description, l.amountCents])).toEqual([['Seats: 3', 5700], ['Flow fee: Brightwater Foods', 30000], ['Flow fee: Kessel Tools', 12000], ['AI package: Starter', 2000]])
    expect(s).toMatchObject({ totalCents: 49700, amountDueCents: 49700, badge: 'Due' })
    expect(s.lines.some((l) => /\bcredits?\b/i.test(l.description))).toBe(false)
  })

  it('a credit note lowers what is due on the statement, and the invoice itself is never edited', () => {
    const s = firmStatement({ number: 'ETY-8', periodStart: null, currency: 'USD', subtotalCents: 1900, taxCents: 0, totalCents: 1900, status: 'ISSUED',
      lines: [{ kind: 'SEATS', description: 'Seats: 1', quantity: 1, amountCents: 1900 }], creditNotes: [{ number: 'CN-1', amountCents: 1500, reason: 'Partner earnings' }] })
    if (!s.ok) throw new Error(s.says)
    expect(s).toMatchObject({ totalCents: 1900, creditedCents: 1500, amountDueCents: 400 })
  })

  it('owned or originated is read off the record, and unclear is owned', () => {
    expect(originOf({ firstTouch: 'AGENCY' })).toBe('OWNED')
    expect(originOf({ firstTouch: null })).toBe('OWNED')
    expect(originOf({ firstTouch: 'ETYME' })).toBe('ORIGINATED')
    expect(originOf({ firstTouch: 'PARTNER' })).toBe('ORIGINATED')
  })

  it('there is no $499 Tier 4, and no white-label or resell right is sold (decision 210)', () => {
    expect('MARKETPLACE_TIER' in billingModule).toBe(false)
    expect('tierAllows' in billingModule).toBe(false)
  })

  it('tax is collected only where the owner’s toggle and that state’s own switch are both on', () => {
    expect(taxCollects({ ownerOn: false, stateSwitches: { TX: true } }, 'TX')).toBe(false)
    expect(taxCollects({ ownerOn: true, stateSwitches: {} }, 'TX')).toBe(false)
    expect(taxCollects({ ownerOn: true, stateSwitches: { TX: true } }, 'tx')).toBe(true)
    expect(taxCollects({ ownerOn: true, stateSwitches: { TX: true } }, null)).toBe(false)
  })

  it('each revenue line becomes one recognition event, a credit note a negative one, and the CSV carries the same fields', () => {
    const ev = recognitionEvents({
      number: 'ET-202612-0001', tenantCompanyId: 'c1', issuedAt: new Date('2026-12-31T00:00:00Z'), periodStart: new Date('2026-12-01T00:00:00Z'), periodEnd: new Date('2026-12-31T00:00:00Z'),
      lines: [{ kind: 'SEATS', amountCents: 4781 }, { kind: 'CREDIT_PACKAGE', amountCents: 2000 }, { kind: 'TAX', amountCents: 0 }],
      creditNotes: [{ number: 'CN-202701-0001', amountCents: 1900, issuedAt: new Date('2027-01-05T00:00:00Z') }],
    })
    expect(ev).toEqual([
      { contract: 'c1:ET-202612-0001', obligation: 'SEATS', amountCents: 4781, servicePeriodStart: '2026-12-01', servicePeriodEnd: '2026-12-31', eventDate: '2026-12-31' },
      { contract: 'c1:ET-202612-0001', obligation: 'CREDIT_NOTE CN-202701-0001', amountCents: -1900, servicePeriodStart: '2026-12-01', servicePeriodEnd: '2026-12-31', eventDate: '2027-01-05' },
    ])
    expect(recognitionCsv(ev).split('\n')).toEqual([
      'contract,obligation,amount_cents,service_period_start,service_period_end,event_date',
      'c1:ET-202612-0001,SEATS,4781,2026-12-01,2026-12-31,2026-12-31',
      'c1:ET-202612-0001,CREDIT_NOTE CN-202701-0001,-1900,2026-12-01,2026-12-31,2027-01-05',
    ])
  })
})
