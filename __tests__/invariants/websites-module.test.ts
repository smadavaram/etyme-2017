import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { DoorView, PortalDoorView, DoorPageView } from '@/app/site/[slug]/door-view'
import { doorModel, portalModel, DOOR_TEMPLATES, DOOR_SKINS, DEMO_TAG } from '@/lib/public-site/door'
import { doorBranding, inkOn } from '@/lib/public-site/door-branding'
import { TEMPLATE_SHAPES } from '@/lib/public-site/door-template'
import { isDoorSkin, SKIN_NAMES } from '@/lib/public-site/door-skin'
import { tenantDoorPath, ETYME_ONLY_PATHS } from '@/lib/public-site/tenant-paths'
import { SITE_LAYOUTS, SITE_TEMPLATE_NAMES, SITE_LAYOUT_SAYS } from '@/lib/site-settings'
import type { PublicSite } from '@/lib/public-site'
import { NoPageHere, isFirmAddress } from '@/app/site/no-page-here'

/**
 * The Websites module (Pax, 2026-12-12): five door layouts a firm chooses
 * from, the vendor portal as a sixth door, template / skin / branding kept
 * apart, proof from the record only, demo data always marked DEMO, no Etyme
 * line unless the firm opts in, no hosting charge, and a firm's address that
 * always serves its own door. Every name here is a sample.
 */

function site(over: Partial<PublicSite> = {}, look: Partial<PublicSite['look']> = {}): PublicSite {
  return {
    name: 'Sample Firm', slug: 'sample', does: 'Supplies consultants through other staffing firms.', kind: 'STAFFING',
    audience: 'TALENT_AND_BUYERS', locations: ['Durham, NC'], track: { placements: 0, activeNow: 0, clients: 0, isNew: true },
    skills: [], credentials: [], verifiedDomain: null, inNetwork: true, liveSince: '2026-10-19', tagline: 'Sample tagline.',
    intro: '', headings: {}, writtenBy: 'RULES', openPositions: [], reputation: null, comingFree: [], comingFreeSummary: null,
    joinBench: true, askBox: true, contact: null, courses: [], learnOpen: false, board: [], feed: [], pods: [],
    areas: [{ name: 'Data Engineering', skills: [], evidence: 0, by: 'OWNER' }],
    look: { template: 'STATIC', branded: false, primary: null, secondary: null, headFont: null, bodyFont: null, fontHref: null, logoUrl: null, pages: [], displayName: null, coverUrl: null, faviconUrl: null, social: [], showContact: true, skin: null, ...look },
    ...over,
  } as PublicSite
}
const job = (n: number) => ({ id: `j${n}`, kind: 'ROLE', title: `Sample Role ${n}`, skills: ['SQL'], location: 'Remote', type: 'Contract, remote', client: null, postedOn: '2026-12-01' })
const draw = (s: PublicSite) => renderToStaticMarkup(createElement(DoorView, { site: s, nodes: {} }))
const portal = (s: PublicSite) => renderToStaticMarkup(createElement(PortalDoorView, { site: s, parts: { book: null, open: createElement('p', null, 'OPEN-JOBS'), become: createElement('p', null, 'BECOME-FORM') } }))

describe('five layouts a firm chooses from, plus the vendor portal as a sixth door', () => {
  it('Settings offers exactly the five layouts, each with a plain name and one line', () => {
    expect([...SITE_LAYOUTS]).toEqual([...DOOR_TEMPLATES])
    expect(SITE_LAYOUTS).toHaveLength(5)
    for (const k of SITE_LAYOUTS) {
      expect(SITE_TEMPLATE_NAMES[k]).toBeTruthy()
      expect(SITE_LAYOUT_SAYS[k]).toBeTruthy()
    }
  })

  it('each layout opens with its own hero shape (one simple mechanic each)', () => {
    const shapes = DOOR_TEMPLATES.map((t) => TEMPLATE_SHAPES[t].hero)
    expect(new Set(shapes).size).toBe(5)
  })

  it('every layout and every look draws the problem first, one primary action in the hero, and proof up front', () => {
    for (const t of DOOR_TEMPLATES) for (const k of DOOR_SKINS) {
      const html = draw(site({ board: [job(1)] as never, skills: [{ skill: 'SQL', count: 6 }] }, { template: t, skin: k }))
      const hero = html.slice(html.indexOf('data-door-section="hero"'), html.indexOf('data-door-section="evidence"'))
      expect(hero, `${t} ${k}`).toContain('data-problem')
      expect(hero.match(/data-primary/g)?.length, `${t} ${k}`).toBe(1)
      expect(html.indexOf('data-proof'), `${t} ${k}`).toBeGreaterThan(-1)
      expect(html.indexOf('data-proof'), `${t} ${k}`).toBeLessThan(html.indexOf('data-door-section="evidence"') + 400)
    }
  })

  it('the job board shows the first open jobs in the hero and leads with them', () => {
    const s = site({ board: [job(1), job(2), job(3), job(4), job(5), job(6)] as never }, { template: 'JOB_BOARD' })
    const m = doorModel(s, ['board'])
    expect(m.problem).toBe('Looking for your next Data Engineering contract?')
    expect(m.primary).toEqual({ label: 'See open jobs', href: '#board' })
    expect(m.jobs).toHaveLength(4)
    // The hero lists the jobs only where the page draws the board they link to (UI defect R5, dead anchors).
    const html = renderToStaticMarkup(createElement(DoorView, { site: s, nodes: { board: createElement('div') } }))
    expect(html).toContain('data-hero-jobs')
    expect(html).toContain('and 2 more open jobs')
    expect(draw(s)).not.toContain('data-hero-jobs')
  })

  it('the bench layout shows consented skill counts in the hero, names nobody, and asks first', () => {
    const s = site({ skills: [{ skill: 'SQL', count: 6 }, { skill: 'Python', count: 3 }, { skill: 'Zero', count: 0 }] }, { template: 'BENCH' })
    const m = doorModel(s, [])
    expect(m.primary.href).toBe('#ask')
    expect(m.skills.map((x) => x.skill)).toEqual(['SQL', 'Python'])
    const html = draw(s)
    expect(html).toContain('data-hero-skills')
    expect(html).toContain('No one is named.')
  })

  it('the vendor portal opens on the supplier’s problem with one action, Become a supplier', () => {
    const s = site({ audience: 'SUPPLIERS', openPositions: [{ id: 'p1', title: 'Sample Role', skills: [], location: null, heads: 1, postedAt: '2026-12-01', openFor: '3 days' }], reputation: { suppliers: 4 } as never })
    const m = portalModel(s, ['openPositions'])
    expect(m.kind).toBe('PORTAL')
    expect(m.problem).toBe('Have the people Sample Firm needs?')
    expect(m.primary).toEqual({ label: 'Become a supplier', href: '#become' })
    expect(m.proof.map((f) => f.label)).toEqual(['job open to suppliers', 'suppliers with people here', 'on the record since'])
    const html = portal(s)
    expect(html).toContain('data-kind="PORTAL"')
    const hero = html.slice(html.indexOf('data-door-section="hero"'), html.indexOf('data-door-section="evidence"'))
    expect(hero.match(/data-primary/g)?.length).toBe(1)
    expect(html).toContain('id="become"')
    expect(html).toContain('OPEN-JOBS')
    expect(html).toContain('BECOME-FORM')
    expect(html).not.toMatch(/Etyme/)
  })

  it('the portal page draws through the shared door, never Etyme’s name', () => {
    const src = readFileSync('src/app/portal/[slug]/page.tsx', 'utf8')
    expect(src).toContain('PortalDoorView')
    expect(src).not.toMatch(/on Etyme|Powered by/)
  })
})

describe('template, skin and branding stay separate layers', () => {
  it('a skin is never a layout and never branding: every skin has a name, and an unknown one falls back', () => {
    for (const k of DOOR_SKINS) expect(SKIN_NAMES[k].name).toBeTruthy()
    expect(isDoorSkin('NOT_A_SKIN')).toBe(false)
    expect(doorModel(site({}, { template: 'BENCH', skin: 'NOT_A_SKIN' }), []).skin).toBe('STUDIO')
    expect(doorModel(site({}, { template: 'BENCH', skin: 'CLASSIC' }), []).skin).toBe('CLASSIC')
  })

  it('branding is only the firm’s approved values, as variables; its color is never changed', () => {
    expect(doorBranding(site().look, 'Sample Firm').vars).toEqual({})
    const b = doorBranding(site({}, { branded: true, primary: '#F4F1A8' }).look, 'Sample Firm')
    expect(b.vars['--b-primary']).toBe('#F4F1A8')
    expect(b.vars['--b-on-primary']).toBe('#111114')
    expect(inkOn('#1F3A5F')).toBe('#ffffff')
  })

  it('the skins stylesheet carries no Etyme palette and sets no structure', () => {
    const css = readFileSync('src/app/site/[slug]/door-skins.css', 'utf8')
    for (const c of ['#F0EEE6', '#FBFAF7', '#5228FF', '#4421D6', 'Iowan']) expect(css.toLowerCase()).not.toContain(c.toLowerCase())
    expect(css).not.toMatch(/\[data-template=/)
    expect(css).not.toMatch(/grid-template-columns/)
  })

  it('Settings saves the look and the opt-in without touching the branding yes', () => {
    const src = readFileSync('src/app/api/settings/site-branding/route.ts', 'utf8')
    expect(src).toContain('isDoorSkin(body.skin)')
    expect(src).toContain("typeof body.runsOnEtyme !== 'boolean'")
    const skinBlock = src.slice(src.indexOf('if (body.skin !== undefined)'), src.indexOf('if (body.branding !== undefined)'))
    expect(skinBlock).not.toContain('siteBrandingApprovedAt')
  })
})

describe('proof from the record only, demo data always marked DEMO', () => {
  it('a demo firm’s door says DEMO in its bar and beside every count; a real firm’s never does', () => {
    const demo = site({ demo: true, track: { placements: 3, activeNow: 1, clients: 1, isNew: false } })
    const html = draw(demo)
    expect(html).toContain('data-demo-band')
    const counts = (html.match(/data-proof-figure="(?!on the record since)/g) ?? []).length
    expect(counts).toBeGreaterThan(0)
    expect((html.match(new RegExp(`data-demo-tag[^>]*>${DEMO_TAG}<`, 'g')) ?? []).length).toBeGreaterThanOrEqual(counts)
    expect(draw(site())).not.toContain('data-demo')
  })

  it('the record reader carries the demo flag from the company row', () => {
    const src = readFileSync('src/lib/public-site.ts', 'utf8')
    expect(src).toContain('isDemo: true')
    expect(src).toContain('demo: company.isDemo === true')
  })
})

describe('no Etyme line unless the firm opts in, and hosting is never a charge', () => {
  it('a door names Etyme only where the firm turned "Runs on Etyme" on', () => {
    expect(draw(site())).not.toMatch(/Etyme/)
    expect(draw(site({ runsOnEtyme: true })).match(/Runs on Etyme/g)).toHaveLength(1)
  })

  it('no door, portal or site setting prices hosting', () => {
    const files = [
      'src/app/site/[slug]/door-view.tsx', 'src/app/site/[slug]/site-view.tsx', 'src/app/portal/[slug]/page.tsx',
      'src/components/settings/site-layout-panel.tsx', 'src/app/api/settings/site-branding/route.ts',
    ]
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/hosting[^\n]{0,40}\$|\$[0-9][^\n]{0,40}hosting|hosting fee|per month for hosting/i)
  })
})

describe('a firm’s address always serves its own door', () => {
  it('every path maps onto the firm’s own door, never another firm’s and never Etyme’s pages', () => {
    expect(tenantDoorPath('sample-firm', '/')).toBe('/site/sample-firm')
    expect(tenantDoorPath('sample-firm', '/portal')).toBe('/portal/sample-firm')
    expect(tenantDoorPath('sample-firm', '/portal/other-firm')).toBe('/portal/sample-firm')
    expect(tenantDoorPath('sample-firm', '/site/other-firm')).toBe('/site/sample-firm')
    expect(tenantDoorPath('sample-firm', '/site/other-firm/p/about')).toBe('/site/sample-firm/p/about')
    expect(tenantDoorPath('sample-firm', '/p/about')).toBe('/site/sample-firm/p/about')
    expect(tenantDoorPath('sample-firm', '/pricing')).toBe('/site/sample-firm/p/pricing')
    // Never Etyme's terms: since 2026-12-15 every door has its own Terms page (site-legal.test.ts).
    expect(tenantDoorPath('talent.firm.example', '/terms')).toBe('/site/talent.firm.example/terms')
    expect(tenantDoorPath('sample-firm', '/api/site/sample-firm/ask')).toBeNull()
    expect(tenantDoorPath('sample-firm', '/learn')).toBeNull()
  })

  it('every Etyme marketing page is listed, so a new one is never reachable on a firm’s address', () => {
    const dir = join(process.cwd(), 'src/app/(site)')
    const folders = readdirSync(dir).filter((f) => statSync(join(dir, f)).isDirectory() && !f.startsWith('_') && !f.startsWith('('))
    for (const f of folders) expect(ETYME_ONLY_PATHS as readonly string[], f).toContain(f)
  })
})

describe('a page that is not there, on a firm’s address, is the firm’s own neutral page', () => {
  it('the neutral page names no Etyme and links only to the firm’s own door', () => {
    const html = renderToStaticMarkup(createElement(NoPageHere))
    expect(html).toContain('There is no page at this address.')
    expect(html).not.toMatch(/etyme/i)
    expect(html.match(/href="[^"]*"/g)).toEqual(['href="/"'])
  })

  it('a firm’s subdomain or own domain counts as its address, Etyme’s own host does not', () => {
    expect(isFirmAddress('SUBDOMAIN')).toBe(true)
    expect(isFirmAddress('CUSTOM')).toBe(true)
    expect(isFirmAddress('PLATFORM')).toBe(false)
    expect(isFirmAddress(null)).toBe(false)
  })

  it('the app’s not-found page draws it on a firm’s address, before any Etyme logo or app link', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/not-found.tsx'), 'utf8')
    const body = src.slice(src.indexOf('export default function NotFound'))
    const guard = body.indexOf("isFirmAddress(headers().get('x-etyme-host-kind'))) return <NoPageHere />")
    expect(guard).toBeGreaterThan(-1)
    // Decision 213: Etyme's not-found page draws the one public header (SiteHeader) and the footer.
    expect(guard).toBeLessThan(body.indexOf('<SiteHeader'))
    expect(guard).toBeLessThan(body.indexOf('/dashboard'))
  })

  it('the middleware sets the host kind the not-found page reads', () => {
    const mw = readFileSync(join(process.cwd(), 'src/middleware.ts'), 'utf8')
    expect(mw).toContain("headers.set('x-etyme-host-kind', kind)")
  })

  it('the door’s own "no page here" is the same neutral page', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/site/[slug]/p/[page]/not-found.tsx'), 'utf8')
    expect(src).toContain('<NoPageHere />')
  })
})

describe('a firm’s own saved pages wear its door, not Etyme’s look', () => {
  const page = { title: 'About us', body: 'First paragraph.\n\nSecond paragraph.' }
  const draw = (over: Partial<PublicSite> = {}) => renderToStaticMarkup(createElement(DoorPageView, { site: site(over), page }))

  it('the page carries the door’s layout and look, and none of Etyme’s palette or serif', () => {
    const html = draw()
    expect(html).toMatch(/class="door"[^>]*data-template="[A-Z_]+"[^>]*data-skin="[A-Z]+"/)
    expect(html).not.toMatch(/etyme-(canvas|ink|rule|surface|muted)|font-serif/)
    expect(html).toContain('<p>First paragraph.</p><p>Second paragraph.</p>')
  })

  it('the firm’s name links back to its own door', () => {
    expect(draw()).toContain('href="/site/sample"')
  })

  it('a demo firm’s page is marked DEMO, and Etyme is named only where the firm opted in', () => {
    expect(draw({ demo: true })).toContain('data-demo-band')
    expect(draw()).not.toContain('data-demo-band')
    expect(draw()).not.toContain('Runs on Etyme')
    expect(draw({ runsOnEtyme: true }).match(/Runs on Etyme/g)).toHaveLength(1)
  })
})
