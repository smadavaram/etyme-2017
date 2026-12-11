/**
 * Sales order and purchase order versions (decision 210, §2 layers 1 and 2).
 * Pure: no database, no clock. Every amount is integer cents; hours are
 * hundredths (8 hours = 800).
 *
 *   - The SO is the customer side's source of truth, the PO the vendor side's.
 *     A customer invoice prices from SO versions only, a vendor payment from
 *     PO versions only. Neither side reads the other's terms.
 *   - A rate or terms change makes a NEW version, effective from the change
 *     day. The old one closes the prior day; nothing else on it changes.
 *   - A week split by a change or a month boundary is priced by hours on
 *     each side of the split (32h old, 8h new lands 80/20).
 *   - A retroactive change never edits an issued invoice: the difference is an
 *     adjustment line on the next statement (SO) or the next payment run (PO),
 *     attributed to the service month and flagged on the ledger with its
 *     reason. Hours not yet invoiced simply reprice under the new version.
 *   - A retro cut on the sell side never cuts the PO side backwards.
 */

export type OrderSide = 'SO' | 'PO'
export type MoneyDocument = 'CUSTOMER_INVOICE' | 'VENDOR_PAYMENT'

export interface OrderVersion {
  id: string
  side: OrderSide
  /** The person-and-rate line this version prices (the sell or buy line). */
  lineId: string
  rateCentsPerHour: number
  terms: string
  /** First day it governs, UTC midnight. */
  effectiveFrom: Date
  /** Last day it governs, UTC midnight; null while open. */
  effectiveTo: Date | null
}

export interface OrderChange {
  newId: string
  effectiveFrom: Date
  rateCentsPerHour: number
  terms: string
  reason: string
}

type Refusal = { ok: false; says: string }

const DAY_MS = 86_400_000
const day = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
const isCents = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0
const ymd = (d: Date) => new Date(day(d)).toISOString().slice(0, 10)

/** Which side a money document draws its terms from. */
export function sideFor(doc: MoneyDocument): OrderSide {
  return doc === 'CUSTOMER_INVOICE' ? 'SO' : 'PO'
}

/**
 * A rate or terms change on an open version. Returns the old version closed
 * on the prior day and the new version from the change day. The old version's
 * rate, terms and start are carried over untouched.
 */
export function supersede(current: OrderVersion, change: OrderChange): { ok: true; closed: OrderVersion; opened: OrderVersion } | Refusal {
  const name = current.side === 'SO' ? 'sales order' : 'purchase order'
  if (current.effectiveTo) return { ok: false, says: `This ${name} closed on ${ymd(current.effectiveTo)}. Change the version that is open now.` }
  if (!change.reason.trim()) return { ok: false, says: `Give a reason for the change. It is kept on the ${name}.` }
  if (!isCents(change.rateCentsPerHour)) return { ok: false, says: 'A rate is whole cents, zero or more.' }
  if (day(change.effectiveFrom) <= day(current.effectiveFrom)) {
    return { ok: false, says: `A change takes effect after ${ymd(current.effectiveFrom)}, the day this ${name} started.` }
  }
  const closed: OrderVersion = { ...current, effectiveTo: new Date(day(change.effectiveFrom) - DAY_MS) }
  const opened: OrderVersion = {
    id: change.newId, side: current.side, lineId: current.lineId,
    rateCentsPerHour: change.rateCentsPerHour, terms: change.terms,
    effectiveFrom: new Date(day(change.effectiveFrom)), effectiveTo: null,
  }
  return { ok: true, closed, opened }
}

/** The version governing a day, or null where none does. */
export function versionOn(versions: readonly OrderVersion[], on: Date): OrderVersion | null {
  const t = day(on)
  return versions.find((v) => day(v.effectiveFrom) <= t && (v.effectiveTo == null || t <= day(v.effectiveTo))) ?? null
}

export interface WorkedDay { on: Date; hundredths: number }
export interface PricedPart { versionId: string; hundredths: number; rateCentsPerHour: number; amountCents: number }

/**
 * Prices days of work for one document from its own side's versions only.
 * Each day is priced at the version governing it, so a week split by a change
 * lands by hours on each side, and hours not yet invoiced reprice under the
 * version in force on the day they were worked.
 */
export function priceDays(i: { doc: MoneyDocument; versions: readonly OrderVersion[]; days: readonly WorkedDay[] }): { ok: true; parts: PricedPart[]; totalCents: number } | Refusal {
  const side = sideFor(i.doc)
  if (i.versions.some((v) => v.side !== side)) {
    return { ok: false, says: side === 'SO' ? 'A customer invoice prices from the sales order only, never the purchase order.' : 'A vendor payment prices from the purchase order only, never the sales order.' }
  }
  const byVersion = new Map<string, PricedPart>()
  for (const d of i.days) {
    if (!Number.isInteger(d.hundredths) || d.hundredths < 0) return { ok: false, says: 'Hours are whole hundredths, zero or more.' }
    const v = versionOn(i.versions, d.on)
    if (!v) return { ok: false, says: `No ${side === 'SO' ? 'sales order' : 'purchase order'} governs ${ymd(d.on)}, so that day cannot be priced.` }
    const p = byVersion.get(v.id) ?? { versionId: v.id, hundredths: 0, rateCentsPerHour: v.rateCentsPerHour, amountCents: 0 }
    p.hundredths += d.hundredths
    byVersion.set(v.id, p)
  }
  const parts = [...byVersion.values()].map((p) => ({ ...p, amountCents: Math.floor((p.hundredths * p.rateCentsPerHour * 2 + 100) / 200) }))
  return { ok: true, parts, totalCents: parts.reduce((n, p) => n + p.amountCents, 0) }
}

/**
 * A fixed amount split across parts of a week by hours, to the cent: largest
 * remainder, so the parts always add back to the whole. 32h and 8h of $1,000
 * land $800 and $200.
 */
export function splitByHours(totalCents: number, hundredths: readonly number[]): { ok: true; cents: number[] } | Refusal {
  if (!isCents(totalCents)) return { ok: false, says: 'An amount is whole cents, zero or more.' }
  if (hundredths.some((h) => !Number.isInteger(h) || h < 0)) return { ok: false, says: 'Hours are whole hundredths, zero or more.' }
  const all = hundredths.reduce((n, h) => n + h, 0)
  if (all === 0) return { ok: false, says: 'A week with no hours cannot be split by hours.' }
  const raw = hundredths.map((h) => (totalCents * h) / all)
  const cents = raw.map(Math.floor)
  let left = totalCents - cents.reduce((n, c) => n + c, 0)
  const order = raw.map((r, k) => ({ k, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac || a.k - b.k)
  for (const o of order) { if (left <= 0) break; cents[o.k]++; left-- }
  return { ok: true, cents }
}

export interface RetroLine {
  side: OrderSide
  /** Where it lands: the next customer statement, or the next payment run. */
  landsOn: 'NEXT_STATEMENT' | 'NEXT_PAYMENT_RUN'
  serviceMonth: string
  /** Signed cents: positive is more owed, negative is a credit. */
  cents: number
  reason: string
  /** Every retro adjustment is flagged on the ledger. */
  ledgerFlag: 'RETRO_ADJUSTMENT'
  says: string
}

/**
 * The adjustment for hours already invoiced (SO) or already paid (PO) when a
 * change is dated back into them. The issued document is never edited: the
 * difference lands as its own line, attributed to the service month.
 */
export function retroLine(i: {
  side: OrderSide
  serviceMonth: string
  settledHundredths: number
  oldRateCentsPerHour: number
  newRateCentsPerHour: number
  reason: string
}): { ok: true; line: RetroLine | null } | Refusal {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(i.serviceMonth)) return { ok: false, says: 'Say the service month as YYYY-MM.' }
  if (!i.reason.trim()) return { ok: false, says: 'A retroactive change needs a reason. It is kept on the ledger.' }
  if (!Number.isInteger(i.settledHundredths) || i.settledHundredths < 0) return { ok: false, says: 'Hours are whole hundredths, zero or more.' }
  if (!isCents(i.oldRateCentsPerHour) || !isCents(i.newRateCentsPerHour)) return { ok: false, says: 'A rate is whole cents, zero or more.' }
  const at = (r: number) => Math.floor((i.settledHundredths * r * 2 + 100) / 200)
  const cents = at(i.newRateCentsPerHour) - at(i.oldRateCentsPerHour)
  if (cents === 0) return { ok: true, line: null }
  const landsOn = i.side === 'SO' ? 'NEXT_STATEMENT' : 'NEXT_PAYMENT_RUN'
  const where = i.side === 'SO' ? 'the next statement' : 'the next payment run'
  return {
    ok: true,
    line: { side: i.side, landsOn, serviceMonth: i.serviceMonth, cents, reason: i.reason.trim(), ledgerFlag: 'RETRO_ADJUSTMENT', says: `Adjustment for service month ${i.serviceMonth}, on ${where}: ${i.reason.trim()}` },
  }
}

/**
 * The retro lines a dated-back change produces on each side. A sell-side
 * change never writes a PO line: the PO moves only where its own change is
 * recorded, and then settles in the next payment run.
 */
export function retroLines(i: {
  serviceMonth: string
  so?: { settledHundredths: number; oldRateCentsPerHour: number; newRateCentsPerHour: number; reason: string }
  po?: { settledHundredths: number; oldRateCentsPerHour: number; newRateCentsPerHour: number; reason: string }
}): { ok: true; lines: RetroLine[] } | Refusal {
  const lines: RetroLine[] = []
  for (const side of ['SO', 'PO'] as const) {
    const c = i[side === 'SO' ? 'so' : 'po']
    if (!c) continue
    const r = retroLine({ side, serviceMonth: i.serviceMonth, ...c })
    if (!r.ok) return r
    if (r.line) lines.push(r.line)
  }
  return { ok: true, lines }
}
