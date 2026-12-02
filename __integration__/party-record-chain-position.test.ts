import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'

/**
 * Record 147, Sharath's Dec 1 taxonomy ruling (D-006), walked through the
 * routes on the seeded world: one chain-position field, End client only,
 * and an objective whose completed gap raises a card. Made-up firms only.
 */

const companies = await import('@/app/api/companies/route')
const extend = await import('@/app/api/companies/[id]/extend/route')
const party = await import('@/app/api/companies/[id]/party/route')
const gaps = await import('@/app/api/companies/[id]/party/gaps/route')
const gap = await import('@/app/api/companies/[id]/party/gaps/[gapId]/route')
const { waitingQuestions } = await import('@/lib/twin/ledger')

const OWNER = 'world-brightmoor@demo.etyme.local'
const NOT_OWNER = 'world-brightmoor-finance@demo.etyme.local'
let brightmoor = ''

const call = async (fn: (r: any, ctx: any) => Promise<Response>, method: string, url: string, params: Record<string, string>, body?: unknown) =>
  json(await fn(req(method, url, body), { params }))
const listRow = async (id: string) =>
  ((await json(await companies.GET(req('GET', '/api/companies?records=1')))).body.data.companies as any[]).find((c) => c.id === id)

beforeAll(async () => {
  await freshWorld()
  brightmoor = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-brightmoor' }, select: { id: true } })).id
  as(OWNER)
}, 600_000)

describe('one chain-position field on the Companies list', () => {
  it('a customer added with no type reads "Customer, type not set", and reads SI once a person picks it', async () => {
    const id = (await json(await companies.POST(req('POST', '/api/companies', { name: 'Tallowmere Systems', kind: 'UNCLASSIFIED', domain: 'tallowmere.example' })))).body.data.company.id
    await call(extend.POST as any, 'POST', `/api/companies/${id}/extend`, { id }, { as: 'CUSTOMER' })
    expect((await listRow(id)).chain).toEqual(['CUSTOMER_TYPE_NOT_SET'])
    const set = await call(party.PATCH as any, 'PATCH', `/api/companies/${id}/party`, { id }, { customerType: 'SI' })
    expect(set.status).toBe(200)
    expect(set.body.data.message).toBe('Tallowmere Systems is your customer as SI (project integrator).')
    await call(extend.POST as any, 'POST', `/api/companies/${id}/extend`, { id }, { as: 'SUPPLIER' })
    const row = await listRow(id)
    expect(row.chain).toEqual(['SI', 'SUPPLIER'])
    // Every gate still reads the register rows, unchanged.
    expect(row.positions).toEqual(['CUSTOMER', 'SUPPLIER'])
  })
})

describe('End client only', () => {
  let id = ''
  beforeAll(async () => {
    as(OWNER)
    id = (await json(await companies.POST(req('POST', '/api/companies', { name: 'Larkspur Freight', kind: 'UNCLASSIFIED', domain: 'larkspur-freight.example' })))).body.data.company.id
  })

  it('only the Owner may mark a company End client only, and anybody else is refused in a sentence, logged first', async () => {
    as(NOT_OWNER)
    const refused = await call(party.PATCH as any, 'PATCH', `/api/companies/${id}/party`, { id }, { firmClass: 'END_CLIENT_ONLY' })
    expect(refused.status).toBe(403)
    expect(refused.body.error.message).toContain('Only an Owner of')
    expect(await prisma.accessLog.count({ where: { subjectCompanyId: id, actorCompanyId: brightmoor, allowed: false, reason: { contains: 'Only an Owner of' } } })).toBeGreaterThan(0)
    as(OWNER)
    const ok = await call(party.PATCH as any, 'PATCH', `/api/companies/${id}/party`, { id }, { firmClass: 'END_CLIENT_ONLY' })
    expect(ok.status).toBe(200)
    expect(ok.body.data.firmClass).toBe('END_CLIENT_ONLY')
  })

  it('a company marked End client only is never offered as a supplier, and Extend to Supplier is refused in a sentence', async () => {
    as(OWNER)
    expect((await call(extend.GET as any, 'GET', `/api/companies/${id}/extend`, { id })).body.data.may.extend.SUPPLIER).toBe(false)
    expect((await listRow(id)).may.extendToSupplier).toBe(false)
    const refused = await call(extend.POST as any, 'POST', `/api/companies/${id}/extend`, { id }, { as: 'SUPPLIER' })
    expect(refused.status).toBe(409)
    expect(refused.body.error.message).toBe('Larkspur Freight is marked End client only on your record, so it cannot be your supplier. Your Owner can change that on its page.')
    expect(await prisma.counterparty.count({ where: { companyId: brightmoor, otherCompanyId: id, relationship: 'SUPPLIER' } })).toBe(0)
    // The customer direction stays open.
    expect((await call(extend.POST as any, 'POST', `/api/companies/${id}/extend`, { id }, { as: 'CUSTOMER' })).status).toBe(201)
  })
})

describe('an objective and its gaps', () => {
  it('a gap marked done raises one card in the decision queue for whoever manages who you trade with', async () => {
    as(OWNER)
    const id = (await json(await companies.POST(req('POST', '/api/companies', { name: 'Fernhollow Analytics', kind: 'UNCLASSIFIED', domain: 'fernhollow.example' })))).body.data.company.id
    expect((await call(party.PATCH as any, 'PATCH', `/api/companies/${id}/party`, { id }, { objective: 'Become their first data supplier.' })).status).toBe(200)
    const added = await call(gaps.POST as any, 'POST', `/api/companies/${id}/party/gaps`, { id }, { text: 'Signed rate card' })
    expect(added.status).toBe(201)
    const gapId = added.body.data.gaps[0].id
    const done = await call(gap.PATCH as any, 'PATCH', `/api/companies/${id}/party/gaps/${gapId}`, { id, gapId }, { complete: true })
    expect(done.status).toBe(200)
    expect(done.body.data.gaps[0].completedAt).not.toBeNull()
    const cards = await prisma.twinApproval.findMany({ where: { companyId: brightmoor, decision: 'PENDING', twinAction: { action: 'party.gap.closed', entityId: gapId } } })
    expect(cards).toHaveLength(1)
    // Marked done twice raises nothing more.
    await call(gap.PATCH as any, 'PATCH', `/api/companies/${id}/party/gaps/${gapId}`, { id, gapId }, { complete: true })
    expect(await prisma.twinApproval.count({ where: { twinAction: { action: 'party.gap.closed', entityId: gapId } } })).toBe(1)
    const owner = await prisma.person.findFirstOrThrow({ where: { primaryEmail: OWNER }, select: { id: true, name: true } })
    const asked = await waitingQuestions({ company: { id: brightmoor } as any, person: { id: owner.id, name: owner.name } as any, permissions: ['*'] })
    expect(asked.some((q) => q.entityId === gapId)).toBe(true)
  })
})
