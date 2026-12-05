import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import {
  FREE_PLACES, freePlaces, learnerToken, leadIdFromToken, thanksSays, PLACES_FULL_SAYS,
} from '@/lib/public-site/course-door'
import { OFFER_LINE, START_WORDS, doorAnswerForTrack, trackKeyFor } from '@/lib/public-site/course-door-page'

/**
 * Decision 158, items 1 to 3: the learning site looks like the main site,
 * starting a track asks for an email first, and the door, the box and the
 * track read as one site.
 */
const root = process.cwd()
const src = (f: string) => readFileSync(join(root, f), 'utf8')
const walk = (dir: string, out: string[] = []): string[] => {
  for (const e of readdirSync(dir)) {
    const f = join(dir, e)
    if (statSync(f).isDirectory()) walk(f, out); else if (/\.tsx?$/.test(e)) out.push(f)
  }
  return out
}

describe('one chrome on every learning page (decision 158, item 1)', () => {
  const layout = src('src/app/learn/[tenant]/layout.tsx')

  it("every learning page draws the main site's header, logo and footer from one shared component", () => {
    // Every page under /learn/[tenant] (track, lesson, recap, wrap-up, project, complete, home, manage) sits under this layout.
    expect(layout).toMatch(/import \{ SiteHeader, FooterRow \} from '@\/lib\/public-site\/frame'/)
    expect(layout).toContain('<SiteHeader />')
    expect(layout).toContain('<FooterRow />')
  })

  it('no learning file draws a header, a footer or the logo of its own', () => {
    for (const f of walk(join(root, 'src/app/learn'))) {
      const s = readFileSync(f, 'utf8')
      expect(s, f).not.toMatch(/<header[\s>]/)
      expect(s, f).not.toMatch(/<footer[\s>]/)
      expect(s, f).not.toContain('EtymeLogo')
    }
  })

  it("the firm's own logo, name and accent stay in a band under the main header", () => {
    expect(layout).toContain('data-learn-band')
    expect(layout).toContain('t.look.logoUrl')
    expect(layout).toContain('--learn-accent')
    expect(layout.indexOf('<SiteHeader />')).toBeLessThan(layout.indexOf('data-learn-band'))
  })

  it('the learning site counts no visits, because it is a firm\'s site and not a marketing page', () => {
    expect(layout).not.toContain('SiteFooter')
    expect(layout).not.toContain('@vercel/analytics')
  })
})

describe('the email box that starts a track (decision 158, item 2)', () => {
  it('the offer reads exactly as decision 155 words it', () => {
    expect(OFFER_LINE).toBe('Free for the first 100 learners. $7.99 after.')
    expect(FREE_PLACES).toBe(100)
  })

  it('the free places left are worked out from the count on the record, never typed', () => {
    expect(freePlaces(0)).toEqual({ taken: 0, left: 100, full: false })
    expect(freePlaces(99)).toEqual({ taken: 99, left: 1, full: false })
    expect(freePlaces(100)).toEqual({ taken: 100, left: 0, full: true })
    expect(freePlaces(130).left).toBe(0)
    expect(START_WORDS.placesLeft(37)).toBe('37 of the 100 free places are still open.')
    const page = src('src/app/learn/[tenant]/[track]/page.tsx')
    expect(page).toContain('freePlaces(await learnersSoFar())')
  })

  it('once the free places are taken the page says paid places are not open, and starts nobody', () => {
    expect(PLACES_FULL_SAYS).toMatch(/100 free places are taken/)
    expect(PLACES_FULL_SAYS).toMatch(/Paid places are not open yet/)
  })

  it('each open track records the same answer the door would have routed to it', () => {
    for (const key of ['non-it', 'it-upgrade', 'entry', 'kids']) {
      const a = doorAnswerForTrack(key)!
      expect(trackKeyFor(a.who, a.inIT)).toBe(key)
    }
    expect(doorAnswerForTrack('nonsense')).toBeNull()
  })

  it('a returning browser is recognized by a cookie signed here, never by an address', () => {
    const t = learnerToken('lead123', 'secret')
    expect(t).not.toContain('@')
    expect(leadIdFromToken(t, 'secret')).toBe('lead123')
    expect(leadIdFromToken(t, 'another secret')).toBeNull()
    expect(leadIdFromToken('lead999.' + t.split('.')[1], 'secret')).toBeNull()
    expect(leadIdFromToken(t, '')).toBeNull()
    expect(leadIdFromToken('', 'secret')).toBeNull()
  })

  it('the reply promises no email while the letters are not approved', () => {
    expect(thanksSays(true, false)).not.toMatch(/on its way/)
    expect(thanksSays(true, false)).toMatch(/until our letters are approved/)
    expect(thanksSays(true, true)).toMatch(/on its way/)
  })

  it('the track page offers the email box, and a browser holding a place goes straight on', () => {
    const page = src('src/app/learn/[tenant]/[track]/page.tsx')
    expect(page).toContain('<StartTrack')
    expect(page).toContain('learnerFrom(')
    const box = src('src/app/learn/_components/start-track.tsx')
    expect(box).toContain('COURSE_DOOR_ENDPOINT')
    expect(box).toContain('startTrack: track')
    expect(box).toContain('CONSENT_LINE')
    expect(box).toContain('window.location.assign')
  })
})
