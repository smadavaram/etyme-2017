// @vitest-environment node
/**
 * The picture rule Sharath approved on 2026-12-07 ("how do you decide when a
 * picture is required and not", then "yes to both"): every lesson says whether
 * it has a picture, needs one, or needs none, and why.
 */
import { describe, it, expect } from 'vitest'
import { course, lessonsOf, trackOf } from '@/lib/training/courses/index'
import { VISUALS } from '@/lib/training/courses/visuals'
import { PICTURES, PICTURE_TESTS } from '@/lib/training/courses/picture-decisions'

// The four AI tracks, then the founder course (decision 171), judged by the same rule on 2026-12-08
// (Sharath: "finish the second course ... just like the previous one").
const founder = lessonsOf(trackOf('founder')!).map((x) => x.lesson)
const lessons = [...course().tracks.flatMap((t) => lessonsOf(t).map((x) => x.lesson)), ...founder]
const keys = lessons.map((l) => l.key)
const norm = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, ' ').toLowerCase()
const words = (s: string) => s.split(/\s+/).filter(Boolean).length

describe('every lesson says whether it gets a picture', () => {
  it('each lesson in every track has exactly one picture decision, and no decision names a lesson the course does not have', () => {
    expect(keys.length).toBeGreaterThan(200)
    expect(Object.keys(PICTURES).sort()).toEqual([...keys].sort())
  })

  it('the founder course’s 22 lessons are judged by the same rule, each drawn or none, and none waits as needed', () => {
    expect(founder).toHaveLength(22)
    for (const l of founder) expect(['drawn', 'none'], l.key).toContain(PICTURES[l.key]?.decision)
  })

  it('a lesson reads as drawn exactly when it has its picture', () => {
    const drawn = Object.entries(PICTURES).filter(([, d]) => d.decision === 'drawn').map(([k]) => k).sort()
    expect(drawn).toEqual(Object.keys(VISUALS).sort())
  })

  it('a lesson that has or needs a picture names which of the four tests it meets', () => {
    for (const [k, d] of Object.entries(PICTURES)) {
      if (d.decision === 'none') continue
      expect(d.tests.length, k).toBeGreaterThan(0)
      for (const n of d.tests) expect(PICTURE_TESTS[n], k).toBeDefined()
    }
  })

  it('every decision says why in one short line, of twenty words at most', () => {
    for (const [k, d] of Object.entries(PICTURES)) {
      expect(words(d.why), k).toBeGreaterThan(3)
      expect(words(d.why), k).toBeLessThanOrEqual(20)
    }
  })
})

describe('a picture says nothing its lesson has not already said', () => {
  // The rule since the first picture (visuals.ts): the lesson stays complete without its picture. Held for every picture
  // when Sharath said yes to drawing 51 more (2026-12-07: "yes to all, start drawing").
  it('every label in every picture is words the lesson’s title, opening or example already uses', () => {
    for (const [k, c] of Object.entries(VISUALS)) {
      const l = lessons.find((x) => x.key === k)!
      const text = norm([l.title, l.intro, l.example.text].join(' '))
      for (const s of c.steps) expect(text, `${k}: ${s.label}`).toContain(norm(s.label).replace(/[ .]+$/, ''))
    }
  })

  it('every number in every picture is a number its lesson already gives', () => {
    for (const [k, c] of Object.entries(VISUALS)) {
      const l = lessons.find((x) => x.key === k)!
      const whole = norm(JSON.stringify(l))
      const said = [c.title, c.question, ...c.steps.flatMap((s) => [s.label, s.detail])].join(' ')
      for (const n of said.match(/\d+(?:[.,:]\d+)*/g) ?? []) expect(whole, `${k}: ${n}`).toContain(n)
    }
  })

  it('a row of steps holds three to five, a choice two to four, and no two steps in one picture share a label', () => {
    for (const [k, c] of Object.entries(VISUALS)) {
      const n = c.steps.length
      if (c.branch) expect(n >= 2 && n <= 4, `${k}: ${n} choices`).toBe(true)
      else expect(n >= 3 && n <= 5, `${k}: ${n} steps`).toBe(true)
      expect(new Set(c.steps.map((s) => s.label)).size, k).toBe(n)
    }
  })
})

