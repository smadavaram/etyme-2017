import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { boardJobs, POOL_SAYS, type BoardJob, type BoardJobRow } from '@/lib/public-site/board'
import {
  JOB_FEED_TYPE, JOB_FEED_VERSION, describeJob, feedDescription, feedTitle, firmAddress, jobAnchor, jobFeed,
  jobFeedUrl, jobPostingOf, jobPostings, jobUrl, ldJson,
} from '@/lib/public-site/job-posting'

/**
 * Legacy parity B12: a firm's public jobs as a feed, and the job-posting
 * data a search engine reads. Made-up firms on reserved domains.
 */
const row = (o: Partial<BoardJobRow> = {}): BoardJobRow => ({
  id: 'j1', title: 'Data engineer', skills: ['Spark', 'Python'], location: 'Denver, CO', workMode: 'HYBRID', poolRole: false,
  openToNetwork: true, status: 'OPEN', createdAt: new Date('2026-12-01'), publishedAt: new Date('2026-12-03T10:00:00Z'),
  endClientVisible: false, endClient: null, mirroredFrom: null, ...o,
})
const job = (o: Partial<BoardJobRow> = {}): BoardJob => boardJobs([row(o)])[0]
const FIRM = { name: 'Board Walk Staffing', slug: 'board-walk-staffing' }
const AT = firmAddress(FIRM.slug, 'etyme.example')
const harlow = { id: 'c1', name: 'Harlow Mills' }
const named = { endClient: harlow, endClientVisible: true, mirroredFrom: { companyId: 'c1', status: 'OPEN' } }

describe('a firm’s address and a job’s place on its page', () => {
  it('a firm’s address is its own name before the platform’s host, in lower case, over https', () => {
    expect(firmAddress('Board-Walk-Staffing', 'Etyme.example:3000')).toBe('https://board-walk-staffing.etyme.example')
  })

  it('a job’s address is the firm’s page at that job’s own card', () => {
    expect(jobAnchor('j1')).toBe('job-j1')
    expect(jobUrl(AT, 'j1')).toBe('https://board-walk-staffing.etyme.example/#job-j1')
  })

  it('the feed’s address is on the app’s address, under the firm’s name', () => {
    expect(jobFeedUrl('https://app.etyme.example/', 'board-walk-staffing')).toBe('https://app.etyme.example/api/site/board-walk-staffing/jobs')
  })
})

describe('a job in sentences', () => {
  it('says the title, the kind of work, the place and the skills, and where to apply', () => {
    expect(describeJob(job(), FIRM.name)).toBe(
      'Data engineer. Contract, hybrid in Denver, CO. Skills: Spark, Python. Apply on Board Walk Staffing’s page.',
    )
  })

  it('a job with no place and no skills says neither', () => {
    expect(describeJob(job({ location: null, skills: [], workMode: null }), FIRM.name)).toBe(
      'Data engineer. Contract. Apply on Board Walk Staffing’s page.',
    )
  })

  it('a pool role says it is a pool and not a named opening', () => {
    expect(describeJob(job({ poolRole: true }), FIRM.name)).toContain(POOL_SAYS)
  })

  it('a client the page may name is never in the sentences', () => {
    const j = job(named)
    expect(j.client).toBe('Harlow Mills')
    expect(describeJob(j, FIRM.name)).not.toContain('Harlow')
  })
})

describe('the job-posting data for one job', () => {
  const p = jobPostingOf(job(), FIRM, AT)!

  it('carries the title, the sentences, the day of the Owner’s yes and contract as the kind of work', () => {
    expect(p['@context']).toBe('https://schema.org')
    expect(p['@type']).toBe('JobPosting')
    expect(p.title).toBe('Data engineer')
    expect(p.description).toBe(describeJob(job(), FIRM.name))
    expect(p.datePosted).toBe('2026-12-03')
    expect(p.employmentType).toBe('CONTRACTOR')
  })

  it('names the firm itself as the hiring organization, at the firm’s own address', () => {
    expect(p.hiringOrganization).toEqual({ '@type': 'Organization', name: 'Board Walk Staffing', sameAs: AT })
  })

  it('identifies the job by its own id and links to its own card, where a person can apply', () => {
    expect(p.identifier).toEqual({ '@type': 'PropertyValue', name: 'Board Walk Staffing', value: 'j1' })
    expect(p.url).toBe(jobUrl(AT, 'j1'))
    expect(p.directApply).toBe(true)
  })

  it('carries the skills as one line, and none where the job has none', () => {
    expect(p.skills).toBe('Spark, Python')
    expect(jobPostingOf(job({ skills: [] }), FIRM, AT)).not.toHaveProperty('skills')
  })

  it('carries the place as the firm typed it, and none where the job has none', () => {
    expect(p.jobLocation).toEqual({ '@type': 'Place', address: 'Denver, CO' })
    expect(jobPostingOf(job({ location: null }), FIRM, AT)).not.toHaveProperty('jobLocation')
  })

  it('says a remote job is remote, and says nothing of the kind for any other', () => {
    expect(jobPostingOf(job({ workMode: 'REMOTE' }), FIRM, AT)!.jobLocationType).toBe('TELECOMMUTE')
    expect(p).not.toHaveProperty('jobLocationType')
    expect(jobPostingOf(job({ workMode: null }), FIRM, AT)).not.toHaveProperty('jobLocationType')
  })

  it('never carries a pay figure, a client or a person', () => {
    const all = JSON.stringify(jobPostingOf(job(named), FIRM, AT))
    expect(all).not.toMatch(/baseSalary|estimatedSalary|rate|salary/i)
    expect(all).not.toContain('Harlow')
    expect(Object.keys(p).sort()).toEqual([
      '@context', '@type', 'datePosted', 'description', 'directApply', 'employmentType', 'hiringOrganization',
      'identifier', 'jobLocation', 'skills', 'title', 'url',
    ])
  })

  it('a pool role gets no job-posting data, because it is not a named opening', () => {
    expect(jobPostingOf(job({ poolRole: true }), FIRM, AT)).toBeNull()
  })

  it('a job with no dated yes on the record gets none, and the day it was typed is never used', () => {
    expect(jobPostingOf(job({ publishedAt: null }), FIRM, AT)).toBeNull()
  })

  it('a board’s job-posting data is one block for each job that gets one, in the board’s order', () => {
    const board = boardJobs([
      row({ id: 'a', publishedAt: new Date('2026-12-05T00:00:00Z') }),
      row({ id: 'pool', poolRole: true }),
      row({ id: 'undated', publishedAt: null }),
      row({ id: 'b', publishedAt: new Date('2026-12-04T00:00:00Z') }),
      row({ id: 'hidden', openToNetwork: false }),
    ])
    expect(jobPostings(board, FIRM, AT).map((x) => x.identifier.value)).toEqual(['a', 'b'])
  })
})

describe('data written into the page’s own script tag', () => {
  it('a title that tries to close the tag cannot, and reads back as the same title', () => {
    const evil = 'Engineer </script><script>alert(1)</script> & co'
    const out = ldJson(jobPostingOf(job({ title: evil }), FIRM, AT))
    expect(out).not.toMatch(/[<>&]/)
    expect(JSON.parse(out).title).toBe(evil)
  })

  it('the two line-break characters a script cannot hold are written as escapes and read back unchanged', () => {
    const odd = `Line${String.fromCharCode(0x2028)}break${String.fromCharCode(0x2029)}here`
    const out = ldJson({ title: odd })
    expect(out).not.toContain(String.fromCharCode(0x2028))
    expect(out).not.toContain(String.fromCharCode(0x2029))
    expect(JSON.parse(out).title).toBe(odd)
  })
})

describe('the feed', () => {
  const board = boardJobs([
    row({ id: 'a', ...named }),
    row({ id: 'pool', poolRole: true, publishedAt: new Date('2026-12-02T00:00:00Z') }),
    row({ id: 'undated', publishedAt: null, workMode: 'REMOTE', location: null }),
    row({ id: 'hidden', openToNetwork: false }),
    row({ id: 'closed', status: 'CLOSED' }),
  ])
  const feed = jobFeed({ ...FIRM, board }, AT, jobFeedUrl('https://app.etyme.example', FIRM.slug))

  it('is in the JSON Feed form, titled for the firm, with the firm’s page as its home and its own address', () => {
    expect(feed.version).toBe(JOB_FEED_VERSION)
    expect(JOB_FEED_VERSION).toBe('https://jsonfeed.org/version/1.1')
    expect(JOB_FEED_TYPE).toBe('application/feed+json')
    expect(feed.title).toBe(feedTitle(FIRM.name))
    expect(feed.title).toBe('Jobs at Board Walk Staffing')
    expect(feed.home_page_url).toBe(AT)
    expect(feed.feed_url).toBe('https://app.etyme.example/api/site/board-walk-staffing/jobs')
  })

  it('says of itself that it holds no rates and no client names', () => {
    expect(feed.description).toBe(feedDescription(FIRM.name))
    expect(feed.description).toBe('The jobs Board Walk Staffing has chosen to show on its public page. No rates and no client names.')
  })

  it('lists every job on the public board and no job without the public flag or not open', () => {
    expect(feed.items.map((i) => i.id).sort()).toEqual(['a', 'pool', 'undated'])
  })

  it('each item carries the job’s title, its sentences, its address and its skills as tags', () => {
    const a = feed.items.find((i) => i.id === 'a')!
    expect(a.title).toBe('Data engineer')
    expect(a.content_text).toBe(describeJob(board.find((j) => j.id === 'a')!, FIRM.name))
    expect(a.url).toBe(jobUrl(AT, 'a'))
    expect(a.tags).toEqual(['Spark', 'Python'])
  })

  it('each item is dated by the Owner’s yes, and an item with no yes carries no date', () => {
    expect(feed.items.find((i) => i.id === 'a')!.date_published).toBe('2026-12-03T00:00:00Z')
    expect(feed.items.find((i) => i.id === 'undated')).not.toHaveProperty('date_published')
  })

  it('each item carries the job’s facts one by one: kind, kind of work, remote, place, skills and posted day', () => {
    expect(feed.items.find((i) => i.id === 'undated')!._job).toEqual({
      kind: 'JOB', type: 'Contract, remote', remote: true, location: null, skills: ['Spark', 'Python'], posted_on: null, posting: null,
    })
    const a = feed.items.find((i) => i.id === 'a')!._job
    expect([a.kind, a.type, a.remote, a.location, a.posted_on]).toEqual(['JOB', 'Contract, hybrid', false, 'Denver, CO', '2026-12-03'])
  })

  it('a real opening’s item carries its job-posting data, and a pool role’s item carries none and says it is a pool', () => {
    expect(feed.items.find((i) => i.id === 'a')!._job.posting).toEqual(jobPostingOf(board.find((j) => j.id === 'a')!, FIRM, AT))
    const pool = feed.items.find((i) => i.id === 'pool')!
    expect(pool._job.kind).toBe('POOL')
    expect(pool._job.posting).toBeNull()
    expect(pool.content_text).toContain(POOL_SAYS)
  })

  it('nowhere in the feed is a client the page may name, a rate or a person', () => {
    const all = JSON.stringify(feed)
    expect(board.find((j) => j.id === 'a')!.client).toBe('Harlow Mills')
    expect(all).not.toContain('Harlow')
    expect(all).not.toMatch(/"client"|salary|billMin|billMax|payRate/i)
  })

  it('a firm with no public jobs has a feed with no items, not an error', () => {
    expect(jobFeed({ ...FIRM, board: [] }, AT, 'x').items).toEqual([])
  })
})

describe('the page, the feed route and the door they go through', () => {
  const ROUTE = readFileSync('src/app/api/site/[slug]/jobs/route.ts', 'utf8')
  const DATA = readFileSync('src/app/site/[slug]/job-posting-data.tsx', 'utf8')
  const PAGE = readFileSync('src/app/site/[slug]/page.tsx', 'utf8')
  const VIEW = readFileSync('src/app/site/[slug]/site-view.tsx', 'utf8')
  const RULES = readFileSync('src/lib/public-site/job-posting.ts', 'utf8')

  it('the feed route reads the page’s own reader and nothing else from the record', () => {
    expect(ROUTE).toContain('const site = await publicSite(slug)')
    expect(ROUTE).not.toMatch(/prisma\./)
    expect(ROUTE).toContain('jobFeed(site, firmAddress(site.slug, PLATFORM_HOST), jobFeedUrl(appUrl(), site.slug))')
  })

  it('a firm with no page answers 404 in the same words as the page’s own route', () => {
    expect(ROUTE).toContain("{ error: { code: 'NOT_FOUND', message: 'No company at that address.' } }")
    expect(ROUTE).toContain('{ status: 404 }')
  })

  it('the feed answers as a feed, and only to a read', () => {
    expect(ROUTE).toContain("'content-type': `${JOB_FEED_TYPE}; charset=utf-8`")
    expect([...ROUTE.matchAll(/export (?:async function|const) (GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)].map((m) => m[1])).toEqual(['GET'])
  })

  it('a read that throws is reported to staff by the wrapper round the handler', () => {
    expect(ROUTE).toContain("export const GET = reportingErrors('Public job feed', async (")
  })

  it('the firm’s page draws the job-posting data on the server, one block per posting, through the escaper', () => {
    expect(PAGE).toContain('<JobPostingData site={site} />')
    expect(DATA).not.toContain("'use client'")
    expect(DATA).toContain('type="application/ld+json"')
    expect(DATA).toContain('dangerouslySetInnerHTML={{ __html: ldJson(p) }}')
    expect(DATA).toContain('jobPostings(site.board, site, firmAddress(site.slug, PLATFORM_HOST))')
  })

  it('the page names its feed only where the firm has a job on its board', () => {
    expect(PAGE).toContain('const feed = site.board.length > 0')
    expect(PAGE).toContain('[JOB_FEED_TYPE]: [{ url: jobFeedUrl(appUrl(), site.slug), title: feedTitle(site.name) }]')
  })

  it('each job card on the page carries the id its address points at', () => {
    expect(VIEW).toContain('id={jobAnchor(j.id)} data-job={j.id}')
  })

  it('the rules read a public job and nothing else: no database and no job record', () => {
    expect(RULES).not.toMatch(/prisma|@\/lib\/db|Requirement\b/)
    expect(RULES).toContain("import { POOL_SAYS, type BoardJob } from './board'")
  })
})
