/**
 * Pricing, the adopted spec (decision 175, superseding 169's terms). Pure: no
 * database, no clock of its own, no payment. Every money figure is integer
 * cents; AI is counted in credits.
 *
 *   seats   $19 a month per admin or user seat, after 60 free days
 *   flow    on money through Etyme: 3% buyer / 1% seller where the firm owns
 *           the flow, 2% / 2% where Etyme originated it
 *   AI      prepaid packages of credits (Starter 100 for $20, Growth 600 for
 *           $99, Agency 3,000 for $399), non-expiring; a completed action
 *           draws Quick 1, Work 4 or Deep 16; the trial grants 100 once; the
 *           firm's own key draws nothing
 *
 * Workers, clients and viewers are never seats and are never charged.
 *
 * Kept free of imports so a public page and a browser screen may read it.
 */

export type FlowOrigin = 'OWNED' | 'ORIGINATED'

export const PRICING = {
  seatCentsPerMonth: 1900,
  freeDays: 60,
  /** Decision 175: the split follows whose flow it is. */
  flowBp: { OWNED: { buyer: 300, seller: 100 }, ORIGINATED: { buyer: 200, seller: 200 } } as Record<FlowOrigin, { buyer: number; seller: number }>,
  /** The small top-up path, kept behind a switch that is off: packages are the sold unit (decision 175). */
  creditMinimumCents: 2000,
  smallTopUpLive: false as boolean,
} as const

/**
 * The figures the public price words print until Sharath says yes to the
 * adopted wording (decision 175: "the /pricing rewrite needs his yes on the
 * words"). Not a charge: nothing bills from these. The branch's public
 * pages keep decision 169's copy; the live site keeps decision 155's.
 */
export const PUBLIC_WORDS_PENDING = {
  seatCentsPerMonth: 1000, freeDays: 60, flowBuyerBp: 200, flowSellerBp: 200, creditMinimumCents: 2000,
  partnerFirstBp: 4000, partnerFirstMonths: 12, partnerAfterBp: 2000,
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
 * The flow fee on one settled payment, in the payment's own currency
 * (decision 175). Owned flow: 3% to the buyer, 1% to the seller. Flow Etyme
 * originated: 2% each. Each side rounds half up to the cent on its own. A
 * line with no origin recorded is OWNED, the default.
 */
export function flowCharges(i: { settledCents: number; currency: string; origin?: FlowOrigin }):
  { ok: false; says: string } | { ok: true; currency: string; origin: FlowOrigin; buyerBp: number; sellerBp: number; buyerCents: number; sellerCents: number } {
  if (!isCents(i.settledCents) || i.settledCents === 0) return { ok: false, says: 'A flow charge is taken on a settled payment above zero, in whole cents.' }
  const currency = (i.currency ?? '').trim().toUpperCase()
  if (!/^[A-Z]{3}$/.test(currency)) return { ok: false, says: 'Say the payment’s currency as its three-letter code.' }
  const origin: FlowOrigin = i.origin ?? 'OWNED'
  const split = PRICING.flowBp[origin]
  if (!split) return { ok: false, says: 'A flow is either the firm’s own or one Etyme originated.' }
  return { ok: true, currency, origin, buyerBp: split.buyer, sellerBp: split.seller, buyerCents: bpOf(i.settledCents, split.buyer), sellerCents: bpOf(i.settledCents, split.seller) }
}

// ── The client fee (Sharath, 2026-12-07, decision 175) ─────────────────

/**
 * What a client firm pays a month: 1% of each active contractor's billed
 * amount that month, at least $25 and at most $99 a contractor, and at least
 * $199 a month for the firm.
 *
 * The cap is all-in: the client's seats, its buyer share of the flow fee and
 * its AI allowance are inside it, never billed on top. A contractor who
 * billed nothing that month is not active and costs nothing. Suppliers pay
 * their seller share of flow and their own seats as before.
 */
export const CLIENT_FEE = {
  bp: 100, floorCents: 2500, capCents: 9900, minimumCents: 19900,
  /** AI allowance inside the fee: 5 credits per active contractor a month, at least 50. */
  allowancePerContractor: 5, allowanceMinimum: 50,
  /** Proposed, flagged to Pax: a supplier's own allowance per seat a month. */
  supplierAllowancePerSeat: 20,
} as const

/** One contractor's share of the client fee, or 0 when it billed nothing. */
export function contractorFeeCents(billedCents: number): number {
  if (!isCents(billedCents) || billedCents === 0) return 0
  return Math.min(CLIENT_FEE.capCents, Math.max(CLIENT_FEE.floorCents, bpOf(billedCents, CLIENT_FEE.bp)))
}

/**
 * The client's month. `contractors` is each contractor's billed cents that
 * month. Nothing is owed by a client with no contractors on its record; one
 * with any active contractor pays at least the minimum. The AI allowance
 * comes with the fee.
 */
export function clientMonthFee(i: { contractors: readonly number[] }):
  { ok: false; says: string } | { ok: true; active: number; perContractorCents: number[]; subtotalCents: number; totalCents: number; aiAllowanceCredits: number; includes: readonly ['SEATS', 'FLOW_BUYER', 'AI_ALLOWANCE'] } {
  if (!i.contractors.every(isCents)) return { ok: false, says: 'A contractor’s billed amount is whole cents, never negative.' }
  const perContractorCents = i.contractors.map(contractorFeeCents)
  const active = perContractorCents.filter((c) => c > 0).length
  const subtotalCents = perContractorCents.reduce((n, c) => n + c, 0)
  const totalCents = active === 0 ? 0 : Math.max(CLIENT_FEE.minimumCents, subtotalCents)
  const aiAllowanceCredits = active === 0 ? 0 : Math.max(CLIENT_FEE.allowanceMinimum, active * CLIENT_FEE.allowancePerContractor)
  return { ok: true, active, perContractorCents, subtotalCents, totalCents, aiAllowanceCredits, includes: ['SEATS', 'FLOW_BUYER', 'AI_ALLOWANCE'] as const }
}

/** A supplier's monthly AI allowance from its seats (proposed, flagged). */
export const supplierAllowanceCredits = (seats: number): number =>
  Number.isInteger(seats) && seats > 0 ? seats * CLIENT_FEE.supplierAllowancePerSeat : 0

// ── Credits ────────────────────────────────────────────────────────────

/** Decision 175 (§10.7): credits per completed action, by class. */
export const ACTION_CREDITS = { QUICK: 1, WORK: 4, DEEP: 16 } as const
export type ActionClass = keyof typeof ACTION_CREDITS
export const isActionClass = (v: unknown): v is ActionClass => typeof v === 'string' && v in ACTION_CREDITS

/**
 * The packages, the sold unit, non-expiring. Sharath's ruling (2026-12-07,
 * decision 175, changing §10.7's sizes): a credit is about $0.03, at the same
 * price points: $20 for 650, $99 for 3,300, $399 for 13,300.
 */
export const PACKAGES = {
  STARTER: { credits: 650, cents: 2000, name: 'Starter' },
  GROWTH: { credits: 3300, cents: 9900, name: 'Growth' },
  AGENCY: { credits: 13300, cents: 39900, name: 'Agency' },
} as const
export type PackageKey = keyof typeof PACKAGES
/** The trial's credits, granted once per tenant: 100 old credits scaled to about 650 (proposed, flagged to Pax). */
export const TRIAL_CREDITS = 650

export function packageOf(key: unknown): { ok: true; key: PackageKey; credits: number; cents: number } | { ok: false; says: string } {
  if (typeof key === 'string' && key in PACKAGES) {
    const p = PACKAGES[key as PackageKey]
    return { ok: true, key: key as PackageKey, credits: p.credits, cents: p.cents }
  }
  return { ok: false, says: 'Choose a package: Starter, Growth or Agency.' }
}

/**
 * What one action draws, in credits (decision 175): only a COMPLETED action
 * on Etyme's AI draws, at its class's rate. A failed action draws nothing
 * (its cost is Etyme's own line), and the firm's own key draws nothing.
 */
export function creditsFor(i: { actionClass: ActionClass; completed: boolean; ownKey: boolean }): number {
  if (i.ownKey || !i.completed) return 0
  return ACTION_CREDITS[i.actionClass]
}

/** The list price of one credit in millionths of a dollar, from the Starter package. */
export const LIST_MICROS_PER_CREDIT = Math.round((PACKAGES.STARTER.cents * 10_000) / PACKAGES.STARTER.credits)

/**
 * The margin guardrail (§10.7): a class whose measured cost over its
 * completed actions exceeds 40% of their list price is flagged for a person
 * to review. It never changes a rate.
 */
export function marginFlag(i: { actionClass: ActionClass; completedActions: number; costMicros: number }): { flagged: boolean; costShareBp: number | null } {
  if (!Number.isInteger(i.completedActions) || i.completedActions <= 0) return { flagged: false, costShareBp: null }
  const listMicros = ACTION_CREDITS[i.actionClass] * LIST_MICROS_PER_CREDIT * i.completedActions
  const costShareBp = Math.round((i.costMicros * 10_000) / listMicros)
  return { flagged: costShareBp > 4000, costShareBp }
}

/**
 * The small top-up path (decision 175: packages are the sold unit; the
 * "$20 minimum top-up" line waits on a ruling). While its switch is off,
 * every purchase is a package and this refuses.
 */
export function creditPurchaseOk(cents: unknown): { ok: true } | { ok: false; says: string } {
  if (!PRICING.smallTopUpLive) return { ok: false, says: 'Credits are bought as a package: Starter, Growth or Agency.' }
  if (!isCents(cents)) return { ok: false, says: 'Credits are bought in whole cents.' }
  if (cents < PRICING.creditMinimumCents) return { ok: false, says: `The smallest credit purchase or top-up is $${PRICING.creditMinimumCents / 100}.` }
  return { ok: true }
}

export const balanceOf = (entries: readonly { cents: number }[]): number => entries.reduce((n, e) => n + e.cents, 0)

export const TOP_UP_PATH = '/dashboard/settings/usage#credits'
export const EMPTY_BALANCE_SAYS = 'Your credits have run out, so the agent stopped. Buy a package to carry on, or use your own AI key.'

/**
 * Whether an action on Etyme's AI may start: only with enough credits for
 * its class (decision 175). Own-key actions always may. `balanceCents` is the
 * older cents ledger; a credit balance, where given, decides.
 */
export function mayActOnCredits(i: { ownKey: boolean; balanceCents?: number; balanceCredits?: number; actionClass?: ActionClass }):
  { ok: true; draws: boolean } | { ok: false; says: string; topUp: string } {
  if (i.ownKey) return { ok: true, draws: false }
  if (i.balanceCredits != null) {
    if (i.balanceCredits >= ACTION_CREDITS[i.actionClass ?? 'QUICK']) return { ok: true, draws: true }
    return { ok: false, says: EMPTY_BALANCE_SAYS, topUp: TOP_UP_PATH }
  }
  if ((i.balanceCents ?? 0) > 0) return { ok: true, draws: true }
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
export interface CapBar { used: number; limit: number; shareBp: number; alert: boolean }

/** What the Owner's usage page shows (decision 175). */
export interface BillingView {
  balanceCredits: number
  drawsThisMonth: {
    credits: number; actions: number
    byClass: { actionClass: string; credits: number; actions: number }[]
    byModel: { model: string; credits: number; actions: number }[]
  }
  charges: { id: string; kind: string; amountCents: number; currency: string; status: string; linkUrl: string | null; createdAt: Date; paidAt: Date | null; rateBp: number | null }[]
  /** Flow fees charged, by side and rate (3/1 on owned flow, 2/2 on originated). */
  flowByRate: { kind: string; rateBp: number; cents: number; count: number }[]
  seatsToday: number
  caps: { trial: boolean; day: string; tz: string; tenantDay: CapBar; people: { personId: string; name: string; day: CapBar; week: CapBar; liftedToday: boolean }[] }
}
