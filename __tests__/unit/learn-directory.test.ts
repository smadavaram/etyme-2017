import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { course } from '@/lib/training/courses/index'
import { FOUNDER_TRACK } from '@/lib/training/courses/founder'
import { threeHourMinutes } from '@/lib/training/courses/duration'
import { directoryCourses, filterCourses, lessonCount } from '@/lib/public-site/learn-directory'
import { LearnDirectory } from '@/lib/public-site/learn-directory-view'
import { ReviewList } from '@/lib/public-site/learn-reviews'
import { OFFER_LINE } from '@/lib/public-site/course-door-page'
import { lessonSignInHref } from '@/lib/one-login'

const cards = directoryCourses(course(), FOUNDER_TRACK)
const hrefs = (signedIn: boolean) => Object.fromEntries(cards.flatMap((c) => (c.paths.length ? c.paths : [{ key: c.key, startPath: c.startPath }])
  .map((p) => [p.key, signedIn ? p.startPath : lessonSignInHref('tapin', p.startPath)])))
const draw = (signedIn: boolean) => renderToStaticMarkup(createElement(LearnDirectory, { courses: cards, startHref: hrefs(signedIn), signedIn, offerLine: OFFER_LINE }))
// The prototype's made-up shelf: none of its example trainings, creators or figures may ship.
const EXAMPLES = /Build Your First AI Agent|AI for Recruiters|Prompts That Work|Timesheets on Autopilot|Maya Okafor|Daniel Reyes|Top creators|Create a training|★|learners this month|\$49|\$29/

describe('gate 2: the /learnai directory shows real courses only', () => {
  it('the shelf lists exactly the real courses: the free flagship and the founder course', () => {
    expect(cards.map((c) => c.key)).toEqual(['ai-from-zero', 'founder'])
  })
  it('the flagship lists every live track as a path, each with its levels-1–2 time under three hours', () => {
    const flag = cards[0]
    expect(flag.paths.map((p) => p.key).sort()).toEqual(['entry', 'it-upgrade', 'kids', 'non-it'])
    for (const t of course().tracks.filter((x) => flag.paths.some((p) => p.key === x.key))) expect(threeHourMinutes(t)).toBeLessThanOrEqual(180)
  })
  it('the founder card counts its lessons and projects from the course data', () => {
    const f = cards[1]
    expect(f.facts[0]).toEqual({ value: String(lessonCount(FOUNDER_TRACK)), label: 'lessons' })
    expect(f.facts[1]).toEqual({ value: String(FOUNDER_TRACK.levels.length), label: 'graded projects' })
  })
  it('no rating, no example training and no learner count is drawn: nothing on the record backs them', () => {
    const html = draw(false).replace(OFFER_LINE.replace('$', '$'), '')
    expect(html).not.toMatch(EXAMPLES)
    // The owner's offer line names learners; nothing else may count them.
    expect(html).not.toMatch(/learners?\b/i)
  })
  it('the price line is the owner\'s exact words', () => {
    expect(draw(false)).toContain('Free for the first 100 learners. $7.99 after.')
  })
  it('the page never says certificate or tokens', () => {
    expect(draw(false) + draw(true)).not.toMatch(/certificate|tokens/i)
  })
  it('the page builds the directory from the course data, never from a typed list', () => {
    const page = readFileSync('src/app/(site)/learnai/page.tsx', 'utf8')
    expect(page).toContain('directoryCourses(course(), FOUNDER_TRACK)')
    expect(page).toContain('offerLine={OFFER_LINE}')
  })
})

describe('gate 3: scenarios', () => {
  it('scenario 1 — a visitor filters by Founder and sees only the founder course; by Kid, only the flagship', () => {
    expect(filterCourses(cards, 'Founder', '').map((c) => c.key)).toEqual(['founder'])
    expect(filterCourses(cards, 'Kid', '').map((c) => c.key)).toEqual(['ai-from-zero'])
    expect(filterCourses(cards, null, 'agency').map((c) => c.key)).toEqual(['founder'])
    expect(filterCourses(cards, null, 'nothing like this')).toEqual([])
  })
  it('scenario 2 — a signed-out visitor who presses Start goes to sign-in and is sent back to that course', () => {
    const html = draw(false)
    for (const c of cards) for (const p of c.paths.length ? c.paths : [{ key: c.key, startPath: c.startPath }]) {
      expect(html).toContain(`href="${lessonSignInHref('tapin', p.startPath).replace(/&/g, '&amp;')}"`)
      expect(p.startPath).toMatch(/^\/learn\/tapin\//)
    }
    expect(html).toContain('Starting a course needs sign-in.')
  })
  it('scenario 3 — a signed-in learner reads Continue and goes straight to the course', () => {
    const html = draw(true)
    expect(html).toContain('Continue')
    expect(html).not.toContain('/login?')
    expect(html).not.toContain('Starting a course needs sign-in.')
  })
  it('scenario 4 — the founder course card is on the shelf with its own start link', () => {
    expect(draw(false)).toContain('data-course="founder"')
    expect(draw(false)).toContain('data-start="founder"')
  })
  it('scenario 5 — with no published review, no stars and no reviews section are drawn', () => {
    expect(renderToStaticMarkup(createElement(ReviewList, { reviews: [] }))).toBe('')
    expect(draw(false)).not.toContain('★')
  })
})

describe('gate 3: a signed-in Etyme user is asked once, on a card', () => {
  const drawMe = (consented: boolean) => renderToStaticMarkup(createElement(LearnDirectory, { courses: cards, startHref: hrefs(true), signedIn: true, offerLine: OFFER_LINE, me: { name: 'Riya Patel', email: 'riya@example.com', consented } }))
  it('without a yes on record she sees "Continue to LearnAI as …" with Continue and Not now, and no sign-in screen', () => {
    const html = drawMe(false)
    expect(html).toContain('Continue to LearnAI as Riya Patel (riya@example.com)?')
    expect(html).toContain('Your course progress and completions will be saved to your Etyme record.')
    expect(html).toContain('data-consent-yes')
    expect(html).toContain('data-consent-no')
    expect(html).not.toContain('/login?')
  })
  it('with her yes on record the card is not shown again and Start goes straight in', () => {
    const html = drawMe(true)
    expect(html).not.toContain('data-consent-card')
    expect(html).not.toContain('/login?')
  })
  it('signed out, nobody sees the card and Start goes to sign-in', () => {
    expect(draw(false)).not.toContain('data-consent-card')
  })
})
