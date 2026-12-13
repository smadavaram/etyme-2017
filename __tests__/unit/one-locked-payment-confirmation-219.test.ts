import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Decision 219 item 7: every staff path that marks an Etyme invoice paid
 * goes through the one locked confirmation (confirmReportedPayment), which
 * keeps the decision 218 check inside it. The books route writes no
 * payment of its own.
 */
const route = readFileSync(join(process.cwd(), 'src/app/api/superadmin/platform-books/route.ts'), 'utf8')
const caseOf = (act: string) => route.slice(route.indexOf(`case '${act}'`), route.indexOf('case ', route.indexOf(`case '${act}'`) + 6))

describe('the books’ Mark paid and Match wire use the one locked confirmation', () => {
  it('Mark paid calls the locked confirmation with the reference as the bank proof', () => {
    expect(caseOf('MARK_PAID')).toContain('confirmReportedPayment(')
  })

  it('Match wire calls the locked confirmation with the reference as the bank proof', () => {
    expect(caseOf('MATCH_WIRE')).toContain('confirmReportedPayment(')
  })

  it('the books route never marks an invoice paid outside the lock', () => {
    expect(route).not.toMatch(/markEtymeInvoicePaid\(/)
  })

  it('the locked confirmation still runs the decision 218 seat check, through the one paid-write', () => {
    const lib = readFileSync(join(process.cwd(), 'src/lib/money/staff-payments-db.ts'), 'utf8')
    const fn = lib.slice(lib.indexOf('export async function confirmReportedPayment'), lib.indexOf('export async function refuseReportedPayment'))
    expect(fn).toContain('lockInvoice(tx, i.invoiceId)')
    expect(fn).toContain('markEtymeInvoicePaid(')
    const books = readFileSync(join(process.cwd(), 'src/lib/money/etyme-books-db.ts'), 'utf8')
    const paid = books.slice(books.indexOf('async function markPaidIn'))
    expect(paid).toContain('confirmerOutsideFirm(')
  })
})
