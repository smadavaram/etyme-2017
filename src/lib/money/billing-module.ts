/**
 * The billing module's rules (decision 177, §10–§11). Pure: no database, no
 * clock of its own. Every figure is integer cents, US dollars only.
 *
 *   invoice     issued once, never changed; a correction is a credit note
 *               that references it
 *   proration   seats added or removed mid-month are charged to the day
 *   dunning     reminders at due, +7 and +14 days, each with the payment
 *               link; nothing is charged automatically (no card on file)
 *   tax         a line of $0.00 that says "Tax not yet calculated" until a
 *               provider is chosen; no rate is ever invented
 *   close       a locked month refuses any late entry; the close report is
 *               computed from the ledger alone
 *   reconcile   gateway AI cost against the provider's invoice; a variance
 *               over 2% is flagged before close
 */

import { PRICING, CLIENT_FEE, bpOf, clientMonthFee, PACKAGES, type PackageKey } from './pricing-flow'

const DAY_MS = 86_400_000
const isCents = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0

export const CURRENCY = 'USD'
export const TAX_NOT_CALCULATED = 'Tax not yet calculated'
export const SERVICE_RATES = { CLIENT_HOURLY_CENTS: 20000, PARTNER_HOURLY_CENTS: 15000 } as const
export const DUNNING_STEPS = [0, 7, 14] as const
export const VARIANCE_FLAG_BP = 200
export const REFUND_RULE =
  'Credits never expire and are not refunded, except where the law requires it. (Owner to confirm.)'

// ── Proration ───────────────────────────────────────────────────────────

/** Days in a month that starts at `monthStart` (UTC). */
export function daysInMonth(monthStart: Date): number {
  return new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0)).getUTCDate()
}

/**
 * A month of seats, prorated to the day. `changes` are seats added (+) or
 * removed (−) on a day of the month (1-based); a seat counts from the day it
 * is added and stops the day it is removed. Seat-days × $19 ÷ days in the
 * month, rounded half up to the cent once.
 */
export function proratedSeats(i: { monthStart: Date; startSeats: number; changes?: readonly { day: number; delta: number }[] }):
  { ok: true; seatDays: number; days: number; amountCents: number } | { ok: false; says: string } {
  const days = daysInMonth(i.monthStart)
  if (!Number.isInteger(i.startSeats) || i.startSeats < 0) return { ok: false, says: 'A seat count is a whole number.' }
  const changes = [...(i.changes ?? [])].sort((a, b) => a.day - b.day)
  for (const c of changes) if (!Number.isInteger(c.day) || c.day < 1 || c.day > days || !Number.isInteger(c.delta)) return { ok: false, says: 'A seat change names a day of the month and a whole number of seats.' }
  let seats = i.startSeats
  let seatDays = 0
  let day = 1
  for (const c of changes) {
    seatDays += seats * (c.day - day)
    seats += c.delta
    if (seats < 0) return { ok: false, says: 'A firm cannot have fewer than no seats.' }
    day = c.day
  }
  seatDays += seats * (days + 1 - day)
  const amountCents = Math.floor((seatDays * PRICING.seatCentsPerMonth * 2 + days) / (2 * days))
  return { ok: true, seatDays, days, amountCents }
}

// ── The consolidated monthly invoice ───────────────────────────────────

export type LineKind = 'SEATS' | 'CLIENT_FEE' | 'FLOW_BUYER' | 'FLOW_SELLER' | 'CREDIT_PACKAGE' | 'SERVICE' | 'ROYALTY' | 'TAX'
export interface InvoiceLineDraft { kind: LineKind; description: string; quantity: number; unitCents: number; amountCents: number }

/**
 * The month's lines for one firm: prorated seats (a supplier), the client
 * fee (a client: its seats and buyer flow share are inside it), flow fees by
 * split, the packages it bought, and any service lines; then a tax line of
 * $0.00 that says tax is not yet calculated. Nothing is invented: a line is
 * written only for what the record holds.
 */
export function monthInvoiceLines(i: {
  seats?: { seatDays: number; days: number; amountCents: number } | null
  clientContractorsBilledCents?: readonly number[] | null
  flow?: readonly { side: 'BUYER' | 'SELLER'; rateBp: number; basisCents: number }[]
  packages?: readonly PackageKey[]
  services?: readonly { description: string; hours: number; ratePerHourCents: number }[]
  royalties?: readonly { description: string; amountCents: number }[]
}): { ok: true; lines: InvoiceLineDraft[]; subtotalCents: number; taxCents: 0; taxNote: string; totalCents: number } | { ok: false; says: string } {
  const lines: InvoiceLineDraft[] = []
  const onClientFee = Array.isArray(i.clientContractorsBilledCents)
  if (i.seats && !onClientFee && i.seats.amountCents > 0) {
    lines.push({ kind: 'SEATS', description: `Team seats, ${i.seats.seatDays} seat-days of ${i.seats.days}`, quantity: i.seats.seatDays, unitCents: PRICING.seatCentsPerMonth, amountCents: i.seats.amountCents })
  }
  if (onClientFee) {
    const fee = clientMonthFee({ contractors: i.clientContractorsBilledCents! })
    if (!fee.ok) return fee
    if (fee.totalCents > 0) {
      lines.push({ kind: 'CLIENT_FEE', description: `Client fee, ${fee.active} active contractor${fee.active === 1 ? '' : 's'} (seats, flow fee and AI allowance included)`, quantity: fee.active, unitCents: 0, amountCents: fee.totalCents })
    }
  }
  for (const f of i.flow ?? []) {
    if (!isCents(f.basisCents) || f.basisCents === 0) continue
    // A client on the client fee pays no buyer flow line: it is inside the fee.
    if (f.side === 'BUYER' && onClientFee) continue
    lines.push({ kind: f.side === 'BUYER' ? 'FLOW_BUYER' : 'FLOW_SELLER', description: `Flow fee, ${f.side === 'BUYER' ? 'buyer' : 'seller'} side, ${f.rateBp / 100}%`, quantity: 1, unitCents: bpOf(f.basisCents, f.rateBp), amountCents: bpOf(f.basisCents, f.rateBp) })
  }
  for (const k of i.packages ?? []) {
    const p = PACKAGES[k]
    if (p) lines.push({ kind: 'CREDIT_PACKAGE', description: `${p.name} package, ${p.credits.toLocaleString('en-US')} credits`, quantity: 1, unitCents: p.cents, amountCents: p.cents })
  }
  for (const s of i.services ?? []) {
    if (!(s.hours > 0) || !isCents(s.ratePerHourCents)) return { ok: false, says: 'A service line has hours above zero and a rate in whole cents.' }
    // Hours may be a quarter or a half; the amount rounds half up to the cent once.
    lines.push({ kind: 'SERVICE', description: s.description, quantity: s.hours, unitCents: s.ratePerHourCents, amountCents: Math.floor(s.hours * s.ratePerHourCents + 0.5) })
  }
  for (const r of i.royalties ?? []) {
    if (!isCents(r.amountCents)) return { ok: false, says: 'A royalty line is whole cents.' }
    lines.push({ kind: 'ROYALTY', description: r.description, quantity: 1, unitCents: r.amountCents, amountCents: r.amountCents })
  }
  const subtotalCents = lines.reduce((n, l) => n + l.amountCents, 0)
  lines.push({ kind: 'TAX', description: TAX_NOT_CALCULATED, quantity: 1, unitCents: 0, amountCents: 0 })
  return { ok: true, lines, subtotalCents, taxCents: 0, taxNote: TAX_NOT_CALCULATED, totalCents: subtotalCents }
}

// ── Dunning ─────────────────────────────────────────────────────────────

/** The reminder steps owed now for an unpaid invoice, not yet sent: at due, +7 and +14 days. */
export function dunningDue(i: { dueAt: Date; now: Date; sentSteps: readonly number[]; paid: boolean }): number[] {
  if (i.paid) return []
  return DUNNING_STEPS.filter((s) => i.now.getTime() >= i.dueAt.getTime() + s * DAY_MS && !i.sentSteps.includes(s))
}

// ── Subscription lifecycle ──────────────────────────────────────────────

export type Lifecycle = 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'READ_ONLY'

/**
 * Where a firm stands (decision 126): in its 60 free days, TRIAL; paid
 * through today, ACTIVE; owing but inside the grace, PAST_DUE; from day 61
 * with nothing paid, READ_ONLY (nothing deleted, agents stop). A payment
 * that moves paid-through past today brings it back to ACTIVE.
 */
export function lifecycleOf(i: { startedAt: Date; paidThrough: Date | null; now: Date; exempt?: boolean }): Lifecycle {
  if (i.exempt) return 'ACTIVE'
  const trialEnd = i.startedAt.getTime() + PRICING.freeDays * DAY_MS
  if (i.now.getTime() < trialEnd) return 'TRIAL'
  if (i.paidThrough && i.paidThrough.getTime() > i.now.getTime()) return 'ACTIVE'
  if (!i.paidThrough) return 'READ_ONLY'
  return i.now.getTime() - i.paidThrough.getTime() <= 14 * DAY_MS ? 'PAST_DUE' : 'READ_ONLY'
}

// ── Credit notes ────────────────────────────────────────────────────────

/** A credit note may take back no more than the invoice's total less earlier credit notes. */
export function creditNoteOk(i: { invoiceTotalCents: number; creditedBeforeCents: number; amountCents: number; reason: string }): { ok: true } | { ok: false; says: string } {
  if (!isCents(i.amountCents) || i.amountCents === 0) return { ok: false, says: 'A credit note is a positive amount in whole cents.' }
  if (!(i.reason ?? '').trim()) return { ok: false, says: 'Say why the invoice is being corrected.' }
  if (i.creditedBeforeCents + i.amountCents > i.invoiceTotalCents) return { ok: false, says: 'A credit note cannot take back more than the invoice, less earlier credit notes.' }
  return { ok: true }
}

// ── The platform ledger and the close ───────────────────────────────────

export type LedgerKind = 'REVENUE' | 'COST' | 'LIABILITY'
export interface LedgerEntryLike { kind: LedgerKind; line: string; amountCents: number }

/** `YYYY-MM` of a date, UTC. */
export const monthKey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`

/** A late entry into a locked month is refused, in a sentence. */
export function mayPost(i: { month: string; lockedMonths: readonly string[] }): { ok: true } | { ok: false; says: string } {
  return i.lockedMonths.includes(i.month) ? { ok: false, says: `${i.month} is closed. Post it to the current month with a note.` } : { ok: true }
}

/**
 * The close report from the ledger alone: revenue by line, costs by line,
 * liabilities by line (partner shares, tax collected, unused credits as a
 * contract balance), and the net. Tax collected is a liability, never revenue.
 */
export function closeReport(entries: readonly LedgerEntryLike[]) {
  const sum = (k: LedgerKind) => {
    const by = new Map<string, number>()
    for (const e of entries) if (e.kind === k) by.set(e.line, (by.get(e.line) ?? 0) + e.amountCents)
    const lines = [...by.entries()].map(([line, cents]) => ({ line, cents })).sort((a, b) => a.line.localeCompare(b.line))
    return { lines, totalCents: lines.reduce((n, l) => n + l.cents, 0) }
  }
  const revenue = sum('REVENUE'), costs = sum('COST'), liabilities = sum('LIABILITY')
  return { revenue, costs, liabilities, netCents: revenue.totalCents - costs.totalCents }
}

// ── AI cost reconciliation ──────────────────────────────────────────────

/** The gateway's metered cost against the provider's invoice: a variance over 2% is flagged before close. */
export function reconcile(i: { gatewayMicros: number; invoiceMicros: number }): { varianceMicros: number; varianceBp: number | null; flagged: boolean } {
  const varianceMicros = i.invoiceMicros - i.gatewayMicros
  if (i.invoiceMicros <= 0) return { varianceMicros, varianceBp: null, flagged: i.gatewayMicros > 0 }
  const varianceBp = Math.round((Math.abs(varianceMicros) * 10_000) / i.invoiceMicros)
  return { varianceMicros, varianceBp, flagged: varianceBp > VARIANCE_FLAG_BP }
}

export { CLIENT_FEE }

/**
 * Who reads a firm's Plan & billing (decision 177): its Owner always, and a
 * seat that reads bills (Finance). An Admin never reads money, even holding
 * the permission by a grant. Pure, so the menu and the route read one rule.
 */
export function mayReadFirmBilling(i: { roleName: string | null; readsBills: boolean; readOnly: boolean }): boolean {
  if (i.readOnly) return false
  if (i.roleName === 'Owner') return true
  if (i.roleName === 'Admin') return false
  return i.readsBills
}
