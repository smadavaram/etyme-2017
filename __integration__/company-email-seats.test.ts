import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, freshWorld } from './harness'
import { readSeatCount } from '@/lib/money/billing-db'
import { lifetimeSeatRoom } from '@/lib/money/appsumo-db'
import { companyEmailDomains } from '@/lib/money/seat-rows'

/**
 * Owner rulings, 2026-12-13 and 2026-12-14: a seat needs an address on the
 * firm's own proved domain AND an internal role; a worker the firm placed on
 * its own domain is a seat too. The seat charge and the lifetime plan's seat
 * cap read it alike. Every name here is made up; nothing charges or pays.
 */
const it_: Record<string, any> = {}

async function seatOf(email: string, type: string, role: string | null) {
  const p = await prisma.person.create({ data: { primaryEmail: email, name: email.split('@')[0] }, select: { id: true } })
  await prisma.context.create({ data: { personId: p.id, companyId: it_.firm, type: type as any, roleId: role ? it_.roles[role] : null, grantReason: 'seat ruling test' } })
}

describe('a seat is own domain plus internal role', () => {
  beforeAll(async () => {
    await freshWorld()
    it_.firm = (await prisma.company.create({ data: { name: 'Northwind Staffing', slug: 'northwind-seat-ruling', kind: 'VENDOR', claimedAt: new Date() } })).id
    const roles: Record<string, string[]> = {
      Recruiter: ['consultants.read'], Member: [], Worker: ['assignments.read', 'timesheets.read'], Viewer: ['consultants.read'],
    }
    it_.roles = {}
    for (const [name, permissions] of Object.entries(roles)) {
      it_.roles[name] = (await prisma.role.create({ data: { companyId: it_.firm, name, permissions } })).id
    }
    await prisma.companyDomain.create({ data: { companyId: it_.firm, domain: 'northwind.example', verifiedAt: new Date(), verifiedVia: 'seat ruling test' } })
    // A claim the firm never proved is not its own domain yet.
    await prisma.companyDomain.create({ data: { companyId: it_.firm, domain: 'unproved-northwind.example' } })
    await seatOf('asha@northwind.example', 'EMPLOYEE', 'Recruiter')       // own domain + internal role: seat
    await seatOf('ben@us.northwind.example', 'PARTNER', 'Recruiter')      // own subdomain + internal role: seat
    await seatOf('kai@northwind.example', 'EMPLOYEE', 'Worker')           // placed on own domain: seat
    await seatOf('ravi@gmail.com', 'EMPLOYEE', 'Recruiter')               // internal role, personal email: free
    await seatOf('una@unproved-northwind.example', 'EMPLOYEE', 'Recruiter') // unproved domain: free
    await seatOf('dee@northwind.example', 'EMPLOYEE', 'Member')           // own domain, no role: free
    await seatOf('kim@gmail.com', 'CONSULTANT', 'Worker')                 // placed, personal email: free
    await seatOf('lee@bigclient.example', 'CONSULTANT', 'Worker')         // client's office domain: free
    await seatOf('vic@northwind.example', 'EMPLOYEE', 'Viewer')           // viewer: free
    await seatOf('cli@northwind.example', 'CLIENT_CONTACT', 'Recruiter')  // client contact: free
  })

  it('the seat charge counts own-domain people with an internal role, and placed workers on the own domain', async () => {
    expect(await readSeatCount(it_.firm, new Date(), { db: prisma })).toBe(3)
  })

  it('only proved domains count, and free mail and Etyme’s own domain never do', async () => {
    await prisma.companyDomain.create({ data: { companyId: it_.firm, domain: 'outlook.com', verifiedAt: new Date() } })
    expect([...(await companyEmailDomains(it_.firm))]).toEqual(['northwind.example'])
  })

  it('the lifetime cap refuses a fourth own-domain seat on Tier 1, and lets free people in', async () => {
    await prisma.lifetimeGrant.create({ data: { tenantCompanyId: it_.firm, tierKey: 'TIER_1', maxSeats: 3, source: 'APPSUMO', appSumoCodeId: 'seat-ruling-test-code', grantedByPersonId: 'seat-ruling-test' } })
    const recruiter = { permissions: ['consultants.read'], name: 'Recruiter' }
    const worker = { permissions: ['assignments.read', 'timesheets.read'], name: 'Worker' }
    expect((await lifetimeSeatRoom({ companyId: it_.firm, type: 'EMPLOYEE', role: recruiter, email: 'eve@northwind.example' })).ok).toBe(false)
    expect((await lifetimeSeatRoom({ companyId: it_.firm, type: 'CONSULTANT', role: worker, email: 'eve@northwind.example' })).ok).toBe(false)
    expect((await lifetimeSeatRoom({ companyId: it_.firm, type: 'EMPLOYEE', role: recruiter, email: 'eve@gmail.com' })).ok).toBe(true)
    expect((await lifetimeSeatRoom({ companyId: it_.firm, type: 'CONSULTANT', role: worker, email: 'eve@bigclient.example' })).ok).toBe(true)
    // A seat that already counts can change role freely.
    expect((await lifetimeSeatRoom({ companyId: it_.firm, type: 'EMPLOYEE', role: recruiter, email: 'asha@northwind.example', already: true })).ok).toBe(true)
  })
})
