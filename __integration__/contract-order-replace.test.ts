import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { GET as readOrder, POST as orderPost } from '@/app/api/contracts/[id]/order/route'
import { GET as listOrders } from '@/app/api/purchase-orders/route'

/**
 * A rate or terms change puts the contract on a new order under the same
 * contract; the old one reads Closed on it, and closes only when no other
 * contract is still on it (decision 213, item 3; decision 47; Pax
 * 2026-12-13).
 *
 * SETUP: rows written directly are tagged. The seeded world puts every
 * running line on an order, so the buy line used here is one with none.
 */

const D = '@demo.etyme.local'
const call = async (fn: typeof readOrder | typeof orderPost, method: string, id: string, side: string, body?: unknown) =>
  json(await fn(req(method, `/api/contracts/${id}/order?side=${side}`, body), { params: Promise.resolve({ id }) }))

const id = { pinnacle: '', bluecrest: '', buy: '', buy2: '', poA: '', tecwyn: '', sell: '', sellOld: '', sellNew: '' }

describe('a rate or terms change nests the new order under the same contract', () => {
  beforeAll(async () => {
    await freshWorld()
    id.pinnacle = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-pinnacle' } })).id
    id.bluecrest = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-bluecrest' } })).id
    id.buy = (await prisma.buyContract.findFirstOrThrow({
      where: { companyId: id.pinnacle, vendorCompanyId: id.bluecrest, workOrderId: null }, orderBy: { id: 'asc' },
    })).id
    // Any other Pinnacle buy line, put on the shared order in its own test.
    id.buy2 = (await prisma.buyContract.findFirstOrThrow({ where: { companyId: id.pinnacle, id: { not: id.buy } }, orderBy: { id: 'asc' } })).id

    as(`world-pinnacle${D}`)
    // A line on no order has no order to replace.
    const none = await call(orderPost, 'POST', id.buy, 'buy', { replace: true, change: 'TERMS', startDate: '2026-07-01', reason: 'Net 45 from July' })
    expect(none.status).toBe(422)
    expect(none.body.error.code).toBe('NO_ORDER_YET')

    const first = await call(orderPost, 'POST', id.buy, 'buy', {
      number: 'PO-RPL-A', amount: 40_000, startDate: '2026-01-01', billFrequency: 'WEEKLY',
      termsDifferReason: 'Weekly pay agreed with the supplier for this project.',
    })
    expect(first.status, JSON.stringify(first.body)).toBe(201)
    id.poA = first.body.data.on.id

    id.tecwyn = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-tecwyn' } })).id
    const sell = await prisma.sellContract.findFirstOrThrow({
      where: { companyId: id.tecwyn, state: 'IN_PROGRESS', workOrderId: { not: null } }, orderBy: { id: 'asc' },
      include: { workOrder: true },
    })
    id.sell = sell.id
    id.sellOld = sell.workOrderId!
    // SETUP: the customer has raised a second order to Tecwyn, as it would
    // on Etyme after agreeing new terms. Written directly: only the
    // customer may raise it, and this test is about the supplier's move.
    const old = sell.workOrder!
    const raised = await prisma.workOrder.create({
      data: {
        number: 'CUST-PO-RPL-2', issuedById: old.issuedById, issuedToId: old.issuedToId, currency: old.currency,
        amount: old.amount, startDate: new Date('2027-01-01T00:00:00Z'), status: 'OPEN',
        billFrequency: old.billFrequency, paymentTerms: old.paymentTerms, recordedById: old.recordedById,
      },
    })
    id.sellNew = raised.id
  }, 600_000)

  it('a change with no reason is refused on that field, and the line stays on its order', async () => {
    as(`world-pinnacle${D}`)
    const r = await call(orderPost, 'POST', id.buy, 'buy', { replace: true, change: 'TERMS', startDate: '2026-07-01', number: 'PO-RPL-X', amount: 10_000 })
    expect(r.status).toBe(422)
    expect(r.body.error.field).toBe('reason')
    expect((await prisma.buyContract.findUniqueOrThrow({ where: { id: id.buy } })).workOrderId).toBe(id.poA)
    expect(await prisma.workOrder.count({ where: { number: 'PO-RPL-X' } })).toBe(0)
  })

  it('the contract screen offers the change on a line already on an order', async () => {
    as(`world-pinnacle${D}`)
    const r = await call(readOrder, 'GET', id.buy, 'buy')
    expect(r.body.data.mayReplace).toBe(true)
  })

  it('a terms change raises the new PO, moves the contract to it, and closes the old one nobody else is on', async () => {
    as(`world-pinnacle${D}`)
    const r = await call(orderPost, 'POST', id.buy, 'buy', {
      replace: true, change: 'TERMS', startDate: '2026-07-01', reason: 'Supplier moved to monthly pay from July',
      number: 'PO-RPL-B', amount: 30_000, billFrequency: 'MONTHLY', termsDifferReason: 'Monthly pay agreed with the supplier from July.',
    })
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    expect(r.body.data.on.number).toBe('PO-RPL-B')
    expect(r.body.data.replaced).toMatchObject({ number: 'PO-RPL-A', closed: true })
    const buy = await prisma.buyContract.findUniqueOrThrow({ where: { id: id.buy }, include: { workOrder: true } })
    expect(buy.workOrder?.number).toBe('PO-RPL-B')
    expect(buy.payFrequency).toBe('MONTHLY')
    expect((await prisma.workOrder.findUniqueOrThrow({ where: { id: id.poA } })).status).toBe('CLOSED')
  })

  it('the contract lists both purchase orders, the new one current and the old one closed, replaced on a terms change', async () => {
    as(`world-pinnacle${D}`)
    const r = await call(readOrder, 'GET', id.buy, 'buy')
    const rows = (r.body.data.lineage as { number: string; state: string; replacedBy: string | null; endedBy: string | null; startDate: string }[])
    expect(rows.map((x) => [x.number, x.state, x.replacedBy, x.endedBy])).toEqual([
      ['PO-RPL-B', 'Current', null, null],
      ['PO-RPL-A', 'Closed', 'PO-RPL-B', 'Terms change'],
    ])
    expect(rows[0].startDate).toBe('2026-07-01')
  })

  it('the old order still names its parent contract on the All orders list, with the order it moved to', async () => {
    as(`world-pinnacle${D}`)
    const r = json(await listOrders(req('GET', '/api/purchase-orders')))
    const { status, body } = await r
    expect(status).toBe(200)
    const a = (body.data.orders as { number: string; pastContracts: { id: string; nowOn: string | null }[] }[]).find((o) => o.number === 'PO-RPL-A')!
    expect(a.pastContracts.map((p) => [p.id, p.nowOn])).toEqual([[id.buy, 'PO-RPL-B']])
  })

  it('a rate change goes through the rate door, then the contract moves to the new order', async () => {
    as(`world-pinnacle${D}`)
    const r = await call(orderPost, 'POST', id.buy, 'buy', {
      replace: true, change: 'RATE', rate: 7_250, startDate: '2026-10-01', reason: 'Pay raise agreed for Q4',
      number: 'PO-RPL-C', amount: 30_000, billFrequency: 'MONTHLY', termsDifferReason: 'Monthly pay agreed with the supplier from July.',
    })
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    const rate = await prisma.rateHistory.findFirst({ where: { contractType: 'BUY', contractId: id.buy, rate: 7_250 } })
    expect(rate?.fromDate.toISOString().slice(0, 10)).toBe('2026-10-01')
    expect(rate?.reason).toBe('Pay raise agreed for Q4')
    const links = await prisma.contractOrderLink.findMany({ where: { contractType: 'BUY', contractId: id.buy }, orderBy: { fromDate: 'asc' } })
    expect(links.map((l) => [l.toDate?.toISOString().slice(0, 10) ?? null, l.changeKind])).toEqual([
      ['2026-06-30', 'TERMS'], ['2026-09-30', 'RATE'], [null, null],
    ])
  })

  it('an order another contract is still on stays open when one contract moves off it (decision 47)', async () => {
    // SETUP: a second contract on the current order, as five contractors share one PO.
    const current = (await prisma.buyContract.findUniqueOrThrow({ where: { id: id.buy } })).workOrderId!
    await prisma.buyContract.update({ where: { id: id.buy2 }, data: { workOrderId: current } })
    as(`world-pinnacle${D}`)
    const r = await call(orderPost, 'POST', id.buy, 'buy', {
      replace: true, change: 'TERMS', startDate: '2026-12-01', reason: 'Net 30 from December',
      number: 'PO-RPL-D', amount: 20_000, billFrequency: 'MONTHLY', termsDifferReason: 'Monthly pay agreed with the supplier from July.',
    })
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    expect(r.body.data.replaced.closed).toBe(false)
    expect((await prisma.workOrder.findUniqueOrThrow({ where: { id: current } })).status).toBe('OPEN')
    expect((await prisma.buyContract.findUniqueOrThrow({ where: { id: id.buy2 } })).workOrderId).toBe(current)
  })

  it('a supplier moves its sell line to the new order its customer raised, picked', async () => {
    as(`world-tecwyn${D}`)
    const g = await call(readOrder, 'GET', id.sell, 'sell')
    expect((g.body.data.replaceChoices as { id: string }[]).map((c) => c.id)).toContain(id.sellNew)
    const r = await call(orderPost, 'POST', id.sell, 'sell', {
      replace: true, change: 'TERMS', workOrderId: id.sellNew, startDate: '2027-01-01', reason: 'Customer issued a new PO for 2027',
    })
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    expect((await prisma.sellContract.findUniqueOrThrow({ where: { id: id.sell } })).workOrderId).toBe(id.sellNew)
    const lineage = (await call(readOrder, 'GET', id.sell, 'sell')).body.data.lineage as { id: string; state: string }[]
    expect(lineage[0]).toMatchObject({ id: id.sellNew, state: 'Current' })
    expect(lineage.find((x) => x.id === id.sellOld)?.state).toBe('Closed')
  })

  it('picking the order the line is already on is refused', async () => {
    as(`world-tecwyn${D}`)
    const r = await call(orderPost, 'POST', id.sell, 'sell', {
      replace: true, change: 'TERMS', workOrderId: id.sellNew, startDate: '2027-02-01', reason: 'Again',
    })
    expect(r.status).toBe(422)
    expect(r.body.error.field).toBe('workOrderId')
  })

  it('a line is never moved back onto an order it was replaced on: the closed stretch on the contract stays as written', async () => {
    as(`world-tecwyn${D}`)
    const key = { contractType_contractId_workOrderId: { contractType: 'SELL', contractId: id.sell, workOrderId: id.sellOld } }
    const before = await prisma.contractOrderLink.findUniqueOrThrow({ where: key })
    expect(before.toDate?.toISOString().slice(0, 10)).toBe('2026-12-31')
    // SETUP: the old order is open, as it is while other contracts are still on it (decision 47).
    await prisma.workOrder.update({ where: { id: id.sellOld }, data: { status: 'OPEN' } })
    // The screen never offers it, and the route refuses it.
    const g = await call(readOrder, 'GET', id.sell, 'sell')
    expect((g.body.data.replaceChoices as { id: string }[]).map((c) => c.id)).not.toContain(id.sellOld)
    const r = await call(orderPost, 'POST', id.sell, 'sell', {
      replace: true, change: 'TERMS', workOrderId: id.sellOld, startDate: '2027-03-01', reason: 'Back to the first order',
    })
    expect(r.status, JSON.stringify(r.body)).toBe(422)
    expect(r.body.error.code).toBe('ORDER_ALREADY_REPLACED')
    expect(r.body.error.field).toBe('workOrderId')
    expect(r.body.error.message).toMatch(/was on .* until 2026-12-31\. A rate or terms change moves it to a new order\. Pick another order, or raise one\.$/)
    expect((await prisma.sellContract.findUniqueOrThrow({ where: { id: id.sell } })).workOrderId).toBe(id.sellNew)
    const after = await prisma.contractOrderLink.findUniqueOrThrow({ where: key })
    expect({ from: after.fromDate, to: after.toDate, kind: after.changeKind, why: after.endedReason }).toEqual({ from: before.fromDate, to: before.toDate, kind: before.changeKind, why: before.endedReason })
  })
})
