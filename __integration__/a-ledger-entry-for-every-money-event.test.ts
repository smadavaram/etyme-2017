import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'

import { POST as recordBill, PATCH as payBill } from '@/app/api/ap/bills/route'
import { POST as cancelReceipt } from '@/app/api/ap/bills/[id]/cancel/route'
import { GET as receiptOptions } from '@/app/api/ap/receipts/options/route'
import { PATCH as runs } from '@/app/api/ap/payment-runs/route'
import { POST as receiveCash } from '@/app/api/ar/payments/route'
import { POST as creditNote } from '@/app/api/ar/credit-notes/route'
import { POST as payInvoice } from '@/app/api/invoices/[id]/payments/route'
import { voidBill } from '@/lib/money/bill-void-db'
import { invoicesRaisedBy } from '@/lib/money/invoice-parties'
import { mayPayKeyedReceipt } from '@/lib/money/keyed-receipt'
import { mayPayInvoiceReceipt } from '@/lib/invoice-match'

/**
 * M3: every money event writes one balanced journal entry, on the same
 * transaction as its record, keyed on the event, and a retry writes none.
 * Driven through the real routes on the seeded world.
 */

const D = '@demo.etyme.local'
const PAYROLL = `world-brightmoor-payroll${D}`
const FINANCE = `world-brightmoor-finance${D}`
const NORTHBEND_AP = `world-northbend-ap${D}`
const CS = `world-computer-systems${D}`

const s: Record<string, any> = {}
const today = () => new Date().toISOString().slice(0, 10)

/** The one entry for an event, with its lines, or null. */
const entryFor = (source: any, sourceId: string) =>
  prisma.journalEntry.findUnique({
    where: { source_sourceId: { source, sourceId } },
    select: { companyId: true, postedAt: true, lines: { select: { debitCents: true, creditCents: true, currency: true, account: { select: { code: true } } } } },
  })

/** Debits equal credits, and each named account is hit on the named side for the amount. */
function expectBooked(e: Awaited<ReturnType<typeof entryFor>>, debit: string, credit: string, cents: number) {
  expect(e, 'an entry was written').toBeTruthy()
  const d = e!.lines.reduce((n, l) => n + l.debitCents, 0)
  const c = e!.lines.reduce((n, l) => n + l.creditCents, 0)
  expect(d).toBe(c)
  expect(e!.lines.find((l) => l.account.code === debit)?.debitCents).toBe(cents)
  expect(e!.lines.find((l) => l.account.code === credit)?.creditCents).toBe(cents)
}

describe('a ledger entry for every money event', () => {
  beforeAll(async () => {
    await freshWorld()
    s.brightmoor = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-brightmoor' }, select: { id: true } })).id
    s.northbend = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-northbend' }, select: { id: true } })).id
    s.cs = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-computer-systems' }, select: { id: true } })).id
    const open = await prisma.vendorBill.findMany({
      where: { companyId: s.brightmoor, status: { in: ['RECEIVED', 'APPROVED'] }, paidCents: 0 },
      select: { id: true }, orderBy: { createdAt: 'asc' },
    })
    const payable: string[] = []
    for (const b of open) if ((await mayPayKeyedReceipt(b.id))?.ok) payable.push(b.id)
    if (payable.length === 0) throw new Error('The seeded world holds no payable typed-in receipt at Brightmoor.')
    // One receipt, paid by each door in turn, put back as found between them.
    s.ownPay = s.runPay = payable[0]
    s.found = await prisma.vendorBill.findUniqueOrThrow({ where: { id: payable[0] }, select: { status: true, paidCents: true, paidAt: true } })
  }, 600_000)

  it('an invoice receipt typed in books one entry on the payer’s books: GR/IR cleared at what was received, owed to the supplier what was billed', async () => {
    as(NORTHBEND_AP)
    const options = async (q = '') => json(await receiptOptions(req('GET', `/api/ap/receipts/options${q}`)))
    let free: any = null
    for (const sup of (await options()).body.data.suppliers as any[]) {
      for (const l of sup.lines) {
        const w = ((await options(`?sellContractId=${l.sellContractId}`)).body.data.weeks as any[]).find((x) => !x.heldBy && !x.says)
        if (w && !free) { free = w; s.line = l.sellContractId; s.vendor = sup.id }
      }
    }
    expect(free, 'a week Northbend signed that no bill holds yet').toBeTruthy()
    const cents = Math.round(free.hoursAccepted * free.rateMinor)
    const r = await json(await recordBill(req('POST', '/api/ap/bills', {
      vendorCompanyId: s.vendor, sellContractId: s.line, number: 'LEDGER-TYPED-1', currency: 'USD', total: cents / 100,
      dueAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      lines: [{ timesheetId: free.timesheetId, hours: free.hoursAccepted, rateCents: free.rateMinor, amountCents: cents }],
    })))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const e = await entryFor('VENDOR_BILL', r.body.data.bill.id)
    expect(e!.companyId).toBe(s.northbend)
    expectBooked(e, '2160', '2100', cents)
  })

  it('an invoice receipt cancelled before payment takes its entry off the books with a reversing entry, and the original stays', async () => {
    as(NORTHBEND_AP)
    const typed = await prisma.vendorBill.findFirstOrThrow({ where: { number: 'LEDGER-TYPED-1', companyId: s.northbend }, select: { id: true, totalCents: true } })
    const r = await json(await cancelReceipt(req('POST', `/api/ap/bills/${typed.id}/cancel`, { reason: 'The supplier sent a corrected invoice.' }), { params: Promise.resolve({ id: typed.id }) } as any))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expectBooked(await entryFor('VENDOR_BILL', typed.id), '2160', '2100', typed.totalCents)
    expectBooked(await entryFor('VENDOR_BILL', `${typed.id}:reversal`), '2100', '2160', typed.totalCents)
  })

  it('an invoice receipt that fails the three-way check is held and books nothing as owed', async () => {
    as(NORTHBEND_AP)
    const first = await prisma.vendorBill.findFirstOrThrow({ where: { number: 'LEDGER-TYPED-1', companyId: s.northbend }, select: { totalCents: true, lines: { select: { timesheetId: true, hours: true, rateCents: true } } } })
    const l = first.lines[0]
    const over = first.totalCents + 20_000
    const r = await json(await recordBill(req('POST', '/api/ap/bills', {
      vendorCompanyId: s.vendor, sellContractId: s.line, number: 'LEDGER-TYPED-OVER', currency: 'USD', total: over / 100,
      dueAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      lines: [{ timesheetId: l.timesheetId, hours: l.hours, rateCents: l.rateCents, amountCents: over }],
    })))
    if (r.status !== 200) { expect(r.status).toBeGreaterThanOrEqual(400); return } // refused outright: nothing written, nothing booked
    expect(r.body.data.bill.status).toBe('DISPUTED')
    expect(await entryFor('VENDOR_BILL', r.body.data.bill.id)).toBeNull()
  })

  it('an invoice receipt paid from its own page books one PAYMENT entry, and a second press books nothing', async () => {
    as(PAYROLL)
    const bill = await prisma.vendorBill.findUniqueOrThrow({ where: { id: s.ownPay }, select: { totalCents: true } })
    const r = await json(await payBill(req('PATCH', '/api/ap/bills', { id: s.ownPay, method: 'ACH', reference: 'LEDGER-ACH-1' })))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const e = await entryFor('PAYMENT', r.body.data.payment.id)
    expect(e!.companyId).toBe(s.brightmoor)
    expectBooked(e, '2100', '1200', bill.totalCents)
    const before = await prisma.journalEntry.count({ where: { companyId: s.brightmoor } })
    await payBill(req('PATCH', '/api/ap/bills', { id: s.ownPay, method: 'ACH', reference: 'LEDGER-ACH-1' }))
    expect(await prisma.journalEntry.count({ where: { companyId: s.brightmoor } })).toBe(before)
  })

  it('a payment run line marked paid books one PAYMENT_RUN entry keyed on the line, and no PAYMENT entry for its payment', async () => {
    await prisma.payment.deleteMany({ where: { vendorBillId: s.runPay } })
    await prisma.vendorBill.update({ where: { id: s.runPay }, data: s.found })
    const b = await prisma.vendorBill.findUniqueOrThrow({ where: { id: s.runPay }, select: { companyId: true, currency: true, totalCents: true, paidCents: true } })
    const [creator, approver] = await Promise.all([
      prisma.person.findFirstOrThrow({ where: { primaryEmail: FINANCE }, select: { id: true } }),
      prisma.person.findFirstOrThrow({ where: { primaryEmail: PAYROLL }, select: { id: true } }),
    ])
    const owed = b.totalCents - b.paidCents
    const run = await prisma.paymentRun.create({
      data: {
        companyId: b.companyId, currency: b.currency, status: 'APPROVED', scheduledFor: new Date(), totalCents: owed,
        createdById: creator.id, approvedById: approver.id, approvedAt: new Date(), secondCheckEventId: 'fixture-second-check', items: { create: [{ vendorBillId: s.runPay, amountCents: owed }] },
      },
      select: { id: true, items: { select: { id: true } } },
    })
    as(PAYROLL)
    const r = await json(await runs(req('PATCH', '/api/ap/payment-runs', { action: 'pay', id: run.id, reference: 'LEDGER-RUN-1', paidOn: today() })))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const e = await entryFor('PAYMENT_RUN', run.items[0].id)
    expect(e!.companyId).toBe(s.brightmoor)
    // Decision 205 item 2: the run credits bank clearing (1210); the bank statement clears it into 1200.
    expectBooked(e, '2100', '1210', owed)
    expect(await entryFor('PAYMENT', r.body.data.paid[0].paymentId)).toBeNull()
  })

  it('a supplier’s bill paid on Etyme books one PAYMENT entry on the books of the firm that raised it: cash in, receivable cleared', async () => {
    const candidates = await prisma.invoice.findMany({
      where: { status: { in: ['SUBMITTED', 'ISSUED'] }, OR: [{ engagement: { msa: { clientId: s.northbend } } }, { workOrder: { issuedById: s.northbend } }] },
      select: { id: true, total: true, paid: true }, orderBy: { number: 'asc' },
    })
    const inv = await (async () => { for (const c of candidates) if ((await mayPayInvoiceReceipt(c.id))?.ok) return c; return null })()
    expect(inv, 'a supplier’s bill Northbend may pay now').toBeTruthy()
    const owedCents = Math.round((Number(inv!.total) - Number(inv!.paid)) * 100)
    as(NORTHBEND_AP)
    const r = await json(await payInvoice(
      req('POST', `/api/invoices/${inv!.id}/payments`, { amount: owedCents / 100, method: 'ACH', reference: 'LEDGER-INV-1' }),
      { params: Promise.resolve({ id: inv!.id }) },
    ))
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    const pay = await prisma.payment.findUniqueOrThrow({ where: { id: r.body.data.payment.id }, select: { receivedByCompanyId: true } })
    const e = await entryFor('PAYMENT', r.body.data.payment.id)
    expect(e!.companyId).toBe(pay.receivedByCompanyId)
    expectBooked(e, '1200', '1100', owedCents)
  })

  it('cash received on account, placed against no bill, books one PAYMENT entry on the books of the firm it landed with', async () => {
    as(CS)
    const r = await json(await receiveCash(req('POST', '/api/ar/payments', { amount: 1234.56, currency: 'USD', payerCompanyId: s.northbend, reference: 'LEDGER-WIRE-1' })))
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    const e = await entryFor('PAYMENT', r.body.data.payment.id)
    expect(e!.companyId).toBe(s.cs)
    expectBooked(e, '1200', '1100', 123456)
  })

  it('a sent bill voided books no credit note entry and reverses the bill’s revenue entry, because the week is billed again', async () => {
    const candidates = await prisma.invoice.findMany({
      where: { ...invoicesRaisedBy(s.cs), status: { in: ['SUBMITTED', 'ISSUED', 'SENT'] }, payments: { none: {} }, creditNotes: { none: {} } },
      select: { id: true }, orderBy: { number: 'asc' },
    })
    let done: any = null
    for (const c of candidates) {
      const v = await voidBill({ invoiceId: c.id, companyId: s.cs, by: { personId: null, name: 'Ledger test' }, reasonCode: 'DUPLICATE_BILLING', note: null })
      if (v.ok) { done = v; break }
      if (v.code === 'NO_PARTIES') s.linesOnly = v
    }
    expect(done, 'a sent bill of Computer Systems that may be voided').toBeTruthy()
    expect(await entryFor('CREDIT_NOTE', done.creditNoteId)).toBeNull()
    const voided = await prisma.invoice.findFirstOrThrow({ where: { number: done.number }, select: { id: true } })
    if (await entryFor('INVOICE', voided.id)) {
      const back = await entryFor('INVOICE', `${voided.id}:reversal`)
      expect(back, 'the revenue entry reversed').toBeTruthy()
      expect(back!.lines.find((l) => l.account.code === '1100')!.creditCents).toBeGreaterThan(0)
    }
  })

  it('a credit note applied books one CREDIT_NOTE entry in the bill’s own period: sales deductions, receivable reduced', async () => {
    const inv = await prisma.invoice.findFirstOrThrow({
      where: { ...invoicesRaisedBy(s.cs), status: { notIn: ['DRAFT', 'CANCELLED', 'VOID'] }, creditNotes: { none: {} } },
      select: { id: true, issuedAt: true, periodEnd: true }, orderBy: { number: 'asc' },
    })
    as(CS)
    const r = await json(await creditNote(req('POST', '/api/ar/credit-notes', { invoiceId: inv.id, amount: 10, reasonCode: 'HOURS_DISPUTED', note: 'One hour off.' })))
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    const e = await entryFor('CREDIT_NOTE', r.body.data.creditNote.id)
    expect(e!.companyId).toBe(s.cs)
    expect(e!.postedAt).toEqual(inv.issuedAt ?? inv.periodEnd)
    expectBooked(e, '4900', '1100', 1000)
  })

  it('a credit note held, not applied, books nothing until it is applied', async () => {
    const inv = await prisma.invoice.findFirstOrThrow({
      where: { ...invoicesRaisedBy(s.cs), status: { notIn: ['DRAFT', 'CANCELLED', 'VOID'] }, creditNotes: { none: {} } },
      select: { id: true }, orderBy: { number: 'desc' },
    })
    as(CS)
    const r = await json(await creditNote(req('POST', '/api/ar/credit-notes', { invoiceId: inv.id, amount: 5, reasonCode: 'HOURS_DISPUTED', note: 'Held.', hold: true })))
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    expect(await entryFor('CREDIT_NOTE', r.body.data.creditNote.id)).toBeNull()
  })

  it('a bill tied to its two firms only by its lines is refused a void in a sentence, so the void never vanishes from both firms', async () => {
    const inv = await prisma.invoice.findFirst({
      where: { ...invoicesRaisedBy(s.cs), workOrderId: null, engagement: { msaId: null }, status: { in: ['SUBMITTED', 'ISSUED', 'SENT'] }, payments: { none: {} }, creditNotes: { none: {} } },
      select: { id: true },
    })
    if (!inv) return expect(s.linesOnly ?? null).toBeNull()
    const v = await voidBill({ invoiceId: inv.id, companyId: s.cs, by: { personId: null, name: 'Ledger test' }, reasonCode: 'DUPLICATE_BILLING', note: null })
    expect(v.ok).toBe(false)
    expect(!v.ok && v.says).toMatch(/names no agreement and no order/)
    expect(await prisma.invoice.findUniqueOrThrow({ where: { id: inv.id }, select: { status: true } })).not.toEqual({ status: 'VOID' })
  })
})
