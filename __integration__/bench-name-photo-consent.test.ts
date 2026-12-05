import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, resetDatabase, prisma } from './harness'
import { GET, PATCH } from '@/app/api/me/show-on-page/route'
import { cardIdentity } from '@/lib/consultant-portfolio/show-on-page'

/**
 * Her name and photo on a firm's public page, set on her own page
 * (record 158, "Also ruled"; record 151). One person on two firms'
 * benches; the Owner of one firm tries to set it for her.
 */

const HER = 'rosa@show-consent.example'
const OWNER = 'owner@firm-a.example'
let a = ''
let b = ''

const patch = (email: string, body: unknown) => {
  as(email)
  return PATCH(req('PATCH', '/api/me/show-on-page', body)).then(json)
}

const cardOn = async (firmId: string, listingId: string) => {
  const l = await prisma.benchListing.findUniqueOrThrow({
    where: { id: listingId },
    select: { companyId: true, state: true, revokedAt: true, showNameOnPageAt: true, showPhotoOnPageAt: true,
      consultant: { select: { photoUrl: true, person: { select: { name: true } } } } },
  })
  return cardIdentity(firmId, l, { name: l.consultant.person.name, photoUrl: l.consultant.photoUrl })
}

beforeAll(async () => {
  await resetDatabase()
  const firmA = await prisma.company.create({ data: { name: 'Firm A Staffing', slug: 'show-a', kind: 'VENDOR', currency: 'USD' } })
  const firmB = await prisma.company.create({ data: { name: 'Firm B Staffing', slug: 'show-b', kind: 'VENDOR', currency: 'USD' } })
  const person = await prisma.person.create({ data: { name: 'Rosa Ibarra', primaryEmail: HER } })
  await prisma.person.create({ data: { name: 'Owen Owner', primaryEmail: OWNER } })
  const profile = await prisma.consultantProfile.create({ data: { personId: person.id, skills: ['Wound care'] } })
  a = (await prisma.benchListing.create({ data: { consultantId: profile.id, companyId: firmA.id, tier: 'MARKETING', showInMatches: true } })).id
  b = (await prisma.benchListing.create({ data: { consultantId: profile.id, companyId: firmB.id, tier: 'MARKETING', showInMatches: true } })).id
}, 180_000)

describe('her name and photo on a firm’s page are hers to show', () => {
  it('both are off until she says yes', async () => {
    as(HER)
    const r = await json(await GET(req('GET', '/api/me/show-on-page')))
    expect(r.status).toBe(200)
    expect(r.body.data.firms.every((f: any) => !f.showName && !f.showPhoto)).toBe(true)
    expect(r.body.data.firms.map((f: any) => f.nameLabel)).toContain('Show my name on Firm A Staffing’s page')
    const listing = await prisma.benchListing.findUniqueOrThrow({ where: { id: a } })
    expect(await cardOn(listing.companyId, a)).toEqual({ name: null, photoUrl: null })
  })

  it('a bench card shows a name only with her own yes for that firm', async () => {
    const r = await patch(HER, { listingId: a, what: 'NAME', on: true })
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const firmA = (await prisma.benchListing.findUniqueOrThrow({ where: { id: a } })).companyId
    expect((await cardOn(firmA, a)).name).toBe('Rosa Ibarra')
    const row = await prisma.automationLog.findFirst({ where: { companyId: firmA, action: 'BENCH_CONSENT_GIVEN' }, orderBy: { at: 'desc' } })
    expect((row!.payload as any).said).toBe('SHOW_NAME_ON_PAGE')
  })

  it('her consent for one firm shows nothing on another firm’s page', async () => {
    const firmB = (await prisma.benchListing.findUniqueOrThrow({ where: { id: b } })).companyId
    expect(await cardOn(firmB, b)).toEqual({ name: null, photoUrl: null })
    const firmA = (await prisma.benchListing.findUniqueOrThrow({ where: { id: a } })).companyId
    expect((await cardOn(firmB, a)).name).toBeNull()
    expect(firmA).not.toBe(firmB)
  })

  it('a photo shows only with its own yes', async () => {
    const firmA = (await prisma.benchListing.findUniqueOrThrow({ where: { id: a } })).companyId
    expect((await patch(HER, { listingId: a, what: 'PHOTO', on: true })).status).toBe(409)
    expect((await patch(HER, { photoUrl: 'https://photos.example/rosa.jpg' })).status).toBe(200)
    expect((await cardOn(firmA, a)).photoUrl).toBeNull()
    expect((await patch(HER, { listingId: a, what: 'PHOTO', on: true })).status).toBe(200)
    expect((await cardOn(firmA, a)).photoUrl).toBe('https://photos.example/rosa.jpg')
  })

  it('withdrawing her yes removes the name from the page', async () => {
    const r = await patch(HER, { listingId: a, what: 'NAME', on: false })
    expect(r.status).toBe(200)
    const firmA = (await prisma.benchListing.findUniqueOrThrow({ where: { id: a } })).companyId
    expect((await cardOn(firmA, a)).name).toBeNull()
    const row = await prisma.automationLog.findFirst({ where: { companyId: firmA, action: 'BENCH_CONSENT_DECLINED' } })
    expect((row!.payload as any).said).toBe('HIDE_NAME_ON_PAGE')
  })

  it('a firm, an Admin or the Owner cannot set her consent, and the refusal is logged', async () => {
    const before = await prisma.accessLog.count({ where: { allowed: false } })
    const r = await patch(OWNER, { listingId: a, what: 'NAME', on: true })
    expect(r.status).toBe(403)
    expect(r.body.error.message).toContain('Only the person')
    expect(await prisma.accessLog.count({ where: { allowed: false } })).toBe(before + 1)
    expect((await prisma.benchListing.findUniqueOrThrow({ where: { id: a } })).showNameOnPageAt).toBeNull()
  })
})
