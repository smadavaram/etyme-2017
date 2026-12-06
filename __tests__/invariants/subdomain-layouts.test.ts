import { describe, it, expect, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Record 164: a tenant's home page is one of six layouts over the one record.
 * Layout is a tenant setting; branding is visual identity only.
 */

vi.mock('@/lib/db', () => ({ prisma: {} }))

import { SiteView } from '@/app/site/[slug]/site-view'
import type { PublicSite } from '@/lib/public-site'
import { lookFor, lookWarnings, type SiteLook } from '@/lib/public-site/site-look'
import { boardJobs, type BoardJobRow } from '@/lib/public-site/board'
import { benchCardIdentity } from '@/lib/public-site/firm-page'
import { proofOf } from '@/app/site/[slug]/layouts'
import { SITE_LAYOUTS, DEFAULT_SITE_TEMPLATE, brandingFingerprint, checkBranding, SITE_TEMPLATE_NAMES } from '@/lib/site-settings'

const FIRM = 'firm-1'
const ROWS: BoardJobRow[] = [
  { id: 'job-public', title: 'Data engineer', skills: ['Python'], location: 'Remote', workMode: 'REMOTE', poolRole: false, openToNetwork: true, status: 'OPEN', createdAt: new Date('2026-11-20'), publishedAt: new Date('2026-11-21'), endClientVisible: false, endClient: null } as BoardJobRow,
  { id: 'job-private', title: 'Secret controller role', skills: ['SAP'], location: 'Austin', workMode: 'ONSITE', poolRole: false, openToNetwork: false, status: 'OPEN', createdAt: new Date('2026-11-20'), publishedAt: null, endClientVisible: false, endClient: null } as BoardJobRow,
]
const YES = { companyId: FIRM, state: 'GRANTED', revokedAt: null, showNameOnPageAt: new Date('2026-11-01'), showPhotoOnPageAt: null }
const NO = { ...YES, showNameOnPageAt: null }
const shown = benchCardIdentity(FIRM, YES, { name: 'Asha Rao', photoUrl: null })
const hidden = benchCardIdentity(FIRM, NO, { name: 'Quinn Holloway', photoUrl: null })

const BRAND = {
  logoRef: 'https://cdn.example/logo.png', primaryColor: '#1F3A5F', secondaryColor: '#C0622E', fontPairing: 'SERIF_SANS',
  displayName: 'Northfield Talent', coverRef: 'https://cdn.example/cover.jpg', faviconRef: 'https://cdn.example/fav.png',
  showContact: true, socialLinks: [{ label: 'Website', url: 'https://northfield.example' }],
}
const stored = (b = BRAND) => ({
  siteLogoRef: b.logoRef, sitePrimaryColor: b.primaryColor, siteSecondaryColor: b.secondaryColor, siteFontPairing: b.fontPairing,
  siteDisplayName: b.displayName, siteCoverRef: b.coverRef, siteFaviconRef: b.faviconRef, siteShowContact: b.showContact, siteSocialLinks: b.socialLinks,
  siteBrandingApprovedAt: new Date('2026-12-01'), siteBrandingApprovedHash: brandingFingerprint(b),
})

function record(look: SiteLook): PublicSite {
  return {
    name: 'Northfield Staffing LLC', slug: 'northfield', does: 'supplies contract staff', kind: 'VENDOR', audience: 'TALENT_AND_BUYERS',
    board: boardJobs(ROWS),
    feed: [
      { kind: 'JOB_POSTED', says: 'Posted a job: Data engineer.', on: '2026-11-21', source: { type: 'Requirement', id: 'job-public' } },
      { kind: 'BENCH_ADDED', says: 'A data engineer joined the bench.', on: '2026-11-19', source: { type: 'BenchListing', id: 'bl-1' } },
    ] as PublicSite['feed'],
    areas: [],
    locations: ['Durham, NC'],
    track: { placements: 3, activeNow: 1, clients: 2, isNew: false },
    skills: [{ skill: 'Python', count: 2 }],
    credentials: [{ what: 'General liability insurance', until: '2027-06-30' }],
    verifiedDomain: null, inNetwork: false, liveSince: '2026-10-29',
    tagline: 'Data people, ready when you are.', intro: 'A small bench firm.', headings: {}, writtenBy: 'RULES',
    openPositions: [], reputation: null,
    comingFree: [
      { headline: 'Data engineer', skills: ['Python'], location: 'Durham, NC', freeOn: '2026-12-01', daysUntilFree: 0, provenAt: null, name: shown.name, listingId: 'bl-1' },
      { headline: 'Analyst', skills: ['SQL'], location: 'Remote', freeOn: '2026-12-20', daysUntilFree: 14, provenAt: null, name: hidden.name, listingId: 'bl-2' },
    ],
    comingFreeSummary: '1 person free now.',
    joinBench: true, askBox: true,
    contact: { phone: '(415) 555-0142', accountsEmail: 'accounts@northfield.example', people: [] },
    courses: [], learnOpen: false, look,
  }
}

const draw = (site: PublicSite) => renderToStaticMarkup(createElement(SiteView, { site }))
const ids = (html: string, attr: string) => [...new Set([...html.matchAll(new RegExp(`${attr}="([^"]+)"`, 'g'))].map((m) => m[1]))].sort()
const layout = (t: string, extra: Record<string, unknown> = {}) => record(lookFor({ siteTemplate: t, ...extra }))

describe('six layouts over the one record (record 164)', () => {
  it('the six layouts on offer are pages, profile feed, ranked list, timeline, marketplace and job board, pages first', () => {
    expect([...SITE_LAYOUTS]).toEqual(['STATIC', 'PROFILE_FEED', 'RANKED_FEED', 'TIMELINE_FEED', 'MARKETPLACE', 'JOB_BOARD'])
    expect(SITE_LAYOUTS.map((k) => SITE_TEMPLATE_NAMES[k])).toEqual(['Pages', 'Profile feed', 'Ranked list', 'Timeline', 'Marketplace', 'Job board'])
  })

  it('every layout reads the same record: the same jobs, the same bench cards and the same feed rows', () => {
    const drawn = SITE_LAYOUTS.map((t) => draw(layout(t)))
    for (const [n, html] of drawn.entries()) {
      expect(ids(html, 'data-job'), SITE_LAYOUTS[n]).toEqual(['job-public'])
      expect(ids(html, 'data-bench-card'), SITE_LAYOUTS[n]).toEqual(['bl-1', 'bl-2'])
      expect(ids(html, 'data-source-id'), SITE_LAYOUTS[n]).toEqual(['bl-1', 'job-public'])
      for (const fact of ['Data people, ready when you are.', 'Posted a job: Data engineer.', 'Join the bench', '(415) 555-0142', 'General liability insurance', 'It is not a recommendation from Etyme']) {
        expect(html, `${SITE_LAYOUTS[n]}: ${fact}`).toContain(fact)
      }
    }
  })

  it('no layout shows a job the firm did not make public, or a name she did not agree to show', () => {
    expect(hidden.name).toBeNull()
    for (const t of SITE_LAYOUTS) {
      const html = draw(layout(t))
      expect(html, t).not.toContain('Secret controller role')
      expect(html, t).not.toContain('job-private')
      expect(html, t).not.toContain('Quinn Holloway')
      expect(html, t).toContain('Asha Rao')
    }
  })

  it('branding changes the look and never the record text or the honesty lines', () => {
    for (const t of SITE_LAYOUTS) {
      const plain = draw(layout(t))
      const branded = draw(layout(t, stored()))
      expect(branded, t).toContain('Northfield Talent')
      expect(branded, t).toContain('https://cdn.example/cover.jpg')
      for (const fact of ['Data people, ready when you are.', 'Posted a job: Data engineer.', 'A data engineer joined the bench.', 'Northfield Staffing LLC has been on Etyme since', 'It is not a recommendation from Etyme']) {
        expect(plain, `${t}: ${fact}`).toContain(fact)
        expect(branded, `${t}: ${fact}`).toContain(fact)
      }
      expect(ids(branded, 'data-job')).toEqual(ids(plain, 'data-job'))
      expect(ids(branded, 'data-bench-card')).toEqual(ids(plain, 'data-bench-card'))
    }
  })

  it('branding the Owner has not approved is not drawn', () => {
    const look = lookFor({ siteTemplate: 'STATIC', ...stored(), siteBrandingApprovedHash: 'stale' })
    expect(look.branded).toBe(false)
    expect(look.displayName).toBeNull()
    expect(look.coverUrl).toBeNull()
    expect(draw(record(look))).not.toContain('Northfield Talent')
  })

  it('hiding the contact block hides the block and nothing else', () => {
    const html = draw(layout('STATIC', stored({ ...BRAND, showContact: false })))
    expect(html).not.toContain('(415) 555-0142')
    expect(html).toContain('Posted a job: Data engineer.')
  })

  it('the new default is pages, while a template a tenant stored is kept', () => {
    expect(DEFAULT_SITE_TEMPLATE).toBe('STATIC')
    expect(lookFor({}).template).toBe('STATIC')
    expect(lookFor({ siteTemplate: 'ASK_FIRST' }).template).toBe('ASK_FIRST')
    const schema = readFileSync(join(process.cwd(), 'prisma/schema.prisma'), 'utf8')
    expect(schema).toMatch(/siteTemplate\s+SiteTemplate\s+@default\(STATIC\)/)
    expect(schema).toMatch(/enum SiteTemplate \{\s+ASK_FIRST\s+FEED\s+BOARD/)
  })

  it('a yes given before record 164 still covers the same four values', () => {
    const four = { logoRef: 'https://cdn.example/logo.png', primaryColor: '#1F3A5F', secondaryColor: '#C0622E', fontPairing: 'SERIF_SANS' }
    const before = brandingFingerprint(four)
    expect(brandingFingerprint({ ...four, displayName: null, coverRef: null, faviconRef: null, showContact: true, socialLinks: [] })).toBe(before)
    expect(brandingFingerprint({ ...four, displayName: 'Northfield Talent' })).not.toBe(before)
    expect(brandingFingerprint({ ...four, showContact: false })).not.toBe(before)
  })

  it('a hard-to-read color is warned about and drawn exactly as saved', () => {
    const pale = { ...BRAND, primaryColor: '#F4F1A8' }
    expect(lookWarnings(pale).length).toBeGreaterThan(0)
    const look = lookFor({ siteTemplate: 'PROFILE_FEED', ...stored(pale) })
    expect(look.primary).toBe('#F4F1A8')
    expect(draw(record(look))).toContain('#F4F1A8')
  })

  it('a cover, favicon or social link is accepted only as an https address', () => {
    expect(checkBranding({ coverRef: 'http://x.example/a.jpg' }).ok).toBe(false)
    expect(checkBranding({ faviconRef: 'javascript:alert(1)' }).ok).toBe(false)
    expect(checkBranding({ socialLinks: [{ label: 'Site', url: 'ftp://x' }] }).ok).toBe(false)
    expect(checkBranding({ socialLinks: Array.from({ length: 7 }, () => ({ label: 'a', url: 'https://a.example' })) }).ok).toBe(false)
  })

  // Pax, 2026-12-06: agency-first skins. The firm's branding drives the whole look; Etyme is invisible.
  const ETYME_PALETTE = /#F0EEE6|#FBFAF7|#E7E4DA|#1F1E1D|#6B6862|#9C9891|#E3DFD5|#5228FF|#4421D6|#3F16E8|#EDE9FF|#C7CDF5|#4F6F52|#B83A3A|#00C800|Iowan|Gelasio|Palatino|IBM Plex|\bInter\b/i

  it('no Etyme palette value, cream canvas or house font appears in a tenant skin', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/site/[slug]/layouts.css'), 'utf8')
    expect(css).not.toMatch(ETYME_PALETTE)
    for (const t of SITE_LAYOUTS) {
      const plain = draw(layout(t))
      expect(plain.match(ETYME_PALETTE)?.[0] ?? null, t).toBeNull()
    }
  })

  it('every skin draws only from the tenant\'s own tokens, and unbranded it sets none', () => {
    for (const t of SITE_LAYOUTS) {
      const branded = draw(layout(t, stored()))
      expect(branded, t).toContain('data-agency-first')
      expect(branded, t).toContain('--t-primary:#1F3A5F')
      expect(branded, t).toContain('--t-accent:#C0622E')
      expect(branded, t).toContain('https://cdn.example/cover.jpg')
      const plain = draw(layout(t))
      expect(plain, t).toContain('class="tsite"')
      expect(plain, t).not.toContain('--t-primary')
    }
  })

  it('every proof-band figure equals a count on the record, and a zero is left off', () => {
    const site = layout('STATIC')
    expect(proofOf(site)).toEqual([
      { label: 'Open job', value: 1 },
      { label: 'On the bench', value: 2 },
      { label: 'Placements', value: 3 },
    ])
    for (const t of SITE_LAYOUTS) {
      const html = draw(layout(t))
      expect(html, t).toContain('data-proof-figure="Placements"')
      expect(html, t).not.toContain('data-proof-figure="Courses"')
    }
  })

  it('no layout file names another product', () => {
    for (const f of ['src/app/site/[slug]/layouts.tsx', 'src/components/settings/site-layout-panel.tsx', 'src/lib/site-settings.ts']) {
      const text = readFileSync(join(process.cwd(), f), 'utf8')
      expect(text, f).not.toMatch(/facebook|reddit|twitter|x\.com|\bFB\b|linkedin/i)
    }
  })
})
