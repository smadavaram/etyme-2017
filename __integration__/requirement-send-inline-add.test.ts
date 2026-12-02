import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { addCompanyRequest } from '@/components/inline-add/rules'
import { maySendAdd } from '@/app/dashboard/requirements/[id]/send-add'

/**
 * D-007 row 11, on the seeded world: a supplier added from "Send this
 * job to suppliers" is taken by the send route wherever the form draws
 * "+ Add", and the form does not draw it where the route would refuse.
 * Made-up firms only.
 */

const companies = await import('@/app/api/companies/route')
const { POST: recordRole } = await import('@/app/api/requirements/route')
const { GET: oneJob } = await import('@/app/api/requisitions/[id]/route')
const { POST: release } = await import('@/app/api/requisitions/[id]/distribute/route')
const { GET: register } = await import('@/app/api/suppliers/route')

const PRIME = 'world-computer-systems@demo.etyme.local'
const withId = (id: string) => ({ params: Promise.resolve({ id }) })
const typed = (name: string, domain: string) => ({ name, entityType: '', domain, slug: '', contactName: '', email: '', invite: false })
let northbend = ''

async function addSupplier(name: string, domain: string): Promise<string> {
  const r = addCompanyRequest('SUPPLIER', typed(name, domain), false)!
  const res = await json(await companies.POST(req('POST', r.url, r.body) as any))
  expect(res.status, JSON.stringify(res.body)).toBeLessThan(300)
  return res.body.data.company.id
}

async function newJob(): Promise<string> {
  const own = await json(await recordRole(req('POST', '/api/requirements', {
    title: 'Payroll interfaces analyst', skills: ['Payroll interfaces'], months: 6, endClientCompanyId: northbend,
  })))
  expect(own.status, JSON.stringify(own.body)).toBeLessThan(300)
  return own.body.data.requirement.id
}

async function verdict(id: string, permissions: string[]) {
  const page = await json(await oneJob(req('GET', `/api/requisitions/${id}`), withId(id)))
  const job = page.body.data?.requisition
  return maySendAdd({ permissions, jobRead: !!job, site: job?.siteSuppliers ?? null, cleared: job?.clearedSupplierIds })
}

beforeAll(async () => {
  await freshWorld()
  northbend = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-northbend' }, select: { id: true } })).id
  as(PRIME)
}, 600_000)

describe('a supplier added from Send this job to suppliers', () => {
  it('on a job with no site, the supplier just added is on the suppliers list the form reads, and the job is sent to it', async () => {
    const id = await newJob()
    await prisma.requirement.update({ where: { id }, data: { locationId: null } })
    expect(await verdict(id, ['vendors.manage'])).toBe(true)
    const firm = await addSupplier('Larkspur Talent', 'larkspur-talent.example')
    const list = await json(await register(req('GET', '/api/suppliers')))
    expect((list.body.data.suppliers as any[]).some((s) => s.companyId === firm)).toBe(true)
    const sent = await json(await release(req('POST', `/api/requisitions/${id}/distribute`, { vendors: [{ companyId: firm }] }), withId(id)))
    expect(sent.body?.error, JSON.stringify(sent.body)).toBeUndefined()
    expect(await prisma.requirementInvitation.count({ where: { requirementId: id, toCompanyId: firm } })).toBe(1)
  })

  it('on a job at the firm’s own site, + Add is not drawn, because the send route refuses a supplier not yet approved and names Procurement', async () => {
    const id = await newJob()
    const job = await prisma.requirement.findUniqueOrThrow({ where: { id }, select: { companyId: true } })
    const site = await prisma.companyLocation.create({ data: { companyId: job.companyId, name: 'Fallbrook works', city: 'Fallbrook' } })
    await prisma.requirement.update({ where: { id }, data: { locationId: site.id } })
    expect(await verdict(id, ['vendors.manage'])).toBe(false)
    const firm = await addSupplier('Thornbury Staffing', 'thornbury-staffing.example')
    const sent = await json(await release(req('POST', `/api/requisitions/${id}/distribute`, { vendors: [{ companyId: firm }] }), withId(id)))
    expect(sent.status).toBe(403)
    expect(sent.body.error.message).toContain('Procurement')
  })

  it('a seat without vendors.manage is never offered + Add, even on a job with no site', async () => {
    const id = await newJob()
    await prisma.requirement.update({ where: { id }, data: { locationId: null } })
    expect(await verdict(id, ['requirements.distribute'])).toBe(false)
  })
})
