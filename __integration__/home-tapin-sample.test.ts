import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, as, req, json, freshWorld } from './harness'
import { readTapinCounts, homeSampleFrom, homeSampleLines, SAMPLE_NOT_AVAILABLE } from '@/lib/public-site/home-sample'
import { GET as today } from '@/app/api/today/route'
import { GET as contracts } from '@/app/api/contracts/route'
import { GET as timesheets } from '@/app/api/timesheets/route'
import { GET as requirements } from '@/app/api/requirements/route'

/**
 * The home page's Ask Etyme sample reads Tapin's counts from the database
 * when the page renders (Sharath's order, 2026-12-02). The seeded world
 * holds no Tapin, so the page reads "sample not available"; the reader is
 * then pointed at a seeded supplier and its counts are held to the numbers
 * that firm's own dashboard shows its Owner (production bug, 2026-12-03:
 * the live sample read zeros for a firm running payroll).
 */

const FIRM = 'world-tecwyn'
const OWNER = 'world-tecwyn@demo.etyme.local'
const total = (t: Record<string, number>) => Object.values(t).reduce((n, v) => n + v, 0)

beforeAll(async () => {
  await freshWorld()
})

describe('The home page’s Ask Etyme sample against the real database', () => {
  it('with no Tapin tenant in the database, the sample says it is not available and shows no figure', async () => {
    expect(await prisma.company.findUnique({ where: { slug: 'tapin' } })).toBeNull()
    const s = homeSampleFrom(await readTapinCounts())
    expect(s.available).toBe(false)
    expect(s.context).toBe(SAMPLE_NOT_AVAILABLE)
    expect(homeSampleLines(s).join(' ')).not.toMatch(/\d/)
  })

  it('the sample’s bench count is the number the firm’s Today page shows on the bench, and its asked count the number asked and not yet answered', async () => {
    const c = (await readTapinCounts(FIRM))!
    as(OWNER)
    const t = await json(await today(req('GET', '/api/today')))
    expect(t.status).toBe(200)
    const d = t.body.data ?? t.body
    expect(c.bench.ON_BENCH).toBe(d.bench.length)
    expect(c.bench.INVITED).toBe(d.benchAsked)
  })

  it('the sample’s contract and timesheet totals are the totals on the firm’s own Contracts and Timesheets lists', async () => {
    const c = (await readTapinCounts(FIRM))!
    as(OWNER)
    const k = await json(await contracts(req('GET', '/api/contracts?side=sell')))
    expect(k.status).toBe(200)
    expect(total(c.contracts)).toBe(k.body.data.pagination.total)
    const w = await json(await timesheets(req('GET', '/api/timesheets')))
    expect(w.status).toBe(200)
    expect(total(c.timesheets)).toBe(w.body.data.pagination.total)
    expect(total(c.contracts)).toBeGreaterThan(0)
  })

  it('the sample’s job total is the firm’s Jobs list less other firms’ jobs open to the whole network, so jobs a client sent the firm are counted', async () => {
    const firm = await prisma.company.findUniqueOrThrow({ where: { slug: FIRM }, select: { id: true } })
    // A client sends the firm a job: it is on the firm's Jobs list, so it is in the sample.
    const client = await prisma.company.findUniqueOrThrow({ where: { slug: 'world-brightmoor' }, select: { id: true } })
    const job = await prisma.requirement.create({ data: { companyId: client.id, title: 'Data engineer', skills: ['dbt'], status: 'OPEN' } })
    await prisma.requirementInvitation.create({
      data: { requirementId: job.id, fromCompanyId: client.id, toCompanyId: firm.id, expiresAt: new Date(Date.now() + 30 * 86_400_000) },
    })
    const c = (await readTapinCounts(FIRM))!
    as(OWNER)
    const j = await json(await requirements(req('GET', '/api/requirements?limit=50')))
    expect(j.status).toBe(200)
    const onList = j.body.data.pagination.total as number
    const networkOnly = await prisma.requirement.count({
      where: {
        openToNetwork: true, status: 'OPEN', company: { isDemo: false },
        companyId: { not: firm.id }, invitations: { none: { toCompanyId: firm.id } },
      },
    })
    const sent = await prisma.requirement.count({ where: { companyId: { not: firm.id }, invitations: { some: { toCompanyId: firm.id } } } })
    expect(total(c.jobs)).toBe(onList - networkOnly)
    expect(sent).toBeGreaterThan(0)
  })

  it('the sample drawn from a firm’s counts names no person, no rate and no client', async () => {
    const s = homeSampleFrom(await readTapinCounts(FIRM))
    const all = homeSampleLines(s).join(' ')
    const people = await prisma.person.findMany({ select: { name: true }, take: 500 })
    for (const p of people) if (p.name.includes(' ')) expect(all, p.name).not.toContain(p.name)
    const clients = await prisma.company.findMany({ select: { name: true }, take: 500 })
    for (const co of clients) if (co.name.length > 3) expect(all, co.name).not.toContain(co.name)
    expect(all).not.toMatch(/\$\s?\d|an hour|\/hr/i)
  })
})
