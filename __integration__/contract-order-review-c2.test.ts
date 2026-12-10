import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { GET as readOrder, POST as addOrder } from '@/app/api/contracts/[id]/order/route'

/**
 * Review of C1, the order on a contract (WBS C2, 2026-12-10). Each case
 * here failed before its fix.
 *
 * SETUP: a customer not on Etyme on Tecwyn's own register, one running
 * sell line moved to it with no order and no agreement, and a Recruiter
 * seated at Tecwyn. Written as rows, tagged so a reader knows.
 */

const D = '@demo.etyme.local'
const call = async (fn: typeof readOrder | typeof addOrder, method: string, id: string, side: string, body?: unknown) =>
  json(await fn(req(method, `/api/contracts/${id}/order?side=${side}`, body), { params: Promise.resolve({ id }) }))

const id = { tecwyn: '', sell: '' }

describe('the order on a contract, after review', () => {
  beforeAll(async () => {
    await freshWorld()
    id.tecwyn = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-tecwyn' } })).id
    const sell = await prisma.sellContract.findFirstOrThrow({
      where: { companyId: id.tecwyn, state: 'IN_PROGRESS', workOrderId: { not: null } }, orderBy: { id: 'asc' },
    })
    // SETUP
    const shell = await prisma.company.create({
      data: { slug: 'so-review-shell', name: 'Harrowgate Components', kind: 'CLIENT', currency: 'USD', claimedAt: null, listedById: id.tecwyn },
    })
    await prisma.counterparty.create({ data: { companyId: id.tecwyn, otherCompanyId: shell.id, relationship: 'CLIENT', status: 'ACTIVE' } })
    id.sell = sell.id
    await prisma.sellContract.update({ where: { id: id.sell }, data: { workOrderId: null, clientCompanyId: shell.id, endClientCompanyId: null, msaId: null } })
    const role = await prisma.role.findFirstOrThrow({ where: { companyId: id.tecwyn, name: 'Recruiter' } })
    const p = await prisma.person.create({ data: { primaryEmail: `c2-recruiter${D}`, name: 'Rhea Calloway' } })
    await prisma.context.create({ data: { personId: p.id, type: 'EMPLOYEE', companyId: id.tecwyn, roleId: role.id } })
  }, 600_000)

  it('a sales order with net days below zero is refused under the net days field, and nothing is saved', async () => {
    as(`world-tecwyn${D}`)
    const r = await call(addOrder, 'POST', id.sell, 'sell', { number: 'C2-NEG', amount: 1000, startDate: '2026-01-01', paymentTerms: -30 })
    expect(r.status, JSON.stringify(r.body)).toBe(422)
    expect(r.body.error.field).toBe('paymentTerms')
    expect(r.body.error.message).toBe('Net days are a whole number of days, from 0 to 180.')
    expect(await prisma.workOrder.count({ where: { number: 'C2-NEG' } })).toBe(0)
    expect((await prisma.sellContract.findUniqueOrThrow({ where: { id: id.sell } })).workOrderId).toBeNull()
  })

  it('a sales order with net 30.5 is refused, never saved at the default net 30', async () => {
    as(`world-tecwyn${D}`)
    const r = await call(addOrder, 'POST', id.sell, 'sell', { number: 'C2-FRAC', amount: 1000, startDate: '2026-01-01', paymentTerms: 30.5 })
    expect(r.status, JSON.stringify(r.body)).toBe(422)
    expect(r.body.error.field).toBe('paymentTerms')
    expect(await prisma.workOrder.count({ where: { number: 'C2-FRAC' } })).toBe(0)
  })

  it('a sales order with net 0 is saved as due on the day, and the line bills on it', async () => {
    as(`world-tecwyn${D}`)
    const r = await call(addOrder, 'POST', id.sell, 'sell', {
      number: 'C2-ONE', amount: 10_000, startDate: '2026-01-01', paymentTerms: 0,
      billFrequency: 'ONE_TIME', chargeAmount: 5000, chargeOn: '2026-02-01', chargeDescription: 'Setup',
    })
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    expect(r.body.data.plan).toEqual(['One time', 'Net 0'])
    expect((await prisma.sellContract.findUniqueOrThrow({ where: { id: id.sell } })).paymentTerms).toBe(0)
  })

  it('the contract manager reads the one-time charge and its amount on the sales order', async () => {
    as(`world-tecwyn${D}`)
    const r = await call(readOrder, 'GET', id.sell, 'sell')
    expect(r.status).toBe(200)
    expect(r.body.data.charges).toHaveLength(1)
    expect(r.body.data.charges[0].amountMinor).toBe(500_000)
  })

  it('a recruiter, who sees no money, reads the order on the line and never what a one-time charge bills', async () => {
    as(`c2-recruiter${D}`)
    const r = await call(readOrder, 'GET', id.sell, 'sell')
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data.on.number).toBe('C2-ONE')
    expect(r.body.data.charges).toEqual([])
    expect(JSON.stringify(r.body)).not.toContain('500000')
    expect(r.body.data.mayCharge).toBe(false)
  })
})
