import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, freshWorld } from './harness'
import { readTapinCounts, homeSampleFrom, homeSampleLines, SAMPLE_NOT_AVAILABLE } from '@/lib/public-site/home-sample'

/**
 * The home page's Ask Etyme sample reads Tapin's counts from the database
 * when the page renders (Sharath's order, 2026-12-02). The seeded world
 * holds no Tapin, so the page reads "sample not available"; the reader is
 * then pointed at a seeded firm to prove its counts are the database's.
 */

beforeAll(async () => {
  await freshWorld()
})

describe('The home page’s Ask Etyme sample against the real database', () => {
  it('with no Tapin tenant in the database, the sample says it is not available and shows no figure', async () => {
    expect(await prisma.company.findUnique({ where: { slug: 'tapin' } })).toBeNull()
    const s = homeSampleFrom(await readTapinCounts(prisma))
    expect(s.available).toBe(false)
    expect(s.context).toBe(SAMPLE_NOT_AVAILABLE)
    expect(homeSampleLines(s).join(' ')).not.toMatch(/\d/)
  })

  it('each count the reader returns for a firm is the number of that firm’s rows in the database, by state', async () => {
    const firm = await prisma.company.findUniqueOrThrow({ where: { slug: 'world-brightmoor' }, select: { id: true } })
    const c = (await readTapinCounts(prisma, 'world-brightmoor'))!
    const total = (t: Record<string, number>) => Object.values(t).reduce((n, v) => n + v, 0)
    expect(total(c.bench)).toBe(await prisma.benchListing.count({ where: { companyId: firm.id, revokedAt: null } }))
    expect(total(c.contracts)).toBe(await prisma.sellContract.count({ where: { companyId: firm.id } }))
    expect(total(c.timesheets)).toBe(await prisma.timesheet.count({ where: { sellContract: { companyId: firm.id } } }))
    expect(total(c.jobs)).toBe(await prisma.requirement.count({ where: { companyId: firm.id } }))
    expect(c.timesheets.APPROVED ?? 0).toBe(await prisma.timesheet.count({ where: { sellContract: { companyId: firm.id }, status: 'APPROVED' } }))
  })

  it('the sample drawn from a firm’s counts names no person, no rate and no client', async () => {
    const s = homeSampleFrom(await readTapinCounts(prisma, 'world-brightmoor'))
    const all = homeSampleLines(s).join(' ')
    const people = await prisma.person.findMany({ select: { name: true }, take: 500 })
    for (const p of people) if (p.name.includes(' ')) expect(all, p.name).not.toContain(p.name)
    const clients = await prisma.company.findMany({ select: { name: true }, take: 500 })
    for (const c of clients) if (c.name.length > 3) expect(all, c.name).not.toContain(c.name)
    expect(all).not.toMatch(/\$\s?\d|an hour|\/hr/i)
  })
})
