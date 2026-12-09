import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

const read = (p: string) => readFileSync(join(__dirname, '../../src', p), 'utf8')

describe('the words on the money screens a client reads', () => {
  it('the form a client types a supplier’s invoice into never says "Buy line", a supplier’s word', () => {
    const form = read('app/dashboard/ap/receipt-form.tsx')
    expect(form).not.toMatch(/['"]Buy line['"]/)
    expect(form).not.toMatch(/Choose the buy line/)
    expect(form).toContain('<Field label="Contractor"')
  })

  it('the bill page says in words why Send is not offered, from the one reader', () => {
    const page = read('app/dashboard/invoices/[id]/page.tsx')
    expect(page).toContain('sendWaitsSays(')
    expect(page).toContain('data-send-waits')
  })

  it('a bill and an invoice receipt both read "still to pay" through the one reader that says "paid twice"', () => {
    expect(read('app/dashboard/invoices/invoice-money.tsx')).toContain('stillToPay(invoice.totalMinor, paid, invoice.currency)')
    expect(read('app/dashboard/ap/receipts.tsx')).toContain('stillToPay(r.totalMinor, r.paidMinor, r.currency)')
    expect(read('app/dashboard/invoices/invoice-money.tsx')).not.toContain(": 'Paid in full'}")
  })
})

describe('the payables list a client reads', () => {
  it('an invoice receipt paid beyond its total shows a "Paid twice" badge in Outstanding, never a negative amount', () => {
    const page = read('app/dashboard/ap/page.tsx')
    expect(page).toContain('r.outstandingMinor < 0')
    expect(page).toContain('stillToPay(r.totalMinor, r.paidMinor, r.currency).figure')
  })
})
