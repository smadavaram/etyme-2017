import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { supplierInvoicesOwed, type SupplierInvoiceRow } from '@/lib/money/supplier-invoices'

// R5-6 (Sharath's yes, 2026-12-13): on a client's Payables the "We owe"
// tile and each line read one test of open. A line that says it is owed
// is one the tile counted; a line the tile left out reads closed.
const NOW = new Date('2026-12-13T12:00:00Z')
const row = (over: Partial<SupplierInvoiceRow>): SupplierInvoiceRow => ({
  id: over.number ?? 'x', number: 'R-1', supplierName: 'Conisby', currency: 'USD',
  totalMinor: 100_00, paidMinor: 0, dueAt: new Date('2026-12-20T00:00:00Z'), status: 'SUBMITTED',
  ...over,
})

const ROWS: SupplierInvoiceRow[] = [
  row({ number: 'R-1' }),                                                        // owed in full
  row({ number: 'R-2', paidMinor: 40_00, status: 'PARTIALLY_PAID' }),            // part paid
  row({ number: 'R-3', totalMinor: 0, status: 'SUBMITTED' }),                    // a credit note cleared it
  row({ number: 'R-4', paidMinor: 99_99, status: 'SUBMITTED' }),                 // paid to within a cent
  row({ number: 'R-5', paidMinor: 60_00, status: 'PAID' }),                      // stored paid, 40 still owed
  row({ number: 'R-6', status: 'CANCELLED' }),
  row({ number: 'R-7', status: 'DRAFT' }),
  row({ number: 'R-8', status: 'DISPUTED', dueAt: new Date('2026-12-01T00:00:00Z') }),
]

describe('client Payables: the tile and the line agree on open', () => {
  const ledger = supplierInvoicesOwed(ROWS, NOW)
  const by = Object.fromEntries(ledger.rows.map((r) => [r.number, r]))

  it('the tile counts exactly the lines marked open, in every currency', () => {
    const openLines = ledger.rows.filter((r) => r.open)
    expect(ledger.openCount).toBe(openLines.length)
    expect(ledger.books.reduce((n, b) => n + b.openCount, 0)).toBe(openLines.length)
    expect(openLines.map((r) => r.number).sort()).toEqual(['R-1', 'R-2', 'R-5', 'R-8'])
  })

  it('the owed figure is the sum of what is left on the open lines', () => {
    const left = ledger.rows.filter((r) => r.open).reduce((n, r) => n + r.totalMinor - r.paidMinor, 0)
    expect(ledger.books[0].owedMinor).toBe(left)
  })

  it('a line the tile did not count never reads as owed', () => {
    expect(by['R-3'].stateWord).toBe('Settled by credit')
    expect(by['R-4'].stateWord).toBe('Paid')
    expect(by['R-6'].stateWord).toBe('Cancelled')
    expect(by['R-7'].stateWord).toBe('Not submitted yet')
    for (const r of ledger.rows.filter((x) => !x.open)) {
      expect(['Submitted', 'Part paid', 'On hold', 'Disputed']).not.toContain(r.stateWord)
    }
  })

  it('a line the tile counted reads as owed, even where its stored status says paid', () => {
    expect(by['R-1'].stateWord).toBe('Submitted')
    expect(by['R-2'].stateWord).toBe('Part paid')
    expect(by['R-5'].stateWord).toBe('Part paid')
    expect(by['R-8'].stateWord).toBe('Disputed')
    for (const r of ledger.rows.filter((x) => x.open)) expect(r.stateWord).not.toMatch(/^(Paid|Settled|Cancelled|Void)/)
  })

  it('the screen prints the row\'s word, never the stored status', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/dashboard/ap/page.tsx'), 'utf8')
    const fn = src.slice(src.indexOf('function SupplierInvoices'), src.indexOf('function Mirror'))
    expect(fn).toContain('{r.stateWord}')
    expect(fn).not.toMatch(/r\.status\.charAt\(0\)/)
  })
})

// Pax, 2026-12-18: "'Open' means issued until a payment or a credit note
// clears it — one definition for the tile and for the line." The Payables
// page and the dashboard's money summary both take an applied credit note
// off what is owed before they count a bill as open.
describe('one definition of open, wherever the bills are counted', () => {
  for (const file of ['src/app/api/ap/route.ts', 'src/app/api/invoices/route.ts']) {
    it(`${file} nets applied credit notes before it counts a bill`, () => {
      const src = readFileSync(join(process.cwd(), file), 'utf8')
      expect(src).toMatch(/creditNotes:\s*\{\s*select:\s*\{\s*amount:\s*true,\s*appliedAt:\s*true/)
      expect(src).toContain('owedAfterCredits({ totalMinor: fromPrismaDecimal(i.total, i.currency).minor, paidMinor: 0, creditedMinor: appliedCreditsMinor(i.creditNotes, i.currency) }).netMinor')
    })
  }
})
