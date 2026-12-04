import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { checkReview, shownReview, shownReviews, type ReviewRow } from '@/lib/training/course-review'
import { ReviewList } from '@/lib/public-site/learn-reviews'

const ROOT = join(__dirname, '..', '..')
const row = (o: Partial<ReviewRow> = {}): ReviewRow => ({
  stars: 4, text: '  Clear lessons.\nI use it at work now!  ', consentName: false, consentTrack: false,
  publishedAt: new Date('2026-12-04'), withdrawnAt: null, personName: 'Ada Learner', trackTitle: 'IT upgrade', ...o,
})

describe('course reviews on LearnAI', () => {
  it('a review is published as written, never edited', () => {
    const c = checkReview({ stars: 4, text: row().text, publish: true })
    expect(c.ok && c.review.text).toBe(row().text)
    expect(shownReview(row())!.text).toBe(row().text)
    const html = renderToStaticMarkup(ReviewList({ reviews: shownReviews([row()]) })!)
    expect(html).toContain('Clear lessons.\nI use it at work now!')
    // No route updates a review's words: the only update is the withdrawal.
    const route = readFileSync(join(ROOT, 'src/app/api/learn/[tenant]/review/route.ts'), 'utf8')
    expect(route.match(/courseReview\.update\(/g)).toHaveLength(1)
    expect(route).toMatch(/courseReview\.update\(\{ where: \{ id: e\.review\.id \}, data: \{ withdrawnAt: new Date\(\) \} \}\)/)
  })

  it('the reviews section does not render until a real review is published', () => {
    expect(ReviewList({ reviews: [] })).toBeNull()
    expect(shownReviews([row({ publishedAt: null }), row({ withdrawnAt: new Date() })])).toEqual([])
    expect(renderToStaticMarkup(ReviewList({ reviews: shownReviews([row()]) })!)).toContain('data-review')
  })

  it('a review shows only what the learner consented to', () => {
    expect(shownReview(row())).toEqual({ stars: 4, text: row().text, name: null, track: null })
    expect(shownReview(row({ consentName: true }))!.name).toBe('Ada Learner')
    expect(shownReview(row({ consentName: true }))!.track).toBeNull()
    expect(shownReview(row({ consentTrack: true }))).toMatchObject({ name: null, track: 'IT upgrade' })
    const html = renderToStaticMarkup(ReviewList({ reviews: shownReviews([row()]) })!)
    expect(html).not.toContain('Ada Learner')
    expect(html).not.toContain('IT upgrade')
  })

  it('a review is not published unless the learner says yes', () => {
    const c = checkReview({ stars: 5, text: 'Good.' })
    expect(c.ok && c.review.publish).toBe(false)
  })

  it('a review needs one to five whole stars and some words', () => {
    expect(checkReview({ stars: 0, text: 'x' })).toMatchObject({ ok: false, field: 'stars' })
    expect(checkReview({ stars: 6, text: 'x' })).toMatchObject({ ok: false, field: 'stars' })
    expect(checkReview({ stars: 3.5, text: 'x' })).toMatchObject({ ok: false, field: 'stars' })
    expect(checkReview({ stars: 3, text: '   ' })).toMatchObject({ ok: false, field: 'text' })
  })

  it('no average rating is shown', () => {
    const html = renderToStaticMarkup(ReviewList({ reviews: shownReviews([row({ stars: 5 }), row({ stars: 2 })]) })!)
    expect(html).not.toMatch(/average|out of|3\.5|rating/i)
    expect((html.match(/<li[^>]*data-review/g) ?? []).length).toBe(2)
    const src = readFileSync(join(ROOT, 'src/lib/public-site/learn-reviews.tsx'), 'utf8')
    expect(src).not.toMatch(/_avg|aggregate\(|reduce\(/)
  })
})
