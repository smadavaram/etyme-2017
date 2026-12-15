import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { DoorView } from '@/app/site/[slug]/door-view'
import { SiteView } from '@/app/site/[slug]/site-view'
import { lookFor } from '@/lib/public-site/site-look'
import { doorModel, DOOR_TEMPLATES, DEMO_TAG, TRAINING_SECTIONS } from '@/lib/public-site/door'
import { TEMPLATE_SHAPES } from '@/lib/public-site/door-template'
import { OPENING_CARDS, routeFor } from '@/lib/training/courses/opening'
import { JoinPanel } from '@/app/learn/_components/join-panel'
import type { PublicSite } from '@/lib/public-site'

/**
 * Trainings first on every firm's door (Sharath, 2026-12-15): the top
 * content section, the free course's "What are you?" one tap away with no
 * sign-in to look, the firm's featured courses (its own and adopted), proof
 * from the record only, DEMO on a demo firm, and a finished course that
 * lands on this firm, never on a generic sign-up. Every name is a sample.
 */

function site(over: Partial<PublicSite> = {}, look: Partial<PublicSite['look']> = {}): PublicSite {
  return {
    name: 'Sample Firm', slug: 'sample', does: 'Supplies consultants through other staffing firms.', kind: 'STAFFING',
    audience: 'TALENT_AND_BUYERS', locations: ['Durham, NC'], track: { placements: 0, activeNow: 0, clients: 0, isNew: true },
    skills: [], credentials: [], verifiedDomain: null, inNetwork: true, liveSince: '2026-10-19', tagline: 'Sample tagline.',
    intro: '', headings: {}, writtenBy: 'RULES', openPositions: [], reputation: null, comingFree: [], comingFreeSummary: null,
    joinBench: true, askBox: true, contact: null, courses: [], learnOpen: true, board: [], feed: [], pods: [],
    doorLearn: {
      featured: [{ id: 'c1', title: 'Sample SQL Basics', hours: 6 }, { id: 'c2', title: 'Sample Cloud Course', hours: null, adopted: true }],
      proof: ['12 people finished Sample SQL Basics on Etyme'],
      offer: 'Getting ready is optional and separate from applying.',
    },
    areas: [{ name: 'Data Engineering', skills: [], evidence: 0, by: 'OWNER' }],
    look: { template: 'STATIC', branded: false, primary: null, secondary: null, headFont: null, bodyFont: null, fontHref: null, logoUrl: null, pages: [], displayName: null, coverUrl: null, faviconUrl: null, social: [], showContact: true, skin: null, ...look },
    ...over,
  } as PublicSite
}
const draw = (s: PublicSite, nodes: Record<string, unknown> = {}) => renderToStaticMarkup(createElement(DoorView, { site: s, nodes: nodes as never }))
const full = (s: PublicSite) => renderToStaticMarkup(createElement(SiteView, { site: s }))
const sectionOrder = (html: string) => [...html.matchAll(/data-door-section="([a-zA-Z]+)"/g)].map((x) => x[1])

describe('Trainings is the first content section on every layout', () => {
  it('every layout names Trainings right after the proof', () => {
    for (const t of DOOR_TEMPLATES) {
      const slots = TEMPLATE_SHAPES[t].slots as readonly string[]
      expect(slots.indexOf('trainings'), t).toBe(slots.indexOf('evidence') + 1)
    }
  })

  it('drawn after the hero and the proof, before every other section, in all five layouts', () => {
    for (const t of DOOR_TEMPLATES) {
      const order = sectionOrder(draw(site({}, { template: t })))
      expect(order.slice(0, 3), t).toEqual(['hero', 'evidence', 'trainings'])
    }
  })

  it('the bar links to it first', () => {
    const html = draw(site())
    const bar = html.slice(0, html.indexOf('<main'))
    expect(bar).toContain('href="#trainings"')
    expect(bar.indexOf('#trainings')).toBeLessThan(Math.max(bar.indexOf('#lanes'), bar.indexOf('#trainings') + 1))
  })

  it('the old learning, featured, proof and course-list sections are not drawn a second time lower down', () => {
    const nodes = Object.fromEntries(TRAINING_SECTIONS.map((k) => [k, createElement('p', null, `OLD-${k}`)]))
    const m = doorModel(site(), TRAINING_SECTIONS)
    for (const k of TRAINING_SECTIONS) expect(m.slots).not.toContain(k)
    const html = draw(site(), nodes)
    // The learning link, the featured courses, the proof and the full course list each show once, inside Trainings, still marked as themselves.
    const t = html.slice(html.indexOf('data-door-section="trainings"'))
    const inside = t.slice(0, t.indexOf('</section>'))
    for (const k of TRAINING_SECTIONS) {
      expect(inside, k).toContain(`data-section="${k}"`)
      expect(inside, k).toContain(`OLD-${k}`)
      expect(html.split(`OLD-${k}`).length - 1, k).toBe(1)
    }
  })

  it('a firm whose learning site is off draws no Trainings section and no link to it', () => {
    const html = draw(site({ learnOpen: false }))
    expect(html).not.toContain('data-door-section="trainings"')
    expect(html).not.toContain('#trainings')
  })
})

describe('what Trainings shows', () => {
  const html = full(site({}, lookFor({ siteTemplate: 'STATIC' }) as never))
  const t = html.slice(html.indexOf('data-door-section="trainings"'), html.indexOf('</section>', html.indexOf('data-door-section="trainings"')))

  it('"What are you?" is one tap away, on this firm\'s own learning site, with no sign-in in the way', () => {
    expect(t).toMatch(/data-trainings-entry[^>]*>What are you\? Start a free course/)
    expect(t).toContain('href="/learn/sample"')
    expect(t).not.toContain('/login')
  })

  it('the free courses link straight to each live track on this firm\'s site', () => {
    for (const c of OPENING_CARDS.filter((x) => x.live)) {
      expect(t).toContain(`href="${routeFor('sample', c.track)}"`)
      expect(t).toContain(c.label)
    }
  })

  it('the firm\'s featured courses show, its own and adopted, each marked for what it is', () => {
    expect(t).toContain('Sample SQL Basics')
    expect(t).toContain('6 hours')
    expect(t).toContain('Sample Cloud Course')
    expect(t).toContain('Adopted course')
  })

  it('proof is the record\'s counts only, and a demo firm\'s counts say DEMO', () => {
    expect(t).toContain('12 people finished Sample SQL Basics on Etyme')
    expect(t).not.toContain(DEMO_TAG)
    const demo = full(site({ demo: true } as never, lookFor({ siteTemplate: 'STATIC' }) as never))
    const d = demo.slice(demo.indexOf('data-door-section="trainings"'), demo.indexOf('</section>', demo.indexOf('data-door-section="trainings"')))
    expect(d).toMatch(/12 people finished Sample SQL Basics on Etyme<em[^>]*data-demo-tag/)
  })

  it('the door keeps exactly one filled action: the Trainings link is outlined, not a second button', () => {
    expect(t).not.toContain('d-btn')
    expect(html.match(/data-primary/g)?.length).toBe(1)
  })
})

describe('finishing a course lands on this firm', () => {
  it('signing in at the end keeps the firm and comes back to the same page', () => {
    const out = renderToStaticMarkup(createElement(JoinPanel, { tenant: 'sample', firm: 'Sample Firm', signedIn: false, back: '/learn/sample/entry/finish' }))
    expect(out).toContain('href="/login?from=sample&amp;next=%2Flearn%2Fsample%2Fentry%2Ffinish"')
    expect(out).not.toContain('href="/login"')
  })

  it('the lesson page hands the panel its own address', () => {
    const shell = readFileSync('src/app/learn/_components/lesson-shell.tsx', 'utf8')
    expect(shell).toMatch(/<JoinPanel [^>]*back=\{href\(step\.key\)\}/)
  })
})
