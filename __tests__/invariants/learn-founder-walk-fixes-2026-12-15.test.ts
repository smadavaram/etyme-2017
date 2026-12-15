/**
 * Pax's learner walk of the live founder course (2026-12-14), fixed on the
 * Try-it recovery branch (2026-12-15). Each sentence fails if its fix is undone.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { trackOf, lessonsOf } from '@/lib/training/courses/index'
import { recapOf } from '@/lib/training/courses/structure'
import type { Lesson } from '@/lib/training/courses/types'

const founder = trackOf('founder')!
const lessons: Lesson[] = lessonsOf(founder).map((s) => s.lesson)
const all = (l: Lesson): string => [l.title, l.intro, l.example.text, l.tryIt.prompt, l.tryIt.expected, l.exercise.question, ...l.exercise.choices, l.exercise.reason].join('\n')
const words = lessons.map(all).join('\n')
const src = (p: string) => readFileSync(join(__dirname, '../../src', p), 'utf8')

describe('founder course copy (walk of 2026-12-14)', () => {
  it('a buy signal is defined by what a person says or does, not by itself', () => {
    expect(words).not.toMatch(/A buy signal is a signal/i)
    expect(words).toMatch(/A buy signal is something a person says or does/)
  })
  it('the margin exercise reads "bill 80 dollars, pay 65 dollars"', () => {
    expect(words).not.toMatch(/bill 80, dollars pay/)
    expect(words).toMatch(/bill 80 dollars, pay 65 dollars/)
  })
  it('Chapter 2’s recap gives the buyer-call line once, and no recap line repeats another', () => {
    const ch = founder.levels.flatMap((lv) => lv.chapters).find((c) => c.key === 'founder-ch2-demand')!
    const points = recapOf(ch).map((r) => r.point)
    expect(points.some((p) => /short call with a buyer/.test(p))).toBe(true)
    expect(new Set(points).size).toBe(points.length)
  })
  it('no Try-it box arrives with a stray word in it: a starter is empty or a sentence opening of two words or more', () => {
    for (const l of lessons) {
      const s = ((l.tryIt as { starter?: string }).starter ?? '').trim()
      if (s) expect(s.split(/\s+/).length).toBeGreaterThanOrEqual(2)
    }
  })
  it('"capped by the rate" is gone, and the cap is spelled out by bill rate', () => {
    expect(words).not.toMatch(/capped by the rate/)
    expect(words).toMatch(/up to a monthly cap set by that contractor’s bill rate: 25 dollars under 30 dollars an hour, 49 dollars under 60, 99 dollars at 60 or more/)
  })
})

describe('founder course screens (walk of 2026-12-14)', () => {
  const shell = src('app/learn/_components/lesson-shell.tsx')
  const course = src('app/learn/[tenant]/[track]/page.tsx')
  it('the level wrap-up says "You finished" only when every lesson of the level is done', () => {
    expect(shell).toMatch(/done === lessonKeys\.length/)
    expect(shell).toMatch(/This is the end of the/)
  })
  it('signed out, the workbook line says the exercise needs no account and offers a sign-in that comes back', () => {
    expect(shell).toMatch(/signedIn \? '\/dashboard\/founder' : lessonSignInHref\(tenant, href\(cur\.l\.key\)\)/)
    expect(shell).toMatch(/it needs no account/)
    expect(shell).toMatch(/Sign in to keep it in your workbook/)
  })
  it('the course page starts the first lesson without asking for an account', () => {
    expect(course).not.toMatch(/Sign in and start/)
    expect(course).toMatch(/Start the first lesson/)
    expect(course).not.toMatch(/href="\/dashboard\/founder"/)
  })
})
