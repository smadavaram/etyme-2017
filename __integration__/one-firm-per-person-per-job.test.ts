import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, freshWorld } from './harness'
import { takeHold, endHold, maySubmit, clientOf } from '@/lib/holds'

/**
 * Whole-app item 514: one firm represents a person per job, and a second
 * submission is blocked, across firms, on a requirement shared to more
 * than one supplier.
 *
 * The rule lives in representation.ts and holds.ts. What was never proved
 * on the database is the case it exists for: one client shares one role
 * with two suppliers, both have the same person on their bench, and both
 * press submit. The first takes the hold; the second is refused without
 * learning who holds her; once the first lets go, the second may go.
 */

const s: Record<string, any> = {}

beforeAll(async () => {
  await freshWorld()
  const firms = await prisma.company.findMany({ where: { kind: { not: 'CLIENT' } }, orderBy: { id: 'asc' }, take: 2, select: { id: true } })
  const client = await prisma.company.create({ data: { name: 'Larkspur Health', slug: `larkspur-health-${Date.now()}`, kind: 'CLIENT' }, select: { id: true } })
  const profile = await prisma.consultantProfile.findFirstOrThrow({ orderBy: { id: 'asc' }, select: { id: true, personId: true } })
  if (firms.length < 2) throw new Error('The seeded world holds fewer than two supplier firms.')
  s.a = firms[0].id
  s.b = firms[1].id
  s.client = client.id
  s.person = profile.personId
  // Both suppliers have her on their bench, by her own grant.
  for (const companyId of [s.a, s.b]) {
    const has = await prisma.benchListing.findFirst({ where: { consultantId: profile.id, companyId }, select: { id: true } })
    if (has) await prisma.benchListing.update({ where: { id: has.id }, data: { revokedAt: null, askFirst: false, state: 'GRANTED' } })
    else await prisma.benchListing.create({ data: { consultantId: profile.id, companyId, tier: 'RETAINED', askFirst: false, state: 'GRANTED' } })
  }
  // The shared role: raised by the client, the same key for every supplier.
  s.key = clientOf({ companyId: s.client, endClientCompanyId: null })
  await prisma.representation.deleteMany({ where: { personId: s.person, clientCompanyId: s.key } })
})

describe('one firm represents a person per job, across firms', () => {
  it('gives the first supplier the hold', async () => {
    const before = await maySubmit({ personId: s.person, companyId: s.a, clientCompanyId: s.key })
    expect(before.ok).toBe(true)
    s.held = await takeHold({ personId: s.person, companyId: s.a, clientCompanyId: s.key })
    expect(s.held).not.toBeNull()
  })

  it('refuses the second supplier on the same shared role, and never names the first', async () => {
    const verdict = await maySubmit({ personId: s.person, companyId: s.b, clientCompanyId: s.key })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('HELD_ELSEWHERE')
    const firstName = (await prisma.company.findUniqueOrThrow({ where: { id: s.a }, select: { name: true } })).name
    expect(verdict.message).not.toContain(firstName)
    // The database refuses it too, even if a route skipped the check.
    expect(await takeHold({ personId: s.person, companyId: s.b, clientCompanyId: s.key })).toBeNull()
  })

  it('lets the first supplier submit her again at the same client', async () => {
    const again = await maySubmit({ personId: s.person, companyId: s.a, clientCompanyId: s.key })
    expect(again.ok && again.alreadyHeld).toBe(true)
  })

  it('frees her for the second supplier the moment the first lets go', async () => {
    await endHold(s.held.id, 'The client said no.', 'CLIENT', 'DECLINED')
    const verdict = await maySubmit({ personId: s.person, companyId: s.b, clientCompanyId: s.key })
    expect(verdict.ok).toBe(true)
    expect(await takeHold({ personId: s.person, companyId: s.b, clientCompanyId: s.key })).not.toBeNull()
  })
})
