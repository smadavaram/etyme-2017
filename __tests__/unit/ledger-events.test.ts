import { describe, it, expect } from 'vitest'
import { bookingFor, NotBookable } from '@/lib/money/ledger-events'
import { balance } from '@/lib/gl'

const day = new Date('2026-12-01T00:00:00.000Z')
const side = (b: ReturnType<typeof bookingFor>, code: string) => {
  const l = b.entry.lines.find((x) => x.accountCode === code)!
  return l.debitCents > 0 ? { debit: l.debitCents } : { credit: l.creditCents }
}

describe('one journal entry for every money event', () => {
  it('a payment received against a bill debits cash and clears the receivable on the books of the firm it landed with', () => {
    const b = bookingFor({ kind: 'PAYMENT_RECEIVED', paymentId: 'p1', receivedByCompanyId: 'seller', payerCompanyId: 'client', amountCents: 123_45, currency: 'USD', receivedAt: day, billNumber: 'B-1' })
    expect(b).toMatchObject({ companyId: 'seller', source: 'PAYMENT', sourceId: 'p1', currency: 'USD', clientCompanyId: 'client' })
    expect(side(b, '1200')).toEqual({ debit: 12345 })
    expect(side(b, '1100')).toEqual({ credit: 12345 })
    expect(b.entry.memo).toContain('B-1')
  })

  it('cash received on account, placed against no bill, is still booked once and says it is on account', () => {
    const b = bookingFor({ kind: 'PAYMENT_RECEIVED', paymentId: 'p2', receivedByCompanyId: 'seller', amountCents: 500, currency: 'INR', receivedAt: day, billNumber: null })
    expect(b.source).toBe('PAYMENT')
    expect(b.currency).toBe('INR')
    expect(b.entry.memo).toMatch(/account/)
  })

  it('an invoice receipt paid on its own clears what is owed the supplier and credits cash on the payer’s books', () => {
    const b = bookingFor({ kind: 'RECEIPT_PAID', paymentId: 'p3', payerCompanyId: 'payer', amountCents: 9_000, currency: 'USD', paidAt: day, receiptNumber: 'S-9' })
    expect(b).toMatchObject({ companyId: 'payer', source: 'PAYMENT', sourceId: 'p3' })
    expect(side(b, '2100')).toEqual({ debit: 9000 })
    expect(side(b, '1200')).toEqual({ credit: 9000 })
  })

  it('a payment run line is booked under the payment run, keyed on the run line, never on the payment', () => {
    const b = bookingFor({ kind: 'RUN_LINE_PAID', runItemId: 'item-1', payerCompanyId: 'payer', amountCents: 7_000, currency: 'USD', paidAt: day, receiptNumber: 'S-7' })
    expect(b).toMatchObject({ companyId: 'payer', source: 'PAYMENT_RUN', sourceId: 'item-1' })
    expect(side(b, '2100')).toEqual({ debit: 7000 })
    // Record 205 item 2: Etyme's bank file credits bank clearing; the bank statement clears it to cash.
    expect(side(b, '1210')).toEqual({ credit: 7000 })
  })

  it('a credit note reverses revenue into sales deductions, not cash, in the bill’s own period', () => {
    const billDay = new Date('2026-03-31T00:00:00.000Z')
    const b = bookingFor({ kind: 'CREDIT_APPLIED', creditNoteId: 'c1', issuerCompanyId: 'seller', amountCents: 2_500, currency: 'USD', billPostedAt: billDay, billNumber: 'B-3', reasonCode: 'HOURS_DISPUTED' })
    expect(b).toMatchObject({ companyId: 'seller', source: 'CREDIT_NOTE', sourceId: 'c1' })
    expect(b.entry.postedAt).toEqual(billDay)
    expect(side(b, '4900')).toEqual({ debit: 2500 })
    expect(side(b, '1100')).toEqual({ credit: 2500 })
    expect(b.entry.lines.some((l) => l.accountCode === '1200')).toBe(false)
  })

  it('an invoice receipt typed in clears GR/IR at what was received and owes the supplier what was billed', () => {
    const b = bookingFor(
      { kind: 'RECEIPT_TYPED_IN', vendorBillId: 'v1', payerCompanyId: 'payer', amountCents: 40_000, currency: 'USD', receivedAt: day, receiptNumber: 'S-1' },
      { hoursBilledCents: 40_000, hoursBilled: 4, received: { cents: 40_000, hours: 4 } }
    )
    expect(b).toMatchObject({ companyId: 'payer', source: 'VENDOR_BILL', sourceId: 'v1' })
    expect(side(b, '2160')).toEqual({ debit: 40000 })
    expect(side(b, '2100')).toEqual({ credit: 40000 })
    expect(b.entry.lines.some((l) => l.accountCode === '2150')).toBe(false)
  })

  it('every event books an entry whose debits equal its credits', () => {
    const all = [
      bookingFor({ kind: 'PAYMENT_RECEIVED', paymentId: 'a', receivedByCompanyId: 's', amountCents: 1, currency: 'USD', receivedAt: day, billNumber: null }),
      bookingFor({ kind: 'RECEIPT_PAID', paymentId: 'b', payerCompanyId: 'p', amountCents: 2, currency: 'USD', paidAt: day, receiptNumber: 'x' }),
      bookingFor({ kind: 'RUN_LINE_PAID', runItemId: 'c', payerCompanyId: 'p', amountCents: 3, currency: 'USD', paidAt: day, receiptNumber: 'x' }),
      bookingFor({ kind: 'CREDIT_APPLIED', creditNoteId: 'd', issuerCompanyId: 's', amountCents: 4, currency: 'USD', billPostedAt: day, billNumber: 'x', reasonCode: 'R' }),
      bookingFor({ kind: 'RECEIPT_TYPED_IN', vendorBillId: 'e', payerCompanyId: 'p', amountCents: 5, currency: 'USD', receivedAt: day, receiptNumber: 'x' }),
    ]
    for (const b of all) expect(balance(b.entry).balanced).toBe(true)
  })

  it('an amount that is not a whole positive number of cents is refused, never booked', () => {
    for (const amountCents of [0, -100, 12.5, Number.NaN]) {
      expect(() => bookingFor({ kind: 'RECEIPT_PAID', paymentId: 'p', payerCompanyId: 'p', amountCents, currency: 'USD', paidAt: day, receiptNumber: 'x' })).toThrow(NotBookable)
    }
  })

  it('an event with no currency is refused, never booked', () => {
    expect(() => bookingFor({ kind: 'RECEIPT_TYPED_IN', vendorBillId: 'v', payerCompanyId: 'p', amountCents: 100, currency: '', receivedAt: day, receiptNumber: 'x' })).toThrow(NotBookable)
  })
})
