/**
 * AppSumo redemption, the words and the rules (Pax, 2026-12-13). Pure: no
 * database, no clock. The writes are in ./appsumo-db.
 *
 *   code     a buyer types the code from their AppSumo purchase; it is kept
 *            in capitals, so either case finds it. A code redeems once, and
 *            a firm redeems one code: AppSumo codes do not stack.
 *   tier     the code names one of the three seat tiers (SEAT_TIERS); the
 *            firm gets that tier for life: seats and access only (decision
 *            210), never AI credits or implementation.
 *   seats    a lifetime firm stops at its tier's seat limit. Past it, the
 *            screen says in words that the firm moves to a monthly
 *            subscription. No subscription billing is built here.
 *   partner  a sale that came through a partner is carried on the firm's
 *            record with the net Etyme receives; the payout is settled
 *            elsewhere.
 *
 * "60 days free" is a direct-sale term and is never said here: a lifetime
 * buyer has the tier for life from the day the code is redeemed.
 *
 * Kept free of imports beyond the tiers, so a screen may read it.
 */
import { SEAT_TIERS, SEATS_PAST_TOP, type SeatTier } from './pricing-flow'

/** Where a lifetime plan came from. AppSumo is the only way one is bought today. */
export const LIFETIME_SOURCE = 'APPSUMO' as const

/** Failed tries a firm gets in an hour before redemption pauses, so codes cannot be guessed. */
export const REDEEM_TRIES_PER_HOUR = 10

/** The code as stored: trimmed, spaces dropped, in capitals. */
export function normalizeCode(typed: unknown): string {
  return typeof typed === 'string' ? typed.replace(/\s+/g, '').toUpperCase() : ''
}

/** A code's shape: letters, digits and dashes, 4 to 64 of them. A typed code of any other shape is refused as not found, never as malformed. */
export function codeShapeOk(code: string): boolean {
  return /^[A-Z0-9-]{4,64}$/.test(code)
}

/** The seat tier a code's key names, or null for a key that is not a tier. */
export function tierOfKey(key: string | null | undefined): SeatTier | null {
  return SEAT_TIERS.find((t) => t.key === key) ?? null
}

/** The plain, kind sentences a buyer reads. None of them mentions a free period. */
export const REDEEM_WORDS = {
  empty: 'Type the code from your AppSumo purchase.',
  notFound: 'We couldn’t find that code. Check it against your AppSumo purchase and try again. If it still doesn’t work, ask Etyme and we’ll sort it out.',
  used: 'That code has already been redeemed, so it can’t be used again. If you think that’s a mistake, ask Etyme and we’ll look into it.',
  alreadyLifetime: 'Your firm already has a lifetime plan. AppSumo codes don’t add together, so this code wasn’t used and is still good.',
  notOwner: 'The firm’s Owner redeems an AppSumo code. Ask your Owner to enter it under Plan & billing.',
  tooManyTries: 'That’s a lot of tries in the last hour, so redeeming is paused for now. Try again in an hour, or ask Etyme for help.',
  partnerNotFound: 'We couldn’t find that partner code. Check it, or leave it blank.',
  readOnly: 'This view is read-only, so a code can’t be redeemed here.',
} as const

/** What the buyer reads once the code is redeemed. */
export function redeemedSays(tier: SeatTier): string {
  return `Code redeemed. Your firm has ${tier.name} for life, for up to ${tier.maxSeats} team seats.`
}

/** The plan in one line, for Plan & billing. */
export function lifetimePlanWords(i: { tierKey: string; maxSeats: number; seatsInUse: number }): string {
  const tier = tierOfKey(i.tierKey)
  const name = tier?.name ?? 'Lifetime plan'
  return `${name} for life, from AppSumo: ${i.seatsInUse} of ${i.maxSeats} team seats in use.`
}

/**
 * What a firm reads when a new team seat would pass its lifetime limit. The
 * top tier's limit, 25, is the end of the lifetime deal: growing past it
 * moves the firm to a monthly subscription. A smaller tier's buyer reads
 * the same move, with its own limit.
 */
export function seatCapSays(i: { tierKey: string; maxSeats: number }): string {
  const tier = tierOfKey(i.tierKey)
  const plan = tier && tier.key !== 'TIER_3' ? `Your lifetime plan, ${tier.name},` : 'Your lifetime plan'
  // The monthly price past 25 (owner, 2026-12-13): $8 a month for each seat
  // a person takes past 25. Whether a lifetime firm also pays the $199 for
  // the 25 it already owns is still open, so the screen names only the $8.
  const price = i.maxSeats >= SEATS_PAST_TOP.from ? `, where each team seat past ${SEATS_PAST_TOP.from} is $${SEATS_PAST_TOP.centsEach / 100} a month` : ''
  return `${plan} covers up to ${i.maxSeats} team seats, and all ${i.maxSeats} are in use. To add more, your firm moves to a monthly subscription${price}. Ask Etyme to set it up.`
}

/** What a colleague reads when joining on the firm's own email domain would pass its lifetime limit. The plan's own words go to the Owner's record. */
export function joinCapSays(firmName: string): string {
  return `${firmName} has no team seat free on its plan, so you have not joined yet. Ask its Owner to add you.`
}

/**
 * Whether one more team seat fits. `seatsNow` counts the firm's team seats
 * today (`isBillableSeat`): only own-domain people with a role, or placed
 * on the own domain, are seats (and, while the firm has proved no domain,
 * staff with a role on any address); everyone else never meets the limit. `adds` is false when the change gives no new
 * team seat (a seat already counted, or a role that is not a seat).
 */
export function seatRoom(i: { maxSeats: number; tierKey: string; seatsNow: number; adds: boolean }): { ok: true } | { ok: false; says: string } {
  if (!i.adds) return { ok: true }
  return i.seatsNow + 1 <= i.maxSeats ? { ok: true } : { ok: false, says: seatCapSays(i) }
}
