/**
 * Record 205, items 1, 2 and 5: invoice verification, the payment program
 * and the GR/IR list at month end, resolved the way an enterprise ERP does.
 */
import { describe, it, expect } from 'vitest'
import { balance, type Entry } from '@/lib/gl'
import { bookingFor, NotBookable } from '@/lib/money/ledger-events'
import { proposeRun, type PayableBill } from '@/lib/ap-delay'
import { verifyInvoiceReceipt, mayReleasePaymentBlock } from '@/lib/money/invoice-verification'
import { grirByOrderAndPerson } from '@/lib/money/grir-list'

const day = new Date('2026-12-15T00:00:00Z')
const side = (e: Entry, code: string) => {
  const l = e.lines.filter((x) => x.accountCode === code)
  const d = l.reduce((n, x) => n + x.debitCents, 0)
  const c = l.reduce((n, x) => n + x.creditCents, 0)
  return d ? { debit: d } : c ? { credit: c } : null
}

describe('Invoice verification: posting an invoice receipt', () => {
  it('a receipt that matches the PO rate and the accepted hours clears GR/IR into the supplier’s payable and sets no block', () => {
    const v = verifyInvoiceReceipt({ postedAt: day, ref: 'S-1', poRateCents: 5_000, acceptedHours: 40, billedHours: 40, billedCents: 200_000 })
    expect(side(v.entry, '2160')).toEqual({ debit: 200_000 })
    expect(side(v.entry, '2100')).toEqual({ credit: 200_000 })
    expect(v.block).toBeNull()
    expect(balance(v.entry).balanced).toBe(true)
  })

  it('a higher billed rate goes to price variance 5910 and, past tolerance, blocks payment with the reason in words', () => {
    const v = verifyInvoiceReceipt({ postedAt: day, ref: 'S-2', poRateCents: 5_000, acceptedHours: 40, billedHours: 40, billedCents: 220_000 })
    expect(side(v.entry, '2160')).toEqual({ debit: 200_000 })
    expect(side(v.entry, '5910')).toEqual({ debit: 20_000 })
    expect(side(v.entry, '2100')).toEqual({ credit: 220_000 })
    expect(v.block).toContain('S-2')
    expect(v.block).toContain('PO rate')
  })

  it('more hours billed than accepted go to quantity variance 5920 and block payment', () => {
    const v = verifyInvoiceReceipt({ postedAt: day, ref: 'S-3', poRateCents: 5_000, acceptedHours: 40, billedHours: 42, billedCents: 210_000 })
    expect(side(v.entry, '5920')).toEqual({ debit: 10_000 })
    expect(v.block).toContain('hours')
  })

  it('a difference inside the 0.5% tolerance posts its variance and does not block', () => {
    const v = verifyInvoiceReceipt({ postedAt: day, ref: 'S-4', poRateCents: 5_000, acceptedHours: 40, billedHours: 40, billedCents: 200_500 })
    expect(side(v.entry, '5910')).toEqual({ debit: 500 })
    expect(v.block).toBeNull()
  })

  it('the person who posted the receipt cannot release its payment block; somebody else can', () => {
    expect(mayReleasePaymentBlock({ postedById: 'p1', blockedReason: 'x' }, 'p1').ok).toBe(false)
    expect(mayReleasePaymentBlock({ postedById: 'p1', blockedReason: 'x' }, 'p2').ok).toBe(true)
  })

  it('a receipt with no block has nothing to release', () => {
    expect(mayReleasePaymentBlock({ postedById: 'p1', blockedReason: null }, 'p2').ok).toBe(false)
  })
})

describe('The payment program posts through bank clearing', () => {
  it('a payment run line paid from Etyme’s bank file books Dr 2100 / Cr 1210 bank clearing, never cash', () => {
    const b = bookingFor({ kind: 'RUN_LINE_PAID', runItemId: 'i1', payerCompanyId: 'p', amountCents: 7_000, currency: 'USD', paidAt: day, receiptNumber: 'S-7' })
    expect(side(b.entry, '2100')).toEqual({ debit: 7_000 })
    expect(side(b.entry, '1210')).toEqual({ credit: 7_000 })
    expect(side(b.entry, '1200')).toBeNull()
  })

  it('a run line paid by the client’s own system books no cash entry: the system’s answer marks it paid', () => {
    expect(() => bookingFor({ kind: 'RUN_LINE_PAID', runItemId: 'i2', payerCompanyId: 'p', amountCents: 7_000, currency: 'USD', paidAt: day, receiptNumber: 'S-7', path: 'OWN_ERP' })).toThrow(NotBookable)
  })

  it('the bank confirming a released file clears 1210 into cash 1200', () => {
    const b = bookingFor({ kind: 'BANK_CONFIRMED', confirmationKey: 'run-1', companyId: 'p', amountCents: 7_000, currency: 'USD', confirmedAt: day, ref: 'run 1' })
    expect(b.source).toBe('PAYMENT_RUN')
    expect(b.sourceId).toBe('bank:run-1')
    expect(side(b.entry, '1210')).toEqual({ debit: 7_000 })
    expect(side(b.entry, '1200')).toEqual({ credit: 7_000 })
  })

  it('net pay released in Etyme’s bank file books Dr 2410 / Cr 1210, keyed apart from the payroll release', () => {
    const b = bookingFor({ kind: 'NET_PAY_RELEASED', releaseKey: 'r1', employerCompanyId: 'e', personId: 'w', amountCents: 3_000, currency: 'USD', releasedAt: day, label: 'period 1' })
    expect(b.sourceId).toBe('net:r1')
    expect(side(b.entry, '2410')).toEqual({ debit: 3_000 })
    expect(side(b.entry, '1210')).toEqual({ credit: 3_000 })
  })

  it('net pay released by an outside payroll provider books no cash entry', () => {
    expect(() => bookingFor({ kind: 'NET_PAY_RELEASED', releaseKey: 'r2', employerCompanyId: 'e', personId: 'w', amountCents: 3_000, currency: 'USD', releasedAt: day, label: 'p', path: 'OWN_ERP' })).toThrow(NotBookable)
  })
})

const RUN = new Date('2026-12-15T00:00:00Z')
const NEXT = new Date('2026-12-22T00:00:00Z')
function bill(over: Partial<PayableBill> = {}): PayableBill {
  return {
    id: 'b1', number: 'SUP-1', vendorCompanyId: 'v1', vendorName: 'Sub A', currency: 'USD',
    totalCents: 100_000, paidCents: 0, dueAt: new Date('2026-12-18T00:00:00Z'), status: 'RECEIVED', matched: true,
    ...over,
  }
}

describe('The payment proposal', () => {
  it('takes every open item due before the next run date, not only those due by the run date', () => {
    const run = proposeRun([bill()], 'USD', RUN, { nextRunDate: NEXT })
    expect(run.lines.map((l) => l.billId)).toEqual(['b1'])
  })

  it('leaves out an item due on or after the next run date, which the next run pays', () => {
    const run = proposeRun([bill({ dueAt: NEXT })], 'USD', RUN, { nextRunDate: NEXT })
    expect(run.lines).toEqual([])
    expect(run.excluded[0].reason).toBe('NOT_DUE_YET')
  })

  it('leaves out an item with a payment block, saying the block’s reason', () => {
    const run = proposeRun([bill({ blocked: 'Billed rate is above the PO rate.' })], 'USD', RUN, { nextRunDate: NEXT })
    expect(run.lines).toEqual([])
    expect(run.excluded[0].reason).toBe('PAYMENT_BLOCKED')
    expect(run.excluded[0].says).toContain('above the PO rate')
  })

  it('a receipt the supplier sent through Etyme appears in the proposal beside a typed-in one', () => {
    const run = proposeRun([bill(), bill({ id: 'inv-9', number: 'B-9', onEtyme: true })], 'USD', RUN, { nextRunDate: NEXT })
    expect(run.lines.map((l) => l.billId).sort()).toEqual(['b1', 'inv-9'])
    expect(run.lines.find((l) => l.billId === 'inv-9')!.onEtyme).toBe(true)
  })
})

describe('GR/IR at month end', () => {
  it('lists what is received and not yet invoiced by PO and person, totalled, and posts nothing', () => {
    const list = grirByOrderAndPerson([
      { orderId: 'po1', orderNumber: 'PO-1', personId: 'a', personName: 'Ana', receivedCents: 100, clearedCents: 40 },
      { orderId: 'po1', orderNumber: 'PO-1', personId: 'a', personName: 'Ana', receivedCents: 50, clearedCents: 0 },
      { orderId: 'po1', orderNumber: 'PO-1', personId: 'b', personName: 'Ben', receivedCents: 30, clearedCents: 30 },
      { orderId: 'po2', orderNumber: 'PO-2', personId: 'c', personName: 'Cai', receivedCents: 70, clearedCents: 0 },
    ])
    expect(list.rows).toEqual([
      { orderId: 'po1', orderNumber: 'PO-1', personId: 'a', personName: 'Ana', openCents: 110 },
      { orderId: 'po2', orderNumber: 'PO-2', personId: 'c', personName: 'Cai', openCents: 70 },
    ])
    expect(list.totalCents).toBe(180)
  })
})

describe('The block from what the books received', () => {
  it('a typed-in receipt billing two hours more than the books received is blocked', async () => {
    const { blockFromReceived } = await import('@/lib/money/invoice-verification')
    expect(blockFromReceived('S-5', { hoursBilledCents: 210_000, hoursBilled: 42, received: { cents: 200_000, hours: 40 } })).toContain('42 hours billed against 40 accepted')
  })

  it('a receipt with no goods receipt on the books sets no block, because the three-way check holds it already', async () => {
    const { blockFromReceived } = await import('@/lib/money/invoice-verification')
    expect(blockFromReceived('S-6', { hoursBilledCents: 1, hoursBilled: 1, received: null })).toBeNull()
  })
})
