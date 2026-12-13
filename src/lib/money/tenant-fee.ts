/**
 * Etyme bills its tenants: the eight rules of decision 189, with Sharath's
 * answers of 2026-12-08. Pure: no database, no clock, no payment. Every
 * figure is integer cents. Where the data cannot support a figure the answer
 * is a refusal in a sentence, never a guess.
 *
 *   1  client 1% capped per contractor a cycle by rate band ($99 / $49 / $25),
 *      $199 minimum a cycle; supplier a flat 2%
 *   2  absorb: the agency pays exactly the client's fee, minimum included, on
 *      its own line; the client pays nothing
 *   3  the fee is earned only on a settled payment; a refund frees cap room,
 *      and after the cycle is invoiced it comes back as a credit note
 *   4  Etyme's invoice carries fees only, never gross staffing money
 *   5  charging starts on day 61, by the day; cycles anchor on activation;
 *      an anchor of the 29th to 31st falls on a shorter month's last day
 *   6  the payer never marks itself paid; a report is REPORTED until the rail
 *      matches or staff confirm; whoever recorded a payment never approves its refund
 *   7  a day rate converts at 8 hours a day (decision 210); a month rate by its
 *      stated hours, else ÷ 173.33; compared unrounded;
 *      a boundary takes the higher band
 *   8  the fee applies only when both firms are on the record and the invoice
 *      was issued and its payment matched in Etyme
 */

import { CLIENT_FEE, PRICING, bpOf } from './pricing-flow'

const DAY_MS = 86_400_000
const isCents = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0

// ── Rule 8 and rule 3: does this payment carry a flow fee at all ─────────

export interface FlowFact {
  clientOnRecord: boolean
  supplierOnRecord: boolean
  /** The client invoice was issued in Etyme. */
  issuedInEtyme: boolean
  /** Its payment was matched in Etyme (the rail, or staff against bank proof). */
  paymentMatchedInEtyme: boolean
  /** The client invoice's status; only PAID earns a fee. */
  invoiceStatus: string
}

export function flowFeeApplies(f: FlowFact): { applies: true } | { applies: false; why: string } {
  if (!f.clientOnRecord || !f.supplierOnRecord) return { applies: false, why: 'Both the client and the supplier must be on Etyme for a flow fee. Seats only.' }
  if (!f.issuedInEtyme) return { applies: false, why: 'This invoice was issued outside Etyme, so it carries no flow fee. Seats only.' }
  if (f.invoiceStatus !== 'PAID') return { applies: false, why: 'The fee is charged only when the client invoice is paid, never when it is issued.' }
  if (!f.paymentMatchedInEtyme) return { applies: false, why: 'This payment was collected outside Etyme, so it carries no flow fee. Seats only.' }
  return { applies: true }
}

// ── Rule 7: which band a rate falls in ─────────────────────────────────

export type RateUnit = 'HOUR' | 'DAY' | 'MONTH'

export interface RateFact {
  rateCents: number | null
  unit: RateUnit
  currency: string
  /** The contract's stated hours, in hundredths (8 hours = 800). Governs where present. */
  statedHundredthsPerDay?: number | null
  statedHundredthsPerMonth?: number | null
}

/** Hundredths of an hour a unit is worth, by default: 1, 8 and 173.33 hours. */
const DEFAULT_HUNDREDTHS: Record<RateUnit, number> = { HOUR: 100, DAY: 800, MONTH: 17333 }

/**
 * The cap for one contractor. The hourly rate is rateCents × 100 ÷ hundredths,
 * compared against each line by cross-multiplying, so nothing is rounded
 * before the comparison, and a rate exactly on a line takes the higher band.
 */
export function capForRate(r: RateFact): { ok: true; capCents: number; hundredths: number } | { ok: false; says: string } {
  if (r.rateCents == null || !isCents(r.rateCents)) return { ok: false, says: 'This contractor has no bill rate recorded, so the cap cannot be chosen.' }
  if ((r.currency ?? '').toUpperCase() !== 'USD') return { ok: false, says: 'The cap bands are in US dollars; a rate in another currency is not converted by guess.' }
  // Decision 210: a day rate converts at 8 hours a day for banding; stated day hours do not move the band.
  const stated = r.unit === 'MONTH' ? r.statedHundredthsPerMonth : null
  if (stated != null && !(Number.isInteger(stated) && stated > 0)) return { ok: false, says: 'The contract’s stated hours must be above zero.' }
  const hundredths = stated ?? DEFAULT_HUNDREDTHS[r.unit]
  // hourly ≥ line  ⇔  rateCents × 100 ≥ line × hundredths
  const band = CLIENT_FEE.capBands.find((b) => r.rateCents! * 100 >= b.atLeastCents * hundredths)!
  return { ok: true, capCents: band.capCents, hundredths }
}

// ── Rule 5: cycles, day 61, proration ──────────────────────────────────

const utcDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate()

/** The start of cycle n (0 = the activation's own), the anchor day clamped to a shorter month's last day. */
export function cycleStart(activatedAt: Date, n: number): Date {
  const a = utcDay(activatedAt)
  const y = a.getUTCFullYear(), m = a.getUTCMonth() + n
  const yy = y + Math.floor(m / 12), mm = ((m % 12) + 12) % 12
  return new Date(Date.UTC(yy, mm, Math.min(a.getUTCDate(), daysIn(yy, mm))))
}

/** Cycle n: its first day, its last day (inclusive) and its length in days. */
export function cycle(activatedAt: Date, n: number): { start: Date; end: Date; days: number } {
  const start = cycleStart(activatedAt, n)
  const next = cycleStart(activatedAt, n + 1)
  return { start, end: new Date(next.getTime() - DAY_MS), days: Math.round((next.getTime() - start.getTime()) / DAY_MS) }
}

/** Day 61: the activation day is day 1. */
export function firstChargedDay(activatedAt: Date): Date {
  return new Date(utcDay(activatedAt).getTime() + PRICING.freeDays * DAY_MS)
}

/** How many days of a cycle are charged: those on or after day 61. */
export function chargedDays(activatedAt: Date, c: { start: Date; end: Date; days: number }): number {
  const from = firstChargedDay(activatedAt)
  if (from.getTime() > c.end.getTime()) return 0
  if (from.getTime() <= c.start.getTime()) return c.days
  return Math.round((c.end.getTime() - from.getTime()) / DAY_MS) + 1
}

/**
 * Where a contract's 60 free days start (decision 210): the later of the day
 * the contract was created and the day work actually started. The clock never
 * burns before work starts, so a contract with no actual start starts no clock.
 */
export function contractClockStart(c: { createdAt: Date; actualStartOn: Date | null }): Date | null {
  if (!c.actualStartOn) return null
  return c.actualStartOn.getTime() > c.createdAt.getTime() ? c.actualStartOn : c.createdAt
}

/** A fixed amount for part of a cycle, by the day, rounded half up to the cent. */
export function prorate(cents: number, days: number, ofDays: number): number {
  if (days >= ofDays) return cents
  return Math.floor((cents * days * 2 + ofDays) / (ofDays * 2))
}

// ── Rules 1, 3 and 5: the client's fee for one cycle ───────────────────

export interface Settlement {
  contractorId: string
  /** The agency that employs or supplies this contractor to the client. */
  agencyId?: string
  /** Positive for a settled payment, negative for a refund or claw-back of one. */
  cents: number
  currency: string
  /** The day it settled, or for a refund the day the refund was made. */
  on: Date
  /**
   * A refund only: the day the payment it reverses settled. Rule 3 reverses
   * that payment's fee, so a refund counts in the cycle its payment counted
   * in (never the cycle it happened in), and a refund of a free-day payment
   * frees nothing because it earned nothing.
   */
  paymentSettledOn?: Date | null
  /**
   * Decision 191, case 2: the day the work was done. A payment's fee is
   * attributed to the cycle of its service day (a refund to its payment's
   * service day, `paymentServiceOn`), so each service month keeps its own cap
   * and minimum. Absent, the settlement day stands in, which is right only for
   * work paid in the cycle it was done; a writer that knows the week passes it.
   */
  serviceOn?: Date | null
  paymentServiceOn?: Date | null
}

/** One contractor's time at the client: first day and last day on site, inclusive. */
export interface ConsultantSpan { contractorId: string; from: Date; to: Date | null }

export interface ClientCycleInput {
  clientActivatedAt: Date
  cycleIndex: number
  settlements: readonly Settlement[]
  /** Each contractor's rate, for the cap. One missing rate refuses the cycle. */
  rates: Readonly<Record<string, RateFact>>
  /** Every contractor's span at the client; the minimum counts those on site on a charged day. */
  consultants: readonly ConsultantSpan[]
}

export type ClientCycleFee =
  | { ok: false; says: string }
  | {
      ok: true
      start: Date; end: Date; days: number; chargedDays: number
      perContractor: { contractorId: string; netCents: number; capCents: number; feeCents: number }[]
      activeOnChargedDays: number
      subtotalCents: number
      minimumCents: number
      totalCents: number
      raisedToMinimum: boolean
    }

type Window = { start: number; endExcl: number; from: number }

/** Which cycle a row's fee belongs to: a payment by its own day, a refund by its payment's day. */
function feeDay(s: Settlement): { ok: true; t: number } | { ok: false; says: string } {
  if (!Number.isInteger(s.cents)) return { ok: false, says: 'A payment is whole cents.' }
  if ((s.currency ?? '').toUpperCase() !== 'USD') return { ok: false, says: 'A payment not in US dollars is never added to dollar fees. This cycle waits for a person.' }
  if (s.cents >= 0) return { ok: true, t: (s.serviceOn ?? s.on).getTime() }
  // A refund counts where its payment's fee counted. The settlement day alone cannot say that,
  // because a payment counts by its service day; guessing would put the reversal in the wrong month.
  if (!s.paymentServiceOn) return { ok: false, says: 'A refund must name the service day of the payment it reverses, so the fee it reverses is in the right month.' }
  return { ok: true, t: s.paymentServiceOn.getTime() }
}

function netByContractor(settlements: readonly Settlement[], w: Window): { ok: true; net: Map<string, number>; undated: Set<string> } | { ok: false; says: string } {
  const undated = new Set<string>()
  const net = new Map<string, number>()
  for (const s of settlements) {
    const d = feeDay(s)
    if (!d.ok) return d
    // Work done in the free days and paid after them: whether it earns a fee is not ruled (189, 191).
    if (s.cents > 0 && s.serviceOn && s.serviceOn.getTime() < w.from && s.on.getTime() >= w.from
      && ((d.t >= w.start && d.t < w.endExcl) || (s.on.getTime() >= w.start && s.on.getTime() < w.endExcl)))
      return { ok: false, says: 'A payment settled after the 60 free days for work done inside them is not ruled. It waits for a ruling before any fee is worked out.' }
    if (d.t < w.start || d.t >= w.endExcl || d.t < w.from) continue
    net.set(s.contractorId, (net.get(s.contractorId) ?? 0) + s.cents)
    if (s.cents > 0 && !s.serviceOn) undated.add(s.contractorId)
  }
  for (const [id, n] of net) if (n < 0) return { ok: false, says: `More was refunded for ${id} than was paid in this cycle. A person checks the refunds before a fee is worked out.` }
  return { ok: true, net, undated }
}

/**
 * The client's fee for one cycle. The cap fills across the cycle's settled
 * payments net of refunds of those payments, so a refund frees room. The
 * minimum applies when a consultant is on site on a charged day (after day
 * 60), prorated by the day in a cycle day 61 falls inside.
 */
export function clientCycleFee(i: ClientCycleInput): ClientCycleFee {
  const c = cycle(i.clientActivatedAt, i.cycleIndex)
  const charged = chargedDays(i.clientActivatedAt, c)
  const from = firstChargedDay(i.clientActivatedAt).getTime()
  const w: Window = { start: c.start.getTime(), endExcl: c.end.getTime() + DAY_MS, from }
  const n = netByContractor(i.settlements, w)
  if (!n.ok) return n
  const firstCharged = Math.max(w.start, from)
  const active = new Set<string>()
  for (const s of i.consultants ?? []) {
    if (!(s.from instanceof Date) || (s.to != null && s.to.getTime() < s.from.getTime())) return { ok: false, says: 'A contractor’s last day is before her first day. Correct the dates first.' }
    if (charged > 0 && s.from.getTime() < w.endExcl && (s.to == null || s.to.getTime() >= firstCharged)) active.add(s.contractorId)
  }
  // 191 case 2: back pay keeps its service month's cap. A payment with no service day stands in
  // for the cycle it settled in only where she was on site in that cycle; otherwise it is refused.
  for (const id of n.undated) {
    const onSiteInCycle = (i.consultants ?? []).some((s) => s.contractorId === id && s.from.getTime() < w.endExcl && (s.to == null || s.to.getTime() >= w.start))
    if (!onSiteInCycle) return { ok: false, says: `${id} was paid this cycle but was not on site in it, and the payment names no service day. Name the week it pays for, so its own month's cap applies.` }
  }
  const perContractor: { contractorId: string; netCents: number; capCents: number; feeCents: number }[] = []
  for (const [contractorId, netCents] of [...n.net.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const r = i.rates[contractorId]
    if (!r) return { ok: false, says: 'A contractor paid this cycle has no bill rate recorded, so no client fee is worked out until it is.' }
    const cap = capForRate(r)
    if (!cap.ok) return cap
    const feeCents = netCents === 0 ? 0 : Math.min(cap.capCents, bpOf(netCents, PRICING.flowBuyerBp))
    // Decision 191, case 2: a payment still earns its fee; only days on site bring the minimum.
    perContractor.push({ contractorId, netCents, capCents: cap.capCents, feeCents })
  }
  const subtotalCents = perContractor.reduce((t, p) => t + p.feeCents, 0)
  const minimumCents = charged > 0 && active.size > 0 ? prorate(CLIENT_FEE.minimumCents, charged, c.days) : 0
  const totalCents = Math.max(subtotalCents, minimumCents)
  return { ok: true, ...c, chargedDays: charged, perContractor, activeOnChargedDays: active.size, subtotalCents, minimumCents, totalCents, raisedToMinimum: totalCents > subtotalCents }
}

/**
 * The supplier's flat 2% on its settled payments in the cycle, net of refunds
 * of those payments, from its own day 61. Rounded once on the cycle's net,
 * which is the only place the 2% is worked out.
 */
export function supplierCycleFee(i: { supplierActivatedAt: Date; cycleIndex: number; settlements: readonly Settlement[] }):
  { ok: true; netCents: number; feeCents: number } | { ok: false; says: string } {
  const c = cycle(i.supplierActivatedAt, i.cycleIndex)
  const w: Window = { start: c.start.getTime(), endExcl: c.end.getTime() + DAY_MS, from: firstChargedDay(i.supplierActivatedAt).getTime() }
  const n = netByContractor(i.settlements, w)
  if (!n.ok) return n
  const netCents = [...n.net.values()].reduce((t, v) => t + v, 0)
  return { ok: true, netCents, feeCents: netCents === 0 ? 0 : bpOf(netCents, PRICING.flowSellerBp) }
}

// ── Rule 2 and rule 4: the statement lines ─────────────────────────────

/** The kinds a line on Etyme's own invoice may carry: Etyme's fees and Etyme's own services, never staffing money. */
const LATE_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/
const LATE_TAG = /\[service month (\d{4}-(?:0[1-9]|1[0-2]))\]$/

/**
 * Decision 191, late payment: a difference lands on the next statement as an
 * extra line labeled with its month. The month is carried on the line's
 * description in one fixed tag, written here (by `creditNoteFor` too) and
 * read back by `lateMonthOf`.
 */
export function lateLineDescription(description: string, serviceMonth: string): string {
  if (!LATE_MONTH.test(serviceMonth)) throw new Error('A service month is YYYY-MM.')
  return `${description.replace(LATE_TAG, '').trim()} [service month ${serviceMonth}]`
}

export function lateMonthOf(description: string): string | null {
  return LATE_TAG.exec(description)?.[1] ?? null
}

export const ETYME_LINE_KINDS = ['SEATS', 'CLIENT_FEE', 'CLIENT_FEE_ABSORBED', 'FLOW_BUYER', 'FLOW_SELLER', 'CREDIT_PACKAGE', 'CREDIT_PACK', 'SERVICE', 'ROYALTY', 'TAX'] as const
export type FeeLineKind = 'CLIENT_FEE' | 'FLOW_SELLER' | 'CLIENT_FEE_ABSORBED'
const FEE_KINDS = new Set<string>(ETYME_LINE_KINDS)

export interface FeeLine { tenant: 'CLIENT' | 'AGENCY'; agencyId: string | null; kind: FeeLineKind; cents: number; says: string }

/**
 * Who pays what for one client in a cycle. Each agency pays its own 2%. With
 * absorb on, the agency's statement carries the client's fee exactly, as its
 * own line, and the client's carries nothing. Where the client has more than
 * one agency in the cycle and any of them absorbs, each absorbing agency pays
 * only its own slice (splitClientFee) and the client pays the rest (191).
 */
export function statementLines(i: {
  clientFeeCents: number
  agencies: readonly { agencyId: string; agencyFeeCents: number; absorb: boolean }[]
  /** Each agency's slice of the client's fee (splitClientFee). Needed only where more than one agency serves the client and one absorbs. */
  slices?: Readonly<Record<string, number>>
}): { ok: true; lines: FeeLine[] } | { ok: false; says: string } {
  if (!isCents(i.clientFeeCents) || i.agencies.some((a) => !isCents(a.agencyFeeCents))) return { ok: false, says: 'Fees are whole cents, never negative.' }
  if (i.agencies.length === 0 && i.clientFeeCents > 0) return { ok: false, says: 'A client fee with no agency behind it is not billed. A person checks the cycle.' }
  const absorbing = i.agencies.filter((a) => a.absorb)
  const lines: FeeLine[] = i.agencies.map((a) => ({ tenant: 'AGENCY', agencyId: a.agencyId, kind: 'FLOW_SELLER', cents: a.agencyFeeCents, says: 'Flow fee, 2% of payments settled' }))
  if (absorbing.length === 0) {
    lines.push({ tenant: 'CLIENT', agencyId: null, kind: 'CLIENT_FEE', cents: i.clientFeeCents, says: 'Flow fee, 1% capped per contractor' })
    return { ok: true, lines }
  }
  if (i.agencies.length === 1) {
    lines.push({ tenant: 'AGENCY', agencyId: absorbing[0].agencyId, kind: 'CLIENT_FEE_ABSORBED', cents: i.clientFeeCents, says: 'Client fee you chose to pay' })
    return { ok: true, lines }
  }
  // Decision 191, case 1: an absorbing agency pays only its own slice; the rest stays on the client's invoice.
  const slices = i.slices
  if (!slices || i.agencies.some((a) => !isCents(slices[a.agencyId]))) return { ok: false, says: 'This client works with more than one agency and one pays the client’s fee, so each agency’s slice must be worked out first.' }
  const listed = new Set(i.agencies.map((a) => a.agencyId))
  if (Object.keys(slices).some((k) => !listed.has(k))) return { ok: false, says: 'A slice of the client’s fee belongs to an agency not on this statement, so part of the fee would be billed to nobody. A person checks the cycle.' }
  if (Object.values(slices).reduce((t, v) => t + v, 0) !== i.clientFeeCents) return { ok: false, says: 'The agencies’ slices do not add up to the client’s fee. A person checks the cycle.' }
  let clientCents = 0
  for (const a of i.agencies) {
    if (a.absorb) lines.push({ tenant: 'AGENCY', agencyId: a.agencyId, kind: 'CLIENT_FEE_ABSORBED', cents: slices[a.agencyId], says: 'Your share of the client fee, which you chose to pay' })
    else clientCents += slices[a.agencyId]
  }
  lines.push({ tenant: 'CLIENT', agencyId: null, kind: 'CLIENT_FEE', cents: clientCents, says: 'Flow fee, 1% capped per contractor' })
  return { ok: true, lines }
}

/**
 * Decision 191, case 1: the client's one fee a cycle, split between its
 * supplying agencies. Each agency carries its own contractors' capped fees;
 * the part the $199 minimum raises the fee by is split by each agency's share
 * of the cycle's settled payments, largest remainder, ties by agency id, so
 * the slices add to the cent. A cycle raised to the minimum with nothing
 * settled has no share to split by, and is refused.
 */
export function splitClientFee(i: {
  fee: Extract<ClientCycleFee, { ok: true }>
  /** Which agency supplies each contractor paid in the cycle. */
  agencyOf: Readonly<Record<string, string>>
  /** Every agency serving the client in the cycle, so one with no settled payment gets a slice of zero. */
  agencyIds: readonly string[]
  /** The cycle's settlements: a contractor whose payments name another agency, or two, is refused. */
  settlements: readonly Settlement[]
}): { ok: true; slices: Record<string, number> } | { ok: false; says: string } {
  const slices: Record<string, number> = {}
  const settled: Record<string, number> = {}
  for (const id of i.agencyIds) { slices[id] = 0; settled[id] = 0 }
  for (const p of i.fee.perContractor) {
    const a = i.agencyOf[p.contractorId]
    if (!a || !(a in slices)) return { ok: false, says: 'A contractor paid this cycle has no supplying agency on the record, so the client’s fee cannot be split.' }
    // How one capped fee divides between two agencies in one cycle is not ruled, so it is refused, never guessed.
    if (i.settlements.some((s) => s.contractorId === p.contractorId && s.agencyId != null && s.agencyId !== a))
      return { ok: false, says: `${p.contractorId} was paid through more than one agency this cycle, or through another agency than the record names. A person decides how her fee is split.` }
    slices[a] += p.feeCents
    settled[a] += p.netCents
  }
  const topUp = i.fee.totalCents - i.fee.subtotalCents
  if (topUp === 0) return { ok: true, slices }
  const totalSettled = Object.values(settled).reduce((t, v) => t + v, 0)
  if (totalSettled === 0) return { ok: false, says: 'Nothing settled this cycle, so the minimum has no share to split by. A person decides who pays it.' }
  const ids = [...i.agencyIds].sort()
  const parts = ids.map((id) => ({ id, whole: Math.floor((topUp * settled[id]) / totalSettled), rem: (topUp * settled[id]) % totalSettled }))
  let left = topUp - parts.reduce((t, p) => t + p.whole, 0)
  for (const p of [...parts].sort((x, y) => y.rem - x.rem || x.id.localeCompare(y.id))) { if (left === 0) break; if (p.rem > 0) { p.whole += 1; left -= 1 } }
  for (const p of parts) slices[p.id] += p.whole
  return { ok: true, slices }
}

export const totalFor = (lines: readonly FeeLine[], tenant: FeeLine['tenant'], agencyId?: string): number =>
  lines.filter((l) => l.tenant === tenant && (agencyId === undefined || l.agencyId === agencyId)).reduce((n, l) => n + l.cents, 0)

/** Rule 4: a line on Etyme's own invoice must be a fee or Etyme's own service. Gross staffing money is refused. */
export function etymeInvoiceLineAllowed(kind: string): { ok: true } | { ok: false; says: string } {
  return FEE_KINDS.has(kind) ? { ok: true } : { ok: false, says: 'Etyme invoices its fees only. Staffing money is billed between the firms, never on Etyme’s invoice.' }
}

/** The absorb choice now: the entry with the highest sequence, or off where none exists. */
export function absorbNow(entries: readonly { seq: number; absorb: boolean }[]): boolean {
  let best: { seq: number; absorb: boolean } | null = null
  for (const e of entries) if (!best || e.seq > best.seq) best = e
  return best?.absorb ?? false
}

// ── Rule 3: a refund after the cycle was invoiced ──────────────────────

/**
 * The credit note for a cycle already invoiced: the fee as invoiced, less
 * notes already issued on it, minus the fee worked out again with the refund
 * in. The issued invoice is never edited. The partner gives back her share
 * of everything credited so far at the rate she was paid at, never more than
 * she was paid, less what she already gave back. A recomputed fee above what
 * was invoiced is an extra line on the next statement, labeled with its
 * month (191, case 3). The partner's share of that extra line is not ruled
 * and is not worked out here.
 */
export function creditNoteFor(i: {
  invoicedFeeCents: number; creditedBeforeCents: number; recomputedFeeCents: number
  /** Extra lines already billed for this cycle on later statements (191, case 3). */
  extraBilledBeforeCents: number
  partnerShareBpAtInvoice: number; partnerPaidCents: number; partnerReversedBeforeCents: number
  /** The service month the cycle belongs to, YYYY-MM, for the extra line's label. */
  serviceMonth?: string
}): { ok: true; creditCents: number; partnerReversalCents: number; extraLine: { cents: number; says: string } | null } | { ok: false; says: string } {
  const all = [i.invoicedFeeCents, i.creditedBeforeCents, i.extraBilledBeforeCents, i.recomputedFeeCents, i.partnerShareBpAtInvoice, i.partnerPaidCents, i.partnerReversedBeforeCents]
  if (!all.every(isCents)) return { ok: false, says: 'Fees and the partner rate are whole, never negative.' }
  const standing = i.invoicedFeeCents + i.extraBilledBeforeCents - i.creditedBeforeCents
  if (standing < 0) return { ok: false, says: 'More was credited than was invoiced. A person checks this invoice.' }
  if (i.recomputedFeeCents > standing) {
    // Decision 191, case 3: the fee follows the cash; the difference is an extra line on the next statement.
    if (!i.serviceMonth || !/^\d{4}-(0[1-9]|1[0-2])$/.test(i.serviceMonth)) return { ok: false, says: 'Name the month this payment belongs to, so its extra line is labeled.' }
    return { ok: true, creditCents: 0, partnerReversalCents: 0, extraLine: { cents: i.recomputedFeeCents - standing, says: lateLineDescription('Flow fee, on payments settled after that month was invoiced', i.serviceMonth) } }
  }
  const creditCents = standing - i.recomputedFeeCents
  // The partner's share of an extra line is not ruled, so a credit on a cycle that carries one is not split by guess.
  if (creditCents > 0 && i.extraBilledBeforeCents > 0) return { ok: false, says: 'This month already carries an extra line, and the partner’s share of a credit against it is not ruled. A person decides it.' }
  const owedBackSoFar = Math.min(i.partnerPaidCents, bpOf(i.creditedBeforeCents + creditCents, i.partnerShareBpAtInvoice))
  return { ok: true, creditCents, partnerReversalCents: Math.max(0, owedBackSoFar - i.partnerReversedBeforeCents), extraLine: null }
}

// ── Rule 6: who may say a payment is paid, and who may approve a refund ──

export type PaymentStatus = 'REPORTED' | 'PAID' | 'REFUSED'
export type PaymentAct =
  | { by: 'PAYER'; act: 'REPORT'; reference: string; personId: string }
  | { by: 'PAYER'; act: 'MARK_PAID' }
  | { by: 'RAIL'; act: 'MATCH'; railReference: string }
  | { by: 'STAFF'; act: 'CONFIRM'; bankProof: string; personId: string }
  | { by: 'STAFF'; act: 'REFUSE'; reason: string; personId: string }

/**
 * One step of a payment's state. Staff may confirm a payment nobody reported
 * (a wire that arrived unannounced) against bank proof, but never one they
 * reported themselves.
 */
export function paymentStep(from: PaymentStatus | null, a: PaymentAct, reportedByPersonId: string | null = null): { ok: true; to: PaymentStatus } | { ok: false; says: string } {
  if (from === 'PAID') return { ok: false, says: 'This payment is already paid.' }
  if (a.by === 'PAYER' && a.act === 'MARK_PAID') return { ok: false, says: 'The payer cannot mark its own payment paid. Report it with its reference, and Etyme confirms it against the bank.' }
  if (a.by === 'RAIL') return a.railReference?.trim() ? { ok: true, to: 'PAID' } : { ok: false, says: 'A rail match carries the rail’s reference.' }
  if (!a.personId?.trim()) return { ok: false, says: 'Say who is acting on this payment.' }
  if (a.by === 'PAYER') return a.reference?.trim() ? { ok: true, to: 'REPORTED' } : { ok: false, says: 'Give the payment’s bank reference to report it.' }
  if (from === 'REPORTED' && reportedByPersonId === a.personId) return { ok: false, says: 'You reported this payment, so another person confirms or refuses it.' }
  if (a.act === 'CONFIRM') return a.bankProof?.trim() ? { ok: true, to: 'PAID' } : { ok: false, says: 'Confirm against the bank’s proof, and attach it.' }
  if (from !== 'REPORTED') return { ok: false, says: 'Only a reported payment is refused.' }
  return a.reason?.trim() ? { ok: true, to: 'REFUSED' } : { ok: false, says: 'Say why the report is refused.' }
}

/**
 * Decision 218: an Etyme invoice is never confirmed paid by anyone who holds
 * a live seat (any role, not ended) at the invoiced firm. `liveSeats` is how
 * many such seats the confirmer holds there. Pure.
 */
export function outsideConfirmer(i: { firmName: string; liveSeats: number }): { ok: true } | { ok: false; says: string } {
  return i.liveSeats > 0 ? { ok: false, says: `You hold a seat at ${i.firmName}, so someone outside it confirms its payment.` } : { ok: true }
}

/** Who recorded a payment: a person, or the rail's own match (no person). */
export type RecordedBy = { kind: 'PERSON'; personId: string } | { kind: 'RAIL' } | null

export function mayApproveRefund(i: {
  recordedBy: RecordedBy; requestedByPersonId: string; approverPersonId: string
  paymentStatus: string; refundStatus: string
  refundCents: number; paymentCents: number; alreadyRefundedCents: number
}): { ok: true } | { ok: false; says: string } {
  if (!i.approverPersonId?.trim() || !i.requestedByPersonId?.trim()) return { ok: false, says: 'Say who asked for this refund and who approves it.' }
  if (!i.recordedBy) return { ok: false, says: 'Nobody is named as recording this payment, so its refund cannot be checked by a second person.' }
  if (i.recordedBy.kind === 'PERSON' && i.recordedBy.personId === i.approverPersonId) return { ok: false, says: 'You recorded this payment, so another person approves its refund.' }
  if (i.requestedByPersonId === i.approverPersonId) return { ok: false, says: 'You asked for this refund, so another person approves it.' }
  if (i.paymentStatus !== 'PAID') return { ok: false, says: 'Only a payment confirmed as paid is refunded.' }
  if (i.refundStatus !== 'REQUESTED') return { ok: false, says: 'This refund was already decided.' }
  if (!isCents(i.refundCents) || i.refundCents === 0) return { ok: false, says: 'A refund is above zero, in whole cents.' }
  if (!isCents(i.paymentCents) || !isCents(i.alreadyRefundedCents)) return { ok: false, says: 'The payment and what was refunded before are whole cents, never negative.' }
  if (i.alreadyRefundedCents + i.refundCents > i.paymentCents) return { ok: false, says: 'This refund is more than is left of the payment.' }
  return { ok: true }
}

/** A refund names exactly one thing it refunds: an Etyme invoice or a client payment. */
export function refundTargetValid(i: { etymeInvoiceId?: string | null; paymentId?: string | null }): boolean {
  return Boolean(i.etymeInvoiceId) !== Boolean(i.paymentId)
}

/**
 * B6: the rail marks a payment PAID only when what arrived matches what was
 * asked: same currency, same whole cents, and a reference. Anything else
 * leaves it for staff, with the reason.
 */
export function railMatch(i: { askedCents: number; askedCurrency: string; paidCents: number | null; paidCurrency: string | null; railReference: string | null }):
  { ok: true } | { ok: false; says: string } {
  if (!i.railReference?.trim()) return { ok: false, says: 'The rail sent no reference, so staff confirm this payment against the bank.' }
  if (i.paidCents == null || !isCents(i.paidCents) || !i.paidCurrency) return { ok: false, says: 'The rail did not say how much arrived, so staff confirm this payment against the bank.' }
  if (i.paidCurrency.toUpperCase() !== (i.askedCurrency ?? '').toUpperCase()) return { ok: false, says: 'The payment arrived in another currency. It is never converted by guess; staff check it.' }
  if (i.paidCents !== i.askedCents) return { ok: false, says: 'The amount that arrived differs from the amount asked, so staff check it before it is marked paid.' }
  return { ok: true }
}
