import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { mayPrintBill } from '@/lib/money/bill-print'

describe('the bill screen offers Download PDF exactly where the route hands it over (item 150)', () => {
  it('the issuing firm may print its bill in every state', () => {
    for (const s of ['DRAFT', 'ISSUED', 'SUBMITTED', 'PAID']) expect(mayPrintBill('RECEIVABLE', s)).toBe(true)
  })
  it('the paying firm may print it only once it was sent', () => {
    expect(mayPrintBill('PAYABLE', 'DRAFT')).toBe(false)
    expect(mayPrintBill('PAYABLE', 'ISSUED')).toBe(false)
    expect(mayPrintBill('PAYABLE', 'SUBMITTED')).toBe(true)
    expect(mayPrintBill('PAYABLE', 'PAID')).toBe(true)
  })
  it('the screen and the route read the one set of unsent states, and the link keeps the books being read', () => {
    const route = readFileSync(join(process.cwd(), 'src/app/api/invoices/[id]/pdf/route.ts'), 'utf8')
    expect(route).toContain('const UNSENT = UNSENT_TO_PAYER')
    const page = readFileSync(join(process.cwd(), 'src/app/dashboard/invoices/[id]/page.tsx'), 'utf8')
    expect(page).toContain('mayPrintBill(inv.direction, inv.status)')
    expect(page).toContain('href={withBooks(`/api/invoices/${id}/pdf`, books)}')
    expect(page).toContain('>\n                Download PDF\n')
  })
})
