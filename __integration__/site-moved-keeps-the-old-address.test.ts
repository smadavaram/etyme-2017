import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, resetDatabase } from './harness'
import { GET as sites, POST as addSite, PATCH as editSite, DELETE as deleteSite } from '@/app/api/settings/locations/route'
import { jobSiteDefaults } from '@/lib/sites'
import { MOVED_NEEDS_A_NEW_ADDRESS } from '@/lib/site-rules'

/**
 * A company's branches and a branch that moves (owner, 2026-12-13).
 *
 * "A company can carry more than one address with one marked primary, and
 * the primary is the default everywhere." "Company having multiple
 * addresses mean branch." "Unless sometimes company switches the address."
 *
 * A branch is a site, and sites were built before the ruling; the first
 * group proves the ruling against them as they stand. The second is what
 * the ruling added: a site that moves keeps its old address as a past
 * address and stays one site.
 */

const OWNER = 'owner@pine-row-talent.test'
const OTHER = 'owner@northlight-staffing.test'
const s: Record<string, string> = {}

const firmWithOwner = async (key: string, name: string, slug: string, email: string) => {
  const co = await prisma.company.create({ data: { name, slug, kind: 'VENDOR', currency: 'USD', country: 'US', domain: `${slug}.test`, claimedAt: new Date() } })
  const role = await prisma.role.create({ data: { companyId: co.id, name: 'Owner', permissions: ['*'] } })
  const p = await prisma.person.create({ data: { name: `${name} owner`, primaryEmail: email } })
  await prisma.context.create({ data: { personId: p.id, companyId: co.id, type: 'EMPLOYEE', roleId: role.id } })
  s[key] = co.id
  s[`${key}Owner`] = p.id
}

const add = async (body: Record<string, unknown>) => json(await addSite(req('POST', '/api/settings/locations', body)))
const edit = async (body: Record<string, unknown>) => json(await editSite(req('PATCH', '/api/settings/locations', body)))
const read = async () => (await json(await sites(req('GET', '/api/settings/locations')))).body.data.sites as any[]
const primaries = (companyId: string) => prisma.companyLocation.findMany({ where: { companyId, isPrimary: true }, select: { id: true, name: true } })
const past = (locationId: string) => prisma.sitePastAddress.findMany({ where: { locationId }, orderBy: { leftAt: 'asc' } })

beforeAll(async () => {
  await resetDatabase()
  await firmWithOwner('pine', 'Pine Row Talent', 'pine-row-talent', OWNER)
  await firmWithOwner('north', 'Northlight Staffing', 'northlight-staffing', OTHER)
}, 120_000)

describe('a company carries several branches, one of them primary', () => {
  it('a company can add a head office and two branches, each with its own address', async () => {
    as(OWNER)
    const hq = await add({ name: 'Denver head office', address: '1200 Larimer Street', city: 'Denver', state: 'CO', postalCode: '80204', isPrimary: true })
    const b1 = await add({ name: 'Austin branch', address: '55 Congress Avenue', city: 'Austin', state: 'TX', postalCode: '78701' })
    const b2 = await add({ name: 'Tampa branch', address: '9 Bay Street', city: 'Tampa', state: 'FL', postalCode: '33602' })
    expect([hq.status, b1.status, b2.status]).toEqual([201, 201, 201])
    s.hq = hq.body.data.location.id; s.austin = b1.body.data.location.id; s.tampa = b2.body.data.location.id
    const all = await read()
    expect(all.map((x) => x.name).sort()).toEqual(['Austin branch', 'Denver head office', 'Tampa branch'])
    expect(all.find((x) => x.id === s.austin)).toMatchObject({ address: '55 Congress Avenue', city: 'Austin', isPrimary: false, pastAddresses: [] })
  })

  it('exactly one branch is primary', async () => {
    expect((await primaries(s.pine)).map((p) => p.name)).toEqual(['Denver head office'])
  })

  it('a job with no site picked opens at the primary branch', async () => {
    const d = await jobSiteDefaults(s.pine, null)
    expect(d.site?.id).toBe(s.hq)
  })

  it('making another branch primary moves the mark, and the default with it', async () => {
    as(OWNER)
    const r = await edit({ id: s.austin, isPrimary: true })
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect((await primaries(s.pine)).map((p) => p.name)).toEqual(['Austin branch'])
    expect((await jobSiteDefaults(s.pine, null)).site?.id).toBe(s.austin)
  })

  it('the primary branch cannot be unmarked and leave the company with none', async () => {
    as(OWNER)
    const r = await edit({ id: s.austin, isPrimary: false })
    expect(r.status).toBe(409)
    expect(r.body.error).toMatchObject({
      code: 'PRIMARY_NEEDS_ANOTHER',
      message: 'Austin branch is your primary site. Make another site primary instead, so a new job always has a site to open at.',
    })
    expect((await primaries(s.pine)).map((p) => p.name)).toEqual(['Austin branch'])
  })

  it('unmarking a branch that is not primary changes nothing and is not refused', async () => {
    as(OWNER)
    const r = await edit({ id: s.tampa, isPrimary: false })
    expect(r.status).toBe(200)
    expect((await primaries(s.pine)).map((p) => p.name)).toEqual(['Austin branch'])
  })
})

describe('a branch that moves keeps its old address as a past address', () => {
  it('a new address saved as a move keeps the old one, in the same write', async () => {
    as(OWNER)
    const r = await edit({ id: s.tampa, address: '400 Harbor Way', city: 'Tampa', state: 'FL', postalCode: '33605', moved: true })
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data.said).toBe('Tampa branch moved. Its old address, 9 Bay Street, Tampa, FL 33602, is kept as a past address.')
    expect(r.body.data.location).toMatchObject({ address: '400 Harbor Way', postalCode: '33605' })
    const rows = await past(s.tampa)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ address: '9 Bay Street', city: 'Tampa', state: 'FL', postalCode: '33602', country: 'US', keptById: s.pineOwner })
  })

  it('a move makes no new branch: the company still has three sites', async () => {
    expect(await prisma.companyLocation.count({ where: { companyId: s.pine } })).toBe(3)
  })

  it('the Sites screen reads the past address under the branch, with the day it was left', async () => {
    as(OWNER)
    const tampa = (await read()).find((x) => x.id === s.tampa)
    expect(tampa.address).toBe('400 Harbor Way')
    expect(tampa.pastAddresses).toHaveLength(1)
    expect(tampa.pastAddresses[0]).toMatchObject({ address: '9 Bay Street', postalCode: '33602' })
    expect(Number.isNaN(Date.parse(tampa.pastAddresses[0].leftAt))).toBe(false)
  })

  it('a second move keeps both, newest first on the screen', async () => {
    as(OWNER)
    const r = await edit({ id: s.tampa, address: '18 Channel Drive', postalCode: '33606', moved: true })
    expect(r.status).toBe(200)
    const tampa = (await read()).find((x) => x.id === s.tampa)
    expect(tampa.pastAddresses.map((p: any) => p.address)).toEqual(['400 Harbor Way', '9 Bay Street'])
  })

  it('a correction, saved without the word "moved", keeps nothing', async () => {
    as(OWNER)
    const r = await edit({ id: s.hq, address: '1200 Larimer St' })
    expect(r.status).toBe(200)
    expect(r.body.data.said).toBeUndefined()
    expect(await past(s.hq)).toHaveLength(0)
  })

  it('a move with the same address is refused in a sentence, and nothing is saved', async () => {
    as(OWNER)
    const before = await prisma.companyLocation.findUniqueOrThrow({ where: { id: s.hq } })
    const r = await edit({ id: s.hq, name: 'Renamed in the same save', address: '1200 LARIMER ST', moved: true })
    expect(r.status).toBe(422)
    expect(r.body.error).toMatchObject({ code: 'VALIDATION', field: 'moved', message: MOVED_NEEDS_A_NEW_ADDRESS })
    const after = await prisma.companyLocation.findUniqueOrThrow({ where: { id: s.hq } })
    expect(after.name).toBe(before.name)
    expect(await past(s.hq)).toHaveLength(0)
  })

  it('a move from no address at all saves the new one and keeps no empty past address', async () => {
    as(OWNER)
    const made = await add({ name: 'Remote desk-free hub' })
    const r = await edit({ id: made.body.data.location.id, address: '2 Pearl Street', city: 'Boulder', state: 'CO', moved: true })
    expect(r.status).toBe(200)
    expect(r.body.data.said).toBeUndefined()
    expect(await past(made.body.data.location.id)).toHaveLength(0)
    s.hub = made.body.data.location.id
  })

  it('moving the primary branch leaves it primary', async () => {
    as(OWNER)
    const r = await edit({ id: s.austin, address: '700 Lamar Boulevard', moved: true })
    expect(r.status).toBe(200)
    expect((await primaries(s.pine)).map((p) => p.name)).toEqual(['Austin branch'])
    expect((await past(s.austin)).map((p) => p.address)).toEqual(['55 Congress Avenue'])
  })

  it('another firm cannot move this firm’s branch, and no past address is written', async () => {
    as(OTHER)
    const r = await edit({ id: s.tampa, address: '1 Stranger Road', moved: true })
    expect(r.status).toBe(403)
    expect(r.body.error.code).toBe('NOT_YOUR_SITES')
    expect(await past(s.tampa)).toHaveLength(2)
    expect((await prisma.companyLocation.findUniqueOrThrow({ where: { id: s.tampa } })).address).toBe('18 Channel Drive')
  })

  it('another firm reads none of this firm’s past addresses', async () => {
    as(OTHER)
    expect(await read()).toEqual([])
  })

  it('removing a branch removes its past addresses with it', async () => {
    as(OWNER)
    const r = await json(await deleteSite(req('DELETE', `/api/settings/locations?id=${s.tampa}`)))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(await past(s.tampa)).toHaveLength(0)
  })
})
