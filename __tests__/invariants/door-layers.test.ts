import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { DoorView } from '@/app/site/[slug]/door-view'
import { DOOR_TEMPLATES, DOOR_SKINS, templateFor, skinFor, doorModel, proofOf } from '@/lib/public-site/door'
import { SITE_TEMPLATES } from '@/lib/site-settings'
import type { PublicSite } from '@/lib/public-site'

// Decision 179: template (structure) × skin (look) × branding (the firm's own) are separate layers.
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

describe('the door: three layers (decision 179)', () => {
  it('every template renders under every skin, with the problem line first and one primary action in the hero', () => {
    for (const t of DOOR_TEMPLATES) for (const k of DOOR_SKINS) {
      const html = draw(site({}, { template: t, skin: k }))
      expect(html).toContain(`data-template="${t}"`)
      expect(html).toContain(`data-skin="${k}"`)
      const hero = html.slice(html.indexOf('data-door-section="hero"'), html.indexOf('data-door-section="evidence"'))
      expect(hero.match(/data-primary/g)?.length).toBe(1)
      expect(html.indexOf('data-problem')).toBeLessThan(html.indexOf('data-door-section="evidence"'))
      expect(html).toContain('RECORD-LINE')
    }
  })

  it('branding never edits record text: the same record words under any colors and fonts', () => {
    const plain = draw(site())
    const branded = draw(site({}, { branded: true, primary: '#0f5c4a', secondary: '#d97706', headFont: "'Lora', serif" }))
    const words = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
    expect(words(branded)).toBe(words(plain))
    expect(branded).toContain('--b-primary:#0f5c4a')
    expect(plain).not.toContain('--b-primary')
  })

  it('every stored layout, old or new, maps to one of the four templates', () => {
    for (const v of SITE_TEMPLATES) expect(DOOR_TEMPLATES).toContain(templateFor(v))
    expect(templateFor('STATIC')).toBe('ESTABLISHED')
    expect(templateFor('ASK_FIRST')).toBe('LAUNCH')
    expect(templateFor('TIMELINE_FEED')).toBe('COMMUNITY')
    expect(templateFor('BOARD')).toBe('JOB_BOARD')
    expect(templateFor('NOT_A_TEMPLATE')).toBe('ESTABLISHED')
    expect(skinFor(null, 'COMMUNITY')).toBe('SOCIAL')
    expect(skinFor('CLASSIC', 'LAUNCH')).toBe('CLASSIC')
  })

  it('proof is only the record’s own counts above zero, never a padded figure', () => {
    const facts = proofOf(site())
    expect(facts.map((f) => f.label)).toEqual(['on the record since'])
  })

  it('the Owner’s own problem line wins over the drafted one', () => {
    expect(doorModel(site({ headings: { problem: 'Short of data engineers?' } }), []).problem).toBe('Short of data engineers?')
  })

  it('a template never drops a record section the record has', () => {
    const m = doorModel(site({}, { template: 'LAUNCH' }), ['credentials', 'feed'])
    expect(m.slots).toContain('credentials')
    expect(m.slots).toContain('feed')
  })

  it('the door stylesheet carries no Etyme palette and the template rules carry no color', () => {
    const css = readFileSync('src/app/site/[slug]/door.css', 'utf8')
    for (const c of ['#F0EEE6', '#FBFAF7', '#5228FF', '#4421D6', 'Iowan']) expect(css.toLowerCase()).not.toContain(c.toLowerCase())
    const templateRules = css.split('\n').filter((l) => l.includes('[data-template='))
    for (const l of templateRules) expect(l).not.toMatch(/#[0-9a-f]{3,6}|color:|background/i)
  })
})
