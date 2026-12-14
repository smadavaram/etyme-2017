import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, freshWorld } from './harness'
import { tenantIsReadOnly } from '@/lib/tenant-state'
import { readSeatCount } from '@/lib/money/billing-db'
import { seatAsMember } from '@/lib/seat-member'
import { provision } from '@/lib/identity/provision'

/**
 * A lifetime plan holds on every door (Fable review, 2026-12-14): the firm
 * is never turned read-only by the 60-day clock, and no door seats one more
 * team member than the plan covers. Every name here is made up.
 */
const DAY = 86_400_000
const it_: Record<string, any> = {}

async function firmOf(slug: string, domain: string, lifetime: boolean) {
  const id = (await prisma.company.create({ data: { name: slug, slug, kind: 'VENDOR', claimedAt: new Date(), edition: 'STARTER', activatedAt: new Date(Date.now() - 70 * DAY) } })).id
  await prisma.companyDomain.create({ data: { companyId: id, domain, verifiedAt: new Date(), verifiedVia: 'OAUTH_TENANT' } })
  if (lifetime) await prisma.lifetimeGrant.create({ data: { tenantCompanyId: id, tierKey: 'TIER_1', maxSeats: 3, source: 'APPSUMO', appSumoCodeId: `code-${slug}`, grantedByPersonId: 'fable-review' } })
  return id
}

async function person(email: string) {
  return (await prisma.person.create({ data: { primaryEmail: email, name: email.split('@')[0] }, select: { id: true } })).id
}

describe('a lifetime plan holds on every door', () => {
  beforeAll(async () => {
    await freshWorld()
    it_.life = await firmOf('harrowgate-lifetime', 'harrowgate.example', true)
    it_.monthly = await firmOf('pinewick-monthly', 'pinewick.example', false)
  }, 240_000)

  it('day 70 with nothing paid: the firm with no lifetime plan is read-only, the lifetime firm is not', async () => {
    expect(await tenantIsReadOnly(it_.monthly, new Date(), {})).toBe(true)
    expect(await tenantIsReadOnly(it_.life, new Date(), {})).toBe(false)
  })

  it('three colleagues join on the firm’s own domain and fill the Tier 1 plan', async () => {
    for (const who of ['ada', 'bo', 'cy']) {
      const got = await seatAsMember(await person(`${who}@harrowgate.example`), it_.life)
      expect(got.ok).toBe(true)
    }
    expect(await readSeatCount(it_.life, new Date(), { db: prisma })).toBe(3)
  })

  it('a fourth colleague joining on the domain is refused in a sentence, gets no seat, and the refusal is on the record', async () => {
    const dee = await person('dee@harrowgate.example')
    const got = await seatAsMember(dee, it_.life)
    expect(got).toEqual({ ok: false, says: 'harrowgate-lifetime has no team seat free on its plan, so you have not joined yet. Ask its Owner to add you.' })
    expect(await prisma.context.count({ where: { personId: dee, companyId: it_.life } })).toBe(0)
    expect(await readSeatCount(it_.life, new Date(), { db: prisma })).toBe(3)
    expect(await prisma.accessLog.count({ where: { action: 'DESK_CHANGE', allowed: false, actorPersonId: dee, reason: { contains: 'covers up to 3 team seats' } } })).toBe(1)
  })

  it('the firm’s directory cannot seat a fourth either, and nobody is created', async () => {
    const got = await provision({ companyId: it_.life, identityProviderId: null, issuer: 'https://idp.harrowgate.example', subject: 'eve-1', email: 'eve@harrowgate.example', name: 'Eve', source: 'SCIM', surface: 'SCIM' })
    expect(got).toEqual({ ok: false, status: 409, says: 'Your lifetime plan, Tier 1, covers up to 3 team seats, and all 3 are in use. To add more, your firm moves to a monthly subscription. Ask Etyme to set it up.' })
    expect(await prisma.person.count({ where: { primaryEmail: 'eve@harrowgate.example' } })).toBe(0)
    expect(await prisma.externalIdentity.count({ where: { companyId: it_.life } })).toBe(0)
    expect(await readSeatCount(it_.life, new Date(), { db: prisma })).toBe(3)
  })

  it('a firm with no lifetime plan still seats every colleague who joins on its domain', async () => {
    for (const who of ['ada', 'bo', 'cy', 'dee']) expect((await seatAsMember(await person(`${who}@pinewick.example`), it_.monthly)).ok).toBe(true)
    expect(await readSeatCount(it_.monthly, new Date(), { db: prisma })).toBe(4)
  })
})
