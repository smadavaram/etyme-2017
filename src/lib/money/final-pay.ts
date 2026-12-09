/**
 * The final-pay deadline for a person whose placement ends (WBS T3).
 *
 * When final pay is due is state law, and it differs by state and, in
 * some states, by whether the person left or was let go. Etyme does not
 * know it. A deadline is given only from a rule a person confirmed with
 * its source: the citation, who confirmed it and on which day. Until such
 * a rule exists for the state she works in, the answer is no deadline and
 * the sentence that says so, never a common default.
 *
 * `CONFIRMED_FINAL_PAY_RULES` is the one list read in production, and it
 * is empty: etyme-regulatory has confirmed no state yet. The arithmetic
 * below is tested with rules handed in, so a confirmed rule works the day
 * it is added and not before.
 *
 * Pure: no database. Dates are calendar-day keys (YYYY-MM-DD).
 */

import { storedHolding, type StoredPeriod } from '@/lib/money/stored-pay-periods'

export type Separation = 'VOLUNTARY' | 'INVOLUNTARY'

export interface ConfirmedFinalPayRule {
  /** Two-letter US state of the work site, as the site records it. */
  state: string
  /** Which leavings it covers. A state with one rule for both says ANY. */
  appliesTo: 'ANY' | Separation
  /**
   * When final pay is due. Only calendar days: a rule counted in working
   * days, or in hours, is not modeled and is not given.
   */
  due: { kind: 'LAST_DAY' } | { kind: 'CALENDAR_DAYS_AFTER'; days: number } | { kind: 'NEXT_REGULAR_PAY_DAY' }
  source: { citation: string; confirmedBy: string; confirmedOn: string }
}

/** Confirmed by etyme-regulatory with a source. Empty: none confirmed yet. */
export const CONFIRMED_FINAL_PAY_RULES: readonly ConfirmedFinalPayRule[] = []

export const FINAL_PAY_NOT_CONFIRMED_FOR = (state: string) =>
  `The final pay deadline for ${state} is not confirmed with a source yet, so Etyme gives no deadline. Check it with HR before the last day.`
export const FINAL_PAY_NO_STATE =
  'The state of her work site is not recorded, so Etyme gives no final pay deadline. Record the site’s state, or check it with HR.'

export interface FinalPayAnswer {
  lastDay: string
  /** The regular pay day of the written period holding her last day. */
  nextPayDay: string | null
  /** Null unless a confirmed rule gives one. */
  deadline: string | null
  /** The rule's source, shown beside the deadline. Null with no deadline. */
  source: ConfirmedFinalPayRule['source'] | null
  /** True where the deadline falls before the regular pay day. */
  payBeforeRegularDay: boolean
  says: string
}

const DAY = 86_400_000
/** A real calendar day: it parses and reads back as itself, so 2026-02-31 is no day. */
const isKey = (s: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const t = Date.parse(`${s}T00:00:00Z`)
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s
}
const plus = (key: string, days: number) =>
  new Date(Date.parse(`${key}T00:00:00.000Z`) + days * DAY).toISOString().slice(0, 10)
const keyOf = (d: Date | string) => (typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10))

/** A rule counts only with a citation, a confirmer and a real day. */
export function isConfirmed(r: ConfirmedFinalPayRule): boolean {
  const s = r.source
  if (!s || !s.citation?.trim() || !s.confirmedBy?.trim() || !isKey(s.confirmedOn ?? '')) return false
  if (r.due.kind === 'CALENDAR_DAYS_AFTER' && !(Number.isInteger(r.due.days) && r.due.days >= 0)) return false
  return true
}

const sameDue = (a: ConfirmedFinalPayRule['due'], b: ConfirmedFinalPayRule['due']) =>
  a.kind === b.kind && (a.kind !== 'CALENDAR_DAYS_AFTER' || (b.kind === 'CALENDAR_DAYS_AFTER' && a.days === b.days))

export function finalPayDeadline(args: {
  lastDay: Date | string
  written: readonly StoredPeriod[]
  /** The company's current schedule: a row written under an old one is not read (duplication sweep, 2026-12-09). */
  frequency?: string
  workState: string | null | undefined
  separation?: Separation | null
  rules?: readonly ConfirmedFinalPayRule[]
}): FinalPayAnswer {
  const lastDay = keyOf(args.lastDay)
  const holding = storedHolding(lastDay, args.written, args.frequency)
  const nextPayDay = holding ? keyOf(holding.payDate) : null
  const lead = nextPayDay
    ? `Her last day is ${lastDay}; the regular pay day for that period is ${nextPayDay}.`
    : `Her last day is ${lastDay}, and no written pay period holds it.`
  const none = (why: string): FinalPayAnswer => ({
    lastDay, nextPayDay, deadline: null, source: null, payBeforeRegularDay: false, says: `${lead} ${why}`,
  })

  const state = args.workState?.trim().toUpperCase() || null
  if (!state) return none(FINAL_PAY_NO_STATE)

  const forState = (args.rules ?? CONFIRMED_FINAL_PAY_RULES).filter((r) => r.state.trim().toUpperCase() === state && isConfirmed(r))
  if (forState.length === 0) return none(FINAL_PAY_NOT_CONFIRMED_FOR(state))

  // A rule for both leavings and a rule for one are read together: a
  // specific rule never hides behind a general one, and where they differ
  // the answer waits on how she left, then on regulatory if they still differ.
  const general = forState.filter((r) => r.appliesTo === 'ANY')
  const specific = forState.filter((r) => r.appliesTo !== 'ANY')
  let fits: ConfirmedFinalPayRule[]
  if (specific.length === 0) fits = general
  else if (!args.separation) {
    if (forState.some((r) => !sameDue(r.due, forState[0].due))) {
      return none(`The ${state} deadline depends on whether she resigned or was let go. Say which, and the deadline follows.`)
    }
    fits = forState
  } else {
    fits = [...general, ...specific.filter((r) => r.appliesTo === args.separation)]
    if (fits.length === 0) return none(FINAL_PAY_NOT_CONFIRMED_FOR(state))
  }
  if (fits.some((r) => !sameDue(r.due, fits[0].due))) {
    return none(`Two confirmed ${state} rules disagree on when final pay is due, so Etyme gives no deadline until regulatory settles which stands.`)
  }

  const rule = fits[0]
  let deadline: string | null
  if (rule.due.kind === 'LAST_DAY') deadline = lastDay
  else if (rule.due.kind === 'CALENDAR_DAYS_AFTER') deadline = plus(lastDay, rule.due.days)
  else deadline = nextPayDay
  if (!deadline) {
    return none(`In ${state} final pay is due on the next regular pay day, and no written pay period holds her last day. Write the pay periods first.`)
  }
  const payBeforeRegularDay = nextPayDay != null && deadline < nextPayDay
  const tail = payBeforeRegularDay
    ? `Final pay is due by ${deadline}, before the regular pay day: pay her off cycle.`
    : `Final pay is due by ${deadline}.`
  return {
    lastDay, nextPayDay, deadline, source: rule.source, payBeforeRegularDay,
    says: `${lead} ${tail} Source: ${rule.source.citation}, confirmed by ${rule.source.confirmedBy} on ${rule.source.confirmedOn}.`,
  }
}
