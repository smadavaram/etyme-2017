/**
 * Pricing, the complete flow (decision 169). Pure: no database, no clock of
 * its own, no payment. Every figure is integer cents.
 *
 *   seats   $10 a month per admin or user seat, after 60 free days
 *   flow    2% to the buyer + 2% to the seller, on money through Etyme
 *   usage   prepaid credits ($20 minimum), a package, or the firm's own key
 *
 * Consultants and workers are never seats and are never charged. A credit
 * draw happens only on Etyme's AI; the firm's own key draws nothing. No rate
 * card per action is published yet (decision 155: rates are published before
 * billing), so a draw equals the recorded cost of the call until one is.
 *
 * Kept free of imports so a public page and a browser screen may read it.
 */

export const PRICING = {
  seatCentsPerMonth: 1000,
  freeDays: 60,
  flowBuyerBp: 200,
  flowSellerBp: 200,
  creditMinimumCents: 2000,
} as const

const DAY_MS = 86_400_000
const isCents = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0

// ── Seats ──────────────────────────────────────────────────────────────

export interface SeatRow {
  /** The Context type: CONSULTANT is the person doing the work, never a seat. */
  type: string
  revokedAt: Date | null
  /** Whether the seat's role holds work beyond its own week (`holdsADesk`); a worker's own-work reads only is not a seat. */
  holdsWork: boolean
}

/** A seat is a team member (an admin or a user) at work today. Workers and consultants never are. */
export function isBillableSeat(r: SeatRow, on: Date): boolean {
  if (r.type === 'CONSULTANT' || r.type === 'CLIENT_CONTACT') return false
  if (r.revokedAt && r.revokedAt.getTime() <= on.getTime()) return false
  return r.holdsWork
}

export const countSeats = (rows: readonly SeatRow[], on: Date): number => rows.filter((r) => isBillableSeat(r, on)).length

/** The first day seats bill: 60 days after the firm started. */
export function freeUntil(startedAt: Date): Date {
  return new Date(startedAt.getTime() + PRICING.freeDays * DAY_MS)
}

/**
 * One month of seats. Nothing is owed for a month that ends on or before the
 * free period's end; a month the free period runs into is charged only for
 * the seats, whole, from the month after, so a month is never split.
 */
export function seatMonthCharge(i: { startedAt: Date; monthStart: Date; seats: number }):
  { owed: false; why: string } | { owed: true; amountCents: number; seats: number } {
  if (!Number.isInteger(i.seats) || i.seats < 0) return { owed: false, why: 'A seat count is a whole number.' }
  if (i.monthStart.getTime() < freeUntil(i.startedAt).getTime()) return { owed: false, why: 'Inside the 60 free days.' }
  if (i.seats === 0) return { owed: false, why: 'No team seats this month.' }
  return { owed: true, amountCents: i.seats * PRICING.seatCentsPerMonth, seats: i.seats }
}

// ── Flow charge ────────────────────────────────────────────────────────

/** Basis points of cents, rounded half up to the cent. */
export function bpOf(cents: number, bp: number): number {
  return Math.floor((cents * bp + 5000) / 10000)
}

/**
 * The 2% + 2% on one settled payment, in the payment's own currency. The
 * buyer is charged 2% on top; the seller pays 2% of what it received.
 */
export function flowCharges(i: { settledCents: number; currency: string }):
  { ok: false; says: string } | { ok: true; currency: string; buyerCents: number; sellerCents: number } {
  if (!isCents(i.settledCents) || i.settledCents === 0) return { ok: false, says: 'A flow charge is taken on a settled payment above zero, in whole cents.' }
  const currency = (i.currency ?? '').trim().toUpperCase()
  if (!/^[A-Z]{3}$/.test(currency)) return { ok: false, says: 'Say the payment’s currency as its three-letter code.' }
  return { ok: true, currency, buyerCents: bpOf(i.settledCents, PRICING.flowBuyerBp), sellerCents: bpOf(i.settledCents, PRICING.flowSellerBp) }
}

// ── Credits ────────────────────────────────────────────────────────────

export function creditPurchaseOk(cents: unknown): { ok: true } | { ok: false; says: string } {
  if (!isCents(cents)) return { ok: false, says: 'Credits are bought in whole cents.' }
  if (cents < PRICING.creditMinimumCents) return { ok: false, says: `The smallest credit purchase or top-up is $${PRICING.creditMinimumCents / 100}.` }
  return { ok: true }
}

export const balanceOf = (entries: readonly { cents: number }[]): number => entries.reduce((n, e) => n + e.cents, 0)

export const TOP_UP_PATH = '/dashboard/settings/usage#credits'
export const EMPTY_BALANCE_SAYS = 'Your credits have run out, so the agent stopped. Top up to carry on, or use your own AI key.'

/** Whether an action on Etyme's AI may start: only with credits left. Own-key actions always may. */
export function mayActOnCredits(i: { ownKey: boolean; balanceCents: number }):
  { ok: true; draws: boolean } | { ok: false; says: string; topUp: string } {
  if (i.ownKey) return { ok: true, draws: false }
  if (i.balanceCents > 0) return { ok: true, draws: true }
  return { ok: false, says: EMPTY_BALANCE_SAYS, topUp: TOP_UP_PATH }
}

/**
 * What one action draws, in cents: the recorded cost, rounded up to the
 * cent, until a rate card is published. An action with no recorded cost
 * draws one cent, so no use of Etyme's AI is ever free or unmetered.
 */
export function drawCents(costMicros: number | null): number {
  if (costMicros == null || costMicros <= 0) return 1
  return Math.ceil(costMicros / 10_000)
}

// ── Who may move money ──────────────────────────────────────────────────

export type ChargeKind = 'SEATS' | 'CREDIT_PACK' | 'FLOW_BUYER' | 'FLOW_SELLER'
export type LinkState = 'NOT_LIVE' | 'AWAITING_APPROVAL' | 'LINK_ISSUED'

/**
 * Whether a payable link is issued for a charge now. No payment key: never.
 * A key but the charge type not switched live by a person: it waits.
 */
export function linkStateFor(i: { hasKey: boolean; typeLive: boolean }): LinkState {
  if (!i.hasKey) return 'NOT_LIVE'
  if (!i.typeLive) return 'AWAITING_APPROVAL'
  return 'LINK_ISSUED'
}

export const LINK_STATE_SAYS: Record<LinkState | 'PAID' | 'VOID', string> = {
  NOT_LIVE: 'Recorded. Payment links are not live yet.',
  AWAITING_APPROVAL: 'Recorded. Waiting for Etyme to switch this charge on.',
  LINK_ISSUED: 'Payment link sent.',
  PAID: 'Paid.',
  VOID: 'Cancelled.',
}

export const KIND_SAYS: Record<ChargeKind, string> = {
  SEATS: 'Team seats',
  CREDIT_PACK: 'Credits',
  FLOW_BUYER: 'Flow charge, buyer side',
  FLOW_SELLER: 'Flow charge, seller side',
}

/** "$12.34", for a screen. */
export function centsWords(cents: number, currency = 'USD'): string {
  const v = (cents / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return currency === 'USD' ? `$${v}` : `${v} ${currency}`
}

/** What the Owner's usage page shows for decision 169. */
export interface BillingView {
  balanceCents: number
  drawsThisMonth: { cents: number; actions: number; byModel: { model: string; cents: number; actions: number }[] }
  charges: { id: string; kind: string; amountCents: number; currency: string; status: string; linkUrl: string | null; createdAt: Date; paidAt: Date | null }[]
  seatsToday: number
}
