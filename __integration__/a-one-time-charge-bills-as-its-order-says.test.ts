import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { POST as generateInvoice } from '@/app/api/invoices/generate/route'
import { POST as orderWrite } from '@/app/api/contracts/[id]/order/route'
import { POST as sendBill } from '@/app/api/invoices/[id]/submit/route'
import { POST as voidRoute } from '@/app/api/invoices/[id]/void/route'
import { matchInvoice } from '@/lib/invoice-match'

/**
 * Money review, 2026-12-09, of the one-time charge (T6 part 1). A charge
 * is a line of its sales order: its bill is drawn on that order, bills
 * exactly the order's amount, passes the firm's own check so it can be
 * sent, and is billed once even after a void. The paying firm's own check
 * holds a charge its supplier added until that firm agrees it.
 *
 * SETUP writes, by hand, only what no screen writes yet: a second sales
 * order on the engagement, an order's cancelled state, and a bill line
 * tampered with to prove the check.
 */

const D = '@demo.etyme.local'
const BRIGHTMOOR_OWNER = `world-brightmoor${D}`
const BRIGHTMOOR_AR = `world-brightmoor-ar${D}`
const s = {} as { line: string; engagementId: string; orderId: string; chargeId: string; bill: string; day: string; sellerId: string; buyerId: string }
const params = (id: string) => ({ params: Promise.resolve({ id }) })

const addCharge = async (amount: string, description: string) => {
  as(BRIGHTMOOR_OWNER)
  const r = await json(await orderWrite(req('POST', `/api/contracts/${s.line}/order?side=sell`, { addCharge: true, chargeAmount: amount, chargeOn: s.day, chargeDescription: description }), params(s.line)))
  expect(r.status, JSON.stringify(r.body)).toBe(201)
  return (await prisma.orderCharge.findFirstOrThrow({ where: { orderId: s.orderId, description } })).id
}
const billTheDay = async () => {
  as(BRIGHTMOOR_AR)
  return json(await generateInvoice(req('POST', '/api/invoices/generate', { engagementId: s.engagementId, periodStart: s.day, periodEnd: s.day })))
}
const failing = (m: Awaited<ReturnType<typeof matchInvoice>>) => (m?.checks ?? []).filter((c) => c.outcome === 'FAIL').map((c) => `${c.code}: ${c.reason}`)

beforeAll(async () => {
  await freshWorld()
  const [nb, bm] = await Promise.all([
    prisma.company.findUniqueOrThrow({ where: { slug: 'world-northbend' }, select: { id: true } }),
    prisma.company.findUniqueOrThrow({ where: { slug: 'world-brightmoor' }, select: { id: true } }),
  ])
  const line = await prisma.sellContract.findFirstOrThrow({
    where: { companyId: bm.id, clientCompanyId: nb.id, workOrderId: { not: null }, engagementId: { not: null } },
    orderBy: { startDate: 'asc' },
    select: { id: true, engagementId: true, workOrderId: true, startDate: true },
  })
  // A day the line runs on, a Sunday, with no week of hours inside a one-day window.
  const d = new Date(line.startDate.getTime() + 7 * 86_400_000)
  d.setUTCDate(d.getUTCDate() - d.getUTCDay())
  Object.assign(s, { line: line.id, engagementId: line.engagementId!, orderId: line.workOrderId!, day: d.toISOString().slice(0, 10), sellerId: bm.id, buyerId: nb.id })
}, 600_000)

describe('a one-time charge is billed as its sales order says', () => {
  it('a bill of a one-time charge passes the firm’s own check against its sales order', async () => {
    s.chargeId = await addCharge('1250.50', 'Site setup fee')
    const r = await billTheDay()
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    s.bill = r.body.data.invoice.id
    expect((await prisma.invoice.findUniqueOrThrow({ where: { id: s.bill } })).workOrderId).toBe(s.orderId)
    const m = await matchInvoice(s.bill, { orderWindow: 'SAY' })
    expect(failing(m)).toEqual([])
    expect(m?.matched).toBe(true)
    expect(m?.lines[0]).toMatchObject({ kind: 'CHARGE', personName: 'One-time charge', amountCents: 125_050 })
  })

  it('a bill line at any amount but the one on the sales order fails the check, and nobody may waive it', async () => {
    // SETUP: the line and the total moved by hand, as no screen can.
    await prisma.invoiceLine.updateMany({ where: { invoiceId: s.bill, orderChargeId: s.chargeId }, data: { amountCents: 130_000 } })
    await prisma.invoice.update({ where: { id: s.bill }, data: { total: 1300 } })
    const m = await matchInvoice(s.bill, { orderWindow: 'SAY' })
    expect(m?.matched).toBe(false)
    const receipt = m?.checks.find((c) => c.code === 'RECEIPT')
    expect(receipt).toMatchObject({ outcome: 'FAIL', overridable: false })
    expect(receipt?.reason).toBe('One-time charge “Site setup fee” is $1,250.50 on its sales order and $1,300.00 on this bill.')
    await prisma.invoiceLine.updateMany({ where: { invoiceId: s.bill, orderChargeId: s.chargeId }, data: { amountCents: 125_050 } })
    await prisma.invoice.update({ where: { id: s.bill }, data: { total: 1250.5 } })
  })

  it('the seat that sends bills sends the bill of a one-time charge', async () => {
    as(BRIGHTMOOR_OWNER)
    const sent = await json(await sendBill(req('POST', `/api/invoices/${s.bill}/submit`, {}), params(s.bill)))
    expect(sent.status, JSON.stringify(sent.body)).toBe(200)
    expect((await prisma.invoice.findUniqueOrThrow({ where: { id: s.bill } })).status).toBe('SUBMITTED')
  })

  it('the paying firm’s own check holds a charge its supplier added and it has not agreed, in a sentence', async () => {
    const m = await matchInvoice(s.bill)
    expect(m?.matched).toBe(false)
    const receipt = m?.checks.find((c) => c.code === 'RECEIPT')
    expect(receipt?.outcome).toBe('FAIL')
    expect(receipt?.reason).toMatch(/^One-time charge “Site setup fee”: .+ added it to this order and .+ has not agreed it, so there is nothing to pay it against\.$/)
  })

  it('a voided bill releases its charge, and the next bill carries it once at the same amount', async () => {
    as(BRIGHTMOOR_OWNER)
    const out = await json(await voidRoute(req('POST', `/api/invoices/${s.bill}/void`, { reasonCode: 'RATE_WRONG' }), params(s.bill)))
    expect(out.status, JSON.stringify(out.body)).toBe(200)
    expect((await prisma.orderCharge.findUniqueOrThrow({ where: { id: s.chargeId } })).billedAt).toBeNull()
    expect(await prisma.invoiceLine.count({ where: { orderChargeId: s.chargeId } })).toBe(0)
    const again = await billTheDay()
    expect(again.body?.error, JSON.stringify(again.body)).toBeUndefined()
    const lines = await prisma.invoiceLine.findMany({ where: { orderChargeId: s.chargeId } })
    expect(lines.map((l) => [l.invoiceId, l.amountCents])).toEqual([[again.body.data.invoice.id, 125_050]])
    const third = await billTheDay()
    expect(third.status).toBeGreaterThanOrEqual(400)
    expect(await prisma.invoiceLine.count({ where: { orderChargeId: s.chargeId } })).toBe(1)
  })

  it('a charge larger than what its order has left is refused before anything is drafted, and stays unbilled', async () => {
    const order = await prisma.workOrder.findUniqueOrThrow({ where: { id: s.orderId }, select: { amount: true, number: true } })
    const tooMuch = await addCharge(String(Number(order.amount)), 'More than the order holds')
    const r = await billTheDay()
    expect(r.status).toBe(422)
    expect(r.body.error.code).toBe('PO_CEILING')
    expect((await prisma.orderCharge.findUniqueOrThrow({ where: { id: tooMuch } })).billedAt).toBeNull()
    expect(await prisma.invoiceLine.count({ where: { orderChargeId: tooMuch } })).toBe(0)
    await prisma.orderCharge.delete({ where: { id: tooMuch } })
  })

  it('a charge on a sales order cancelled since is never billed', async () => {
    const late = await addCharge('75', 'Badge fee')
    // SETUP: the order cancelled by hand; the test restores it.
    await prisma.workOrder.update({ where: { id: s.orderId }, data: { status: 'CANCELLED' } })
    const r = await billTheDay()
    expect(r.status).toBeGreaterThanOrEqual(400)
    expect((await prisma.orderCharge.findUniqueOrThrow({ where: { id: late } })).billedAt).toBeNull()
    expect(await prisma.invoiceLine.count({ where: { orderChargeId: late } })).toBe(0)
    await prisma.workOrder.update({ where: { id: s.orderId }, data: { status: 'OPEN' } })
    await prisma.orderCharge.delete({ where: { id: late } })
  })

  it('a bill of a charge alone is drawn on the charge’s own sales order, never on another order of the engagement', async () => {
    // SETUP: a second sales order on the same engagement, with a line and no hours.
    const first = await prisma.workOrder.findUniqueOrThrow({ where: { id: s.orderId } })
    const second = await prisma.workOrder.create({
      data: {
        number: `${first.number}-B`, amount: 5000, currency: first.currency, status: 'OPEN', startDate: first.startDate, endDate: first.endDate,
        issuedById: first.issuedById, issuedToId: first.issuedToId, recordedById: first.recordedById, engagementId: first.engagementId, msaId: first.msaId,
      },
    })
    const person = await prisma.person.create({ data: { name: 'Ilse Varga', primaryEmail: 'ilse@one-time-charge.etyme.invalid' } })
    await prisma.sellContract.create({
      data: { companyId: s.sellerId, clientCompanyId: s.buyerId, personId: person.id, billRate: 10_000, startDate: new Date(`${s.day}T00:00:00Z`), state: 'IN_PROGRESS', engagementId: s.engagementId, workOrderId: second.id },
    })
    const onSecond = await prisma.orderCharge.create({ data: { orderId: second.id, description: 'Laptop', amountCents: 90_000, currency: second.currency, chargeOn: new Date(`${s.day}T00:00:00Z`) } })
    const r = await billTheDay()
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    const bill = await prisma.invoice.findUniqueOrThrow({ where: { id: r.body.data.invoice.id }, include: { invoiceLines: true } })
    expect(bill.workOrderId).toBe(second.id)
    expect(bill.invoiceLines.map((l) => l.orderChargeId)).toEqual([onSecond.id])
    expect(failing(await matchInvoice(bill.id, { orderWindow: 'SAY' }))).toEqual([])
  })
})
