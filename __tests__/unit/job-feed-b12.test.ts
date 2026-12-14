import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { boardJobs, jobFeed, jobPostingsLd, ldScript, jobAnchor, POOL_SAYS, type BoardJobRow } from '@/lib/public-site/board'

// Parity B12: the tenant's public jobs as a feed, and search-engine job data on its page.
const D = (s: string) => new Date(`${s}T00:00:00Z`)
const row = (o: Partial<BoardJobRow> & { id: string }): BoardJobRow => ({
  title: 'Java developer', skills: ['Java', 'Spring'], location: 'Denver, CO', workMode: 'REMOTE', poolRole: false,
  openToNetwork: true, status: 'OPEN', createdAt: D('2026-12-01'), publishedAt: D('2026-12-02'),
  endClientVisible: false, endClient: null, mirroredFrom: null, ...o,
})
const firm = { name: 'Brightmoor Staffing', slug: 'brightmoor' }
const origin = 'https://www.etyme.com'

describe('the job feed reads exactly what the page shows (parity B12)', () => {
  const jobs = boardJobs([
    row({ id: 'j1' }),
    row({ id: 'p1', title: 'Data engineer', poolRole: true }),
    row({ id: 'off', openToNetwork: false }),
    row({ id: 'closed', status: 'CLOSED' }),
  ])

  it('lists only the public, open jobs, each with its place on the page', () => {
    const f = jobFeed(jobs, firm, origin)
    expect(f.page).toBe('https://www.etyme.com/site/brightmoor')
    expect(f.jobs.map((j) => j.id).sort()).toEqual(['j1', 'p1'])
    expect(f.jobs.find((j) => j.id === 'j1')).toMatchObject({ url: 'https://www.etyme.com/site/brightmoor#job-j1', type: 'Contract, remote', postedOn: '2026-12-02', says: null })
  })

  it('a pool role says it is a pool, and no rate or private field is in the feed', () => {
    const f = jobFeed(jobs, firm, origin)
    expect(f.jobs.find((j) => j.id === 'p1')).toMatchObject({ kind: 'POOL', says: POOL_SAYS, client: null })
    expect(Object.keys(f.jobs[0]).sort()).toEqual(['client', 'id', 'kind', 'location', 'postedOn', 'says', 'skills', 'title', 'type', 'url'])
  })
})

describe('search-engine job data (schema.org JobPosting)', () => {
  it('offers named openings with the day of the Owner\'s yes; never a pool role or a job with no yes', () => {
    const jobs = boardJobs([row({ id: 'j1' }), row({ id: 'p1', poolRole: true }), row({ id: 'nyes', publishedAt: null })])
    const ld = jobPostingsLd(jobs, firm, origin)
    expect(ld).toHaveLength(1)
    expect(ld[0]).toMatchObject({
      '@type': 'JobPosting', title: 'Java developer', datePosted: '2026-12-02', employmentType: 'CONTRACTOR',
      hiringOrganization: { name: 'Brightmoor Staffing' }, url: 'https://www.etyme.com/site/brightmoor#job-j1',
      jobLocationType: 'TELECOMMUTE', description: 'Contract, remote role at Brightmoor Staffing in Denver, CO. Skills: Java, Spring.',
    })
  })

  it('an on-site job carries its place and no remote mark', () => {
    const [ld] = jobPostingsLd(boardJobs([row({ id: 'j2', workMode: 'ONSITE' })]), firm, origin)
    expect(ld).toMatchObject({ jobLocation: { address: { addressLocality: 'Denver, CO' } } })
    expect('jobLocationType' in ld).toBe(false)
  })

  it('a "<" in a job title can never close the script tag', () => {
    const s = ldScript(jobPostingsLd(boardJobs([row({ id: 'x', title: '</script><b>x' })]), firm, origin))
    expect(s).not.toContain('<')
    expect(JSON.parse(s)[0].title).toBe('</script><b>x')
  })
})

describe('the page and the route use the one reader', () => {
  it('each job card carries its anchor, the page writes the data only where it draws the board, and the feed route reads publicSite', () => {
    expect(jobAnchor('abc')).toBe('job-abc')
    const view = readFileSync('src/app/site/[slug]/site-view.tsx', 'utf8')
    expect(view).toContain('id={jobAnchor(j.id)}')
    const page = readFileSync('src/app/site/[slug]/page.tsx', 'utf8')
    expect(page).toContain('site.joinBench ? jobPostingsLd(site.board')
    const route = readFileSync('src/app/site/[slug]/jobs.json/route.ts', 'utf8')
    expect(route).toContain('jobFeed(site.board, site, appUrl())')
    expect(route).toContain('!site.joinBench')
  })
})
