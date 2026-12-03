import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { INLINE_ADD, addCompanyRequest } from '@/components/inline-add/rules'

/**
 * D-007 rows 2–4 on Record a placement: a company added from Client (bill
 * to), End client or Bought from is one POST /api/contracts takes on the
 * same save. Made-up firms only, on the seeded world.
 */

const clients = await import('@/app/api/clients/route')
const companies = await import('@/app/api/companies/route')
const contracts = await import('@/app/api/contracts/route')

const OWNER = 'world-brightmoor@demo.etyme.local'
let brightmoor = ''
let personId = ''
const typed = (name: string, domain: string) => ({ name, entityType: '', domain, slug: '', contactName: '', email: '', invite: false })
const add = async (url: string, body: unknown) =>
  json(await (url === '/api/clients' ? clients.POST : companies.POST)(req('POST', url, body) as any))
const record = async (body: Record<string, unknown>) =>
  json(await contracts.POST(req('POST', '/api/contracts', body) as any))

beforeAll(async () => {
  await freshWorld()
  brightmoor = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-brightmoor' }, select: { id: true } })).id
  // Somebody Brightmoor employs, so the line needs no bench listing.
  personId = (await prisma.context.findFirstOrThrow({ where: { companyId: brightmoor, type: 'EMPLOYEE' }, select: { personId: true } })).personId
  as(OWNER)
}, 600_000)

async function addAs(position: 'MSP' | 'PRIME' | 'END_CLIENT', name: string, domain: string) {
  const r = addCompanyRequest(position, typed(name, domain), true)!
  const res = await add(r.url, r.body)
  expect(res.status).toBe(201)
  return res.body.data.client.id as string
}

describe('Record a placement takes a company just added from one of its fields', () => {
  it('a placement saves with a bill-to just added as an MSP', async () => {
    const msp = await addAs('MSP', 'Tallowfen Programs', 'tallowfen.example')
    const res = await record({ personId, companyId: brightmoor, clientCompanyId: msp, billRate: 9000, billCurrency: 'USD', startDate: '2027-01-04', engagementType: 'W2', payRate: 6000, payCurrency: 'USD' })
    expect(res.status, JSON.stringify(res.body)).toBe(201)
    expect(await prisma.sellContract.count({ where: { companyId: brightmoor, clientCompanyId: msp } })).toBe(1)
  })

  it('a placement saves with a bill-to just added as a Prime Vendor and an end client just added beside it', async () => {
    const prime = await addAs('PRIME', 'Corrowick Partners', 'corrowick.example')
    const end = await addAs('END_CLIENT', 'Lindqvale Foods', 'lindqvale.example')
    const res = await record({ personId, companyId: brightmoor, clientCompanyId: prime, endClientCompanyId: end, billRate: 9500, billCurrency: 'USD', startDate: '2027-02-01', engagementType: 'W2', payRate: 6000, payCurrency: 'USD' })
    expect(res.status, JSON.stringify(res.body)).toBe(201)
    const line = await prisma.sellContract.findFirstOrThrow({ where: { companyId: brightmoor, clientCompanyId: prime } })
    expect(line.endClientCompanyId).toBe(end)
  })

  it('a placement saves bought from a supplier just added from Bought from', async () => {
    const msp = await addAs('MSP', 'Brackwater Programs', 'brackwater.example')
    const r = addCompanyRequest('SUPPLIER', typed('Fennimore Staffing', 'fennimore.example'), INLINE_ADD.SUPPLIER.customerRow)!
    const sup = (await add(r.url, r.body)).body.data.company.id
    const res = await record({ personId, companyId: brightmoor, clientCompanyId: msp, billRate: 9000, billCurrency: 'USD', startDate: '2027-03-01', boughtFromId: sup, payRate: 7000, payCurrency: 'USD' })
    expect(res.status, JSON.stringify(res.body)).toBe(201)
  })
})

const consultantsRoute = await import('@/app/api/consultants/route')

describe('Record a placement places a consultant just added only after her own yes (ruling, 2026-12-02)', () => {
  const listingOf = (who: string) =>
    prisma.benchListing.findFirstOrThrow({ where: { companyId: brightmoor, consultant: { personId: who } }, select: { id: true, state: true } })

  it('a consultant added inline, whose invitation is unanswered, cannot be placed, the refusal names her yes, and nothing is written', async () => {
    as(OWNER)
    const added = await json(await consultantsRoute.POST(req('POST', '/api/consultants', { name: 'Ottilie Brannagh', email: 'ottilie.brannagh@inline.example', forPlacement: true }) as any))
    expect(added.status, JSON.stringify(added.body)).toBe(201)
    const newPerson = added.body.data.consultant.personId as string
    expect(await prisma.context.count({ where: { personId: newPerson, companyId: brightmoor, type: 'EMPLOYEE' } })).toBe(0)
    const msp = await addAs('MSP', 'Quillmere Programs', 'quillmere.example')
    const res = await record({ personId: newPerson, companyId: brightmoor, clientCompanyId: msp, billRate: 9000, billCurrency: 'USD', startDate: '2027-04-05', engagementType: 'IND_1099', payRate: 7000, payCurrency: 'USD' })
    expect(res.status).toBe(422)
    expect(res.body.error.code).toBe('AWAITING_HER_YES')
    expect(res.body.error.message).toBe('Ottilie Brannagh has not said yes to Brightmoor Staffing’s bench yet, and can be placed once that yes is on record.')
    expect(res.body.error.field).toBe('personId')
    expect(await prisma.sellContract.count({ where: { companyId: brightmoor, personId: newPerson } })).toBe(0)
    expect((await listingOf(newPerson)).state).toBe('INVITED')
  })

  it('the refusal of an unanswered person is on the access log by the time it is sent', async () => {
    const p = await prisma.person.findFirstOrThrow({ where: { primaryEmail: 'ottilie.brannagh@inline.example' }, select: { id: true } })
    const row = await prisma.accessLog.findFirst({ where: { subjectId: p.id, allowed: false }, orderBy: { at: 'desc' }, select: { reason: true } })
    expect(row?.reason).toMatch(/has not said yes to Brightmoor Staffing’s bench yet/)
  })

  it('once she says yes to the bench she can be placed, and she reads Placed on a live line', async () => {
    as(OWNER)
    const added = await json(await consultantsRoute.POST(req('POST', '/api/consultants', { name: 'Wenna Calloway', email: 'wenna.calloway@inline.example', forPlacement: true }) as any))
    expect(added.status, JSON.stringify(added.body)).toBe(201)
    const newPerson = added.body.data.consultant.personId as string
    // Her yes, as her grant writes it.
    await prisma.benchListing.update({ where: { id: (await listingOf(newPerson)).id }, data: { state: 'GRANTED', grantedAt: new Date(), respondedAt: new Date() } })
    const msp = await addAs('MSP', 'Ravelstone Programs', 'ravelstone.example')
    const res = await record({ personId: newPerson, companyId: brightmoor, clientCompanyId: msp, billRate: 9000, billCurrency: 'USD', startDate: '2026-11-02', engagementType: 'IND_1099', payRate: 7000, payCurrency: 'USD' })
    expect(res.status, JSON.stringify(res.body)).toBe(201)
    await prisma.sellContract.updateMany({ where: { companyId: brightmoor, personId: newPerson }, data: { state: 'IN_PROGRESS' } })
    const list = await json(await consultantsRoute.GET(req('GET', '/api/consultants') as any))
    const row = (list.body.data.consultants as any[]).find((r) => r.personId === newPerson)
    expect(row?.standing).toBe('ON_A_PROJECT')
  })

  it('a person who said no to the bench cannot be placed', async () => {
    as(OWNER)
    const added = await json(await consultantsRoute.POST(req('POST', '/api/consultants', { name: 'Isolde Farrant', email: 'isolde.farrant@inline.example', forPlacement: true }) as any))
    const newPerson = added.body.data.consultant.personId as string
    await prisma.benchListing.update({ where: { id: (await listingOf(newPerson)).id }, data: { state: 'DECLINED', respondedAt: new Date() } })
    const msp = await addAs('MSP', 'Harrowgate Programs', 'harrowgate.example')
    const res = await record({ personId: newPerson, companyId: brightmoor, clientCompanyId: msp, billRate: 9000, billCurrency: 'USD', startDate: '2027-04-05', engagementType: 'IND_1099', payRate: 7000, payCurrency: 'USD' })
    expect(res.status).toBe(422)
    expect(res.body.error.message).toBe('Isolde Farrant said no to Brightmoor Staffing’s bench, and can be placed only after saying yes to a new invitation.')
    expect(await prisma.sellContract.count({ where: { companyId: brightmoor, personId: newPerson } })).toBe(0)
  })
})
