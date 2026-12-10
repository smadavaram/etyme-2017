import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'

import { GET as apRoute } from '@/app/api/ap/route'

/**
 * Hire-to-pay walk, 2026-12-10, step 11: the supplier sent its bill through
 * Etyme and the client's AP clerk opened Payables to an empty list. The
 * client had one invoice receipt typed in by hand, and Payables listed the
 * bills sent through Etyme only while there were none typed in. A sent bill
 * is owed whatever else is on the page.
 */

const D = '@demo.etyme.local'
const NORTHBEND_AP = `world-northbend-ap${D}`
const SENT = 'IN-SENT-BESIDE-TYPED'
const TYPED = 'TYPED-BESIDE-SENT'
const CREDITED = 'IN-SENT-CREDITED'

describe('a bill a supplier sent through Etyme is on the client’s Payables even when an invoice receipt is typed in', () => {
  beforeAll(async () => {
    await freshWorld()
    const [nb, bm] = await Promise.all([
      prisma.company.findUniqueOrThrow({ where: { slug: 'world-northbend' }, select: { id: true } }),
      prisma.company.findUniqueOrThrow({ where: { slug: 'world-brightmoor' }, select: { id: true } }),
    ])
    const order = await prisma.workOrder.findFirstOrThrow({
      where: { issuedById: nb.id, issuedToId: bm.id }, orderBy: { startDate: 'asc' }, select: { id: true, currency: true },
    })
    const line = await prisma.sellContract.findFirstOrThrow({
      where: { workOrderId: order.id, engagementId: { not: null } }, orderBy: { startDate: 'asc' },
      select: { id: true, personId: true, engagementId: true },
    })
    const now = Date.now()
    await prisma.vendorBill.create({
      data: {
        companyId: nb.id, vendorCompanyId: bm.id, number: TYPED, currency: order.currency, totalCents: 100_000,
        receivedAt: new Date(now - 5 * 86_400_000), dueAt: new Date(now + 25 * 86_400_000),
      },
    })
    await prisma.invoice.create({
      data: {
        engagementId: line.engagementId!, workOrderId: order.id, number: SENT, currency: order.currency,
        total: '4400.00', periodStart: new Date(now - 10 * 86_400_000), periodEnd: new Date(now - 4 * 86_400_000),
        dueAt: new Date(now + 26 * 86_400_000), status: 'SUBMITTED', issuedAt: new Date(now - 3 * 86_400_000), submittedAt: new Date(now - 3 * 86_400_000),
        invoiceLines: { create: [{ sellContractId: line.id, personId: line.personId, hours: '40.00', rateCents: 11_000, amountCents: 440_000 }] },
      },
    })
    // A second sent bill, with a credit note of 400.00 applied to it.
    await prisma.invoice.create({
      data: {
        engagementId: line.engagementId!, workOrderId: order.id, number: CREDITED, currency: order.currency,
        total: '1100.00', periodStart: new Date(now - 17 * 86_400_000), periodEnd: new Date(now - 11 * 86_400_000),
        dueAt: new Date(now + 20 * 86_400_000), status: 'SUBMITTED', issuedAt: new Date(now - 9 * 86_400_000), submittedAt: new Date(now - 9 * 86_400_000),
        invoiceLines: { create: [{ sellContractId: line.id, personId: line.personId, hours: '10.00', rateCents: 11_000, amountCents: 110_000 }] },
        creditNotes: { create: [{ amount: '400.00', reasonCode: 'HOURS_DISPUTED', appliedAt: new Date(now - 2 * 86_400_000) }] },
      },
    })
  }, 600_000)

  it('the AP clerk’s Payables lists the sent bill by its number, with what is still to pay', async () => {
    as(NORTHBEND_AP)
    const ap = await json(await apRoute(req('GET', '/api/ap')))
    expect(ap.status, JSON.stringify(ap.body)).toBe(200)
    expect(ap.body.data.source).toBe('BILLS_AND_INVOICES')
    const row = (ap.body.data.supplierInvoices?.rows ?? []).find((r: { number: string }) => r.number === SENT)
    expect(row, 'the sent bill is a row on Payables').toBeTruthy()
    expect(row.outstandingMinor).toBe(440_000)
  })

  it('the typed-in receipt is not listed again among the bills sent through Etyme', async () => {
    as(NORTHBEND_AP)
    const ap = await json(await apRoute(req('GET', '/api/ap')))
    const numbers = (ap.body.data.supplierInvoices?.rows ?? []).map((r: { number: string }) => r.number)
    expect(numbers).not.toContain(TYPED)
  })

  it('a sent bill with a credit note applied shows only what is still to pay after the credit', async () => {
    as(NORTHBEND_AP)
    const ap = await json(await apRoute(req('GET', '/api/ap')))
    const row = (ap.body.data.supplierInvoices?.rows ?? []).find((r: { number: string }) => r.number === CREDITED)
    expect(row, 'the credited bill is a row on Payables').toBeTruthy()
    expect(row.outstandingMinor).toBe(70_000)
  })
})
