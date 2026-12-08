import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { GET as readOrder, POST as addOrder } from '@/app/api/contracts/[id]/order/route'

/**
 * The order on a contract, added from the contract screen (decision 191).
 *
 * The sales order on the sell line holds the customer's bill plan, and
 * invoices draw on it; our purchase order on the buy line holds the
 * supplier's pay terms, and payments draw on it. Neither reads the other.
 *
 * SETUP: the seeded world puts every running line on an order, so each
 * case that needs a line with none takes one off, or lists a customer
 * not on Etyme, by writing the row directly. Tagged so a reader knows.
 */

const D = '@demo.etyme.local'
const call = async (fn: typeof readOrder | typeof addOrder, method: string, id: string, side: string, body?: unknown) =>
  json(await fn(req(method, `/api/contracts/${id}/order?side=${side}`, body), { params: Promise.resolve({ id }) }))

const id = { pinnacle: '', bluecrest: '', buyId: '', tecwyn: '', sellOnEtyme: '', sellOrder: '', shell: '', sellShell: '' }

describe('a contract gets its order from the contract screen', () => {
  beforeAll(async () => {
    await freshWorld()
    id.pinnacle = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-pinnacle' } })).id
    id.bluecrest = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-bluecrest' } })).id
    id.buyId = (await prisma.buyContract.findFirstOrThrow({
      where: { companyId: id.pinnacle, vendorCompanyId: id.bluecrest, workOrderId: null }, orderBy: { id: 'asc' },
    })).id

    id.tecwyn = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-tecwyn' } })).id
    const sells = await prisma.sellContract.findMany({
      where: { companyId: id.tecwyn, state: 'IN_PROGRESS', workOrderId: { not: null } }, orderBy: { id: 'asc' }, take: 2,
    })
    // SETUP: one running line off its order, so the screen offers + Add.
    id.sellOnEtyme = sells[0].id
    id.sellOrder = sells[0].workOrderId!
    await prisma.sellContract.update({ where: { id: id.sellOnEtyme }, data: { workOrderId: null } })

    // SETUP: a customer not on Etyme, on Tecwyn's own register, and the
    // second running line moved to it with no order.
    const shell = await prisma.company.create({
      data: { slug: 'so-on-line-shell', name: 'Harrowgate Components', kind: 'CLIENT', currency: 'USD', claimedAt: null, listedById: id.tecwyn },
    })
    id.shell = shell.id
    await prisma.counterparty.create({ data: { companyId: id.tecwyn, otherCompanyId: shell.id, relationship: 'CLIENT', status: 'ACTIVE' } })
    id.sellShell = sells[1].id
    await prisma.sellContract.update({ where: { id: id.sellShell }, data: { workOrderId: null, clientCompanyId: shell.id, endClientCompanyId: null } })
  }, 600_000)

  it('a buy line paying a supplier offers + Add purchase order on the contract screen', async () => {
    as(`world-pinnacle${D}`)
    const r = await call(readOrder, 'GET', id.buyId, 'buy')
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data.on).toBeNull()
    expect(r.body.data.add.label).toBe('Add purchase order')
    expect(r.body.data.add.short).toBe('PO')
  })

  it('a firm adds a purchase order to a supplier on the buy line, and the line is paid on its terms', async () => {
    as(`world-pinnacle${D}`)
    const r = await call(addOrder, 'POST', id.buyId, 'buy', {
      number: 'PO-LINE-1', amount: 40_000, startDate: '2026-01-01', billFrequency: 'WEEKLY',
      termsDifferReason: 'Weekly pay agreed with the supplier for this project.',
    })
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    expect(r.body.data.on.short).toBe('PO')
    expect(r.body.data.plan[0]).toBe('Weekly')
    const buy = await prisma.buyContract.findUniqueOrThrow({ where: { id: id.buyId }, include: { workOrder: true } })
    expect(buy.workOrder?.number).toBe('PO-LINE-1')
    expect(buy.workOrder?.issuedById).toBe(id.pinnacle)
    expect(buy.workOrder?.issuedToId).toBe(id.bluecrest)
    expect(buy.payFrequency).toBe('WEEKLY')
  })

  it('raising a purchase order on one buy line leaves every other line of the firm where it was', async () => {
    const order = await prisma.workOrder.findFirstOrThrow({ where: { number: 'PO-LINE-1' } })
    const onIt = await prisma.buyContract.count({ where: { workOrderId: order.id } })
    const sellsOnIt = await prisma.sellContract.count({ where: { workOrderId: order.id } })
    expect(onIt).toBe(1)
    expect(sellsOnIt).toBe(0)
  })

  it('a line already on an order is offered no second one, and shows its plan as badges', async () => {
    as(`world-pinnacle${D}`)
    const r = await call(readOrder, 'GET', id.buyId, 'buy')
    expect(r.body.data.add).toBeNull()
    expect(r.body.data.on.number).toBe('PO-LINE-1')
    expect(r.body.data.plan).toHaveLength(2)
    const again = await call(addOrder, 'POST', id.buyId, 'buy', { number: 'PO-LINE-2', amount: 1000 })
    expect(again.status).toBe(422)
    expect(again.body.error.message).toBe('This line is already on an order.')
  })

  it('a supplier is told who raises the order when its customer is on Etyme', async () => {
    as(`world-tecwyn${D}`)
    const r = await call(addOrder, 'POST', id.sellOnEtyme, 'sell', { number: 'SO-NEW-1', amount: 25_000, startDate: '2026-01-01' })
    expect(r.status).toBe(403)
    expect(r.body.error.code).toBe('NOT_YOURS')
    expect(r.body.error.message.length).toBeGreaterThan(20)
    const sell = await prisma.sellContract.findUniqueOrThrow({ where: { id: id.sellOnEtyme } })
    expect(sell.workOrderId).toBeNull()
  })

  it('a supplier picks the sales order its customer already raised, and the sell line bills on that order’s plan', async () => {
    as(`world-tecwyn${D}`)
    const list = await call(readOrder, 'GET', id.sellOnEtyme, 'sell')
    expect(list.body.data.add.label).toBe('Add sales order')
    const choiceIds = (list.body.data.add.choices as { id: string }[]).map((c) => c.id)
    expect(choiceIds).toContain(id.sellOrder)
    const r = await call(addOrder, 'POST', id.sellOnEtyme, 'sell', { workOrderId: id.sellOrder })
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data.on.short).toBe('SO')
    const order = await prisma.workOrder.findUniqueOrThrow({ where: { id: id.sellOrder } })
    const sell = await prisma.sellContract.findUniqueOrThrow({ where: { id: id.sellOnEtyme } })
    expect(sell.workOrderId).toBe(id.sellOrder)
    expect(sell.billFrequency).toBe(order.billFrequency)
    expect(sell.paymentTerms).toBe(order.paymentTerms)
  })

  it('a supplier records the sales order its customer not on Etyme gave it, on the sell line', async () => {
    as(`world-tecwyn${D}`)
    const r = await call(addOrder, 'POST', id.sellShell, 'sell', {
      number: 'HC-PO-77', sellerNumber: 'SO-77', amount: 60_000, startDate: '2026-01-01', paymentTerms: 45,
    })
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    expect(r.body.data.plan).toContain('Net 45')
    const sell = await prisma.sellContract.findUniqueOrThrow({ where: { id: id.sellShell }, include: { workOrder: true } })
    expect(sell.workOrder?.issuedById).toBe(id.shell)
    expect(sell.workOrder?.issuedToId).toBe(id.tecwyn)
    expect(sell.workOrder?.recordedById).toBe(id.tecwyn)
    expect(sell.paymentTerms).toBe(45)
    // One number for the sales order: the sentence, the chip on reload and the activity row.
    expect(r.body.data.on.number).toBe('SO-77')
    expect(r.body.data.message).toContain('SO SO-77')
    const reread = await call(readOrder, 'GET', id.sellShell, 'sell')
    expect(reread.body.data.on.number).toBe('SO-77')
    const row = await prisma.automationLog.findFirstOrThrow({ where: { payload: { path: ['contractId'], equals: id.sellShell } }, orderBy: { at: 'desc' } })
    expect(row.summary).toContain('SO SO-77')
  })

  it('a buy line cannot be put on a sales order, and the refusal says why', async () => {
    as(`world-pinnacle${D}`)
    const other = await prisma.buyContract.findFirst({ where: { companyId: id.pinnacle, workOrderId: null, vendorCompanyId: { not: null } } })
    // SETUP: take the PO back off so the line is open again.
    await prisma.buyContract.update({ where: { id: id.buyId }, data: { workOrderId: null } })
    const so = await prisma.workOrder.findFirstOrThrow({ where: { issuedToId: id.pinnacle } })
    const before = await prisma.accessLog.count()
    const r = await call(addOrder, 'POST', other?.id ?? id.buyId, 'buy', { workOrderId: so.id })
    expect(r.status).toBe(404)
    expect(r.body.error.message).toMatch(/not on file between/)
    expect(r.body.error.message, 'another pair’s order number is never printed').not.toContain(so.number)
    expect(await prisma.accessLog.count(), 'the refusal is kept before it is sent').toBeGreaterThan(before)
  })

  it('a line is never put on an order in another currency, because the order’s ceiling could not apply', async () => {
    as(`world-pinnacle${D}`)
    const buy = await prisma.buyContract.findUniqueOrThrow({ where: { id: id.buyId }, select: { payCurrency: true } })
    // SETUP: an open order between the line's two firms, in another currency.
    const other = buy.payCurrency === 'GBP' ? 'EUR' : 'GBP'
    const po = await prisma.workOrder.create({ data: { number: 'PO-OTHER-CCY', issuedById: id.pinnacle, issuedToId: id.bluecrest, recordedById: id.pinnacle, currency: other, status: 'OPEN', amount: 1000, startDate: new Date('2026-01-01') } as any })
    const r = await call(addOrder, 'POST', id.buyId, 'buy', { workOrderId: po.id })
    expect(r.status).toBe(422)
    expect(r.body.error.message).toContain(`is in ${other}`)
    expect((await prisma.buyContract.findUniqueOrThrow({ where: { id: id.buyId } })).workOrderId).toBeNull()
  })

  it('a new order raised from the contract screen is raised in the line’s own currency', async () => {
    as(`world-pinnacle${D}`)
    const buy = await prisma.buyContract.findUniqueOrThrow({ where: { id: id.buyId }, select: { payCurrency: true } })
    const r = await call(addOrder, 'POST', id.buyId, 'buy', { number: 'PO-LINE-CCY', amount: 10_000, startDate: '2026-01-01', currency: 'JPY', sellerNumber: 'NOT-OURS-1' })
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    const order = await prisma.workOrder.findFirstOrThrow({ where: { number: 'PO-LINE-CCY' } })
    expect(order.currency).toBe(buy.payCurrency)
    expect(order.sellerNumber, 'a buyer never writes the supplier’s SO number').toBeNull()
  })

  it('a second add on a line already on an order is refused, and the line stays on its first order', async () => {
    as(`world-pinnacle${D}`)
    const first = (await prisma.buyContract.findUniqueOrThrow({ where: { id: id.buyId } })).workOrderId
    const r = await call(addOrder, 'POST', id.buyId, 'buy', { number: 'PO-LINE-TWICE', amount: 10_000, startDate: '2026-01-01' })
    expect(r.status).toBeGreaterThanOrEqual(400)
    expect((await prisma.buyContract.findUniqueOrThrow({ where: { id: id.buyId } })).workOrderId).toBe(first)
  })

  it('a buy line that differs from its order with a recorded reason keeps its own pay terms when it joins the order', async () => {
    as(`world-pinnacle${D}`)
    // SETUP: the line off its order again, paid weekly for a recorded reason; an order that says monthly.
    await prisma.buyContract.update({ where: { id: id.buyId }, data: { workOrderId: null, payFrequency: 'WEEKLY', termsDifferReason: 'Weekly pay agreed for this person.' } })
    const buy = await prisma.buyContract.findUniqueOrThrow({ where: { id: id.buyId }, select: { payCurrency: true } })
    const po = await prisma.workOrder.create({ data: { number: 'PO-MONTHLY', issuedById: id.pinnacle, issuedToId: id.bluecrest, recordedById: id.pinnacle, currency: buy.payCurrency, status: 'OPEN', amount: 1000, startDate: new Date('2026-01-01'), billFrequency: 'MONTHLY' } as any })
    const r = await call(addOrder, 'POST', id.buyId, 'buy', { workOrderId: po.id })
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect((await prisma.buyContract.findUniqueOrThrow({ where: { id: id.buyId } })).payFrequency).toBe('WEEKLY')
    expect(r.body.data.plan[0]).toBe('Weekly')
  })

  it('a contract of another firm is refused and the refusal is logged', async () => {
    as(`world-pinnacle${D}`)
    const before = await prisma.accessLog.count()
    const r = await call(readOrder, 'GET', id.sellShell, 'sell')
    expect(r.status).toBe(404)
    expect(await prisma.accessLog.count()).toBeGreaterThan(before)
  })

  it('a contract asked about without saying sell or buy is refused in a sentence', async () => {
    as(`world-pinnacle${D}`)
    const r = await call(readOrder, 'GET', id.buyId, '')
    expect(r.status).toBe(422)
    expect(r.body.error.message).toBe('Say which line this is: the sell line or the buy line.')
  })
})
