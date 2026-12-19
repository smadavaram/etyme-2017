import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { SiteView } from '@/app/site/[slug]/site-view'
import { DOOR_TEMPLATES } from '@/lib/public-site/door'
import type { PublicSite } from '@/lib/public-site'

/**
 * UI defect R5, "two dead anchors" (2026-12-13). Two links on a public
 * door pointed at the Ask box where the page draws none: the contact
 * section's "Ask … a question" on a suppliers' door, and the empty job
 * board's "Ask what is coming" on a firm with the Ask box off. A third was
 * found on the way: "See open jobs" pointed at #board on a firm with public
 * jobs and no bench, where the board is not drawn. Every in-page link on a
 * drawn door now lands on something the page draws, for every template and
 * every mix of jobs, bench and ask box.
 */
function site(over: Partial<PublicSite> = {}, look: Partial<PublicSite['look']> = {}): PublicSite {
  return {
    name: 'Sample Firm', slug: 'sample', does: 'Supplies consultants.', kind: 'STAFFING',
    audience: 'TALENT_AND_BUYERS', locations: ['Durham, NC'], track: { placements: 0, activeNow: 0, clients: 0, isNew: true },
    skills: [], credentials: [], verifiedDomain: null, inNetwork: true, liveSince: '2026-10-19', tagline: 'Sample tagline.',
    intro: '', headings: {}, writtenBy: 'RULES', openPositions: [], reputation: null, comingFree: [], comingFreeSummary: null,
    joinBench: true, askBox: true, contact: null, courses: [], learnOpen: false, board: [], feed: [], pods: [],
    areas: [{ name: 'Data Engineering', skills: [], evidence: 0, by: 'OWNER' }],
    look: { template: 'STATIC', branded: false, primary: null, secondary: null, headFont: null, bodyFont: null, fontHref: null, logoUrl: null, pages: [], displayName: null, coverUrl: null, faviconUrl: null, social: [], showContact: true, skin: null, ...look },
    ...over,
  } as PublicSite
}
const job = { id: 'j1', kind: 'CONTRACT', title: 'Data Engineer', skills: ['SQL'], location: 'Remote', type: 'Contract, remote', client: null, postedOn: 'Dec 1, 2026' }

const draw = (s: PublicSite) => renderToStaticMarkup(createElement(SiteView, { site: s }))
function deadAnchors(html: string): string[] {
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))
  return [...html.matchAll(/\shref="#([^"]+)"/g)].map((m) => m[1]).filter((a) => !ids.has(a))
}

describe('every in-page link on a public door lands on something drawn', () => {
  it('for every template, with or without jobs, bench and ask box, for buyers and for suppliers', () => {
    const bad: string[] = []
    for (const template of DOOR_TEMPLATES) {
      const stored = ({ ESTABLISHED: 'STATIC', LAUNCH: 'ASK_FIRST', COMMUNITY: 'TIMELINE_FEED', JOB_BOARD: 'BOARD', BENCH: 'BENCH' } as const)[template]
      for (const audience of ['TALENT_AND_BUYERS', 'SUPPLIERS'] as const)
        for (const joinBench of [true, false]) for (const askBox of [true, false]) for (const board of [[], [job]]) {
          const html = draw(site({ audience, joinBench, askBox, board } as Partial<PublicSite>, { template: stored }))
          for (const a of deadAnchors(html)) bad.push(`${template} ${audience} bench=${joinBench} ask=${askBox} jobs=${board.length}: #${a}`)
        }
    }
    expect(bad).toEqual([])
  })

  it('a firm with public jobs and no bench gets no See open jobs button, since it draws no board', () => {
    const html = draw(site({ joinBench: false, askBox: false, board: [job] } as Partial<PublicSite>))
    expect(html).not.toContain('href="#board"')
  })
})
