/**
 * Whom a firm may record a placement for, and from what day it is owed
 * reminders.
 *
 * ── Why ──────────────────────────────────────────────────────────────
 *
 * "Record a placement" (`POST /api/contracts`) took any person id. A firm
 * could write a sell line, a pay line and the cycles behind them for
 * somebody who was nobody to it — no seat at the firm, no listing on its
 * bench, no earlier contract, never put forward by it or to it. That is a
 * placement on the record of a person who never agreed to be anybody's,
 * and the tenure, paperwork and pay it writes all attach to them.
 *
 * Closed ruling, 2026-12-02 (Sharath via Pax): "No placement without the
 * person's own yes. An unanswered invitation is not a link and never
 * counts toward a placement." So knowing her is not enough; she must have
 * said yes, in one of three ways, any one of which is enough:
 *
 *   - the firm employs her: a live EMPLOYEE context. The employment is
 *     the consent, the same carve-out the submission door makes;
 *   - she said yes to the firm's bench: a GRANTED listing, not revoked;
 *   - she is the firm: the person's own company recording her own work.
 *
 * An invited listing she has not answered, a declined one and a revoked
 * one never count. Nor do a line or a submission on their own: neither is
 * her yes. Each refusal is one sentence naming the missing step.
 *
 * Pure. The route reads the facts; this decides. One reader: every door
 * that places a person asks `mayRecordFor`.
 */

/** Where her answer to the firm's bench stands, read off her listings there. */
export type ListingAnswer = 'GRANTED' | 'INVITED' | 'DECLINED' | 'REVOKED' | null

export interface PersonTies {
  /** A live EMPLOYEE context at the firm. */
  employee: boolean
  /** Her answer on the firm's bench: GRANTED wins over any other listing. */
  listing: ListingAnswer
  /** The firm is the person's own company. */
  ownCompany: boolean
}

export type RecordedPerson =
  | { ok: true; via: 'employee' | 'listing' | 'ownCompany' }
  | { ok: false; code: 'NO_RECORD_OF_PERSON' | 'AWAITING_HER_YES'; says: string; field: 'personId' }

/** Her answer, from her listings at one firm. A live GRANTED one wins. */
export function listingAnswer(rows: { state: string; revokedAt: Date | null }[]): ListingAnswer {
  if (rows.some((r) => r.state === 'GRANTED' && !r.revokedAt)) return 'GRANTED'
  if (rows.some((r) => r.state === 'INVITED' && !r.revokedAt)) return 'INVITED'
  if (rows.some((r) => r.revokedAt)) return 'REVOKED'
  if (rows.some((r) => r.state === 'DECLINED')) return 'DECLINED'
  return null
}

/**
 * `firmName` is the firm whose bench and payroll the sentence is about. A
 * client reads the award's refusal about its supplier's bench, so "your
 * bench" would be wrong from that side; naming the firm reads right from
 * both. Omitted, the sentence says "your", for callers not yet passing it.
 */
export function mayRecordFor(ties: PersonTies, personName: string, firmName?: string): RecordedPerson {
  if (ties.employee) return { ok: true, via: 'employee' }
  if (ties.listing === 'GRANTED') return { ok: true, via: 'listing' }
  if (ties.ownCompany) return { ok: true, via: 'ownCompany' }
  const no = (code: 'NO_RECORD_OF_PERSON' | 'AWAITING_HER_YES', says: string): RecordedPerson =>
    ({ ok: false, code, says, field: 'personId' })
  const bench = firmName ? `${firmName}\u2019s bench` : 'your bench'
  const benchOrPayroll = firmName ? `${firmName}\u2019s bench or payroll` : 'your bench or your payroll'
  const inviteTo = firmName ? `invite them to ${firmName}\u2019s bench` : 'invite them to your bench'
  switch (ties.listing) {
    case 'INVITED':
      return no('AWAITING_HER_YES', `${personName} has not said yes to ${bench} yet, and can be placed once that yes is on record.`)
    case 'DECLINED':
      return no('AWAITING_HER_YES', `${personName} said no to ${bench}, and can be placed only after saying yes to a new invitation.`)
    case 'REVOKED':
      return no('AWAITING_HER_YES', `${personName} left ${bench}, and can be placed only after saying yes to a new invitation.`)
    default:
      return no('NO_RECORD_OF_PERSON', `${personName} is not on ${benchOrPayroll}; ${inviteTo}, and they can be placed once they say yes.`)
  }
}

/**
 * The due-date floor for a recorded placement: the recording day, at
 * midnight UTC.
 *
 * A firm records work it is already running, so the start is often in
 * the past. The contract's dates are the truth about the work and stay
 * as typed; but a reminder dated before the day it was written is overdue
 * the moment it exists and nobody can act on it. The award uses the same
 * floor, by due date rather than by period, so a week that ended
 * yesterday and is due tomorrow still gets its reminder.
 *
 * Read off the UTC calendar, never the server's local day: the cycle
 * engine keys its dates by UTC midnight.
 */
export function recordingFloor(now: Date): Date {
  return new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`)
}
