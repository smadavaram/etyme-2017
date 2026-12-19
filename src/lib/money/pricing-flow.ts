/**
 * Pricing, the adopted spec (decision 175, superseding 169's terms). Pure: no
 * database, no clock of its own, no payment. Every money figure is integer
 * cents; AI is counted in credits.
 *
 *   tiers   by team seats, after 60 free days (decision 210): Tier 1 $49 up to
 *           3 seats, Tier 2 $99 up to 10, Tier 3 $199 up to 25; no per-seat
 *           charge, no Tier 4; monthly, or lifetime (seats and access only)
 *   flow    on money through Etyme: 1% client (inside its capped client fee)
 *           and a flat 2% supplier, whoever brought the work (2026-12-08)
 *   AI      prepaid packages of credits (Starter 100 for $20, Growth 600 for
 *           $99, Agency 3,000 for $399), non-expiring; a completed action
 *           draws Quick 1, Work 4 or Deep 16; the trial grants TRIAL_CREDITS once; the
 *           firm's own key draws nothing
 *
 * A seat is a person on the firm's own email domain with an internal role,
 * or a worker the firm placed on that domain (owner ruling, 2026-12-14).
 * People on personal email or a client's domain, clients and viewers are
 * never seats. Workers are never charged themselves.
 *
 * Kept free of imports so a public page and a browser screen may read it.
 */

/**
 * Whose flow a line is. Kept as a recorded fact on the sell line and its
 * ledger; since 2026-12-08 it changes no rate (decision 189, rule 1).
 */
export type FlowOrigin = 'OWNED' | 'ORIGINATED'

export const PRICING = {
  freeDays: 60,
  /** Sharath, 2026-12-08 (amends 175): the client pays 1% (inside its capped client fee), the supplier a flat 2%, whoever brought the work. */
  flowBuyerBp: 100,
  flowSellerBp: 200,
  /** Read by the founder workbook (etyme-supply's file) only; both keys carry the one flat split. Nothing in Money reads it. */
  flowBp: { OWNED: { buyer: 100, seller: 200 }, ORIGINATED: { buyer: 100, seller: 200 } } as Record<FlowOrigin, { buyer: number; seller: number }>,
  /** The small top-up path, kept behind a switch that is off: packages are the sold unit (decision 175). */
  creditMinimumCents: 2000,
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

// ── Tiers (decision 210, §1) ───────────────────────────────────────────

/**
 * One tier system, by team seats. Monthly and lifetime buyers get the same
 * bands, names and gates; only the payment shape differs. No Tier 4: past 25
 * seats a monthly firm stays on Tier 3, whose $199 covers the first 25, and
 * pays $8 a month for each seat past 25 (decision 220). A lifetime plan stays
 * capped at 25 (`appsumo`). Who is a seat is `isBillableSeat`.
 */
export const SEAT_TIERS = [
  { key: 'TIER_1', name: 'Tier 1', maxSeats: 3, priceCents: 4900 },
  { key: 'TIER_2', name: 'Tier 2', maxSeats: 10, priceCents: 9900 },
  { key: 'TIER_3', name: 'Tier 3', maxSeats: 25, priceCents: 19900 },
] as const
export type SeatTier = (typeof SEAT_TIERS)[number]
export type PaymentShape = 'MONTHLY' | 'LIFETIME'

/** The tier a seat count sits in: the smallest whose limit holds it. Tier 1 is the entry price. */
export function tierForSeats(seats: number): { ok: true; tier: SeatTier } | { ok: false; says: string } {
  if (!Number.isInteger(seats) || seats < 0) return { ok: false, says: 'A seat count is a whole number.' }
  // Past 25 the firm stays on the top tier and pays for each seat past it (decision 220).
  const tier = SEAT_TIERS.find((t) => seats <= t.maxSeats) ?? SEAT_TIERS[SEAT_TIERS.length - 1]
  return { ok: true, tier }
}

/** Decision 220 (Sharath via Pax, 2026-12-13): on a monthly plan, each team seat past 25 is $8 a month. */
export const SEATS_PAST_TOP = { from: 25, centsEach: 800 } as const

/** The month's seat price for a count: the tier's price, plus $8 for each seat past 25. */
export function seatMonthPriceCents(seats: number): { ok: true; tier: SeatTier; extraSeats: number; cents: number } | { ok: false; says: string } {
  const t = tierForSeats(seats)
  if (!t.ok) return t
  const extraSeats = Math.max(0, seats - SEATS_PAST_TOP.from)
  return { ok: true, tier: t.tier, extraSeats, cents: t.tier.priceCents + extraSeats * SEATS_PAST_TOP.centsEach }
}

/** What a lifetime purchase covers (decision 210): seats and access, at the buyer's tier. Never AI, never implementation. */
export function lifetimeCovers(item: 'SEATS' | 'ACCESS' | 'AI' | 'IMPLEMENTATION'): boolean {
  return item === 'SEATS' || item === 'ACCESS'
}

/** The tier a seat count reads as, in words: "Tier 1, $49 a month (up to 3 seats)". */
export function seatTierWords(seats: number): string {
  const p = seatMonthPriceCents(seats)
  if (!p.ok) return p.says
  if (p.extraSeats === 0) return `${p.tier.name}, $${p.tier.priceCents / 100} a month (up to ${p.tier.maxSeats} seats)`
  return `${p.tier.name}, $${p.cents / 100} a month ($${p.tier.priceCents / 100} for the first ${SEATS_PAST_TOP.from} seats, and $${SEATS_PAST_TOP.centsEach / 100} for each of the ${p.extraSeats} past ${SEATS_PAST_TOP.from})`
}

/** Implementation is extra (decision 210); its shape and price are not ruled, so it holds no number. */
export const IMPLEMENTATION_PRICING = { shape: null, priceCents: null, says: 'Implementation is priced separately; its price is not set yet.' } as const

const DAY_MS = 86_400_000
const isCents = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0

// ── Seats ──────────────────────────────────────────────────────────────

export interface SeatRow {
  /** The Context type: CONSULTANT is the person doing the work, never a seat. */
  type: string
  revokedAt: Date | null
  /** Whether the seat's role holds work beyond its own week (`holdsADesk`); a worker's own-work reads only is not a seat. */
  holdsWork: boolean
  /** The role's name: a Viewer reads and is never a seat (Pax, 2026-12-07). */
  roleName?: string | null
  /** The person's email is on one of the firm's own proved domains (`seat-rows`); no seat without it. */
  onCompanyEmail?: boolean
  /** The role holds only the reads of the person's own work: a placed worker's seat. */
  workerOnly?: boolean
  /** The firm has at least one proved own domain (`seat-rows`). False when it has none yet. */
  firmHasOwnDomain?: boolean
}

/** The read-only role that is never a seat, on a firm's side and a client's. */
export const VIEWER_ROLE = 'Viewer'

/**
 * A seat is a person on the firm's own email domain who works at the firm.
 *
 * Owner ruling, 2026-12-14 (Sharath, through Pax), replacing the employee
 * email test of 2026-12-13: a seat needs BOTH an address on the tenant
 * firm's own proved domain AND an internal role (owner, recruiter, admin,
 * staff: any role beyond the reads of one's own work). A worker the firm
 * placed is a billed seat when they are on the firm's own domain too.
 * Anyone on a personal address, on a client's domain or on another firm's
 * domain is free and in the network; clients and viewers are never seats.
 *
 * Pax, 2026-12-14: a firm that has proved no domain yet still pays for its
 * staff. An internal role is the firm's own act of making someone staff, so
 * it is a seat whatever the address; the domain test only decides which
 * email is the company's own, and never un-makes a staff member. With no
 * own domain, no address is the company's, so a placed worker stays free.
 */
export function isBillableSeat(r: SeatRow, on: Date): boolean {
  if (r.type === 'CLIENT_CONTACT') return false
  if (r.roleName === VIEWER_ROLE) return false
  if (r.revokedAt && r.revokedAt.getTime() <= on.getTime()) return false
  if (r.onCompanyEmail !== true) {
    return r.firmHasOwnDomain === false && r.holdsWork && r.workerOnly !== true && r.type !== 'CONSULTANT'
  }
  // Internal role, or a worker this firm placed: both bill on the own domain.
  return r.holdsWork || r.workerOnly === true || r.type === 'CONSULTANT'
}

export const countSeats = (rows: readonly SeatRow[], on: Date): number => rows.filter((r) => isBillableSeat(r, on)).length

/** The first day seats bill: 60 days after the firm started. */
export function freeUntil(startedAt: Date): Date {
  return new Date(startedAt.getTime() + PRICING.freeDays * DAY_MS)
}

/**
 * One month of the tier. Nothing is owed by a lifetime buyer, whose purchase
 * covers seats and access (decision 210; an AppSumo code, Pax 2026-12-13),
 * for a month that starts inside the 60 free days, or for a firm with no
 * team seats. Otherwise the tier's price for the seat count, never a
 * per-seat sum.
 */
export function seatMonthCharge(i: { startedAt: Date; monthStart: Date; seats: number; shape?: PaymentShape }):
  { owed: false; why: string } | { owed: true; amountCents: number; seats: number; tier: SeatTier } {
  // First: a lifetime buyer's seats and access are bought, so the free days (a direct-sale term) are never their reason.
  if (i.shape === 'LIFETIME') return { owed: false, why: 'Seats and access are covered by the lifetime purchase.' }
  const t = seatMonthPriceCents(i.seats)
  if (!t.ok) return { owed: false, why: t.says }
  if (i.monthStart.getTime() < freeUntil(i.startedAt).getTime()) return { owed: false, why: 'Inside the 60 free days.' }
  if (i.seats === 0) return { owed: false, why: 'No team seats this month.' }
  return { owed: true, amountCents: t.cents, seats: i.seats, tier: t.tier }
}

// ── Flow charge ────────────────────────────────────────────────────────

/** Basis points of cents, rounded half up to the cent. */
export function bpOf(cents: number, bp: number): number {
  return Math.floor((cents * bp + 5000) / 10000)
}

/**
 * The flow fee on one settled payment, in the payment's own currency
 * (decision 189, rule 1): 1% to the client, 2% to the supplier, one flat
 * split whoever brought the work. Each side rounds half up to the cent on its own.
 */
export function flowCharges(i: { settledCents: number; currency: string }):
  { ok: false; says: string } | { ok: true; currency: string; buyerBp: number; sellerBp: number; buyerCents: number; sellerCents: number } {
  if (!isCents(i.settledCents) || i.settledCents === 0) return { ok: false, says: 'A flow charge is taken on a settled payment above zero, in whole cents.' }
  const currency = (i.currency ?? '').trim().toUpperCase()
  if (!/^[A-Z]{3}$/.test(currency)) return { ok: false, says: 'Say the payment’s currency as its three-letter code.' }
  const b = PRICING.flowBuyerBp, s = PRICING.flowSellerBp
  return { ok: true, currency, buyerBp: b, sellerBp: s, buyerCents: bpOf(i.settledCents, b), sellerCents: bpOf(i.settledCents, s) }
}

// ── The client fee (Sharath, 2026-12-07, decision 175; option (b) chosen 2026-12-07) ──

/**
 * What a client firm pays a month (Sharath chose option (b), 2026-12-07):
 * for each active contractor, 1% of that month's billing (Sharath, 2026-12-08),
 * capped by the contractor's bill rate as recorded (Sharath, 2026-12-07, 10:10 MT):
 * $60.00 an hour or more → $99; under $60.00 → $49; under $30.00 → $25.
 * A rate exactly on a boundary takes the higher band. At least $199 a month
 * for the firm. No per-contractor floor. Option (a) (1%, $25 floor) is retired.
 *
 * The cap and the minimum apply to the buyer flow fee only (Sharath via Pax,
 * 2026-12-07): the client's seats bill at the standard seat price for its
 * own staff who work in the system (viewers are free), and its AI draws on
 * its own prepaid packages, metered per action. Neither is inside the fee.
 * A contractor who billed nothing that month is not active and costs nothing.
 */
export const CLIENT_FEE = {
  /** Cap bands by the contractor's hourly bill rate, highest first: rate ≥ atLeastCents takes capCents. */
  capBands: [
    { atLeastCents: 6000, capCents: 9900 },
    { atLeastCents: 3000, capCents: 4900 },
    { atLeastCents: 0, capCents: 2500 },
  ],
  minimumCents: 19900,
  /** Proposed, flagged to Pax: a supplier's own allowance per seat a month. */
  supplierAllowancePerSeat: 20,
} as const

/** The cap for a contractor billed at this hourly rate (whole cents); a rate on a boundary takes the higher band. */
export function clientFeeCapCents(rateCentsPerHour: number): number {
  return CLIENT_FEE.capBands.find((b) => rateCentsPerHour >= b.atLeastCents)!.capCents
}

/** One contractor's share of the client fee, or 0 when it billed nothing: the buyer flow share, capped by its rate band. */
export function contractorFeeCents(billedCents: number, rateCentsPerHour: number): number {
  if (!isCents(billedCents) || billedCents === 0) return 0
  return Math.min(clientFeeCapCents(rateCentsPerHour), bpOf(billedCents, PRICING.flowBuyerBp))
}

/**
 * The client's month. `contractors` is each contractor's billed cents that
 * month, `rates` each one's recorded hourly bill rate in cents (same order).
 * A rate is required: without it the cap band cannot be chosen, and the
 * month is refused rather than guessed. Nothing is owed by a client with no
 * active contractor; one with any pays at least the minimum.
 */
export function clientMonthFee(i: { contractors: readonly number[]; rates: readonly number[] }):
  { ok: false; says: string } | { ok: true; active: number; perContractorCents: number[]; subtotalCents: number; totalCents: number; includes: readonly ['FLOW_BUYER'] } {
  if (!i.contractors.every(isCents)) return { ok: false, says: 'A contractor’s billed amount is whole cents, never negative.' }
  if (!Array.isArray(i.rates) || i.rates.length !== i.contractors.length || !i.rates.every(isCents)) {
    return { ok: false, says: 'Each contractor needs the hourly bill rate on its contract, in whole cents, to choose its cap.' }
  }
  const perContractorCents = i.contractors.map((c, n) => contractorFeeCents(c, i.rates[n]))
  const active = perContractorCents.filter((c) => c > 0).length
  const subtotalCents = perContractorCents.reduce((n, c) => n + c, 0)
  const totalCents = active === 0 ? 0 : Math.max(CLIENT_FEE.minimumCents, subtotalCents)
  return { ok: true, active, perContractorCents, subtotalCents, totalCents, includes: ['FLOW_BUYER'] as const }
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

export const balanceOf = (entries: readonly { cents: number }[]): number => entries.reduce((n, e) => n + e.cents, 0)

/** Packages govern (Pax, 2026-12-07): there is no top-up unit; a top-up is another package, Starter at $20 the least. */
export const TOP_UP_PATH = '/dashboard/settings/billing#credits'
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

export const LINK_STATE_SAYS: Record<LinkState | 'ON_STATEMENT' | 'PAID' | 'VOID', string> = {
  NOT_LIVE: 'Recorded. Payment links are not live yet.',
  AWAITING_APPROVAL: 'Recorded. Waiting for Etyme to switch this charge on.',
  LINK_ISSUED: 'Payment link sent.',
  ON_STATEMENT: 'On your monthly statement.',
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
  /** A lifetime plan bought on AppSumo, or null: its seats are bought, so no free days are shown for it. */
  lifetime?: { tierKey: string; maxSeats: number } | null
  caps: { trial: boolean; day: string; tz: string; tenantDay: CapBar; people: { personId: string; name: string; day: CapBar; week: CapBar; liftedToday: boolean }[] }
}
