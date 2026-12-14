import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, freshWorld } from './harness'
import { tenantIsReadOnly } from '@/lib/tenant-state'
import { readSeatCount } from '@/lib/money/billing-db'
import { seatAsMember } from '@/lib/seat-member'
import { provision } from '@/lib/identity/provision'
import { lifetimeSeatRoom } from '@/lib/money/appsumo-db'

/**
 * A lifetime plan holds on every door (Fable review, 2026-12-14): the firm
 * is never turned read-only by the 60-day clock, and no door seats one more
 * team member than the plan covers. A seat needs the firm's own domain AND
 * an internal role (owner ruling, 2026-12-14), so a colleague who joins as
 * Member is seated free and the limit bites when a role is given. Every
 * name here is made up.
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

  it('three colleagues on the firm’s own domain with a role fill the Tier 1 plan', async () => {
    const recruiter = (await prisma.role.create({ data: { companyId: it_.life, name: 'Recruiter', permissions: ['consultants.read'] } })).id
    it_.recruiter = recruiter
    for (const who of ['ada', 'bo', 'cy']) {
      await prisma.context.create({ data: { personId: await person(`${who}@harrowgate.example`), companyId: it_.life, type: 'EMPLOYEE', roleId: recruiter } })
    }
    expect(await readSeatCount(it_.life, new Date(), { db: prisma })).toBe(3)
  })

  it('a fourth colleague joining on the domain as Member is seated free: Member holds no role, so no seat is taken', async () => {
    const dee = await person('dee@harrowgate.example')
    expect((await seatAsMember(dee, it_.life)).ok).toBe(true)
    expect(await readSeatCount(it_.life, new Date(), { db: prisma })).toBe(3)
  })

  it('giving that colleague a role is refused on a full plan, in the plan’s own words', async () => {
    const room = await lifetimeSeatRoom({ companyId: it_.life, type: 'EMPLOYEE', role: { name: 'Recruiter', permissions: ['consultants.read'] }, email: 'dee@harrowgate.example' })
    expect(room).toMatchObject({ ok: false })
    expect((room as { says: string }).says).toMatch(/covers up to 3 team seats/)
  })

  it('the firm’s directory seats a colleague as Member without passing the limit', async () => {
    const got = await provision({ companyId: it_.life, identityProviderId: null, issuer: 'https://idp.harrowgate.example', subject: 'eve-1', email: 'eve@harrowgate.example', name: 'Eve', source: 'SCIM', surface: 'SCIM' })
    expect(got).toMatchObject({ ok: true })
    expect(await readSeatCount(it_.life, new Date(), { db: prisma })).toBe(3)
  })

  it('a firm with no lifetime plan seats every colleague who joins; none is a seat until given a role', async () => {
    for (const who of ['ada', 'bo', 'cy', 'dee']) expect((await seatAsMember(await person(`${who}@pinewick.example`), it_.monthly)).ok).toBe(true)
    expect(await readSeatCount(it_.monthly, new Date(), { db: prisma })).toBe(0)
  })
})
