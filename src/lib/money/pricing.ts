/**
 * The edition clock (records 126 and 175). Pure: no database, no clock of
 * its own, no payment. No price is written here: every figure lives in
 * `pricing-flow.ts`, the one price book (decision 175, amended 2026-12-08),
 * and the 60 free days are read from it.
 */
import { PRICING } from './pricing-flow'

export type PricedEdition = 'USER' | 'STARTER' | 'ENTERPRISE'

/**
 * The own-business test (record 126): placements where the tenant is the
 * supplier of record, plus invoices it issued. Above zero, it pays; being a
 * user inside another tenant's record never counts.
 */
export function runsOwnBusiness(placementsAsSupplier: number, invoicesIssued: number): boolean {
  return placementsAsSupplier + invoicesIssued > 0
}

export type TrialState =
  | { state: 'FREE_USER' } // edition USER: never on a clock
  | { state: 'EXEMPT' } // the internal proving tenants (record 126)
  | { state: 'LIFETIME' } // a lifetime plan (an AppSumo code): seats and access are bought, so it runs no clock
  | { state: 'NO_CLOCK' } // paying edition, not activated
  | { state: 'TRIAL'; day: number; daysLeft: number }
  | { state: 'PAID'; paidThrough: Date }
  | { state: 'UNPAID'; day: number } // day 61 or later, nothing paid: read-only

const DAY = 86_400_000
const utcDay = (d: Date) => Math.floor(d.getTime() / DAY)

/**
 * Day N of 60, and what day 61 means. The activation day is day 1 (UTC
 * days). Day 61 is activatedAt + 60 days. Paid through a later instant
 * lifts it; a trial day needs no payment. A tenant that reads UNPAID is
 * read-only; the rule that blocks writes is one switch elsewhere.
 */
export function trialOf(t: {
  edition: PricedEdition
  activatedAt: Date | null
  paidThrough: Date | null
  billingExempt: boolean
  /** The firm holds a lifetime plan (`LifetimeGrant`). The 60 free days are a direct-sale term and never its clock. */
  lifetime?: boolean
  now: Date
}): TrialState {
  if (t.billingExempt) return { state: 'EXEMPT' }
  if (t.edition === 'USER') return { state: 'FREE_USER' }
  if (t.lifetime) return { state: 'LIFETIME' }
  if (!t.activatedAt) return { state: 'NO_CLOCK' }
  const day = utcDay(t.now) - utcDay(t.activatedAt) + 1
  if (day < 1) return { state: 'NO_CLOCK' } // activation in the future: no clock yet
  if (day <= PRICING.freeDays) return { state: 'TRIAL', day, daysLeft: PRICING.freeDays - day }
  if (t.paidThrough && t.paidThrough.getTime() > t.now.getTime()) return { state: 'PAID', paidThrough: t.paidThrough }
  return { state: 'UNPAID', day }
}

/** Whether the clock says read-only. Read access always stays. */
export const isReadOnly = (s: TrialState): boolean => s.state === 'UNPAID'
