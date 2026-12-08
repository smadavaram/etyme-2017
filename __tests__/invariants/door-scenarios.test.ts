import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { DoorView } from '@/app/site/[slug]/door-view'
import { doorModel } from '@/lib/public-site/door'
import type { PublicSite } from '@/lib/public-site'

// Decision 179 scenarios: the door as a reader meets it. Template (structure) × skin (look) × branding (the firm's own) are separate layers.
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
const draw = (s: PublicSite) => renderToStaticMarkup(createElement(DoorView, { site: s, nodes: { feed: createElement('p', null, 'RECORD-LINE') } }))

describe('the door, five scenarios (decision 179)', () => {
  it('a new firm with nothing yet opens on its problem, shows only its start date as proof, and offers Ask', () => {
    const m = doorModel(site({ areas: [] }), [])
    expect(m.problem).toBe('Need a consultant who can start soon?')
    expect(m.proof.map((f) => f.label)).toEqual(['on the record since'])
    expect(m.primary).toEqual({ label: 'Ask for a consultant', href: '#ask' })
  })
  it('a firm with a public job sends the reader to its jobs first, and counts them', () => {
    const job = { id: 'j1', title: 'Data engineer', kind: 'JOB', type: 'Contract', location: 'Remote', client: null, skills: [] }
    const m = doorModel(site({ board: [job] as never }), ['board'])
    expect(m.primary.href).toBe('#board')
    expect(m.proof.find((f) => f.label === 'open job')?.value).toBe('1')
  })
  it('a client’s page speaks to suppliers and points at its open positions', () => {
    const m = doorModel(site({ audience: 'SUPPLIERS', joinBench: false, askBox: false }), ['openPositions'])
    expect(m.problem).toBe('Have the people Sample Firm needs?')
    expect(m.primary.href).toBe('#openPositions')
  })
  it('colors saved without the Owner’s yes are not drawn', () => {
    const html = draw(site({}, { branded: false, primary: null }))
    expect(html).not.toContain('--b-primary')
  })
  it('a firm that hid its contact still has a way to reach it, through Ask', () => {
    const html = draw(site({ contact: null }))
    expect(html).toContain('href="#ask"')
    expect(html).toContain('data-door-section="reach"')
  })
})
