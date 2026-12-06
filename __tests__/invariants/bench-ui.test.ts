import { describe, it, expect, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

/**
 * Record 159 (a, e) on the bench section of a tenant page, record 157 on
 * its consent. The record is drawn straight; the database is mocked.
 */

type Row = Record<string, any>
const h = vi.hoisted(() => ({ company: null as Row | null }))
vi.mock('@/lib/db', () => ({
  prisma: {
    company: { findFirst: async () => h.company },
    pluginSwitch: { count: async () => 0 },
    person: { findMany: async () => [] },
    sellContract: { findMany: async () => [], count: async () => 0 },
    consultantProfile: { findMany: async () => [] },
    verification: { findMany: async () => [] },
    course: { findMany: async () => [] },
    enrollment: { findMany: async () => [], groupBy: async () => [] },
    learnBadge: { count: async () => 0 },
    requirement: { findMany: async () => [] },
    event: { findMany: async () => [] },
    submission: { findMany: async () => [] },
    invoice: { findMany: async () => [] },
    benchListing: { findMany: async () => [] },
    context: { findMany: async () => [] },
  },
}))

import { SiteView } from '@/app/site/[slug]/site-view'
import { benchHeading, availabilityBadge, internalStateWords, JOIN_BENCH_LINK, NO_SKILLS } from '@/lib/public-site/board'
import { type PublicSite } from '@/lib/public-site'
import { lookFor, type SiteLook } from '@/lib/public-site/site-look'

const PAGES = [{ slug: 'about-us', title: 'About us', body: 'We place data engineers.\n\nWe started in 2021.' }]

function record(look: SiteLook, over: Partial<PublicSite> = {}): PublicSite {
  return {
    name: 'Tapin', slug: 'tapin', does: 'supplies contract staff', kind: 'VENDOR', audience: 'TALENT_AND_BUYERS', board: [], feed: [], areas: [],
    locations: ['San Antonio, TX'],
    track: { placements: 4, activeNow: 2, clients: 2, isNew: false },
    skills: [{ skill: 'Python', count: 3 }, { skill: 'Spark', count: 1 }],
    credentials: [{ what: 'General liability insurance', until: '2027-06-30' }],
    verifiedDomain: null, inNetwork: false, liveSince: '2026-10-29',
    tagline: 'Data engineers, ready when you are.', intro: 'A small bench firm.', headings: {}, writtenBy: 'RULES',
    openPositions: [], reputation: null,
    comingFree: [{ headline: 'Data engineer', skills: ['Python'], location: 'San Antonio, TX', freeOn: '2026-12-01', daysUntilFree: 0, provenAt: null }],
    comingFreeSummary: '1 person free now.',
    joinBench: true, askBox: true,
    contact: { phone: '(415) 555-0142', accountsEmail: 'accounts@tapin.example', people: [] },
    courses: [{ title: 'Spark basics', hours: 12 }],
    learnOpen: false,
    look,
    ...over,
  }
}

const draw = (site: PublicSite) => renderToStaticMarkup(createElement(SiteView, { site }))
const bench = (html: string) => {
  const at = html.indexOf('data-section="comingFree"')
  return html.slice(at, html.indexOf('</section>', at))
}
const card = (over: Partial<PublicSite['comingFree'][number]> = {}) => ({
  headline: null, skills: [], location: null, freeOn: '2026-12-01', daysUntilFree: 0, provenAt: null, listingId: 'l1', ...over,
})
const lookOf = (template: string) => lookFor({ siteTemplate: template, sitePages: PAGES })

describe('the bench section on a tenant page', () => {
  it('the bench opens with one line naming it and how many', () => {
    const html = bench(draw(record(lookOf('FEED'), { comingFree: [card(), card({ listingId: 'l2' })] })))
    expect(html).toMatch(/<h2[^>]*><span data-bench-count="2">Bench · 2 available<\/span><\/h2>/)
    expect(benchHeading('Bench', 0)).toBe('Bench · 0 available')
  })

  it('the bench heading carries its action, Join the bench, as a link and not a filled button', () => {
    const html = bench(draw(record(lookOf('FEED'), { comingFree: [card()] })))
    expect(html).toContain(`href="#join-bench"`)
    expect(html).toContain(JOIN_BENCH_LINK)
    expect(draw(record(lookOf('FEED')))).toContain('id="join-bench"')
  })

  it('no paragraph sits above the bench list', () => {
    const html = bench(draw(record(lookOf('FEED'), { comingFree: [card({ skills: ['Databricks'] })] })))
    const list = html.indexOf('data-bench-card')
    expect(html.slice(0, list)).not.toContain('<p')
    expect(html).not.toContain('agreed to be shown here')
    expect(html).not.toContain('1 person free now.')
  })

  it('availability shows as a badge, never a sentence', () => {
    const html = bench(draw(record(lookOf('FEED'), {
      comingFree: [card(), card({ listingId: 'l2', daysUntilFree: 9, freeOn: '2026-12-14' })],
    })))
    expect(html).toMatch(/data-bench-free="now"[^>]*>.*?Free now<\/span>/)
    expect(html).toMatch(/data-bench-free="later"[^>]*>.*?Free from Dec 14/)
    expect(html).not.toMatch(/Free in \d+ day/)
    expect(availabilityBadge({ daysUntilFree: 0, freeOn: '2026-12-01' }, (d) => d)).toEqual({ tone: 'now', label: 'Free now' })
    expect(availabilityBadge({ daysUntilFree: 3, freeOn: '2026-12-04' }, (d) => d)).toEqual({ tone: 'later', label: 'Free from 2026-12-04' })
  })

  it('skills show as badges', () => {
    const html = bench(draw(record(lookOf('FEED'), { comingFree: [card({ headline: 'BI developer', skills: ['Tableau', 'Power BI'] })] })))
    expect(html.match(/data-skill-badge/g)).toHaveLength(2)
    expect(html).toContain('BI developer')
    expect(html).not.toContain(NO_SKILLS)
  })

  it('a card with no skills says so and invents none', () => {
    const html = bench(draw(record(lookOf('FEED'), { comingFree: [card()] })))
    expect(html).toContain(NO_SKILLS)
    expect(html).not.toContain('data-skill-badge')
    expect(html).not.toContain('data-bench-role')
    expect(html).not.toContain('>Consultant<')
  })

  it('names and photos still show only with her yes', () => {
    const anon = bench(draw(record(lookOf('FEED'), { comingFree: [card({ skills: ['Python'] })] })))
    expect(anon).not.toContain('data-bench-name')
    expect(anon).not.toContain('data-bench-photo')
    const named = bench(draw(record(lookOf('FEED'), {
      comingFree: [card({ name: 'Priya Raman', photoUrl: 'https://cdn.example/p.jpg' }), card({ listingId: 'l2', photoUrl: 'http://x.example/p.jpg' })],
    })))
    expect(named).toContain('Priya Raman')
    expect(named.match(/data-bench-photo/g)).toHaveLength(1)
  })

  it('cards group under the firm\u2019s specialization areas only where the record has them', () => {
    const cards = [card({ skills: ['Databricks', 'Spark'] }), card({ listingId: 'l2', skills: ['Tableau'] }), card({ listingId: 'l3' })]
    const plain = bench(draw(record(lookOf('FEED'), { comingFree: cards })))
    expect(plain).not.toContain('<h3')
    const grouped = bench(draw(record(lookOf('FEED'), {
      comingFree: cards,
      areas: [{ name: 'Data Engineering', skills: ['Databricks', 'Spark', 'dbt'] }, { name: 'BI & Analytics', skills: ['Tableau', 'Power BI'] }] as PublicSite['areas'],
    })))
    expect([...grouped.matchAll(/data-area="([^"]*)"/g)].map((m) => m[1].replace('&amp;', '&'))).toEqual(['Data Engineering', 'BI & Analytics', ''])
    expect(grouped).toContain('Other consultants')
    expect(grouped).not.toContain('>AI<')
  })

  it('a card without a role still opens with content on its first line', () => {
    const first = (html: string) => {
      const at = html.indexOf('data-bench-first')
      return html.slice(at, html.indexOf('data-bench-free', at))
    }
    const bare = bench(draw(record(lookOf('FEED'), { comingFree: [card()] })))
    expect(first(bare)).toContain(NO_SKILLS)
    const skilled = bench(draw(record(lookOf('FEED'), { comingFree: [card({ skills: ['Databricks', 'Spark'], location: 'Remote, US' })] })))
    expect(first(skilled)).toContain('data-skill-badge')
    expect(first(skilled)).toContain('Remote, US')
    expect(skilled.match(/data-bench-skills/g)).toHaveLength(1)
    const withRole = bench(draw(record(lookOf('FEED'), { comingFree: [card({ headline: 'Data engineer', skills: ['dbt'] })] })))
    expect(first(withRole)).toContain('Data engineer')
  })

  it('an empty bench says what a visitor can do and carries no internal-state words', () => {
    const html = bench(draw(record(lookOf('FEED'), { comingFree: [] })))
    expect(html).toContain('Bench · 0 available')
    expect(internalStateWords(html)).toEqual([])
  })
})
