/**
 * A learner's review of a track she finished (Sharath via Pax, 2026-12-04),
 * pure. She gives 1 to 5 stars, writes a review and says what may be shown:
 * her name, the track, both or neither, and whether it is published at all.
 * Nothing is published by default. What she wrote is never edited by anyone:
 * no function here changes the text, and no route updates it.
 */

export const REVIEW_MAX_CHARS = 2000

export interface ReviewInput { stars: number; text: string; publish: boolean; showName: boolean; showTrack: boolean }

export type ReviewCheck = { ok: true; review: ReviewInput } | { ok: false; field: string; message: string }

/** Reads her answers. The text is kept exactly as written; only an empty one is refused. */
export function checkReview(body: unknown): ReviewCheck {
  const b = (body ?? {}) as Record<string, unknown>
  const stars = b.stars
  if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 1 || stars > 5) return { ok: false, field: 'stars', message: 'Choose from 1 to 5 stars.' }
  if (typeof b.text !== 'string' || b.text.trim() === '') return { ok: false, field: 'text', message: 'Write your review first.' }
  if (b.text.length > REVIEW_MAX_CHARS) return { ok: false, field: 'text', message: `Keep your review under ${REVIEW_MAX_CHARS} characters.` }
  return { ok: true, review: { stars, text: b.text, publish: b.publish === true, showName: b.showName === true, showTrack: b.showTrack === true } }
}

export interface ReviewRow { stars: number; text: string; consentName: boolean; consentTrack: boolean; publishedAt: Date | null; withdrawnAt: Date | null; personName: string; trackTitle: string | null }

/** What a public page may show of one review: only what she consented to. */
export interface ShownReview { stars: number; text: string; name: string | null; track: string | null }

/** Null when she did not publish it or withdrew it. Otherwise the text as written, and her name and track only where she said yes. */
export function shownReview(r: ReviewRow): ShownReview | null {
  if (!r.publishedAt || r.withdrawnAt) return null
  return { stars: r.stars, text: r.text, name: r.consentName ? r.personName : null, track: r.consentTrack ? r.trackTitle : null }
}

/** Every published review, newest first as given. No average, no count, no summary: only the reviews themselves. */
export function shownReviews(rows: ReviewRow[]): ShownReview[] {
  return rows.map(shownReview).filter((x): x is ShownReview => x !== null)
}
