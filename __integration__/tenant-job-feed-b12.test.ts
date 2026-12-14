import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, resetDatabase } from './harness'
import { GET as feed } from '@/app/site/[slug]/jobs.json/route'

/**
 * Parity B12: a firm's public jobs as a feed at /site/:slug/jobs.json, read
 * from the same record and rules as its page. Made-up firms on reserved domains.
 */
const SLUG = 'feed-walk-staffing'
const at = (slug: string) => ({ params: Promise.resolve({ slug }) })
const s: Record<string, string> = {}

beforeAll(async () => {
  await resetDatabase()
  const firm = await prisma.company.create({
    data: { name: 'Feed Walk Staffing', slug: SLUG, kind: 'VENDOR', currency: 'USD', domain: 'feed-walk.example', claimedAt: new Date(), siteLiveAt: new Date(), pluginsOn: ['WEBSITE'] },
  })
  s.public = (await prisma.requirement.create({ data: { companyId: firm.id, title: 'Data engineer', skills: ['Spark'], openToNetwork: true, workMode: 'REMOTE' } })).id
  s.private = (await prisma.requirement.create({ data: { companyId: firm.id, title: 'Secret payroll analyst', skills: ['Payroll'] } })).id
  s.closed = (await prisma.requirement.create({ data: { companyId: firm.id, title: 'Closed role', skills: ['SQL'], openToNetwork: true, status: 'CLOSED' } })).id
  await prisma.company.create({ data: { name: 'Dark Firm', slug: 'dark-feed-firm', kind: 'VENDOR', currency: 'USD', domain: 'dark-feed.example' } })
})

describe('the tenant job feed', () => {
  it('lists the public open job and nothing else, each with its place on the page', async () => {
    const res = await feed(new Request('http://x'), at(SLUG))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.firm).toBe('Feed Walk Staffing')
    expect(body.jobs.map((j: { id: string }) => j.id)).toEqual([s.public])
    expect(body.jobs[0]).toMatchObject({ title: 'Data engineer', type: 'Contract, remote', kind: 'JOB' })
    expect(body.jobs[0].url).toMatch(new RegExp(`/site/${SLUG}#job-${s.public}$`))
    expect(JSON.stringify(body)).not.toContain('Secret payroll analyst')
  })

  it('a firm with no live page has no feed', async () => {
    expect((await feed(new Request('http://x'), at('dark-feed-firm'))).status).toBe(404)
    expect((await feed(new Request('http://x'), at('no-such-firm'))).status).toBe(404)
  })
})
