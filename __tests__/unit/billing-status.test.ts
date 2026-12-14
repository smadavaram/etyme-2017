import { describe, it, expect } from 'vitest'
import { chargeIsSettledOrClosed, invoiceStillUnpaid, invoiceToPay, payLinkShown } from '@/lib/money/billing-status'

describe('billing statuses a payer cannot clear by itself', () => {
  it('a reversed fee charge is never marked paid again by a late provider event', () => {
    expect(chargeIsSettledOrClosed('REVERSED')).toBe(true)
  })
  it('a reversed fee charge is never given a new payment link', () => {
    expect(chargeIsSettledOrClosed('REVERSED')).toBe(true)
    expect(chargeIsSettledOrClosed('AWAITING_APPROVAL')).toBe(false)
  })
  it('an invoice an Owner reported paid is still unpaid until staff confirm it, so reminders continue', () => {
    expect(invoiceStillUnpaid('REPORTED')).toBe(true)
    expect(invoiceStillUnpaid('ISSUED')).toBe(true)
    expect(invoiceStillUnpaid('PAID')).toBe(false)
  })
  it('an invoice an Owner reported paid keeps its pay link until staff confirm it', () => {
    expect(payLinkShown('REPORTED')).toBe(true)
    expect(payLinkShown('PAID')).toBe(false)
  })
})

describe('what a firm still has to pay (decision 219, sweep #13)', () => {
  it('an invoice credited in full owes nothing, so it is not counted as to pay, though it still reads ISSUED', () => {
    expect(invoiceToPay('ISSUED', 0)).toBe(false)
    expect(invoiceToPay('REPORTED', 0)).toBe(false)
  })

  it('an issued or reported invoice with an amount still due is counted as to pay, and a paid one never is', () => {
    expect(invoiceToPay('ISSUED', 4900)).toBe(true)
    expect(invoiceToPay('REPORTED', 4900)).toBe(true)
    expect(invoiceToPay('PAID', 0)).toBe(false)
  })

  it('an unpaid invoice whose statement cannot be shown is still counted, never dropped', () => {
    expect(invoiceToPay('ISSUED', null)).toBe(true)
  })
})
