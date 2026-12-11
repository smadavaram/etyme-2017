/**
 * Decision 211 addition 2 item 3: every submission links to the one
 * candidate profile, and the business that put her forward opens it from
 * the submission. One reader decides the link, so the list and the
 * submission page say the same thing.
 */

export const PROFILE_KEPT_BY_SUPPLIER_SAYS = 'Her profile is kept by the supplier that put her forward.'

/** The one candidate record, opened on the firm's Candidates page. */
export function candidateProfileHref(personId: string): string {
  return `/dashboard/consultants?person=${encodeURIComponent(personId)}`
}

export function profileFromSubmission(
  s: { personId: string; fromCompanyId: string },
  readerCompanyId: string | null | undefined,
): { href: string } | { says: string } {
  if (readerCompanyId && s.fromCompanyId === readerCompanyId) return { href: candidateProfileHref(s.personId) }
  return { says: PROFILE_KEPT_BY_SUPPLIER_SAYS }
}
