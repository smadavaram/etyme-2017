import { describe, it, expect } from 'vitest'
import {
  flowFeeApplies, clientCycleFee, supplierCycleFee, statementLines, totalFor, creditNoteFor,
  paymentStep, mayApproveRefund, cycle, type RateFact, type Settlement, type ConsultantSpan,
} from '@/lib/money/tenant-fee'

/**
 * Decision 189, gate 3: five named scenarios for Etyme billing its tenants,
 * each a month walked end to end through the pure rules, failures included.
 * No database: nothing writes these figures yet (see the matrix row L3.4.1.4).
 */

const D = (s: string) => new Date(`${s}T00:00:00Z`)
const hr = (d: number): RateFact => ({ rateCents: Math.round(d * 100), unit: 'HOUR', currency: 'USD' })
const ACTIVE = D('2026-01-15') // day 61 is 2026-03-16; cycle 3 runs 2026-04-15 to 2026-05-14
const pay = (contractorId: string, cents: number, on = '2026-04-20'): Settlement => ({ contractorId, cents, currency: 'USD', on: D(on) })
const refundOf = (contractorId: string, cents: number, on: string, paidOn: string): Settlement => ({ contractorId, cents: -cents, currency: 'USD', on: D(on), paymentSettledOn: D(paidOn), paymentServiceOn: D(paidOn) })
const onSite = (...ids: string[]): ConsultantSpan[] => ids.map((contractorId) => ({ contractorId, from: D('2026-01-15'), to: null }))
const lines = (absorb: boolean) => { const r = statementLines({ clientFeeCents: 19900, agencies: [{ agencyId: 'A', agencyFeeCents: 46400, absorb }] }); if (!r.ok) throw new Error(r.says); return r.lines }

describe('scenario 1: a client month paid through Etyme, absorb off and on', () => {
  it('three contractors paid $23,200 in a month: the client pays $199 and the agency $464, or with absorb the agency pays $663 and the client nothing', () => {
    const settlements = [pay('a', 1_200_000), pay('b', 720_000), pay('c', 400_000)]
    const c = clientCycleFee({ clientActivatedAt: ACTIVE, cycleIndex: 3, settlements, rates: { a: hr(75), b: hr(45), c: hr(25) }, consultants: onSite('a', 'b', 'c') })
    const s = supplierCycleFee({ supplierActivatedAt: ACTIVE, cycleIndex: 3, settlements })
    expect(c.ok && c.totalCents).toBe(19900)
    expect(s.ok && s.feeCents).toBe(46400)
    const off = lines(false)
    const on = lines(true)
    expect([totalFor(off, 'CLIENT'), totalFor(off, 'AGENCY')]).toEqual([19900, 46400])
    expect([totalFor(on, 'CLIENT'), totalFor(on, 'AGENCY')]).toEqual([0, 66300])
  })
})

describe('scenario 2: a payment that never settled in Etyme earns nothing', () => {
  it('an invoice issued in Etyme and collected outside, and one still unpaid, carry no flow fee and say why', () => {
    const base = { clientOnRecord: true, supplierOnRecord: true, issuedInEtyme: true }
    expect(flowFeeApplies({ ...base, paymentMatchedInEtyme: false, invoiceStatus: 'PAID' })).toMatchObject({ applies: false })
    expect(flowFeeApplies({ ...base, paymentMatchedInEtyme: false, invoiceStatus: 'SENT' })).toMatchObject({ applies: false, why: expect.stringMatching(/paid/) })
  })
})

describe('scenario 3: a refund after the month was invoiced', () => {
  it('a $12,000 payment of three, refunded in full in the next month, makes the invoiced month come back as a $98 credit note (the $198 left is raised to the $199 minimum), the partner gives back $29.40, and next month’s new payment still owes its $99', () => {
    const rates = { a: hr(75), b: hr(75), c: hr(75) }
    const all = [pay('a', 1_200_000), pay('b', 1_200_000), pay('c', 1_200_000), refundOf('a', 1_200_000, '2026-05-20', '2026-04-20'), pay('a', 1_200_000, '2026-05-22')]
    const invoiced = clientCycleFee({ clientActivatedAt: ACTIVE, cycleIndex: 3, settlements: all.slice(0, 3), rates, consultants: onSite('a', 'b', 'c') })
    const again = clientCycleFee({ clientActivatedAt: ACTIVE, cycleIndex: 3, settlements: all, rates, consultants: onSite('a', 'b', 'c') })
    const next = clientCycleFee({ clientActivatedAt: ACTIVE, cycleIndex: 4, settlements: all, rates, consultants: onSite('a') })
    expect(invoiced.ok && invoiced.totalCents).toBe(29700)
    expect(again).toMatchObject({ ok: true, subtotalCents: 19800, totalCents: 19900 })
    const partnerPaid = 8910
    expect(invoiced.ok && again.ok && creditNoteFor({ invoicedFeeCents: invoiced.totalCents, creditedBeforeCents: 0, extraBilledBeforeCents: 0, recomputedFeeCents: again.totalCents, partnerShareBpAtInvoice: 3000, partnerPaidCents: partnerPaid, partnerReversedBeforeCents: 0 }))
      .toEqual({ ok: true, creditCents: 9800, partnerReversalCents: 2940, extraLine: null })
    expect(next).toMatchObject({ ok: true, perContractor: [{ contractorId: 'a', netCents: 1_200_000, feeCents: 9900 }], totalCents: 19900 })
  })
  it('when the refund leaves the month at the $199 minimum, nothing is credited', () => {
    const rates = { a: hr(75), b: hr(75) }
    const before = clientCycleFee({ clientActivatedAt: ACTIVE, cycleIndex: 3, settlements: [pay('a', 1_200_000), pay('b', 2_000_000)], rates, consultants: onSite('a', 'b') })
    const after = clientCycleFee({ clientActivatedAt: ACTIVE, cycleIndex: 3, settlements: [pay('a', 1_200_000), refundOf('a', 1_200_000, '2026-05-20', '2026-04-20'), pay('b', 2_000_000)], rates, consultants: onSite('a', 'b') })
    expect([before.ok && before.totalCents, after.ok && after.totalCents]).toEqual([19900, 19900])
    expect(creditNoteFor({ invoicedFeeCents: 19900, creditedBeforeCents: 0, extraBilledBeforeCents: 0, recomputedFeeCents: 19900, partnerShareBpAtInvoice: 3000, partnerPaidCents: 5970, partnerReversedBeforeCents: 0 })).toEqual({ ok: true, creditCents: 0, partnerReversalCents: 0, extraLine: null })
  })
})

describe('scenario 4: the first charged month and a firm activated on the 31st', () => {
  it('a firm activated on January 31 cycles on February 28, March 31 and April 30, and its first charged cycle bills 29 of 30 days of the minimum, $192.37', () => {
    const a = D('2026-01-31')
    expect(cycle(a, 1).start).toEqual(D('2026-02-28'))
    expect(cycle(a, 2).start).toEqual(D('2026-03-31'))
    expect(cycle(a, 3).start).toEqual(D('2026-04-30'))
    // Day 61 is April 1, inside the cycle March 31 to April 29.
    expect(clientCycleFee({ clientActivatedAt: a, cycleIndex: 1, settlements: [], rates: {}, consultants: onSite('a') })).toMatchObject({ ok: true, chargedDays: 0, totalCents: 0 })
    expect(clientCycleFee({ clientActivatedAt: a, cycleIndex: 2, settlements: [], rates: {}, consultants: onSite('a') })).toMatchObject({ ok: true, days: 30, chargedDays: 29, totalCents: 19237 })
  })
})

describe('scenario 5: the failures refuse rather than guess', () => {
  it('a payer marking itself paid, a recorder approving its own refund, an unpriced contractor and a payment in rupees are each refused in a sentence', () => {
    expect(paymentStep('REPORTED', { by: 'PAYER', act: 'MARK_PAID' })).toMatchObject({ ok: false })
    expect(mayApproveRefund({ recordedBy: { kind: 'PERSON', personId: 'p1' }, requestedByPersonId: 'p2', approverPersonId: 'p1', paymentStatus: 'PAID', refundStatus: 'REQUESTED', refundCents: 100, paymentCents: 1000, alreadyRefundedCents: 0 })).toMatchObject({ ok: false })
    expect(clientCycleFee({ clientActivatedAt: ACTIVE, cycleIndex: 3, settlements: [pay('x', 100_000)], rates: {}, consultants: onSite('x') })).toMatchObject({ ok: false })
    expect(clientCycleFee({ clientActivatedAt: ACTIVE, cycleIndex: 3, settlements: [{ ...pay('a', 100_000), currency: 'INR' }], rates: { a: hr(75) }, consultants: onSite('a') })).toMatchObject({ ok: false })
  })
})
