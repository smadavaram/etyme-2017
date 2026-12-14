import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, freshWorld } from './harness'
import { readSeatCount } from '@/lib/money/billing-db'
import { lifetimeSeatRoom } from '@/lib/money/appsumo-db'
import { companyEmailDomains } from '@/lib/money/seat-rows'

/**
 * Owner ruling, 2026-12-13: an employee on a company email is billed like
 * staff, in the seat charge and in the lifetime plan's seat cap alike. Every
 * name here is made up; nothing charges or pays.
 */
const it_: Record<string, any> = {}

async function seatOf(email: string, type: string, role: string | null) {
  const p = await prisma.person.create({ data: { primaryEmail: email, name: email.split('@')[0] }, select: { id: true } })
  await prisma.context.create({ data: { personId: p.id, companyId: it_.firm, type: type as any, roleId: role ? it_.roles[role] : null, grantReason: 'seat ruling test' } })
}

describe('company-email employees count as seats', () => {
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
    await prisma.companyDomain.create({ data: { companyId: it_.firm, domain: 'northwind.example' } })
    await seatOf('ravi@gmail.com', 'EMPLOYEE', 'Recruiter')          // staff with a desk: counts
    await seatOf('asha@northwind.example', 'EMPLOYEE', 'Member')     // company email, no desk: counts (the ruling)
    await seatOf('ben@us.northwind.example', 'EMPLOYEE', null)       // company subdomain, no role: counts
    await seatOf('dee@gmail.com', 'EMPLOYEE', 'Member')              // personal email, no desk: free
    await seatOf('kai@northwind.example', 'EMPLOYEE', 'Worker')      // placed worker: free
    await seatOf('vic@northwind.example', 'EMPLOYEE', 'Viewer')      // viewer: free
    await seatOf('con@northwind.example', 'CONSULTANT', null)        // consultant: free
    await seatOf('cli@northwind.example', 'CLIENT_CONTACT', null)    // client contact: free
  })

  it('the seat charge counts staff and company-email employees, and nobody else', async () => {
    expect(await readSeatCount(it_.firm, new Date(), { db: prisma })).toBe(3)
  })

  it('free mail and Etyme’s own domain are never a firm’s email', async () => {
    await prisma.companyDomain.create({ data: { companyId: it_.firm, domain: 'outlook.com' } })
    expect([...(await companyEmailDomains(it_.firm))]).toEqual(['northwind.example'])
  })

  it('the lifetime cap refuses a fourth company-email employee on Tier 1', async () => {
    await prisma.lifetimeGrant.create({ data: { tenantCompanyId: it_.firm, tierKey: 'TIER_1', maxSeats: 3, source: 'APPSUMO', appSumoCodeId: 'seat-ruling-test-code', grantedByPersonId: 'seat-ruling-test' } })
    const member = { permissions: [] as string[], name: 'Member' }
    const full = await lifetimeSeatRoom({ companyId: it_.firm, type: 'EMPLOYEE', role: member, email: 'eve@northwind.example' })
    expect(full.ok).toBe(false)
    // Free seats still start on a full plan.
    expect((await lifetimeSeatRoom({ companyId: it_.firm, type: 'EMPLOYEE', role: member, email: 'eve@gmail.com' })).ok).toBe(true)
    expect((await lifetimeSeatRoom({ companyId: it_.firm, type: 'EMPLOYEE', role: { permissions: ['assignments.read', 'timesheets.read'], name: 'Worker' }, email: 'eve@northwind.example' })).ok).toBe(true)
    // A seat that already counts can change role freely.
    expect((await lifetimeSeatRoom({ companyId: it_.firm, type: 'EMPLOYEE', role: member, email: 'asha@northwind.example', already: true })).ok).toBe(true)
  })
})
