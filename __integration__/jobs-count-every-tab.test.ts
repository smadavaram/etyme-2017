import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { GET as jobs } from '@/app/api/requirements/route'

/**
 * Pax's jobs-count report (2026-12-13): the Jobs page counted only the rows
 * it had fetched, one tab of at most twenty, so Published and Archived
 * changed with the tab. The route now counts over every job the reader may
 * see, and the tiles read that. Made-up firms only.
 */
const PRIME = 'world-computer-systems@demo.etyme.local'
let companyId = ''

beforeAll(async () => {
  await freshWorld()
  const seat = await prisma.context.findFirstOrThrow({
    where: { revokedAt: null, person: { primaryEmail: PRIME } },
    select: { companyId: true },
    orderBy: [{ grantedAt: 'asc' }, { id: 'asc' }],
  })
  companyId = seat.companyId!
  // More open jobs than one page holds, and a few settled ones.
  await prisma.requirement.createMany({
    data: [
      ...Array.from({ length: 25 }, (_, i) => ({ companyId, title: `Count check open ${i + 1}`, status: 'OPEN' as any })),
      ...Array.from({ length: 3 }, (_, i) => ({ companyId, title: `Count check filled ${i + 1}`, status: 'FILLED' as any })),
    ],
  })
  as(PRIME)
}, 600_000)

const read = async (status?: string) => {
  const r = await json(await jobs(req('GET', `/api/requirements${status ? `?status=${status}` : ''}`)))
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body.data
}

describe('the jobs tiles count every job, on every tab', () => {
  it('Published and Archived read the same numbers on All, Published and Archived', async () => {
    const all = await read()
    const open = await read('OPEN')
    const archived = await read('ARCHIVED')
    expect(open.counts).toEqual(all.counts)
    expect(archived.counts).toEqual(all.counts)
  })

  it('the count is over every job, not the twenty rows one page fetched', async () => {
    const all = await read()
    expect(all.requirements.length).toBeLessThanOrEqual(20)
    expect(all.counts.open).toBeGreaterThanOrEqual(25)
    expect(all.counts.archived).toBeGreaterThanOrEqual(3)
    expect(all.counts.total).toBe(all.pagination.total)
    expect(all.counts.total).toBeGreaterThan(all.requirements.length)
  })

  it('the Archived tab lists at least as many rows in all as the Archived tile says', async () => {
    const archived = await read('ARCHIVED')
    expect(archived.pagination.total).toBe(archived.counts.archived)
  })
})
