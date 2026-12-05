/**
 * The /learnai door opens into the course (owner's order, 2026-12-02):
 * no paused line, each answer leads to its track on the course tenant's
 * learning site, the email stays for those who only want to be written
 * to, nothing on the page sells, and a switched-off site is said plainly.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import {
  DOOR_ANSWERS, DOOR_WORDS, COURSE_TENANT_SLUG, courseTrackHref, trackKeyFor,
  OFFER_LINE,
} from '@/lib/public-site/course-door-page'
import { OPENING_CARDS } from '@/lib/training/courses/opening'
import { course, lessonsOf, lessonByKey } from '@/lib/training/courses/index'
import { shapeGaps, termGaps, lessonGaps, foundationGaps } from '@/lib/training/courses/shape'
import { courseEntryHref } from '@/lib/plugin-host'

const ROOT = process.cwd()
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8')
const page = read('src/app/(site)/learnai/page.tsx')
const form = read('src/app/(site)/learnai/door-form.tsx')
const pageWords = [page, form, OFFER_LINE, ...Object.values(DOOR_WORDS)].join('\n')

describe('the /learnai door opens into the course', () => {
  it('the door has no paused line', () => {
    expect(pageWords).not.toMatch(/not open yet|not set a date|paused/i)
    expect('paused' in DOOR_WORDS).toBe(false)
  })

  it('the public course is on the Tapin tenant’s learning site, and the page never names it', () => {
    expect(COURSE_TENANT_SLUG).toBe('tapin')
    expect(page + form).not.toMatch(/tapin/i)
  })

  it('each answer links to its own track’s address', () => {
    expect(courseTrackHref('/learn/tapin', 'Worker', false)).toBe('/learn/tapin/non-it')
    expect(courseTrackHref('/learn/tapin', 'Worker', true)).toBe('/learn/tapin/it-upgrade')
    expect(courseTrackHref('/learn/tapin', 'Recruiter', false)).toBe('/learn/tapin/recruiters')
    expect(courseTrackHref('/learn/tapin', 'Fresher', false)).toBe('/learn/tapin/entry')
    expect(courseTrackHref('/learn/tapin', 'Kid', false)).toBe('/learn/tapin/kids')
  })

  it('only a Worker’s IT switch changes the track', () => {
    expect(trackKeyFor('Recruiter', true)).toBe('entry')
    expect(trackKeyFor('Kid', true)).toBe('kids')
  })

  it('on today’s production address the links stay on /learn/tapin, and on etyme.com they use tapin.etyme.com/learn', () => {
    expect(courseTrackHref(courseEntryHref('https://etyme2040.vercel.app', 'etyme.com'), 'Fresher', false)).toBe('/learn/tapin/entry')
    expect(courseTrackHref(courseEntryHref('https://etyme.com', 'etyme.com'), 'Fresher', false)).toBe('https://tapin.etyme.com/learn/entry')
  })

  it('every track an answer leads to is a track the course has', () => {
    const keys = new Set(OPENING_CARDS.map((c) => c.track))
    for (const a of DOOR_ANSWERS) expect(keys.has(a.trackKey)).toBe(true)
    expect(keys.has(trackKeyFor('Worker', true))).toBe(true)
  })

  it('the email option is still on the page for a visitor who only wants to be written to', () => {
    expect(form).toContain('COURSE_DOOR_ENDPOINT')
    expect(form).toContain('type="email"')
    expect(form).toContain('CONSENT_LINE')
    expect(form).toContain('DOOR_WORDS.emailOnly')
  })

  it('a track that is not live gets no link and says so in a sentence', () => {
    expect(form).toContain('entry.live.includes(trackKeyFor(who, inIT))')
    expect(form).toContain('DOOR_WORDS.trackNotLive')
  })

  it('while the course site is switched off, the door links nowhere and says so plainly', () => {
    expect(page).toContain('learnTenant(COURSE_TENANT_SLUG)')
    expect(page).toMatch(/if \(!site\) return null/)
    expect(form).toContain('DOOR_WORDS.siteOff')
    expect(DOOR_WORDS.siteOff).toMatch(/switched off/)
  })

  it('the page names no price and makes no pitch, apart from the one ruled offer line', () => {
    // "placement" here is a job placement. The starting check names its own
    // code (placement-form, PLACEMENT) after the course level it places her
    // at, so code names and import paths are left out of the read.
    const visible = pageWords.replace(/['"`][@./][^'"`]*['"`]/g, '').replace(/\b\w*[Pp]lacement\w*(?=\s*[(<:=,}.)])/g, '').replace(/\bPlacement\w*\b/g, '').replace(/\bPLACEMENT\w*\b/g, '').split(OFFER_LINE).join('')
    expect(visible).not.toMatch(/\$\s?\d|per month|pricing|price|join the bench|get placed|hire|placement|sign up|subscribe|upgrade now|limited/i)
  })

  it('the page offers one filled button at a time', () => {
    expect(form).toContain('className={startHref ? s.link : s.primary}')
  })
})

describe('the course: only complete tracks are live', () => {
  for (const t of course().tracks) {
    it(`the ${t.title} track has every lesson filled, no placeholder, and every lesson reachable by its key`, () => {
      expect(t.placeholder ?? false).toBe(false)
      expect([...shapeGaps(t), ...termGaps(t), ...lessonGaps(t), ...foundationGaps(t)]).toEqual([])
      const ls = lessonsOf(t)
      expect(ls.length).toBeGreaterThan(0)
      expect(new Set(ls.map((l) => l.lesson.key)).size).toBe(ls.length)
      for (const l of ls) expect(lessonByKey(t, l.lesson.key)?.lesson).toBe(l.lesson)
    })
  }

  it('a card is live only where its track is complete', () => {
    for (const c of OPENING_CARDS.filter((x) => x.live)) {
      const t = course().tracks.find((x) => x.key === c.track)!
      expect(t.placeholder ?? false).toBe(false)
      expect(shapeGaps(t)).toEqual([])
    }
  })
})
