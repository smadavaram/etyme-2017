import { describe, it, expect } from 'vitest'
import { stillToPay } from '@/lib/money/paid-beyond-total'

describe('what is still to pay on a bill or an invoice receipt', () => {
  it('an invoice with part of it paid shows the amount still to pay', () => {
    expect(stillToPay(1_260_000, 500_000, 'USD')).toEqual({ figure: '$7,600.00', overpaid: false, says: null })
  })

  it('an invoice paid exactly reads "Paid in full" and says nothing more', () => {
    expect(stillToPay(480_000, 480_000, 'USD')).toEqual({ figure: 'Paid in full', overpaid: false, says: null })
  })

  it('an invoice with $9,600 paid on a $4,800 total says plainly that it was paid twice', () => {
    const left = stillToPay(480_000, 960_000, 'USD')
    expect(left.overpaid).toBe(true)
    expect(left.figure).toBe('Paid twice')
    expect(left.says).toContain('Paid twice')
    expect(left.says).toContain('$9,600.00')
    expect(left.says).toContain('$4,800.00')
  })

  it('an invoice paid more than its total, but not twice, says how much too much and never "Paid in full"', () => {
    const left = stillToPay(480_000, 500_000, 'USD')
    expect(left.overpaid).toBe(true)
    expect(left.figure).toBe('Paid $200.00 too much')
    expect(left.says).toContain('$200.00 too much')
  })

  it('a zero total with a payment against it is overpaid, not paid twice', () => {
    expect(stillToPay(0, 10_000, 'USD').figure).toBe('Paid $100.00 too much')
  })

  it('the figures are said in the invoice’s own currency', () => {
    expect(stillToPay(100_000, 50_000, 'INR').figure).toContain('500')
    expect(stillToPay(100_000, 50_000, 'INR').figure).not.toContain('$')
  })
})
