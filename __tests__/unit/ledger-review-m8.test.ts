import { describe, it, expect } from 'vitest'
import { wellFormed } from '@/lib/gl'
import { bookingFor, reverseBooking } from '@/lib/money/ledger-events'
import { billSentEvent } from '@/lib/money/bill-send'

/**
 * Adversarial money review of M8 (records 196, 197). Each sentence was a
 * defect, written failing first.
 */

const AT = new Date('2026-12-06T00:00:00.000Z')

describe('a bill sent books what the client owes, tax beside the work', () => {
  it('a bill of $1,000 of work with $80 tax beside it books $1,080 receivable, $1,000 out of unbilled revenue and $80 sales tax', () => {
    const ev = billSentEvent({ id: 'inv-1', number: 'B-1', total: 1000, currency: 'USD' }, { taxTotalCents: 80_00, issuedAt: AT, clientCompanyId: 'corvane' }, 'prime', AT)!
    const e = bookingFor(ev).entry
    expect(wellFormed(e)).toEqual([])
    expect(e.lines.find((l) => l.accountCode === '1100')).toMatchObject({ debitCents: 1_080_00 })
    expect(e.lines.find((l) => l.accountCode === '1150')).toMatchObject({ creditCents: 1_000_00 })
    expect(e.lines.find((l) => l.accountCode === '2250')).toMatchObject({ creditCents: 80_00 })
  })

  it('a bill with no tax on it moves the work alone from unbilled revenue to the receivable', () => {
    const ev = billSentEvent({ id: 'inv-2', number: 'B-2', total: 1000, currency: 'USD' }, { taxTotalCents: null, issuedAt: null, clientCompanyId: null }, 'prime', AT)!
    const e = bookingFor(ev).entry
    expect(e.lines.find((l) => l.accountCode === '1150')).toMatchObject({ creditCents: 1_000_00 })
    expect(e.lines.find((l) => l.accountCode === '2250')).toBeUndefined()
  })
})

describe('a reversal keeps the assignment of the entry it reverses', () => {
  it('a voided bill’s reversal carries the person on each line, as the original did', async () => {
    const created: any[] = []
    const tx: any = {
      // Decision 205 item 4: a booking reads the firm's closed-through day.
      company: { findUnique: async () => ({ booksClosedThrough: null }) },
      journalEntry: {
        findUnique: async () => ({ id: 'je-1', companyId: 'prime', projectOrderId: 'o', reverses: null,
          lines: [{ accountId: 'a', debitCents: 5, creditCents: 0, currency: 'USD', clientCompanyId: 'c', personId: 'ana', memo: null },
                  { accountId: 'b', debitCents: 0, creditCents: 5, currency: 'USD', clientCompanyId: 'c', personId: 'ana', memo: null }] }),
        create: async (a: any) => { created.push(a); return { id: 'je-2' } },
      },
    }
    await reverseBooking(tx, { source: 'INVOICE', sourceId: 'inv-1', at: AT, memo: 'voided' })
    for (const l of created[0].data.lines.create) expect(l.personId).toBe('ana')
  })
})
