/**
 * Her name and her photo on a firm's public page (record 158, "Also
 * ruled"; record 151; CLAUDE.md "A company page shows only people who
 * said yes to being shown"). Pure: no database.
 *
 * Two yeses, per firm, each off by default, each hers alone:
 * "Show my name on <firm>'s page" and "Show my photo on <firm>'s page".
 * A yes for one firm is read only on that firm's listing, so it never
 * shows anything on another firm's page.
 */

export type ShowWhat = 'NAME' | 'PHOTO'

export interface ShowConsent {
  /** The firm whose listing this is. */
  companyId: string
  state: string
  revokedAt: Date | null
  showNameOnPageAt: Date | null
  showPhotoOnPageAt: Date | null
}

/** What a bench card on `pageCompanyId`'s page may print of her, and nothing else. */
export interface CardIdentity {
  name: string | null
  photoUrl: string | null
}

/**
 * The one reader for a bench card. A card is anonymous unless her own,
 * live yes for this very firm is on the listing.
 */
export function cardIdentity(
  pageCompanyId: string,
  listing: ShowConsent,
  person: { name: string | null; photoUrl: string | null }
): CardIdentity {
  const live = listing.companyId === pageCompanyId && listing.state === 'GRANTED' && !listing.revokedAt
  if (!live) return { name: null, photoUrl: null }
  const name = listing.showNameOnPageAt && person.name?.trim() ? person.name.trim() : null
  const photoUrl = listing.showPhotoOnPageAt && person.photoUrl ? person.photoUrl : null
  return { name, photoUrl }
}

/** A photo address she may keep: https, a plain length. Null is not an address. */
export function photoAddress(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const t = raw.trim()
  if (t.length === 0 || t.length > 500) return null
  try {
    const u = new URL(t)
    return u.protocol === 'https:' ? u.toString() : null
  } catch {
    return null
  }
}

/** Whether a change may be made at all, in a sentence when not. */
export function mayChangeShow(
  what: ShowWhat,
  on: boolean,
  listing: { state: string; revokedAt: Date | null },
  hasPhoto: boolean
): { ok: true } | { ok: false; says: string } {
  if (listing.state !== 'GRANTED' || listing.revokedAt) {
    return { ok: false, says: 'Say yes to this bench first. Your name and photo can only show on a bench you are on.' }
  }
  if (what === 'PHOTO' && on && !hasPhoto) {
    return { ok: false, says: 'Add your photo on this page first, then choose where it shows.' }
  }
  return { ok: true }
}

export const SHOW_COPY = {
  name: (firm: string) => `Show my name on ${firm}’s page`,
  photo: (firm: string) => `Show my photo on ${firm}’s page`,
  shown: (what: ShowWhat, firm: string) =>
    what === 'NAME' ? `Your name now shows on ${firm}’s page.` : `Your photo now shows on ${firm}’s page.`,
  withdrawn: (what: ShowWhat, firm: string) =>
    what === 'NAME' ? `Your name no longer shows on ${firm}’s page.` : `Your photo no longer shows on ${firm}’s page.`,
  notYours: 'Only the person can choose whether her name or photo shows on a firm’s page. Ask her to set it on her own page.',
} as const
