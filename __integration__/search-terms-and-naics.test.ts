import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { GET as termsGet, PATCH as termsPatch } from '@/app/api/settings/search-terms/route'
import { GET as jobTermsGet, PATCH as jobTermsPatch } from '@/app/api/requirements/[id]/terms/route'

/**
 * Duet package 5 (docs/plans/duet-brief-2026-12-12.md, decision 212): a
 * company's search terms, NAICS codes and industries served, and a job's
 * codes, through the real routes on the seeded world. Only settings.manage
 * changes a company's; only the job's own firm sees or changes a job's; a
 * code off the list is refused by name and nothing is saved.
 */

type Seat = { id: string; companyId: string; person: { primaryEmail: string } }
const s: { owner?: Seat; narrow?: Seat; stranger?: Seat; job?: string } = {}
const seatSelect = { id: true, companyId: true, person: { select: { primaryEmail: true } } } as const
const params = (id: string) => ({ params: Promise.resolve({ id }) })

function call(seat: Seat, method: 'GET' | 'PATCH', path: string, body?: unknown) {
  as(seat.person.primaryEmail)
  return req(method, path, body, { 'x-context-id': seat.id })
}

beforeAll(async () => {
  await freshWorld()
  const job = await prisma.requirement.findFirstOrThrow({ orderBy: { id: 'asc' }, select: { id: true, companyId: true } })
  s.job = job.id
  s.owner = (await prisma.context.findFirst({
    where: { companyId: job.companyId, revokedAt: null, role: { name: 'Owner' } },
    orderBy: { id: 'asc' }, select: seatSelect,
  })) as Seat
  s.narrow = (await prisma.context.findFirst({
    where: {
      companyId: job.companyId, revokedAt: null,
      role: { NOT: [{ permissions: { has: '*' } }, { permissions: { has: 'settings.manage' } }] },
    },
    orderBy: { id: 'asc' }, select: seatSelect,
  })) as Seat
  s.stranger = (await prisma.context.findFirst({
    where: { companyId: { not: job.companyId }, revokedAt: null, role: { name: 'Owner' } },
    orderBy: { id: 'asc' }, select: seatSelect,
  })) as Seat
  if (!s.owner || !s.stranger) throw new Error('The seeded world holds no owner seats for this test.')
})

describe('a company’s search terms, codes and industries', () => {
  it('saves all three for the owner and says back what was saved', async () => {
    const res = await termsPatch(call(s.owner!, 'PATCH', '/api/settings/search-terms', {
      searchTerms: ['data engineering', 'Data Engineering', 'cloud migration'],
      naicsCodes: ['541511', '541512'],
      industriesServed: ['Healthcare', 'Banking'],
    }))
    expect(res.status).toBe(200)
    const { body } = await json(res)
    expect(body.data.searchTerms).toEqual(['data engineering', 'cloud migration'])
    expect(body.data.naicsCodes.map((c: { code: string }) => c.code)).toEqual(['541511', '541512'])
    expect(body.data.industriesServed).toEqual(['Healthcare', 'Banking'])
    expect(body.said.join(' ')).toContain('NAICS: 541511')
    const row = await prisma.company.findUniqueOrThrow({ where: { id: s.owner!.companyId }, select: { naicsCodes: true } })
    expect(row.naicsCodes).toEqual(['541511', '541512'])
  })

  it('refuses a code off the list by name and saves nothing', async () => {
    const res = await termsPatch(call(s.owner!, 'PATCH', '/api/settings/search-terms', { naicsCodes: ['541511', '622110'], searchTerms: ['x'] }))
    expect(res.status).toBe(422)
    expect((await json(res)).body.error.message).toContain("622110 is not a code on Etyme's NAICS list")
    const row = await prisma.company.findUniqueOrThrow({ where: { id: s.owner!.companyId }, select: { naicsCodes: true, searchTerms: true } })
    expect(row.naicsCodes).toEqual(['541511', '541512'])
    expect(row.searchTerms).toEqual(['data engineering', 'cloud migration'])
  })

  it('lets anyone seated read them, with the list to pick from', async () => {
    const seat = s.narrow!
    const res = await termsGet(call(seat, 'GET', '/api/settings/search-terms'))
    expect(res.status).toBe(200)
    const { body } = await json(res)
    expect(body.data.naicsCodes[0]).toMatchObject({ code: '541511' })
    expect(body.data.naicsList.length).toBeGreaterThan(20)
  })

  it('refuses a seat without settings.manage, and changes nothing', async () => {
    expect(s.narrow, 'the seeded world has a seat without settings.manage at this firm').toBeTruthy()
    const res = await termsPatch(call(s.narrow!, 'PATCH', '/api/settings/search-terms', { naicsCodes: [] }))
    expect(res.status).toBe(403)
    const row = await prisma.company.findUniqueOrThrow({ where: { id: s.narrow!.companyId }, select: { naicsCodes: true } })
    expect(row.naicsCodes).toEqual(['541511', '541512'])
  })
})

describe('a job’s codes and industries', () => {
  it('saves codes and industries for the job’s own firm', async () => {
    const res = await jobTermsPatch(call(s.owner!, 'PATCH', `/api/requirements/${s.job}/terms`, { naicsCodes: ['541511'], industriesServed: ['Retail'] }), params(s.job!))
    expect(res.status).toBe(200)
    const row = await prisma.requirement.findUniqueOrThrow({ where: { id: s.job! }, select: { naicsCodes: true, industriesServed: true } })
    expect(row).toEqual({ naicsCodes: ['541511'], industriesServed: ['Retail'] })
  })

  it('refuses search terms on a job, which is found by its description', async () => {
    const res = await jobTermsPatch(call(s.owner!, 'PATCH', `/api/requirements/${s.job}/terms`, { searchTerms: ['x'] }), params(s.job!))
    expect(res.status).toBe(422)
    expect((await json(res)).body.error.field).toBe('searchTerms')
  })

  it('answers another firm as if the job did not exist, to read or to change', async () => {
    const read = await jobTermsGet(call(s.stranger!, 'GET', `/api/requirements/${s.job}/terms`), params(s.job!))
    expect(read.status).toBe(404)
    const write = await jobTermsPatch(call(s.stranger!, 'PATCH', `/api/requirements/${s.job}/terms`, { naicsCodes: [] }), params(s.job!))
    expect(write.status).toBe(404)
    const row = await prisma.requirement.findUniqueOrThrow({ where: { id: s.job! }, select: { naicsCodes: true } })
    expect(row.naicsCodes).toEqual(['541511'])
  })
})
