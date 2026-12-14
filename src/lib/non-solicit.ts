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

import { maskedName, chainsOpen } from '@/lib/masked-profile'
import { US_STATES } from '@/lib/packets'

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
/**
 * No upper limit (Sharath, 2026-12-13: "Remove the cap"). A firm may set
 * any whole number of months, or no end date, which is stored as null.
 * The only ceiling is what the column can hold.
 */
const STORABLE_MONTHS = 2_147_483_647

/**
 * Past this, the firm is told, never stopped or steered (Sharath, 2026-12-13:
 * Etyme protects recruiters and their firms for as long as they want). The
 * note is information about state enforcement only, never advice to shorten.
 */
export const NON_SOLICIT_WARN_PAST_MONTHS = 24

/** The note a long term, or one with no end date, carries; null otherwise. Pure. */
export function nonSolicitWarning(months: number | null): string | null {
  if (months !== null && months <= NON_SOLICIT_WARN_PAST_MONTHS) return null
  const set = months === null ? 'has no end date' : `runs ${months} months`
  return (
    `Your non-solicit ${set}, as you set it. For your information only: some states limit how long they will enforce a non-solicit, ` +
    `and a court there may hold a term past ${NON_SOLICIT_WARN_PAST_MONTHS} months to a shorter one. Your lawyer can say which states that applies to.`
  )
}

/**
 * A length a firm may set, or the sentence that says why not. Pure.
 * null, or the word "none", means no end date.
 */
export function readNonSolicitMonths(v: unknown): { ok: true; months: number | null } | { ok: false; message: string } {
  if (v === null || (typeof v === 'string' && v.trim().toLowerCase() === 'none')) return { ok: true, months: null }
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v
  if (typeof n !== 'number' || !Number.isInteger(n) || n < NON_SOLICIT_MIN_MONTHS || n > STORABLE_MONTHS) {
    return { ok: false, message: `Give the non-solicit a whole number of months, ${NON_SOLICIT_MIN_MONTHS} or more, or choose no end date.` }
  }
  return { ok: true, months: n }
}

function lengthWords(months: number | null): string {
  if (months === null) return 'with no end date'
  return months === 1 ? 'for 1 month from the day it was sent' : `for ${months} months from the day it was sent`
}

/**
 * What the receiving firm agrees to, in plain words. Pure. The length is the
 * one copied onto the submission; null there means no end date. Left out, it
 * is the 12-month default.
 */
export function nonSolicitTerms(sender: string, months: number | null = NON_SOLICIT_DEFAULT_MONTHS): string {
  return (
    `To see this candidate, your firm agrees to keep their details confidential, and not to hire, engage or pay them, ` +
    `directly or through any other firm, for work that came from this submission, except through ${sender}, ` +
    `${lengthWords(months)}. ` +
    `Your acceptance is recorded on this submission.`
  )
}

/** The name the receiving firm reads until it accepts. Pure. */
export function nameBeforeAccept(s: { nonSolicitRequired: boolean; nonSolicitAcceptedAt: Date | null }, name: string, sender: string): string {
  return nonSolicitOpen(s) ? maskedName(sender) : name
}

type Hop = { id: string; toCompanyId: string | null; nonSolicitRequired: boolean; nonSolicitAcceptedAt: Date | null }

/**
 * How the reading firm names her on each of `subs`: the firm that sent her
 * always reads her name; the firm she was sent up to across a layer reads
 * it once it accepted the non-solicit and only while that chain runs
 * (`chainsOpen`, the owner's ruling for the six-piece build: the reveal
 * lasts for the life of the submission chain, then closes). A hop where it
 * already held her reads her name, as before.
 */
export async function namesFor(viewerCompanyId: string | null | undefined, subs: Hop[]) {
  const layered = subs.filter((s) => s.toCompanyId === viewerCompanyId && s.nonSolicitRequired && s.nonSolicitAcceptedAt)
  const open = await chainsOpen(layered.map((s) => s.id))
  return (s: Hop, name: string, sender: string): string => {
    if (!viewerCompanyId || s.toCompanyId !== viewerCompanyId) return name
    if (nonSolicitOpen(s)) return maskedName(sender)
    if (s.nonSolicitRequired && !open.has(s.id)) return maskedName(sender)
    return name
  }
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
  const sender = (await db.company.findUnique({ where: { id: h.fromCompanyId }, select: { nonSolicitMonths: true } })) as { nonSolicitMonths: number | null } | null
  // null on the firm is no end date, copied as null; a firm not found keeps the default.
  return { nonSolicitRequired: true, nonSolicitMonths: sender ? sender.nonSolicitMonths : NON_SOLICIT_DEFAULT_MONTHS }
}

/**
 * States where a court may not enforce the no-hire part at all, at any
 * length (Sharath, 2026-12-13: "Let ai suggest to employers and they can
 * fix when they want"). Etyme never blocks or changes the firm's setting
 * here. It suggests, to the firm that sent the candidate, that it look at
 * the terms for work in that state, and logs once that it did. Not a
 * lawyer's list: California voids restraints on trade (Business and
 * Professions Code 16600, applied to no-hire clauses between businesses);
 * North Dakota and Oklahoma have similar statutes.
 */
export const NON_SOLICIT_LIMIT_STATES: Record<string, string> = {
  CA: 'California', ND: 'North Dakota', OK: 'Oklahoma',
}

/**
 * The two-letter state the work is in, from the job's site if it names
 * one, else from the end of its free-text place ("Fresno, CA",
 * "Fresno, California"). For a remote job, or one with no state on either,
 * the candidate's home state from her profile (product call, 2026-12-13).
 * Null when none of them tells. Pure.
 */
export function workStateCode(siteState: string | null | undefined, location: string | null | undefined, homeLocation?: string | null): string | null {
  const read = (raw: string | null | undefined): string | null => {
    if (!raw || !raw.trim()) return null
    const t = raw.trim()
    const code = t.toUpperCase()
    if (US_STATES[code]) return code
    const spelled = Object.entries(US_STATES).find(([, n]) => n.toLowerCase() === t.toLowerCase())
    return spelled ? spelled[0] : null
  }
  const fromPlace = (place: string | null | undefined): string | null => {
    if (!place) return null
    const tail = place.split(',').map((x) => x.trim()).filter(Boolean)
    return tail.length > 1 ? read(tail[tail.length - 1]) : null
  }
  return read(siteState) ?? fromPlace(location) ?? fromPlace(homeLocation)
}

/** The suggestion for one state, or null where none is due. Pure. */
export function nonSolicitStateSuggestion(code: string | null, count = 1): string | null {
  const name = code ? NON_SOLICIT_LIMIT_STATES[code] : undefined
  if (!name) return null
  const what = count === 1 ? 'A submission of yours with a non-solicit is' : `${count} submissions of yours with a non-solicit are`
  return (
    `Suggestion: ${what} for work in ${name}, where a court may not enforce a promise not to hire, at any length. ` +
    `You may want to check the terms for work there with your lawyer. Nothing changes unless you change it.`
  )
}

type LogDb = { automationLog: { findFirst(args: unknown): Promise<unknown>; create(args: unknown): Promise<unknown> } }

/** Log, once per firm and state, that the suggestion was shown. */
export async function logStateSuggestionShown(db: LogDb, companyId: string, codes: string[], where: string): Promise<void> {
  for (const code of Array.from(new Set(codes))) {
    const name = NON_SOLICIT_LIMIT_STATES[code]
    if (!name) continue
    const summary = `Suggested checking the non-solicit for work in ${name}`
    const seen = await db.automationLog.findFirst({ where: { companyId, action: 'NON_SOLICIT_STATE_SUGGESTED', summary }, select: { id: true } })
    if (seen) continue
    await db.automationLog.create({
      data: {
        companyId, action: 'NON_SOLICIT_STATE_SUGGESTED', summary,
        reason: 'A court in this state may not enforce a no-hire promise; Etyme suggests, the firm decides (Sharath, 2026-12-13).',
        payload: { state: code, shownOn: where }, reversible: false,
      },
    })
  }
}
