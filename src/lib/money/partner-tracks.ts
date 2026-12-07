/**
 * The two partner tracks. Pure: no database, no clock. Integer cents.
 *
 *   REFERRAL         decision 176 (Sharath, 2026-12-07): 30% of the PROFIT a
 *                    referred firm makes Etyme for its first 24 paid months,
 *                    then 15% for as long as it pays. The rate in force when
 *                    the firm was referred is kept on its attribution; a later
 *                    change applies only to new referrals. Profit is what the firm paid
 *                    Etyme that month (seats, flow fees, AI credits) minus
 *                    Etyme's direct costs for it (AI provider cost, payment
 *                    fees, a hosting share). A loss month pays nothing and
 *                    never claws back. Implementation fees are never in it.
 *   CLIENT_PARTNER   decision 175, unchanged: 25% of the NET flow fee in
 *                    months 1-24, then 10% while agency of record; 30% in
 *                    months 1-24 when the partner onboarded and supports.
 *
 * A share is never taken on contractor spend, payment processing, taxes or
 * refunds. A client partner reads only the flow fee Etyme charged, never a
 * sell or buy line, a rate or a margin.
 */

export const TRACKS = {
  REFERRAL: { firstBp: 3000, firstMonths: 24, afterBp: 1500 },
  CLIENT_PARTNER: { firstBp: 2500, supportedBp: 3000, firstMonths: 24, afterBp: 1000 },
} as const

/**
 * Etyme's hosting share, a direct cost in the profit (decision 176): 5% of
 * what the referred firm paid Etyme that month (Sharath, 2026-12-07),
 * rounded half up to the cent.
 */
export const HOSTING_SHARE_BP = 500

/** The published definition of direct costs, printed on every statement (decision 176's trust terms). */
export const DIRECT_COST_DEFINITION =
  'Profit is what the referred firm paid Etyme that month for seats, flow fees and AI credits, minus Etyme’s direct costs for that firm that month: ' +
  'the AI provider’s charge for its metered actions, payment fees, and a hosting share of ' + (HOSTING_SHARE_BP / 100) + '% of what the firm paid. ' +
  'Contractor spend, taxes, processing, refunds and implementation fees are never part of it.'

export type RevenueKind = 'SEATS' | 'FLOW' | 'AI_CREDITS' | 'IMPLEMENTATION' | 'TAX' | 'REFUND'

/** A referral's rate, as kept on its attribution when the firm was referred. */
export interface ReferralTerms { firstBp: number; firstMonths: number; afterBp: number }

/** The terms a referral keeps: those stored on its attribution, else today's (a row written before the rule). */
export function termsOf(stored: { referralFirstBp?: number | null; referralFirstMonths?: number | null; referralAfterBp?: number | null }): ReferralTerms {
  const t = TRACKS.REFERRAL
  return {
    firstBp: stored.referralFirstBp ?? t.firstBp,
    firstMonths: stored.referralFirstMonths ?? t.firstMonths,
    afterBp: stored.referralAfterBp ?? t.afterBp,
  }
}
const COUNTED: readonly RevenueKind[] = ['SEATS', 'FLOW', 'AI_CREDITS']

export interface ReferralStatement {
  month: number
  revenue: { kind: RevenueKind; cents: number; counted: boolean }[]
  revenueCents: number
  costs: { aiProviderCents: number; paymentFeesCents: number; hostingShareCents: number }
  costCents: number
  profitCents: number
  rateBp: number
  shareCents: number
  definition: string
}

/**
 * One referred firm's month for its referral partner (decision 176): the
 * revenue lines, the cost lines, the profit and the share. The share is the
 * rate of a positive profit, rounded half up to the cent; a loss pays 0.
 * Implementation, tax and refund lines are shown and never counted.
 */
export function referralStatement(i: {
  month: number
  revenue: readonly { kind: RevenueKind; cents: number }[]
  aiProviderMicros: number
  paymentFeesCents: number
  /** The rate kept on the attribution; today's when not given. */
  terms?: ReferralTerms
}): { ok: true; statement: ReferralStatement } | { ok: false; says: string } {
  if (!Number.isInteger(i.month) || i.month < 1) return { ok: false, says: 'A statement is for a paid month, counted from 1.' }
  if (!i.revenue.every((r) => isCents(r.cents)) || !isCents(i.paymentFeesCents) || !Number.isInteger(i.aiProviderMicros) || i.aiProviderMicros < 0) {
    return { ok: false, says: 'A statement is worked out on whole cents, never negative.' }
  }
  const revenue = i.revenue.map((r) => ({ kind: r.kind, cents: r.cents, counted: COUNTED.includes(r.kind) }))
  const revenueCents = revenue.filter((r) => r.counted).reduce((n, r) => n + r.cents, 0)
  const costs = {
    aiProviderCents: Math.ceil(i.aiProviderMicros / 10_000),
    paymentFeesCents: i.paymentFeesCents,
    hostingShareCents: Math.floor((revenueCents * HOSTING_SHARE_BP + 5000) / 10000),
  }
  const costCents = costs.aiProviderCents + costs.paymentFeesCents + costs.hostingShareCents
  const profitCents = revenueCents - costCents
  const terms = i.terms ?? TRACKS.REFERRAL
  const rateBp = i.month <= terms.firstMonths ? terms.firstBp : terms.afterBp
  const shareCents = profitCents > 0 ? Math.floor((profitCents * rateBp + 5000) / 10000) : 0
  return { ok: true, statement: { month: i.month, revenue, revenueCents, costs, costCents, profitCents, rateBp, shareCents, definition: DIRECT_COST_DEFINITION } }
}

export type Track = keyof typeof TRACKS

const isCents = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0

/** The rate for one paid month of one track. Null: nothing is owed that month. */
export function trackRateBp(i: { track: Track; month: number; onboardsAndSupports?: boolean; agencyOfRecord?: boolean }): number | null {
  if (!Number.isInteger(i.month) || i.month < 1) return null
  if (i.track === 'REFERRAL') return i.month <= TRACKS.REFERRAL.firstMonths ? TRACKS.REFERRAL.firstBp : TRACKS.REFERRAL.afterBp
  const t = TRACKS.CLIENT_PARTNER
  if (i.month <= t.firstMonths) return i.onboardsAndSupports ? t.supportedBp : t.firstBp
  return i.agencyOfRecord === false ? null : t.afterBp
}

/**
 * One month's share. `basisCents` is the subscription (REFERRAL) or the net
 * flow fee (CLIENT_PARTNER), after processing, taxes and refunds.
 */
export function trackShare(i: { track: Track; month: number; basisCents: number; onboardsAndSupports?: boolean; agencyOfRecord?: boolean }):
  { ok: true; rateBp: number; shareCents: number } | { ok: false; says: string } {
  if (!isCents(i.basisCents)) return { ok: false, says: 'A partner share is worked out on whole cents, never negative.' }
  const rateBp = trackRateBp(i)
  if (rateBp === null) return { ok: true, rateBp: 0, shareCents: 0 }
  return { ok: true, rateBp, shareCents: Math.floor((i.basisCents * rateBp) / 10000) }
}
