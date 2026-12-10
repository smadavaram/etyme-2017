import { describe, it, expect } from 'vitest'
import { bookingFor, billReceivedKey, type MoneyEvent } from '@/lib/money/ledger-events'
import { billSentEvent, billReceivedEvent } from '@/lib/money/bill-send'
import { onSupplierInvoice } from '@/lib/gl'

// Decision 205 item 1: a bill a supplier sends through Etyme is the payer's
// invoice receipt the moment it arrives, so invoice verification posts on
// the payer's books in the same transaction as the send.
const sentAt = new Date('2026-12-07T00:00:00Z')
const ev: MoneyEvent = {
  kind: 'BILL_RECEIVED_ON_ETYME', invoiceId: 'inv1', payerCompanyId: 'client', issuerCompanyId: 'supplier',
  amountCents: 440_000, currency: 'USD', receivedAt: sentAt, billNumber: 'B-1',
}
const sum = (lines: { accountCode: string; debitCents: number; creditCents: number }[], code: string, side: 'debitCents' | 'creditCents') =>
  lines.filter((l) => l.accountCode === code).reduce((n, l) => n + l[side], 0)

describe('a bill sent through Etyme is booked as the payer’s invoice receipt (decision 205 item 1)', () => {
  it('a sent bill whose weeks the payer received clears GR/IR into accounts payable on the payer’s books: Dr 2160 / Cr 2100', () => {
    const b = bookingFor(ev, { hoursBilledCents: 440_000, hoursBilled: 40, received: { cents: 440_000, hours: 40 } })
    expect(b.companyId).toBe('client')
    expect(b.source).toBe('VENDOR_BILL')
    expect(sum(b.entry.lines, '2160', 'debitCents')).toBe(440_000)
    expect(sum(b.entry.lines, '2100', 'creditCents')).toBe(440_000)
  })

  it('the payer’s booking is keyed on the sent bill, never on a typed-in receipt, so a retry books it once', () => {
    const b = bookingFor(ev, { hoursBilledCents: 0, hoursBilled: 0, received: null })
    expect(b.sourceId).toBe(billReceivedKey('inv1'))
    expect(b.sourceId).not.toBe('inv1')
  })

  it('the entry says the bill arrived through Etyme rather than being typed in', () => {
    const e = onSupplierInvoice({ postedAt: sentAt, ref: 'B-1', billedCents: 100, hoursBilledCents: 100, hoursBilled: 1, received: null, arrived: 'arrived through Etyme' })
    expect(e.memo).toBe('Invoice receipt B-1 arrived through Etyme')
  })

  it('a bill sent to a firm on Etyme carries the payer’s receipt event; a bill to the sender itself carries none', () => {
    const inv = { id: 'inv1', number: 'B-1', total: 4400, currency: 'USD' }
    const row = { taxTotalCents: 0, issuedAt: sentAt, clientCompanyId: 'client' }
    expect(billReceivedEvent(inv, row, 'supplier', sentAt)).toMatchObject({ kind: 'BILL_RECEIVED_ON_ETYME', payerCompanyId: 'client', issuerCompanyId: 'supplier', amountCents: 440_000 })
    expect(billReceivedEvent(inv, { ...row, clientCompanyId: 'supplier' }, 'supplier', sentAt)).toBeNull()
    expect(billReceivedEvent(inv, { ...row, clientCompanyId: null }, 'supplier', sentAt)).toBeNull()
    // The sender's own entry is unchanged.
    expect(billSentEvent(inv, row, 'supplier', sentAt)?.kind).toBe('BILL_SENT')
  })
})

describe('a sent bill never owes the payer twice (decision 205 item 1, money review)', () => {
  // The payer typed in its own receipt for the same week while the bill was
  // still a draft (the intake reads only bills already sent), then the
  // supplier sent it. The typed-in receipt already carries the debt.
  const fakeTx = (typedIn: { number: string } | null) => {
    const created: unknown[] = []
    const tx = {
      invoiceLine: { findMany: async () => [{ timesheetId: 'ts1', timesheet: { periodStart: new Date('2026-11-29'), periodEnd: new Date('2026-12-05') } }] },
      vendorBill: { findFirst: async () => typedIn },
      journalEntry: { findUnique: async () => null, create: async (x: unknown) => { created.push(x); return { id: 'je' } } },
    }
    return { tx, created }
  }

  it('a sent bill whose week the payer already typed in as an invoice receipt books nothing more on the payer’s accounts payable', async () => {
    const { bookEvent } = await import('@/lib/money/ledger-events')
    const { tx, created } = fakeTx({ number: 'R-9' })
    expect(await bookEvent(tx as never, ev)).toBeNull()
    expect(created).toHaveLength(0)
  })
})
