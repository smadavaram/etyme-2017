/**
 * The non-solicit on a hop across business layers (decision 215, release 2;
 * the trigger ruled by the owner on 2026-12-13).
 *
 * When a firm sends a candidate up to a firm that has no relationship of its
 * own with her, the firm she went to accepts, by one click in Etyme, not to
 * go around the firm that sent her. Its job is to protect the lower layer's
 * pay. Until it is accepted, the receiving firm sees her masked and cannot
 * open her résumé. It never fires where the relationship already exists:
 * a hop inside one firm, or to a firm that already holds her (she is on its
 * bench by her own yes, or it employs her). The click is recorded on the
 * submission and on her record.
 */

import { maskedName } from '@/lib/masked-profile'

/** Whether a hop carries the non-solicit. Pure. */
export function nonSolicitApplies(h: { fromCompanyId: string; toCompanyId: string; receiverHoldsHer: boolean }): boolean {
  if (h.fromCompanyId === h.toCompanyId) return false
  return !h.receiverHoldsHer
}

/** Whether the receiving firm still has to accept it. Pure. */
export function nonSolicitOpen(s: { nonSolicitRequired: boolean; nonSolicitAcceptedAt: Date | null }): boolean {
  return s.nonSolicitRequired && !s.nonSolicitAcceptedAt
}

/**
 * How long it lasts is the sending firm's to set, 12 months unless it says
 * otherwise (Sharath, 2026-12-13: "Let firms decide with default to 12
 * months"). The length is copied onto the submission when it is made, so a
 * later change of the setting never changes terms a firm already accepted.
 */
export const NON_SOLICIT_DEFAULT_MONTHS = 12
export const NON_SOLICIT_MIN_MONTHS = 1
export const NON_SOLICIT_MAX_MONTHS = 60

/**
 * Past this, the firm is warned, never stopped (Sharath, 2026-12-13): some
 * states will not enforce a non-solicit that runs that long.
 */
export const NON_SOLICIT_WARN_PAST_MONTHS = 24

/** The warning a long term carries, or null. Pure. */
export function nonSolicitWarning(months: number): string | null {
  return months > NON_SOLICIT_WARN_PAST_MONTHS
    ? `Some states will not enforce a non-solicit longer than ${NON_SOLICIT_WARN_PAST_MONTHS} months. You can still keep ${months} months; check it with your lawyer for the states you work in.`
    : null
}

/** A length a firm may set, or the sentence that says why not. Pure. */
export function readNonSolicitMonths(v: unknown): { ok: true; months: number } | { ok: false; message: string } {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v
  if (typeof n !== 'number' || !Number.isInteger(n) || n < NON_SOLICIT_MIN_MONTHS || n > NON_SOLICIT_MAX_MONTHS) {
    return { ok: false, message: `Give the non-solicit a whole number of months, from ${NON_SOLICIT_MIN_MONTHS} to ${NON_SOLICIT_MAX_MONTHS}.` }
  }
  return { ok: true, months: n }
}

function monthsWords(months: number): string {
  return months === 1 ? '1 month' : `${months} months`
}

/** What the receiving firm agrees to, in plain words. Pure. */
export function nonSolicitTerms(sender: string, months: number | null = null): string {
  const m = months ?? NON_SOLICIT_DEFAULT_MONTHS
  return (
    `To see this candidate, your firm agrees to keep their details confidential, and not to hire, engage or pay them, ` +
    `directly or through any other firm, for work that came from this submission, except through ${sender}, ` +
    `for ${monthsWords(m)} from the day it was sent. ` +
    `Your acceptance is recorded on this submission.`
  )
}

/** The name the receiving firm reads until it accepts. Pure. */
export function nameBeforeAccept(s: { nonSolicitRequired: boolean; nonSolicitAcceptedAt: Date | null }, name: string, sender: string): string {
  return nonSolicitOpen(s) ? maskedName(sender) : name
}

export const NON_SOLICIT_OPEN_SAYS = (sender: string) =>
  `Accept the non-solicit protecting ${sender} on this submission first. Then the résumé opens.`

type Db = {
  company: { findUnique(args: unknown): Promise<unknown> }
  benchListing: { findFirst(args: unknown): Promise<unknown> }
  context: { findFirst(args: unknown): Promise<unknown> }
}

/** Whether the receiving firm already holds her: its bench by her yes, or it employs her. */
export async function receiverHoldsHer(db: Db, toCompanyId: string, personId: string): Promise<boolean> {
  const [listing, employs] = await Promise.all([
    db.benchListing.findFirst({
      where: { companyId: toCompanyId, state: 'GRANTED', revokedAt: null, consultant: { personId } },
      select: { id: true },
    }),
    db.context.findFirst({
      where: { companyId: toCompanyId, personId, type: 'EMPLOYEE', revokedAt: null },
      select: { id: true },
    }),
  ])
  return !!listing || !!employs
}

/** The field set a create writes. */
export async function nonSolicitOnCreate(db: Db, h: { fromCompanyId: string; toCompanyId: string; personId: string }) {
  if (h.fromCompanyId === h.toCompanyId) return { nonSolicitRequired: false, nonSolicitMonths: null }
  const holds = await receiverHoldsHer(db, h.toCompanyId, h.personId)
  if (!nonSolicitApplies({ ...h, receiverHoldsHer: holds })) return { nonSolicitRequired: false, nonSolicitMonths: null }
  const sender = (await db.company.findUnique({ where: { id: h.fromCompanyId }, select: { nonSolicitMonths: true } })) as { nonSolicitMonths: number } | null
  return { nonSolicitRequired: true, nonSolicitMonths: sender?.nonSolicitMonths ?? NON_SOLICIT_DEFAULT_MONTHS }
}
