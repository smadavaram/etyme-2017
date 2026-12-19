import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { POST as grant } from '@/app/api/access/route'
import { POST as invite } from '@/app/api/access/invite/route'
import { GET as readPlan, POST as redeem } from '@/app/api/settings/billing/lifetime/route'
import { POST as loadCodes } from '@/app/api/billing/appsumo-codes/route'
import { loadAppSumoCodes, redeemAppSumoCode } from '@/lib/money/appsumo-db'
import { chargeSeatMonth, readSeatCount } from '@/lib/money/billing-db'
import { REDEEM_WORDS } from '@/lib/money/appsumo'

/**
 * AppSumo redemption on a real Postgres (Pax, 2026-12-13): a buyer's code
 * gives their firm the matching lifetime tier exactly once, a partner who
 * sold it is carried on the record, and seat 26 can't start on the lifetime
 * plan. Every name is made up; nothing here charges or pays.
 */
const D = '@demo.etyme.local'
const OWNER = `world-brightmoor${D}`
const MEMBER = 'lena@brightmoor.demo.etyme.local'
const it_: Record<string, any> = {}

async function firm(slug: string) {
  return (await prisma.company.create({ data: { name: slug, slug, kind: 'VENDOR', claimedAt: new Date() } })).id
}

describe('an AppSumo buyer redeems a code for a lifetime plan', () => {
  beforeAll(async () => {
    await freshWorld()
    it_.firm = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-brightmoor' }, select: { id: true } })).id
    it_.ownerId = (await prisma.person.findUniqueOrThrow({ where: { primaryEmail: OWNER }, select: { id: true } })).id
    const roles = await prisma.role.findMany({ where: { companyId: it_.firm }, select: { id: true, name: true } })
    it_.roles = Object.fromEntries(roles.map((r) => [r.name, r.id]))
    const p = await prisma.person.create({ data: { primaryEmail: MEMBER, name: 'Lena Moss' }, select: { id: true } })
    await prisma.context.create({ data: { personId: p.id, companyId: it_.firm, type: 'EMPLOYEE', roleId: it_.roles['Member'], grantReason: 'Joined on the domain' } })
    it_.partner = await prisma.affiliate.create({ data: { kind: 'PERSON', name: 'Ravi Partner', contactEmail: 'ravi@partner.example', code: 'ravi', createdByPersonId: it_.ownerId } })
    expect(await loadAppSumoCodes({ batch: '2026-12-13 house', tierKey: 'TIER_3', codes: ['AS-T3-0001', 'AS-T3-0002', 'AS-T3-0003', 'as-t3-0004 '], netCents: 11940, byPersonId: it_.ownerId, staff: true })).toEqual({ ok: true, added: 4, alreadyLoaded: 0 })
    expect(await loadAppSumoCodes({ batch: '2026-12-13 ravi', tierKey: 'TIER_2', codes: ['AS-T2-RAVI'], netCents: 5940, partnerCode: 'Ravi', byPersonId: it_.ownerId, staff: true })).toMatchObject({ ok: true, added: 1 })
    expect(await loadAppSumoCodes({ batch: '2026-12-13 small', tierKey: 'TIER_1', codes: ['AS-T1-0001', 'AS-T1-0002'], byPersonId: it_.ownerId, staff: true })).toMatchObject({ ok: true, added: 2 })
  }, 240_000)

  it('loading a code twice keeps the first and counts the second, and only Etyme staff load codes', async () => {
    expect(await loadAppSumoCodes({ batch: 'again', tierKey: 'TIER_3', codes: ['AS-T3-0001'], byPersonId: it_.ownerId, staff: true })).toEqual({ ok: true, added: 0, alreadyLoaded: 1 })
    expect((await prisma.appSumoCode.findUniqueOrThrow({ where: { code: 'AS-T3-0001' } })).batch).toBe('2026-12-13 house')
    as(OWNER)
    const r = await json(await loadCodes(req('POST', '/api/billing/appsumo-codes', { batch: 'x', tierKey: 'TIER_3', codes: ['AS-OWNER-0001'] })))
    expect(r.status).toBe(403)
    expect(await prisma.appSumoCode.count({ where: { code: 'AS-OWNER-0001' } })).toBe(0)
  })

  it('an invalid code gets a plain, kind refusal and nothing is written', async () => {
    as(OWNER)
    const r = await json(await redeem(req('POST', '/api/settings/billing/lifetime', { code: 'NOT-A-REAL-CODE' })))
    expect(r.status).toBe(422)
    expect(r.body.error.message).toBe(REDEEM_WORDS.notFound)
    expect(await prisma.lifetimeGrant.count({ where: { tenantCompanyId: it_.firm } })).toBe(0)
  })

  it('a seat that is not the Owner is refused, and the code stays unused', async () => {
    as(MEMBER)
    const r = await json(await redeem(req('POST', '/api/settings/billing/lifetime', { code: 'AS-T3-0001' })))
    // A Member is refused Plan & billing at the door; any other seat that is not the Owner is refused by the route.
    expect(r.status).toBe(403)
    expect((await prisma.appSumoCode.findUniqueOrThrow({ where: { code: 'AS-T3-0001' } })).redeemedAt).toBeNull()
  })

  it('a valid code redeems: the firm gets Tier 3 for life, up to 25 team seats, and the code is marked used', async () => {
    as(OWNER)
    const r = await json(await redeem(req('POST', '/api/settings/billing/lifetime', { code: ' as-t3-0001 ' })))
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    expect(r.body.data.says).toBe('Code redeemed. Your firm has Tier 3 for life, for up to 25 team seats.')
    expect(await prisma.lifetimeGrant.findUniqueOrThrow({ where: { tenantCompanyId: it_.firm } })).toMatchObject({ tierKey: 'TIER_3', maxSeats: 25, source: 'APPSUMO', affiliateId: null, netCents: 11940, grantedByPersonId: it_.ownerId })
    expect(await prisma.appSumoCode.findUniqueOrThrow({ where: { code: 'AS-T3-0001' } })).toMatchObject({ redeemedByCompanyId: it_.firm, redeemedByPersonId: it_.ownerId })
    const plan = await json(await readPlan(req('GET', '/api/settings/billing/lifetime')))
    expect(plan.body.data.plan).toMatchObject({ tierKey: 'TIER_3', maxSeats: 25 })
    expect(plan.body.data.mayRedeem).toBe(false)
    expect(JSON.stringify(plan.body)).not.toMatch(/\b60\b|free days/i)
  })

  it('a code already redeemed is refused, for another firm too, and nothing changes', async () => {
    const other = await firm('appsumo-other-firm')
    const got = await redeemAppSumoCode({ companyId: other, typedCode: 'AS-T3-0001', byPersonId: it_.ownerId }, prisma)
    expect(got).toEqual({ ok: false, code: 'USED', says: REDEEM_WORDS.used })
    expect(await prisma.lifetimeGrant.count({ where: { tenantCompanyId: other } })).toBe(0)
    expect((await prisma.appSumoCode.findUniqueOrThrow({ where: { code: 'AS-T3-0001' } })).redeemedByCompanyId).toBe(it_.firm)
  })

  it('a second code for a firm that already has a lifetime plan is refused and stays good: codes don’t add together', async () => {
    as(OWNER)
    const r = await json(await redeem(req('POST', '/api/settings/billing/lifetime', { code: 'AS-T3-0002' })))
    expect(r.status).toBe(422)
    expect(r.body.error.message).toBe(REDEEM_WORDS.alreadyLifetime)
    expect((await prisma.appSumoCode.findUniqueOrThrow({ where: { code: 'AS-T3-0002' } })).redeemedAt).toBeNull()
    expect(await prisma.lifetimeGrant.findUniqueOrThrow({ where: { tenantCompanyId: it_.firm } })).toMatchObject({ maxSeats: 25 })
  })

  it('two firms redeeming one code at the same moment: one gets it, the other is told it is used', async () => {
    const [a, b] = [await firm('appsumo-race-a'), await firm('appsumo-race-b')]
    const both = await Promise.all([a, b].map((companyId) => redeemAppSumoCode({ companyId, typedCode: 'AS-T3-0003', byPersonId: it_.ownerId }, prisma)))
    expect(both.filter((x) => x.ok)).toHaveLength(1)
    expect(both.find((x) => !x.ok)).toMatchObject({ code: 'USED' })
    expect(await prisma.lifetimeGrant.count({ where: { tenantCompanyId: { in: [a, b] } } })).toBe(1)
  })

  it('a code sold through a partner carries the partner and the net Etyme received, and the firm is attributed with source APPSUMO', async () => {
    const f = await firm('appsumo-partner-firm')
    const got = await redeemAppSumoCode({ companyId: f, typedCode: 'AS-T2-RAVI', byPersonId: it_.ownerId }, prisma)
    expect(got).toMatchObject({ ok: true, grant: { tierKey: 'TIER_2', maxSeats: 10, affiliateId: it_.partner.id, netCents: 5940 } })
    expect(await prisma.affiliateAttribution.findUniqueOrThrow({ where: { tenantCompanyId: f } })).toMatchObject({ affiliateId: it_.partner.id, source: 'APPSUMO', referralFirstBp: 3000, referralFirstMonths: 24, referralAfterBp: 1500 })
  })

  it('a buyer may type the partner who sent them; an unknown partner code is refused and the code stays unused', async () => {
    const f = await firm('appsumo-typed-partner')
    expect(await redeemAppSumoCode({ companyId: f, typedCode: 'AS-T1-0001', partnerCode: 'nobody', byPersonId: it_.ownerId }, prisma)).toMatchObject({ ok: false, code: 'PARTNER_NOT_FOUND' })
    expect((await prisma.appSumoCode.findUniqueOrThrow({ where: { code: 'AS-T1-0001' } })).redeemedAt).toBeNull()
    expect(await redeemAppSumoCode({ companyId: f, typedCode: 'AS-T1-0001', partnerCode: ' Ravi ', byPersonId: it_.ownerId }, prisma)).toMatchObject({ ok: true, grant: { tierKey: 'TIER_1', maxSeats: 3, affiliateId: it_.partner.id } })
    expect((await prisma.affiliateAttribution.findUniqueOrThrow({ where: { tenantCompanyId: f } })).source).toBe('APPSUMO')
  })

  it('a code with no partner leaves the firm unattributed: the house sale is not written as an activation', async () => {
    expect(await prisma.affiliateAttribution.count({ where: { tenantCompanyId: it_.firm, source: 'APPSUMO' } })).toBe(0)
  })

  it('a lifetime firm owes no seat month: its seats are bought', async () => {
    const got = await chargeSeatMonth({ companyId: it_.firm, monthStart: new Date('2027-03-01T00:00:00Z'), monthEnd: new Date('2027-04-01T00:00:00Z') }, { db: prisma })
    expect(got).toEqual({ ok: false, says: 'Seats and access are covered by the lifetime purchase.' })
  })
})

describe('the 25-seat limit on a lifetime plan', () => {
  // A seat needs the firm's own proved domain AND an internal role (owner
  // ruling, 2026-12-14). The seeded world sits on Etyme's own demo domain,
  // which is never a firm's, so the firm proves a domain of its own here.
  const OWN = 'brightmoor-seats.example'
  it('fills the firm to 24 team seats, leaving one Member waiting for a role', async () => {
    await prisma.companyDomain.create({ data: { companyId: it_.firm, domain: OWN, verifiedAt: new Date(), verifiedVia: 'seat limit test' } })
    const now = await readSeatCount(it_.firm, new Date(), { db: prisma })
    expect(now).toBeLessThan(24)
    for (let i = now; i < 24; i++) {
      const p = await prisma.person.create({ data: { primaryEmail: `seat${i}@${OWN}`, name: `Seat ${i}` }, select: { id: true } })
      await prisma.context.create({ data: { personId: p.id, companyId: it_.firm, type: 'EMPLOYEE', roleId: it_.roles['Recruiter'], grantReason: 'Seat for the limit test' } })
    }
    expect(await readSeatCount(it_.firm, new Date(), { db: prisma })).toBe(24)
    for (const who of ['ana', 'ben']) {
      const p = await prisma.person.create({ data: { primaryEmail: `${who}@${OWN}`, name: who }, select: { id: true } })
      it_[who] = (await prisma.context.create({ data: { personId: p.id, companyId: it_.firm, type: 'EMPLOYEE', roleId: it_.roles['Member'], grantReason: 'Joined on the domain' }, select: { id: true } })).id
    }
    expect(await readSeatCount(it_.firm, new Date(), { db: prisma })).toBe(24)
  })

  it('seat 25 starts: a Member is given a desk', async () => {
    as(OWNER)
    const r = await json(await grant(req('POST', '/api/access', { contextId: it_.ana, roleId: it_.roles['Recruiter'], days: null, reason: 'Takes the Talvern roles' })))
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    expect(await readSeatCount(it_.firm, new Date(), { db: prisma })).toBe(25)
  })

  it('seat 26 can’t start on the lifetime plan, and the screen says growing past 25 moves the firm to a monthly subscription', async () => {
    as(OWNER)
    const r = await json(await grant(req('POST', '/api/access', { contextId: it_.ben, roleId: it_.roles['Recruiter'], days: null, reason: 'Takes the Harlow roles' })))
    expect(r.status).toBe(422)
    expect(r.body.error.code).toBe('LIFETIME_SEATS_FULL')
    expect(r.body.error.message).toBe('Your lifetime plan covers up to 25 team seats, and all 25 are in use. To add more, your firm moves to a monthly subscription, where each team seat past 25 is $8 a month. Ask Etyme to set it up.')
    expect((await prisma.context.findUniqueOrThrow({ where: { id: it_.ben }, select: { role: { select: { name: true } } } })).role?.name).toBe('Member')
    expect(await readSeatCount(it_.firm, new Date(), { db: prisma })).toBe(25)
    expect(await prisma.accessLog.count({ where: { action: 'DESK_CHANGE', allowed: false, reason: { contains: 'monthly subscription' } } })).toBeGreaterThan(0)
  })

  it('an invitation with a desk is refused the same way, before anybody is created', async () => {
    as(OWNER)
    const r = await json(await invite(req('POST', '/api/access/invite', { name: 'Cora Vale', email: `cora@${OWN}`, roleId: it_.roles['Recruiter'] })))
    expect(r.status).toBe(422)
    expect(JSON.stringify(r.body)).toMatch(/monthly subscription/)
    expect(await prisma.person.count({ where: { primaryEmail: `cora@${OWN}` } })).toBe(0)
  })

  it('a seat already counted can still change role at the limit: it adds no seat', async () => {
    as(OWNER)
    const r = await json(await grant(req('POST', '/api/access', { contextId: it_.ana, roleId: it_.roles['HR'], days: null, reason: 'Moves to HR' })))
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    expect(await readSeatCount(it_.firm, new Date(), { db: prisma })).toBe(25)
  })
})
