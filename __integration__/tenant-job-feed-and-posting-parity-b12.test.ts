import { describe, it, expect, beforeAll, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import * as React from 'react'
import { createElement } from 'react'
import { NextRequest } from 'next/server'
import { prisma, resetDatabase } from './harness'

const h = vi.hoisted(() => ({ caller: null as any }))
vi.mock('@/lib/api-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-context')>()),
  getCallerContext: async () => ({ caller: h.caller, error: null }),
}))

import { publicSite } from '@/lib/public-site'
import { GET as feedGet } from '@/app/api/site/[slug]/jobs/route'
import { PATCH as boardSay } from '@/app/api/settings/job-board/route'
import { JobPostingData } from '@/app/site/[slug]/job-posting-data'
import { SiteView } from '@/app/site/[slug]/site-view'
import { JOB_FEED_TYPE } from '@/lib/public-site/job-posting'

/**
 * Legacy parity B12: a firm's public jobs as a feed, and the job-posting
 * data its page gives a search engine, read through the route and the
 * rendered page from the firm's own record. Made-up firms on reserved
 * domains.
 */
;(globalThis as any).React = React

const SLUG = 'feed-walk-staffing'
const s: Record<string, string> = {}
const get = (slug = SLUG) => feedGet(new NextRequest(`http://x/api/site/${slug}/jobs`), { params: Promise.resolve({ slug }) })
const feed = async () => (await get()).json()
const owner = () => ({
  person: { id: s.owner, name: 'Rae Owner', primaryEmail: 'rae@feed-walk.example', timezone: null },
  company: { id: s.firm, name: 'Feed Walk Staffing', kind: 'VENDOR' },
  context: { id: 'ctx-owner', type: 'VENDOR', companyId: s.firm, roleId: s.ownerRole },
  permissions: ['*'], isService: false,
})
const say = (id: string, pub: boolean) =>
  boardSay(new NextRequest('http://x/api/settings/job-board', { method: 'PATCH', body: JSON.stringify({ id, public: pub }) }))
/** Every job-posting block in the rendered page, parsed. */
const blocks = async () => {
  const site = (await publicSite(SLUG))!
  const html = renderToStaticMarkup(createElement(React.Fragment, null, createElement(JobPostingData, { site }), createElement(SiteView, { site })))
  const found = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]))
  return { html, found }
}

beforeAll(async () => {
  await resetDatabase()
  process.env.NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET || 'integration-test-secret'
  const firm = await prisma.company.create({
    data: { name: 'Feed Walk Staffing', slug: SLUG, kind: 'VENDOR', currency: 'USD', domain: 'feed-walk.example', claimedAt: new Date(), siteLiveAt: new Date(), pluginsOn: ['WEBSITE'] },
  })
  s.firm = firm.id
  const client = await prisma.company.create({ data: { name: 'Harlow Mills', slug: 'harlow-mills-feed', kind: 'CLIENT', currency: 'USD', domain: 'harlow-feed.example' } })
  s.ownerRole = (await prisma.role.create({ data: { companyId: firm.id, name: 'Owner', permissions: ['*'] } })).id
  s.owner = (await prisma.person.create({ data: { name: 'Rae Owner', primaryEmail: 'rae@feed-walk.example' } })).id
  await prisma.context.create({ data: { personId: s.owner, companyId: firm.id, type: 'EMPLOYEE', roleId: s.ownerRole } })

  // One the Owner says yes to below; one flagged with no yes on the record;
  // one never flagged, carrying a rate; one pool role; one naming a real client.
  s.yes = (await prisma.requirement.create({ data: { companyId: firm.id, title: 'Data engineer', skills: ['Spark', 'Python'], location: 'Denver, CO', workMode: 'REMOTE', billMin: 9100, billMax: 9900 } })).id
  s.undated = (await prisma.requirement.create({ data: { companyId: firm.id, title: 'Controls technician', skills: ['PLC'], openToNetwork: true } })).id
  s.privateJob = (await prisma.requirement.create({ data: { companyId: firm.id, title: 'Secret payroll analyst', skills: ['Payroll'], billMin: 7700 } })).id
  s.pool = (await prisma.requirement.create({ data: { companyId: firm.id, title: 'Java developer', skills: ['Java'], poolRole: true } })).id
  const real = await prisma.requirement.create({ data: { companyId: client.id, title: 'Plant controls engineer', skills: ['PLC'] } })
  s.clientJob = (await prisma.requirement.create({
    data: { companyId: firm.id, title: 'Controls engineer', skills: ['PLC'], endClientCompanyId: client.id, endClientVisible: true, mirroredFromId: real.id },
  })).id

  h.caller = owner()
  for (const id of [s.yes, s.pool, s.clientJob]) expect((await say(id, true)).status).toBe(200)
}, 180_000)

describe('a firm’s job feed', () => {
  it('answers as a feed, titled for the firm, with the firm’s page as its home', async () => {
    const res = await get()
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain(JOB_FEED_TYPE)
    const f = await res.json()
    expect(f.version).toBe('https://jsonfeed.org/version/1.1')
    expect(f.title).toBe('Jobs at Feed Walk Staffing')
    expect(f.home_page_url).toMatch(/^https:\/\/feed-walk-staffing\./)
    expect(f.feed_url).toMatch(/\/api\/site\/feed-walk-staffing\/jobs$/)
  })

  it('lists the jobs carrying the public flag and never the job without it', async () => {
    const f = await feed()
    const ids = f.items.map((i: any) => i.id)
    expect(ids.sort()).toEqual([s.yes, s.undated, s.pool, s.clientJob].sort())
    expect(JSON.stringify(f)).not.toContain('Secret payroll analyst')
  })

  it('lists exactly the jobs the firm’s public page shows', async () => {
    const f = await feed()
    const site = (await publicSite(SLUG))!
    expect(f.items.map((i: any) => i.id)).toEqual(site.board.map((j) => j.id))
  })

  it('carries no rate, though the record holds one for a listed job', async () => {
    const all = JSON.stringify(await feed())
    expect(all).not.toMatch(/9100|9900|91\.00|99\.00|billMin|billMax|salary/i)
  })

  it('never names the client, though the page itself may', async () => {
    const site = (await publicSite(SLUG))!
    expect(site.board.find((j) => j.id === s.clientJob)!.client).toBe('Harlow Mills')
    expect(JSON.stringify(await feed())).not.toContain('Harlow')
  })

  it('a job the Owner said yes to is dated by that yes and carries its job-posting data', async () => {
    const ev = await prisma.event.findFirstOrThrow({ where: { type: 'requirement.published', subjectId: s.yes }, orderBy: { occurredAt: 'desc' } })
    const day = ev.occurredAt.toISOString().slice(0, 10)
    const item = (await feed()).items.find((i: any) => i.id === s.yes)
    expect(item.date_published).toBe(`${day}T00:00:00Z`)
    expect(item._job.posting['@type']).toBe('JobPosting')
    expect(item._job.posting.datePosted).toBe(day)
    expect(item._job.posting.hiringOrganization.name).toBe('Feed Walk Staffing')
    expect(item._job.posting.jobLocationType).toBe('TELECOMMUTE')
    expect(item._job.posting.jobLocation.address).toBe('Denver, CO')
  })

  it('a flagged job with no yes on the record is listed with no date and no job-posting data', async () => {
    const item = (await feed()).items.find((i: any) => i.id === s.undated)
    expect(item).toBeDefined()
    expect(item.date_published).toBeUndefined()
    expect(item._job.posting).toBeNull()
  })

  it('a pool role is listed, says it is a pool, and carries no job-posting data', async () => {
    const item = (await feed()).items.find((i: any) => i.id === s.pool)
    expect(item._job.kind).toBe('POOL')
    expect(item.content_text).toContain('This is not a named opening.')
    expect(item._job.posting).toBeNull()
  })

  it('a job the Owner takes down leaves the feed on the next read', async () => {
    expect((await say(s.clientJob, false)).status).toBe(200)
    expect((await feed()).items.map((i: any) => i.id)).not.toContain(s.clientJob)
    expect((await say(s.clientJob, true)).status).toBe(200)
    expect((await feed()).items.map((i: any) => i.id)).toContain(s.clientJob)
  })

  it('a job that is closed leaves the feed though its flag is still on', async () => {
    await prisma.requirement.update({ where: { id: s.undated }, data: { status: 'CLOSED' } })
    expect((await feed()).items.map((i: any) => i.id)).not.toContain(s.undated)
    await prisma.requirement.update({ where: { id: s.undated }, data: { status: 'OPEN' } })
  })

  it('an address with no firm behind it answers 404 and no feed', async () => {
    const res = await get('no-such-firm-anywhere')
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.error.message).toBe('No company at that address.')
    expect(body.items).toBeUndefined()
  })

  it('writes nothing: reading the feed leaves the record as it was', async () => {
    const count = async () => [await prisma.event.count(), await prisma.automationLog.count(), await prisma.requirement.count()]
    const before = await count()
    await feed()
    await feed()
    expect(await count()).toEqual(before)
  })
})

describe('the job-posting data on the firm’s page', () => {
  it('the page carries one block for each real opening with a dated yes, and none for a pool role or an undated job', async () => {
    const { found } = await blocks()
    expect(found.map((p) => p.identifier.value).sort()).toEqual([s.yes, s.clientJob].sort())
    for (const p of found) expect(p['@type']).toBe('JobPosting')
  })

  it('each block is the same data the feed carries for that job', async () => {
    const { found } = await blocks()
    const f = await feed()
    for (const p of found) {
      expect(p).toEqual(f.items.find((i: any) => i.id === p.identifier.value)._job.posting)
    }
  })

  it('each block’s address points at a card that is on the page', async () => {
    const { html, found } = await blocks()
    for (const p of found) {
      const anchor = p.url.split('#')[1]
      expect(anchor).toBe(`job-${p.identifier.value}`)
      expect(html).toContain(`id="${anchor}"`)
    }
  })

  it('no block carries a rate, the client or the job nobody flagged', async () => {
    const { found } = await blocks()
    const all = JSON.stringify(found)
    expect(all).not.toMatch(/baseSalary|9100|9900/)
    expect(all).not.toContain('Harlow')
    expect(all).not.toContain('Secret payroll analyst')
  })

  it('a title typed to close the tag stays inside its block and reads back as typed', async () => {
    const evil = 'Engineer </script><script>window.x=1</script>'
    await prisma.requirement.update({ where: { id: s.yes }, data: { title: evil } })
    try {
      const { html, found } = await blocks()
      expect(found.find((p) => p.identifier.value === s.yes).title).toBe(evil)
      expect(html.match(/<script(?! type="application\/ld\+json")/g) ?? []).toEqual([])
      expect((html.match(/<script type="application\/ld\+json"/g) ?? []).length).toBe(found.length)
    } finally {
      await prisma.requirement.update({ where: { id: s.yes }, data: { title: 'Data engineer' } })
    }
  })
})

describe('a feed read that breaks', () => {
  it('is written down for staff and answers 500 in a sentence, with no feed and no cause', async () => {
    const before = await prisma.incident.count()
    // The stand-in fails once, then hands every later read to the real one.
    const real = prisma.company.findFirst
    const spy = vi.spyOn(prisma.company, 'findFirst')
      .mockImplementation(((args: any) => (real as any).call(prisma.company, args)) as any)
      .mockRejectedValueOnce(new Error('relation "Company" is on fire'))
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const res = await get()
      expect(res.status).toBe(500)
      const body = await res.json()
      expect(body.items).toBeUndefined()
      expect(JSON.stringify(body)).not.toContain('on fire')
      expect(await prisma.incident.count()).toBe(before + 1)
      const inc = await prisma.incident.findFirstOrThrow({ orderBy: { at: 'desc' } })
      expect(inc.where).toBe('Public job feed')
      expect(inc.path).toBe(`/api/site/${SLUG}/jobs`)
    } finally {
      quiet.mockRestore()
      expect(spy).toHaveBeenCalledTimes(1)
    }
    expect((await get()).status).toBe(200)
  })
})
