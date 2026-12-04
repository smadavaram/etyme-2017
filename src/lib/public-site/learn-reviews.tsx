import { prisma } from '@/lib/db'
import { trackOf } from '@/lib/training/courses/index'
import { shownReviews, type ShownReview } from '@/lib/training/course-review'
import { COURSE_TENANT_SLUG } from './course-door-page'
import { PublicSection } from './public-section'
import { TYPE } from './grid'

/**
 * REVIEWS on /learnai (Sharath via Pax, 2026-12-04). Only reviews a learner
 * who finished a track wrote and chose to publish, each exactly as written,
 * with her name and the track only where she said yes. No average, no count,
 * no placeholder: until the first real published review exists the section
 * is not drawn at all.
 */
export async function publishedReviews(slug: string = COURSE_TENANT_SLUG): Promise<ShownReview[]> {
  const rows = await prisma.courseReview.findMany({
    where: { company: { slug }, publishedAt: { not: null }, withdrawnAt: null },
    orderBy: { publishedAt: 'desc' },
    select: { stars: true, text: true, consentName: true, consentTrack: true, publishedAt: true, withdrawnAt: true, trackKey: true, person: { select: { name: true } } },
  })
  return shownReviews(rows.map((r) => ({ ...r, personName: r.person.name, trackTitle: trackOf(r.trackKey)?.title ?? null })))
}

export function ReviewList({ reviews }: { reviews: ShownReview[] }) {
  if (reviews.length === 0) return null
  return (
    <PublicSection id="reviews" tone="canvas" heading="Reviews">
      <ul className="grid gap-4 sm:grid-cols-2" data-reviews>
        {reviews.map((r, i) => (
          <li key={i} className="rounded-lg bg-etyme-raised p-5" data-review>
            <p aria-label={`${r.stars} of 5 stars`} className="text-etyme-ink">{'★'.repeat(r.stars)}{'☆'.repeat(5 - r.stars)}</p>
            <p className={`mt-2 whitespace-pre-line ${TYPE.body}`}>{r.text}</p>
            {(r.name || r.track) && <p className="mt-2 text-etyme-muted">{[r.name, r.track].filter(Boolean).join(', ')}</p>}
          </li>
        ))}
      </ul>
    </PublicSection>
  )
}

/** The section the page renders: nothing at all until a real review is published. */
export async function LearnReviews() {
  // A failed read draws no section, never a broken page: the section only ever shows real reviews.
  const reviews = await publishedReviews().catch((e) => { console.error('[learn-reviews] could not read reviews', e); return [] as ShownReview[] })
  return <ReviewList reviews={reviews} />
}
