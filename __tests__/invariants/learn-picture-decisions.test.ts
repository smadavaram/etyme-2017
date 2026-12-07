// @vitest-environment node
/**
 * The picture rule Sharath approved on 2026-12-07 ("how do you decide when a
 * picture is required and not", then "yes to both"): every lesson says whether
 * it has a picture, needs one, or needs none, and why.
 */
import { describe, it, expect } from 'vitest'
import { course, lessonsOf } from '@/lib/training/courses/index'
import { VISUALS } from '@/lib/training/courses/visuals'
import { PICTURES, PICTURE_TESTS } from '@/lib/training/courses/picture-decisions'

const keys = course().tracks.flatMap((t) => lessonsOf(t).map((x) => x.lesson.key))
const words = (s: string) => s.split(/\s+/).filter(Boolean).length

describe('every lesson says whether it gets a picture', () => {
  it('each lesson in every track has exactly one picture decision, and no decision names a lesson the course does not have', () => {
    expect(keys.length).toBeGreaterThan(200)
    expect(Object.keys(PICTURES).sort()).toEqual([...keys].sort())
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
