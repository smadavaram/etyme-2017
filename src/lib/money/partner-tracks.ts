/**
 * The two partner tracks (decision 175), replacing the 40% / 20% affiliate
 * rate. Pure: no database, no clock. Integer cents, rounded down once.
 *
 *   REFERRAL         30% of the subscription for the first 12 paid months,
 *                    then 10% for as long as it pays
 *   CLIENT_PARTNER   25% of the NET flow fee in months 1-24, then 10% for as
 *                    long as it is the agency of record; 30% in months 1-24
 *                    when the partner onboarded and supports the client
 *
 * A share is never taken on gross spend, payment processing, taxes or
 * refunds: the caller passes the net fee (or the subscription) after those.
 * A client partner reads only the flow fee Etyme charged, never a sell or
 * buy line, a rate or a margin.
 */

export const TRACKS = {
  REFERRAL: { firstBp: 3000, firstMonths: 12, afterBp: 1000 },
  CLIENT_PARTNER: { firstBp: 2500, supportedBp: 3000, firstMonths: 24, afterBp: 1000 },
} as const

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
