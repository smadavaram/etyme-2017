import { describe, it, expect, beforeAll, vi } from 'vitest'

vi.mock('next-auth/next', () => ({ getServerSession: async () => null }))
import { as, req, json, prisma, freshWorld } from './harness'
import { GET, POST } from '@/app/api/founder/route'

/**
 * Decision 171, the founder workbook on the seeded world: each section is
 * saved to the founder's own record, its result computed from her answers
 * and her firm's record, and applying it sets up her firm's portal.
 */
const OWNER = 'world-tecwyn@demo.etyme.local'
const post = async (body: unknown) => json(await POST(req('POST', '/api/founder', body)))
const get = async () => json(await GET(req('GET', '/api/founder')))

describe('the founder workbook writes to her own record and sets up her portal (decision 171)', () => {
  beforeAll(async () => {
    await freshWorld()
  }, 240_000)

  it('a signed-in founder opens an empty workbook whose portal has no lanes and no target yet', async () => {
    as(OWNER)
    const r = await get()
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data.config.lanes).toEqual([])
    expect(r.body.data.config.freedomTarget).toBeNull()
  })

  it('her strengths are saved to her record and become the portal’s lanes', async () => {
    as(OWNER)
    const r = await post({ act: 'section', section: 'strengths', answers: { strengths: 'SQL, Tableau, Python' } })
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data.config.lanes[0]).toBe('Data and analytics')
    const firm = await prisma.company.findFirstOrThrow({ where: { slug: 'world-tecwyn' }, select: { id: true } })
    const row = await prisma.founderWorkbook.findFirstOrThrow({ where: { companyId: firm.id } })
    expect((row.sections as Record<string, unknown>).strengths).toBeTruthy()
  })

  it('the market verdict carries evidence or says there is none, and never a made-up number', async () => {
    as(OWNER)
    const r = await post({ act: 'section', section: 'market', answers: { evidence: '' } })
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const m = r.body.data.sections.market.result
    if (m.verdict === 'NO_EVIDENCE') expect(m.evidence).toEqual([])
    else for (const e of m.evidence) expect(e.source).toBe('RECORD')
  })

  it('a freedom number with no salary is refused in a sentence, and with one it sets the portal’s target', async () => {
    as(OWNER)
    const bad = await post({ act: 'section', section: 'freedom', answers: {}, branch: 'EMPLOYED' })
    expect(bad.status).toBe(422)
    expect(bad.body.error.message).toBe('Enter your base salary for a year.')
    const ok = await post({ act: 'section', section: 'freedom', answers: { baseSalary: 96000 }, branch: 'EMPLOYED' })
    expect(ok.body.data.config.freedomTarget).toBe(8000)
  })

  it('applying the workbook writes her positioning as the firm’s tagline and a “What we supply” page', async () => {
    as(OWNER)
    const r = await post({ act: 'apply' })
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const firm = await prisma.company.findFirstOrThrow({ where: { slug: 'world-tecwyn' }, select: { siteTagline: true, sitePages: true } })
    expect(firm.siteTagline).toContain('Data and analytics')
    expect(JSON.stringify(firm.sitePages)).toContain('What we supply')
    expect(r.body.data.config.checklist.find((c: { key: string }) => c.key === 'portal').done).toBe(true)
  })

  it('skipping the course never blocks setup: the workbook records the skip and still opens', async () => {
    as(OWNER)
    const r = await post({ act: 'skip' })
    expect(r.status).toBe(200)
    expect(r.body.data.skippedAt).toBeTruthy()
  })

  it('her snapshot downloads as her own file', async () => {
    as(OWNER)
    const res = await GET(req('GET', '/api/founder?export=1'))
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Disposition')).toContain('my-agency-workbook.json')
  })
})
