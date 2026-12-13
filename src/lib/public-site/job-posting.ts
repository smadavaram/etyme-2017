import { POOL_SAYS, type BoardJob } from './board'

/**
 * A firm's public jobs as a feed, and each real opening as the data a
 * search engine reads (legacy parity B12). Pure: no database.
 *
 * ── What goes out ────────────────────────────────────────────────────
 *
 * Only what the firm's public page already shows of a job: its title,
 * the kind of work, the place as the firm typed it, its skills and the
 * day of the Owner's yes. This file takes a `BoardJob`, which was built
 * from jobs carrying the public flag and nothing else (`boardJobs`), so a
 * job with no flag cannot reach a feed by a mistake made here.
 *
 * ── What never goes out ──────────────────────────────────────────────
 *
 * No rate: the board has none to give, and a pay figure is never
 * guessed for a search engine. No client: the page may name one under
 * its own rule, but a feed is copied onto other sites where the firm
 * cannot take it back, so the hiring organization is always the firm
 * itself. No person.
 *
 * ── Why a pool role is in the feed and not in the search data ────────
 *
 * A pool role says of itself that it is not a named opening. A reader
 * of the feed sees that sentence. A search engine's job listing has no
 * place for it and would show the role as a job to apply for, so a pool
 * role gets no job-posting data. Neither does a job with no dated yes
 * on the record: the day it was posted is a required fact, and the day
 * a job was typed is not that day.
 */

/** A firm's own address on the platform: where its page lives. */
export function firmAddress(slug: string, platformHost: string): string {
  const host = platformHost.toLowerCase().split(':')[0].replace(/\.$/, '')
  return `https://${encodeURIComponent(slug.toLowerCase())}.${host}`
}

/** The job's own place on the firm's page. The card carries the same id. */
export const jobAnchor = (jobId: string) => `job-${jobId}`
export const jobUrl = (address: string, jobId: string) => `${address}/#${jobAnchor(jobId)}`

/**
 * A job in sentences, from the same facts the card shows and no others.
 * The record holds no public description of a job, so none is invented.
 */
export function describeJob(job: BoardJob, firm: string): string {
  const where = job.location ? ` in ${job.location}` : ''
  const lines = [`${job.title}. ${job.type}${where}.`]
  if (job.kind === 'POOL') lines.push(POOL_SAYS)
  if (job.skills.length > 0) lines.push(`Skills: ${job.skills.join(', ')}.`)
  lines.push(`Apply on ${firm}’s page.`)
  return lines.join(' ')
}

export interface JobPosting {
  '@context': 'https://schema.org'
  '@type': 'JobPosting'
  title: string
  description: string
  datePosted: string
  employmentType: 'CONTRACTOR'
  hiringOrganization: { '@type': 'Organization'; name: string; sameAs: string }
  identifier: { '@type': 'PropertyValue'; name: string; value: string }
  url: string
  directApply: true
  skills?: string
  jobLocationType?: 'TELECOMMUTE'
  jobLocation?: { '@type': 'Place'; address: string }
}

/**
 * The search-engine data for one job, or null where it gets none: a pool
 * role, and a job with no dated yes on the record.
 */
export function jobPostingOf(job: BoardJob, firm: { name: string }, address: string): JobPosting | null {
  if (job.kind !== 'JOB') return null
  if (!job.postedOn) return null
  return {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description: describeJob(job, firm.name),
    datePosted: job.postedOn,
    employmentType: 'CONTRACTOR',
    hiringOrganization: { '@type': 'Organization', name: firm.name, sameAs: address },
    identifier: { '@type': 'PropertyValue', name: firm.name, value: job.id },
    url: jobUrl(address, job.id),
    directApply: true,
    ...(job.skills.length > 0 ? { skills: job.skills.join(', ') } : {}),
    ...(job.remote ? { jobLocationType: 'TELECOMMUTE' as const } : {}),
    ...(job.location ? { jobLocation: { '@type': 'Place' as const, address: job.location } } : {}),
  }
}

export function jobPostings(board: BoardJob[], firm: { name: string }, address: string): JobPosting[] {
  return board.map((j) => jobPostingOf(j, firm, address)).filter((p): p is JobPosting => p !== null)
}

/**
 * Data written into a page's own script tag. A title is typed by a
 * person, and a title holding "</script>" would otherwise end the tag
 * and run what follows it. Every character that can close a tag or
 * break a script line is written as its escape, which reads back as the
 * same text.
 */
export function ldJson(data: unknown): string {
  // The two line-break characters a script cannot hold raw, by their numbers.
  const LINE = String.fromCharCode(0x2028)
  const PARAGRAPH = String.fromCharCode(0x2029)
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .split(LINE).join('\\u2028')
    .split(PARAGRAPH).join('\\u2029')
}

// ── The feed ────────────────────────────────────────────────────────

export const JOB_FEED_VERSION = 'https://jsonfeed.org/version/1.1'
export const JOB_FEED_TYPE = 'application/feed+json'

export interface JobFeedItem {
  id: string
  url: string
  title: string
  content_text: string
  date_published?: string
  tags: string[]
  /** The facts of the job one by one, for a reader that wants fields rather than a sentence. */
  _job: {
    kind: 'JOB' | 'POOL'
    type: string
    remote: boolean
    location: string | null
    skills: string[]
    posted_on: string | null
    /** The search-engine data for this job, where it has any. */
    posting: JobPosting | null
  }
}

export interface JobFeed {
  version: typeof JOB_FEED_VERSION
  title: string
  home_page_url: string
  feed_url: string
  description: string
  items: JobFeedItem[]
}

export const feedTitle = (firm: string) => `Jobs at ${firm}`
export const feedDescription = (firm: string) =>
  `The jobs ${firm} has chosen to show on its public page. No rates and no client names.`

/** The feed's own address, on the app's address where every public route answers. */
export const jobFeedUrl = (appAddress: string, slug: string) =>
  `${appAddress.replace(/\/$/, '')}/api/site/${encodeURIComponent(slug)}/jobs`

export function jobFeed(
  site: { name: string; slug: string; board: BoardJob[] },
  address: string,
  feedUrl: string,
): JobFeed {
  return {
    version: JOB_FEED_VERSION,
    title: feedTitle(site.name),
    home_page_url: address,
    feed_url: feedUrl,
    description: feedDescription(site.name),
    items: site.board.map((j) => ({
      id: j.id,
      url: jobUrl(address, j.id),
      title: j.title,
      content_text: describeJob(j, site.name),
      ...(j.postedOn ? { date_published: `${j.postedOn}T00:00:00Z` } : {}),
      tags: j.skills,
      _job: {
        kind: j.kind,
        type: j.type,
        remote: j.remote,
        location: j.location,
        skills: j.skills,
        posted_on: j.postedOn,
        posting: jobPostingOf(j, site, address),
      },
    })),
  }
}
