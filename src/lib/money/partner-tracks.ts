/**
 * The one partner program (Sharath, 2026-12-06; Pax, 2026-12-07; decision
 * 176 as amended). Pure: no database, no clock. Integer cents.
 *
 *   30% of Etyme's NET earnings from every firm or client the partner
 *   brought, for the first 24 months of each relationship; then 15% for
 *   life while the partner is ACTIVE. Net earnings are what the firm paid
 *   Etyme (seats, flow fees, AI) minus processing costs. Gross spend,
 *   taxes and implementation fees are never in it; a refund reverses.
 *
 *   Active: each quarter, new paying members at least 30% of the same
 *   quarter last year. Below target the 15% pauses for that quarter. With
 *   none last year any new member counts; none against none is inactive.
 *
 *   The rate in force at referral is kept on its attribution; a later
 *   change applies only to new referrals. There are no tracks.
 */

export const PARTNER = { firstBp: 3000, firstMonths: 24, afterBp: 1500, activeTargetBp: 3000 } as const

/** Payouts: earnings show from day one; the first payout after 90 days, then monthly, $50 minimum, an owner-approved batch. */
export const PAYOUT_RULES = { firstAfterDays: 90, minimumCents: 5000 } as const

/** The published definition, printed on every statement. */
export const NET_EARNINGS_DEFINITION =
  'Net earnings are what the firm paid Etyme that month for seats, flow fees and AI, minus payment processing costs. ' +
  'Gross contractor spend, taxes and implementation fees are never part of them, and a refund reverses what it refunds.'

export type RevenueKind = 'SEATS' | 'FLOW' | 'AI_CREDITS' | 'IMPLEMENTATION' | 'TAX' | 'REFUND'

/** A referral's rate, as kept on its attribution when the firm was referred. */
export interface ReferralTerms { firstBp: number; firstMonths: number; afterBp: number }

/** The terms a referral keeps: those stored on its attribution, else today's (a row written before the rule). */
export function termsOf(stored: { referralFirstBp?: number | null; referralFirstMonths?: number | null; referralAfterBp?: number | null }): ReferralTerms {
  return {
    firstBp: stored.referralFirstBp ?? PARTNER.firstBp,
    firstMonths: stored.referralFirstMonths ?? PARTNER.firstMonths,
    afterBp: stored.referralAfterBp ?? PARTNER.afterBp,
  }
}

const COUNTED: readonly RevenueKind[] = ['SEATS', 'FLOW', 'AI_CREDITS']

/** Is the partner active this quarter: new paying members ≥ 30% of the same quarter last year. */
export function quarterActive(i: { newThisQuarter: number; newSameQuarterLastYear: number }): boolean {
  const now = Math.max(0, Math.floor(i.newThisQuarter)), before = Math.max(0, Math.floor(i.newSameQuarterLastYear))
  if (before === 0) return now > 0
  return now * 10000 >= before * PARTNER.activeTargetBp
}

/** The quarter's target, in whole members, for the dashboard: 30% of last year's, rounded up; 1 when last year had none. */
export function quarterTarget(newSameQuarterLastYear: number): number {
  const before = Math.max(0, Math.floor(newSameQuarterLastYear))
  return before === 0 ? 1 : Math.ceil((before * PARTNER.activeTargetBp) / 10000)
}

/** The rate for one month of one relationship. 0 when the after-rate is paused for an inactive quarter. */
export function partnerRateBp(i: { month: number; active?: boolean; terms?: ReferralTerms }): number | null {
  if (!Number.isInteger(i.month) || i.month < 1) return null
  const t = i.terms ?? PARTNER
  if (i.month <= t.firstMonths) return t.firstBp
  return i.active === false ? 0 : t.afterBp
}

export interface ReferralStatement {
  month: number
  revenue: { kind: RevenueKind; cents: number; counted: boolean }[]
  revenueCents: number
  refundCents: number
  processingCents: number
  netCents: number
  rateBp: number
  shareCents: number
  definition: string
}

/**
 * One referred firm's month for its partner: the revenue lines, refunds,
 * processing costs, net earnings and the share. The share rounds half up
 * to the cent; a negative month pays 0 and is never clawed back beyond it.
 */
export function referralStatement(i: {
  month: number
  revenue: readonly { kind: RevenueKind; cents: number }[]
  paymentFeesCents: number
  /** The quarter's activity, read only after the first 24 months. */
  active?: boolean
  terms?: ReferralTerms
}): { ok: true; statement: ReferralStatement } | { ok: false; says: string } {
  const rateBp = partnerRateBp({ month: i.month, active: i.active, terms: i.terms })
  if (rateBp === null) return { ok: false, says: 'A statement is for a paid month, counted from 1.' }
  if (!i.revenue.every((r) => isCents(r.cents)) || !isCents(i.paymentFeesCents)) return { ok: false, says: 'A statement is worked out on whole cents, never negative.' }
  const revenue = i.revenue.map((r) => ({ kind: r.kind, cents: r.cents, counted: COUNTED.includes(r.kind) }))
  const revenueCents = revenue.filter((r) => r.counted).reduce((n, r) => n + r.cents, 0)
  const refundCents = revenue.filter((r) => r.kind === 'REFUND').reduce((n, r) => n + r.cents, 0)
  const netCents = revenueCents - refundCents - i.paymentFeesCents
  const shareCents = netCents > 0 ? Math.floor((netCents * rateBp + 5000) / 10000) : 0
  return { ok: true, statement: { month: i.month, revenue, revenueCents, refundCents, processingCents: i.paymentFeesCents, netCents, rateBp, shareCents, definition: NET_EARNINGS_DEFINITION } }
}

/** May a partner be paid this month: 90 days past its start, at least $50 owed. Earnings below it carry forward. */
export function payoutDue(i: { partnerSince: Date; now: Date; owedCents: number }): { ok: true } | { ok: false; says: string } {
  const days = Math.floor((i.now.getTime() - i.partnerSince.getTime()) / 86_400_000)
  if (days < PAYOUT_RULES.firstAfterDays) return { ok: false, says: `The first payout comes after 90 days as a partner; ${PAYOUT_RULES.firstAfterDays - days} to go. Earnings keep adding up.` }
  if (!isCents(i.owedCents) || i.owedCents < PAYOUT_RULES.minimumCents) return { ok: false, says: 'A payout is at least $50.00. Earnings carry to next month.' }
  return { ok: true }
}

const isCents = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0
