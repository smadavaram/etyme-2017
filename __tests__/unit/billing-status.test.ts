import { describe, it, expect } from 'vitest'
import { chargeIsSettledOrClosed, invoiceStillUnpaid, payLinkShown } from '@/lib/money/billing-status'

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
