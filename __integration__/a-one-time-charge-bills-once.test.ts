import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { POST as generateInvoice } from '@/app/api/invoices/generate/route'
import { GET as orderRead, POST as orderWrite } from '@/app/api/contracts/[id]/order/route'

/**
 * T6 part 1: a one-time charge on a sales order is drafted into the next
 * bill through the one bill path and is never billed twice. The database
 * key (InvoiceLine.orderChargeId is unique) holds even where the code
 * above it is bypassed.
 */

const D = '@demo.etyme.local'
const BRIGHTMOOR_OWNER = `world-brightmoor${D}`
const BRIGHTMOOR_AR = `world-brightmoor-ar${D}`
const s = {} as { line: string; engagementId: string; orderId: string; chargeId: string; bill: string; day: string }
const params = (id: string) => ({ params: Promise.resolve({ id }) })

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
  Object.assign(s, { line: line.id, engagementId: line.engagementId!, orderId: line.workOrderId!, day: d.toISOString().slice(0, 10) })
}, 600_000)

describe('a one-time charge on a sales order is billed once and never twice', () => {
  it('the contract screen adds a one-time charge to the sales order the sell line is on, and reads it back as not billed yet', async () => {
    as(BRIGHTMOOR_OWNER)
    const r = await json(await orderWrite(req('POST', `/api/contracts/${s.line}/order?side=sell`, { addCharge: true, chargeAmount: '1250.50', chargeOn: s.day, chargeDescription: 'Site setup fee' }), params(s.line)))
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    expect(r.body.data.message).toContain('It bills once')
    const charge = await prisma.orderCharge.findFirstOrThrow({ where: { orderId: s.orderId, description: 'Site setup fee' } })
    expect(charge).toMatchObject({ amountCents: 125_050, billedAt: null })
    s.chargeId = charge.id
    const read = await json(await orderRead(req('GET', `/api/contracts/${s.line}/order?side=sell`), params(s.line)))
    expect(read.body.data.charges.find((c: any) => c.id === s.chargeId)).toMatchObject({ amountMinor: 125_050, state: `Bills from ${s.day}` })
  })

  it('a charge with no reason for it is refused under its field, and nothing is written', async () => {
    as(BRIGHTMOOR_OWNER)
    const before = await prisma.orderCharge.count({ where: { orderId: s.orderId } })
    const r = await json(await orderWrite(req('POST', `/api/contracts/${s.line}/order?side=sell`, { addCharge: true, chargeAmount: '10', chargeOn: s.day, chargeDescription: '' }), params(s.line)))
    expect(r.status).toBe(422)
    expect(r.body.error.field).toBe('chargeDescription')
    expect(await prisma.orderCharge.count({ where: { orderId: s.orderId } })).toBe(before)
  })

  it('a purchase order is refused one time as its plan', async () => {
    as(BRIGHTMOOR_OWNER)
    const buy = await prisma.buyContract.findFirst({ where: { company: { slug: 'world-brightmoor' }, workOrderId: null, vendorCompanyId: { not: null } }, select: { id: true } })
    if (!buy) return
    const r = await json(await orderWrite(req('POST', `/api/contracts/${buy.id}/order?side=buy`, { number: 'PO-ONE-TIME', amount: 100, billFrequency: 'ONE_TIME' }), params(buy.id)))
    expect(r.status).toBe(422)
    expect(JSON.stringify(r.body.error)).toMatch(/One time is a plan for a sales order|sales order/)
  })

  it('the next bill carries the charge as its own line under the charge’s key, and stamps it billed', async () => {
    as(BRIGHTMOOR_AR)
    const r = await json(await generateInvoice(req('POST', '/api/invoices/generate', { engagementId: s.engagementId, periodStart: s.day, periodEnd: s.day })))
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    s.bill = r.body.data.invoice.id
    const lines = await prisma.invoiceLine.findMany({ where: { invoiceId: s.bill, orderChargeId: s.chargeId } })
    expect(lines).toHaveLength(1)
    expect(lines[0].amountCents).toBe(125_050)
    expect(lines[0].description).toContain('one-time charge: Site setup fee')
    expect((await prisma.orderCharge.findUniqueOrThrow({ where: { id: s.chargeId } })).billedAt).not.toBeNull()
  })

  it('a second bill for the same dates refuses, and the charge is on one line only', async () => {
    as(BRIGHTMOOR_AR)
    const r = await json(await generateInvoice(req('POST', '/api/invoices/generate', { engagementId: s.engagementId, periodStart: s.day, periodEnd: s.day })))
    expect(r.status).toBeGreaterThanOrEqual(400)
    expect(await prisma.invoiceLine.count({ where: { orderChargeId: s.chargeId } })).toBe(1)
  })

  it('the database refuses a second bill line for the same charge, whatever writes it', async () => {
    await expect(prisma.invoiceLine.create({
      data: { invoiceId: s.bill, orderChargeId: s.chargeId, hours: 0, rateCents: 0, amountCents: 125_050, description: 'again' },
    })).rejects.toMatchObject({ code: 'P2002' })
  })
})
