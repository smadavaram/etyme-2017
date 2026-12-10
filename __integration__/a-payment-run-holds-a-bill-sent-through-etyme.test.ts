import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'

import { GET as runsGet, POST as assemble, PATCH as runs } from '@/app/api/ap/payment-runs/route'
import { mayPayInvoiceReceipt } from '@/lib/invoice-match'
import { bookEvent } from '@/lib/money/ledger-events'
import { receiptParties } from '@/lib/money/payee-bank'
import { fromPrismaDecimal } from '@/lib/money'

/**
 * Decision 205 item 2: a payment run holds a bill a supplier sent through
 * Etyme beside the receipts typed in. Seeded world, real routes: the draft
 * names the Invoice, the database refuses a line naming two things or none,
 * the file carries it, Mark it paid pays it once and tells the supplier,
 * and the payer's books read Dr 2100 / Cr 1210, then Dr 1210 / Cr 1200.
 */

const D = '@demo.etyme.local'
const AP = `world-northbend-ap${D}`
const today = () => new Date().toISOString().slice(0, 10)
const s: Record<string, any> = {}

describe('a payment run holds a bill the supplier sent through Etyme', () => {
  beforeAll(async () => {
    await freshWorld()
    const northbend = await prisma.company.findUniqueOrThrow({ where: { slug: 'world-northbend' }, select: { id: true } })
    s.northbend = northbend.id
    const candidates = await prisma.invoice.findMany({
      where: { status: { in: ['SUBMITTED', 'ISSUED'] }, OR: [{ engagement: { msa: { clientId: northbend.id } } }, { workOrder: { issuedById: northbend.id } }] },
      select: { id: true, currency: true },
      orderBy: { number: 'asc' },
    })
    for (const c of candidates) {
      if ((await mayPayInvoiceReceipt(c.id))?.ok) { s.invoice = c.id; s.currency = c.currency; break }
    }
    if (!s.invoice) return
    // SETUP: the seed writes its bills without the payer's receipt entry
    // (decision 205 item 1 books it when a bill is sent). Book it as the
    // send would, so the run line has a payable to clear.
    const inv = await prisma.invoice.findUniqueOrThrow({ where: { id: s.invoice }, select: { number: true, total: true, currency: true, issuedAt: true, periodEnd: true } })
    const parties = (await receiptParties(s.invoice))!
    await prisma.$transaction((tx) => bookEvent(tx, {
      kind: 'BILL_RECEIVED_ON_ETYME', invoiceId: s.invoice, payerCompanyId: parties.client.id, issuerCompanyId: parties.vendor.id,
      amountCents: fromPrismaDecimal(inv.total, inv.currency).minor, currency: inv.currency,
      receivedAt: inv.issuedAt ?? inv.periodEnd, billNumber: inv.number,
    }))
  }, 600_000)

  it('the draft run names the sent bill as its line, never a typed-in receipt', async () => {
    expect(s.invoice, 'the seeded world holds a sent bill Northbend may pay now').toBeTruthy()
    as(AP)
    const r = await json(await assemble(req('POST', '/api/ap/payment-runs', {
      currency: s.currency, billIds: [s.invoice], nextRunDate: '2099-01-01',
    })))
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    expect(r.body.data.run.items).toHaveLength(1)
    expect(r.body.data.run.items[0]).toMatchObject({ invoiceId: s.invoice, vendorBillId: null })
    s.run = r.body.data.run.id
    s.amount = r.body.data.run.items[0].amountCents
  })

  it('the person who assembled the run cannot approve it', async () => {
    as(AP)
    const r = await json(await runs(req('PATCH', '/api/ap/payment-runs', { action: 'approve', id: s.run })))
    expect(r.status).toBeGreaterThanOrEqual(400)
    expect((await prisma.paymentRun.findUniqueOrThrow({ where: { id: s.run } })).status).toBe('DRAFT')
  })

  it('a run line naming both a typed-in receipt and a sent bill, or neither, is refused by the database', async () => {
    const bill = await prisma.vendorBill.findFirst({ select: { id: true } })
    await expect(prisma.paymentRunItem.create({ data: { runId: s.run, amountCents: 1 } })).rejects.toThrow()
    if (bill) {
      await expect(prisma.paymentRunItem.create({ data: { runId: s.run, amountCents: 1, invoiceId: s.invoice, vendorBillId: bill.id } })).rejects.toThrow()
    }
    expect(await prisma.paymentRunItem.count({ where: { runId: s.run } })).toBe(1)
  })

  it('the run’s file carries the sent bill as a line to pay', async () => {
    // SETUP: approval by a second person after a fresh second check is
    // proven in its own file; here the run is put in that state directly.
    const other = await prisma.person.findFirstOrThrow({ where: { primaryEmail: `world-northbend-programme${D}` }, select: { id: true } })
    await prisma.paymentRun.update({
      where: { id: s.run },
      data: { status: 'APPROVED', approvedById: other.id, approvedAt: new Date(), secondCheckEventId: 'fixture-second-check' },
    })
    as(AP)
    const r = await json(await runsGet(req('GET', `/api/ap/payment-runs?export=${s.run}`)))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data.held).toHaveLength(0)
    expect(r.body.data.rows).toBe(1)
    const inv = await prisma.invoice.findUniqueOrThrow({ where: { id: s.invoice }, select: { number: true } })
    expect(r.body.data.csv).toContain(inv.number)
  })

  it('Mark it paid pays the sent bill once, tells the supplier, and marks the run paid', async () => {
    const before = await prisma.payment.count({ where: { invoiceId: s.invoice } })
    as(AP)
    const r = await json(await runs(req('PATCH', '/api/ap/payment-runs', { action: 'pay', id: s.run, reference: 'ACH-RUN-INV', paidOn: today() })))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data.paid).toHaveLength(1)
    expect(r.body.data.paid[0].suppliersTold).toBeGreaterThan(0)
    expect(await prisma.payment.count({ where: { invoiceId: s.invoice } })).toBe(before + 1)
    expect((await prisma.invoice.findUniqueOrThrow({ where: { id: s.invoice } })).status).toBe('PAID')
    expect((await prisma.paymentRun.findUniqueOrThrow({ where: { id: s.run } })).status).toBe('PAID')

    as(AP)
    const again = await json(await runs(req('PATCH', '/api/ap/payment-runs', { action: 'pay', id: s.run, reference: 'ACH-RUN-INV', paidOn: today() })))
    expect(again.status).toBe(422)
    expect(await prisma.payment.count({ where: { invoiceId: s.invoice } })).toBe(before + 1)
  })

  it('the payer’s books read Dr 2100 / Cr 1210 for the line, then Dr 1210 / Cr 1200 for the bank’s confirmation', async () => {
    const lines = await prisma.journalLine.findMany({
      where: { entry: { companyId: s.northbend, createdAt: { gte: new Date(Date.now() - 10 * 60_000) } } },
      select: { debitCents: true, creditCents: true, account: { select: { code: true } } },
    })
    const sum = (code: string, side: 'debitCents' | 'creditCents') =>
      lines.filter((l) => l.account.code === code).reduce((n, l) => n + l[side], 0)
    expect(sum('2100', 'debitCents')).toBeGreaterThan(0)
    expect(sum('1210', 'creditCents')).toBe(sum('2100', 'debitCents'))
    expect(sum('1210', 'debitCents')).toBe(sum('1210', 'creditCents'))
    expect(sum('1200', 'creditCents')).toBeGreaterThan(0)
    expect(sum('1200', 'creditCents')).toBe(sum('1210', 'debitCents'))
  })
})
