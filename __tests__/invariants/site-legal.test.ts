import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { DoorView, PortalDoorView, DoorPageView, DoorLegalView } from '@/app/site/[slug]/door-view'
import { DOOR_TEMPLATES } from '@/lib/public-site/door'
import { tenantDoorPath } from '@/lib/public-site/tenant-paths'
import {
  LEGAL_KINDS, LEGAL_TITLES, standardLegalText, currentLegal, checkLegalBody, legalHref, STANDARD_TEXT_SAYS, OWN_TEXT_SAYS, LEGAL_MAX_CHARS,
} from '@/lib/public-site/site-legal'
import { PLUGIN_REGISTRY as PLUGINS } from '@/lib/plugin-registry'
import type { PublicSite } from '@/lib/public-site'

/**
 * Every firm's door has its own Terms and Privacy pages (Sharath,
 * 2026-12-15): linked from every footer, on the platform's standard text
 * from day one, the firm's own text once the Owner writes it, every version
 * kept with who and when. Every name here is a sample.
 */

function site(over: Partial<PublicSite> = {}, look: Partial<PublicSite['look']> = {}): PublicSite {
  return {
    name: 'Sample Firm', slug: 'sample', does: 'Supplies consultants.', kind: 'STAFFING',
    audience: 'TALENT_AND_BUYERS', locations: [], track: { placements: 0, activeNow: 0, clients: 0, isNew: true },
    skills: [], credentials: [], verifiedDomain: null, inNetwork: true, liveSince: '2026-10-19', tagline: 'Sample tagline.',
    intro: '', headings: {}, writtenBy: 'RULES', openPositions: [], reputation: null, comingFree: [], comingFreeSummary: null,
    joinBench: false, askBox: true, contact: null, courses: [], learnOpen: false, board: [], feed: [], pods: [], areas: [],
    look: { template: 'STATIC', branded: false, primary: null, secondary: null, headFont: null, bodyFont: null, fontHref: null, logoUrl: null, pages: [], displayName: null, coverUrl: null, faviconUrl: null, social: [], showContact: true, skin: null, ...look },
    ...over,
  } as PublicSite
}
const footOf = (html: string) => html.slice(html.indexOf('<footer'))
const day = (d: string) => new Date(`${d}T12:00:00Z`)

describe('every door links to its own Terms and Privacy', () => {
  it('in all five layouts', () => {
    for (const t of DOOR_TEMPLATES) {
      const foot = footOf(renderToStaticMarkup(createElement(DoorView, { site: site({}, { template: t }), nodes: {} })))
      expect(foot, t).toContain(`href="/site/sample/terms">${LEGAL_TITLES.TERMS}`)
      expect(foot, t).toContain(`href="/site/sample/privacy">${LEGAL_TITLES.PRIVACY}`)
    }
  })
  it('on the vendor portal and on every saved page', () => {
    const portal = renderToStaticMarkup(createElement(PortalDoorView, { site: site(), parts: { book: null, open: null, become: null } }))
    const page = renderToStaticMarkup(createElement(DoorPageView, { site: site(), page: { title: 'Sample page', body: 'Words.' } }))
    for (const html of [portal, page]) {
      expect(footOf(html)).toContain('href="/site/sample/terms"')
      expect(footOf(html)).toContain('href="/site/sample/privacy"')
    }
  })
  it('on a firm\'s own address, /terms and /privacy are the firm\'s pages, never Etyme\'s', () => {
    expect(tenantDoorPath('sample', '/terms')).toBe('/site/sample/terms')
    expect(tenantDoorPath('sample', '/privacy')).toBe('/site/sample/privacy')
    expect(legalHref('sample', 'TERMS')).toBe('/site/sample/terms')
    // Deeper paths are still the firm's own saved pages or its "no page here".
    expect(tenantDoorPath('sample', '/terms/old')).toBe('/site/sample/p/terms/old')
  })
  it('both pages exist as routes inside the door, auto-provisioned from the record', () => {
    for (const k of ['terms', 'privacy']) {
      const f = `src/app/site/[slug]/${k}/page.tsx`
      expect(existsSync(f), f).toBe(true)
      const src = readFileSync(f, 'utf8')
      expect(src).toContain('readSiteLegal(site.slug')
      expect(src).toContain('DoorLegalView')
    }
  })
})

describe('the standard text from day one, the firm\'s own text once written', () => {
  it('with no version saved, each page is the standard text with the firm\'s name, and says it is the standard text', () => {
    for (const k of LEGAL_KINDS) {
      const now = currentLegal(k, 'Sample Firm', [])
      expect(now.isStandard).toBe(true)
      expect(now.body).toBe(standardLegalText(k, 'Sample Firm'))
      expect(now.body).toContain('Sample Firm')
      const html = renderToStaticMarkup(createElement(DoorLegalView, { site: site(), legal: now }))
      expect(html).toContain(`<h1 data-grid-heading="" class="d-page-title">${LEGAL_TITLES[k]}</h1>`)
      expect(html).toContain(STANDARD_TEXT_SAYS)
      expect(html).not.toContain('written by the firm itself')
    }
  })
  it('the standard text is the firm\'s, not Etyme\'s: Etyme is never named in it', () => {
    for (const k of LEGAL_KINDS) expect(standardLegalText(k, 'Sample Firm')).not.toMatch(/etyme/i)
  })
  it('the newest saved version is what the door shows, and says the firm wrote it', () => {
    const v = [
      { version: 1, body: 'Old words.', writtenById: 'p1', writtenAt: day('2026-12-01') },
      { version: 2, body: 'New words.\n\nSecond paragraph.', writtenById: 'p1', writtenAt: day('2026-12-10') },
    ]
    const now = currentLegal('TERMS', 'Sample Firm', v)
    expect(now).toMatchObject({ isStandard: false, body: 'New words.\n\nSecond paragraph.', version: 2 })
    const html = renderToStaticMarkup(createElement(DoorLegalView, { site: site(), legal: now }))
    expect(html).toContain('<p>New words.</p><p>Second paragraph.</p>')
    expect(html).toContain(OWN_TEXT_SAYS)
  })
  it('a newest version with no text puts the door back on the standard text, and the older text is still kept', () => {
    const v = [
      { version: 1, body: 'Own words.', writtenById: 'p1', writtenAt: day('2026-12-01') },
      { version: 2, body: null, writtenById: 'p1', writtenAt: day('2026-12-02') },
    ]
    expect(currentLegal('PRIVACY', 'Sample Firm', v)).toMatchObject({ isStandard: true, version: 2 })
    expect(v).toHaveLength(2)
  })
  it('what the Owner may save: their text, trimmed, or none for the standard text; never empty or endless', () => {
    expect(checkLegalBody('  Our terms.  ')).toEqual({ ok: true, value: 'Our terms.' })
    expect(checkLegalBody(null)).toEqual({ ok: true, value: null })
    expect(checkLegalBody('   ').ok).toBe(false)
    expect(checkLegalBody(42).ok).toBe(false)
    expect(checkLegalBody('x'.repeat(LEGAL_MAX_CHARS + 1)).ok).toBe(false)
  })
})

describe('the Owner edits them in Settings', () => {
  it('the route is open while the site is off, so the pages are ready before it goes public', () => {
    const w = PLUGINS.find((p) => p.key === 'WEBSITE')!
    expect(w.routes.find((r) => r.prefix === '/api/settings/site-legal')?.by).toBe('OPEN')
  })
  it('only a verified Owner saves; every save is a new version and an Event; nothing is overwritten', () => {
    const src = readFileSync('src/app/api/settings/site-legal/route.ts', 'utf8')
    expect(src).toContain('maySwitchPlugin(')
    expect(src).toContain('realPersonId(caller)')
    expect(src).toContain("type: 'site.legal_saved'")
    expect(src).toContain('siteLegalText.create(')
    expect(src).not.toMatch(/siteLegalText\.(update|upsert|delete)/)
  })
  it('Settings shows the editor beside the site\'s layout', () => {
    expect(readFileSync('src/components/settings/plugins-panel.tsx', 'utf8')).toContain('<SiteLegalPanel />')
  })
})
