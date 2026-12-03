import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { course, lessonsOf } from '@/lib/training/courses/index'
import { OPENING_CARDS } from '@/lib/training/courses/opening'
import type { Track } from '@/lib/training/courses/types'
import { courseDoorBody } from '@/lib/public-site/course-door-page'
import {
  MAX_QUESTIONS, placementQuestions, placeFrom, readAnswers, liveLevels, firstLessonOf, lessonHref, PLACEMENT_WORDS,
} from '@/lib/public-site/placement-check'

/**
 * "Where are you starting?" on the /learnai door (decision 151, Phase 4.1).
 * The placement rule, the questions' source, and what is and is not kept.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const tracks = course().tracks
const exerciseOf = (t: Track, key: string) => lessonsOf(t).find((l) => l.lesson.key === key)!.lesson.exercise
const right = (t: Track, levels: string[] | 'all') =>
  Object.fromEntries(placementQuestions(t).filter((q) => levels === 'all' || levels.includes(q.level)).map((q) => [q.lessonKey, exerciseOf(t, q.lessonKey).correctIndex]))
const wrong = (t: Track, key: string) => (exerciseOf(t, key).correctIndex + 1) % exerciseOf(t, key).choices.length

describe('the questions', () => {
  for (const t of tracks) {
    it(`${t.title}: at most five questions, each a lesson's own exercise word for word, two Simple, two Medium and one Complex`, () => {
      const qs = placementQuestions(t)
      expect(qs.length).toBeLessThanOrEqual(MAX_QUESTIONS)
      expect(qs.map((q) => q.level)).toEqual(['simple', 'simple', 'medium', 'medium', 'complex'])
      for (const q of qs) {
        const flat = lessonsOf(t).find((l) => l.lesson.key === q.lessonKey)
        expect(flat, q.lessonKey).toBeTruthy()
        expect(t.levels.find((lv) => lv.key === q.level)!.chapters.some((ch) => ch.lessons.some((l) => l.key === q.lessonKey))).toBe(true)
        expect(q.question).toBe(flat!.lesson.exercise.question)
        expect(q.choices).toEqual(flat!.lesson.exercise.choices)
      }
    })
  }

  it('the question the page shows never carries the right answer to the browser as a field', () => {
    for (const q of placementQuestions(tracks[0])) expect(Object.keys(q).sort()).toEqual(['choices', 'lessonKey', 'level', 'question'])
  })
})

describe('the placement rule', () => {
  for (const t of tracks) {
    it(`${t.title}: no answers at all starts her at Simple`, () => {
      expect(placeFrom(t, {}).level).toBe('simple')
    })
    it(`${t.title}: a Simple question missed starts her at Simple, however well she does above it`, () => {
      const a = right(t, 'all')
      const first = placementQuestions(t)[1]
      a[first.lessonKey] = wrong(t, first.lessonKey)
      expect(placeFrom(t, a).level).toBe('simple')
    })
    it(`${t.title}: every Simple question right but a Medium one missed starts her at Simple, one level down when in doubt`, () => {
      expect(placeFrom(t, right(t, ['simple'])).level).toBe('simple')
    })
    it(`${t.title}: Simple and Medium all right but Complex missed or skipped starts her at Medium, one level down when in doubt`, () => {
      expect(placeFrom(t, right(t, ['simple', 'medium'])).level).toBe('medium')
    })
    it(`${t.title}: only every question right starts her at Complex`, () => {
      expect(placeFrom(t, right(t, 'all')).level).toBe('complex')
    })
  }

  it('a skipped question counts as missed, never as passed', () => {
    const t = tracks[0]
    const a = right(t, 'all')
    delete a[placementQuestions(t)[0].lessonKey]
    expect(placeFrom(t, a).level).toBe('simple')
  })

  it('a level the browser sends is ignored: the answers alone decide, and an answer to a question not asked is dropped', () => {
    const t = tracks[0]
    expect(readAnswers(t, { level: 'complex', 'not-a-lesson': 0 })).toEqual({})
    expect(readAnswers(t, { [placementQuestions(t)[0].lessonKey]: 99 })).toEqual({})
  })
})

describe('where it sends her', () => {
  it('every level she can be placed at is a live level with a real first lesson, on every live track', () => {
    for (const card of OPENING_CARDS.filter((c) => c.live)) {
      const t = tracks.find((x) => x.key === card.track)!
      for (const a of [{}, right(t, ['simple']), right(t, ['simple', 'medium']), right(t, 'all')]) {
        const p = placeFrom(t, a)
        expect(liveLevels(t).map((l) => l.key)).toContain(p.level)
        expect(lessonsOf(t).some((l) => l.lesson.key === p.firstLessonKey)).toBe(true)
        expect(firstLessonOf(t, p.level)).toBe(p.firstLessonKey)
      }
    }
  })

  it('the result links the lesson on the course site, the same address the lesson page is served at', () => {
    expect(lessonHref('/learn/', 'tapin', 'kids', 'k1')).toBe('/learn/tapin/kids/k1')
  })

  it('the result says "You start at" the level, offers an earlier level and a move up, and names no price', () => {
    expect(PLACEMENT_WORDS.result('Medium')).toBe('You start at Medium')
    expect(PLACEMENT_WORDS.earlier).toBe('Start at an earlier level instead')
    const form = read('src/app/(site)/learnai/placement-form.tsx') + JSON.stringify(PLACEMENT_WORDS)
    expect(form).toContain('W.earlier')
    expect(form).toContain('W.moveUp')
    expect(form).not.toMatch(/\$\d|price|\bpaid\b|\bbuy\b/i)
  })
})

describe('what is kept', () => {
  it('the result is shown at once, before and without any email or sign-in', () => {
    const form = read('src/app/(site)/learnai/placement-form.tsx')
    // The result is worked out in the browser on the press, not waited for from a server.
    expect(form).toMatch(/const p = placeFrom\(track!, answers\)\s*\n\s*setPlaced\(p\)/)
    expect(form.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/email/i)
  })

  it('a signed-out visitor’s answers go with her lead only when she ticked the yes', () => {
    const base = { who: 'Worker' as const, email: 'a@work.example', inIT: false, trap: '', filledInMs: 4000, placementAnswers: { x: 1 } }
    expect(courseDoorBody({ ...base, yes: false })).not.toHaveProperty('placementAnswers')
    expect(courseDoorBody({ ...base, yes: true }).placementAnswers).toEqual({ x: 1 })
    expect(courseDoorBody({ ...base, yes: true, placementAnswers: null })).not.toHaveProperty('placementAnswers')
  })

  it('the placement route writes to the record only after it knows who is signed in', () => {
    const route = read('src/app/api/market/course-door/placement/route.ts')
    const signedOutReturn = route.indexOf("if (!caller) return")
    expect(signedOutReturn).toBeGreaterThan(0)
    expect(route.indexOf('prisma.')).toBeGreaterThan(signedOutReturn)
  })
})
