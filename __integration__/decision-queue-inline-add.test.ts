/**
 * D-007 row 21, through the real routes as real seats: a company added
 * from the decision queue's "+ Add" is on the records list the picker
 * re-reads, and a decision opened with it as proof links to it. Builds
 * its own small firm; made-up companies only.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, resetDatabase, as, req, json } from './harness'
import * as queue from '@/app/api/decision-items/route'
import * as records from '@/app/api/decision-items/records/route'
import * as companies from '@/app/api/companies/route'
import * as clients from '@/app/api/clients/route'
import { openBody } from '@/lib/decision-queue'
import { addCompanyRequest, type AddPosition } from '@/components/inline-add/rules'
import { mayAddCompanyToDecision } from '@/app/dashboard/decisions/company-add'

const tag = `dqa${Date.now()}`
const w: Record<string, any> = {}
const typed = (name: string, domain: string) => ({ name, entityType: '', domain, slug: '', contactName: '', email: '', invite: false })

async function addInline(position: AddPosition, name: string, domain: string): Promise<string> {
  const r = addCompanyRequest(position, typed(name, domain), false)!
  const route = r.url === '/api/clients' ? clients : companies
  const res = await json(await route.POST(req('POST', r.url, r.body) as any))
  expect(res.status, JSON.stringify(res.body)).toBeLessThan(300)
  const id = res.body.data.company?.id ?? res.body.data.client?.id
  expect(id).toBeTruthy()
  return id
}

async function listed(q: string) {
  const res = await json(await records.GET(req('GET', `/api/decision-items/records?type=Company&q=${encodeURIComponent(q)}`) as any))
  expect(res.status, JSON.stringify(res.body)).toBe(200)
  return res.body.data.records as { id: string; name: string }[]
}

beforeAll(async () => {
  await resetDatabase()
  w.firm = await prisma.company.create({ data: { name: `Inline Firm ${tag}`, slug: `inline-firm-${tag}`, kind: 'VENDOR' } })
  w.entity = await prisma.legalEntity.create({ data: { companyId: w.firm.id, name: 'Inline Firm LLC', country: 'US', currency: 'USD' } })
  const ownerRole = await prisma.role.create({ data: { companyId: w.firm.id, name: 'Owner', permissions: ['*'] } })
  const amRole = await prisma.role.create({ data: { companyId: w.firm.id, name: 'Account Manager', permissions: ['requirements.write'] } })
  w.owner = await prisma.person.create({ data: { name: 'Nell Owner', primaryEmail: `nell.${tag}@example.invalid` } })
  w.am = await prisma.person.create({ data: { name: 'Tobin Accounts', primaryEmail: `tobin.${tag}@example.invalid` } })
  await prisma.context.create({ data: { personId: w.owner.id, companyId: w.firm.id, type: 'EMPLOYEE', roleId: ownerRole.id } as any })
  await prisma.context.create({ data: { personId: w.am.id, companyId: w.firm.id, type: 'EMPLOYEE', roleId: amRole.id } as any })
}, 600_000)

describe('a company added from the decision queue’s + Add', () => {
  it('the Owner is offered + Add for the Company kind, because she may open a decision and holds both create routes’ permissions', async () => {
    as(w.owner.primaryEmail)
    const page = await json(await queue.GET(req('GET', '/api/decision-items?state=open') as any))
    expect(mayAddCompanyToDecision({ linkType: 'Company', mayOpen: page.body.data.mayOpen, permissions: ['*'] })).toBe(true)
  })

  it('a supplier added inline is listed on the picker and chosen, and the decision opened with it links to it', async () => {
    as(w.owner.primaryEmail)
    const id = await addInline('SUPPLIER', `Wrenfield Staffing ${tag}`, `wrenfield-${tag}.example`)
    expect((await listed('Wrenfield')).some((r) => r.id === id)).toBe(true)
    const res = await json(await queue.POST(req('POST', '/api/decision-items', openBody({
      question: 'Approve Wrenfield as a supplier?', ownerPersonId: w.am.id, openedOn: '2026-11-30', actingEntityId: w.entity.id,
      proof: 'Their insurance letter is on file.', proofLinks: [{ recordType: 'Company', recordId: id }],
    })) as any))
    expect(res.status, JSON.stringify(res.body)).toBe(201)
    const item = await prisma.decisionItem.findUniqueOrThrow({ where: { id: res.body.data.id } })
    expect(JSON.stringify(item.proofLinks)).toContain(id)
  })

  it('an end client added inline, through the clients door, is listed on the picker too', async () => {
    as(w.owner.primaryEmail)
    const id = await addInline('END_CLIENT', `Quillmont Foods ${tag}`, `quillmont-${tag}.example`)
    expect((await listed('Quillmont')).some((r) => r.id === id)).toBe(true)
  })

  it('a seat that may not open a decision is never offered + Add and cannot read the picker', async () => {
    as(w.am.primaryEmail)
    const page = await json(await queue.GET(req('GET', '/api/decision-items?state=open') as any))
    expect(page.body.data.mayOpen).toBe(false)
    expect(mayAddCompanyToDecision({ linkType: 'Company', mayOpen: page.body.data.mayOpen, permissions: ['requirements.write'] })).toBe(false)
    const res = await json(await records.GET(req('GET', '/api/decision-items/records?type=Company&q=') as any))
    expect(res.status).toBe(403)
  })
})
