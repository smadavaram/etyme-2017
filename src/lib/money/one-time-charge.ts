/**
 * A one-time charge on a sales order (T6 part 1): an amount, a day and
 * what it is for. It rides on the next bill drawn on its order, or on a
 * bill of its own where nothing else is due, through the one bill path
 * (lib/money/bill-generate). It is billed once: the bill's line carries
 * its id under a database key, and the charge is stamped billed in the
 * same write. A bill withdrawn or voided by credit note releases it.
 *
 * Pure: no database. Amounts are integer minor units; the whole-currency
 * number a person types is refused, never rounded, where it carries more
 * places than the currency holds.
 */
import { minorPerUnit } from '@/lib/money'

/** The bill plan on a sales order that bills by its one-time charges. */
export const ONE_TIME = 'ONE_TIME' as const

export interface ChargeSaid {
  amount?: unknown
  chargeOn?: unknown
  description?: unknown
}

export type ChargeVerdict =
  | { ok: true; amountCents: number; chargeOn: Date; description: string }
  | { ok: false; field: 'chargeAmount' | 'chargeOn' | 'chargeDescription'; says: string }

/** A charge as typed, read or refused in a sentence naming its field. */
export function chargeFrom(said: ChargeSaid, currency: string): ChargeVerdict {
  const description = typeof said.description === 'string' ? said.description.trim() : ''
  if (!description) return { ok: false, field: 'chargeDescription', says: 'Say what the one-time charge is for.' }
  if (description.length > 200) return { ok: false, field: 'chargeDescription', says: 'Keep what the charge is for under 200 characters.' }

  const n = typeof said.amount === 'number' ? said.amount : typeof said.amount === 'string' && said.amount.trim() ? Number(said.amount) : NaN
  if (!Number.isFinite(n) || n <= 0) return { ok: false, field: 'chargeAmount', says: 'Give the one-time charge an amount above zero.' }
  const per = minorPerUnit(currency)
  const minor = n * per
  const cents = Math.round(minor)
  if (Math.abs(minor - cents) > 1e-6) {
    return { ok: false, field: 'chargeAmount', says: `${currency} holds ${String(per).length - 1} decimal places; the amount has more.` }
  }
  if (cents > 2_147_483_647) return { ok: false, field: 'chargeAmount', says: 'That amount is too large for one charge.' }

  const raw = typeof said.chargeOn === 'string' ? said.chargeOn.trim() : ''
  const day = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T00:00:00Z`) : null
  if (!day || Number.isNaN(day.getTime())) return { ok: false, field: 'chargeOn', says: 'Give the day the charge falls on.' }

  return { ok: true, amountCents: cents, chargeOn: day, description }
}

/**
 * The charges a bill may carry: not billed yet, and falling on or before
 * the last day the bill covers. A charge dated later waits for a later bill.
 */
export function chargesDue<T extends { billedAt: Date | null; chargeOn: Date }>(charges: readonly T[], lastDay: Date): T[] {
  const end = Date.UTC(lastDay.getUTCFullYear(), lastDay.getUTCMonth(), lastDay.getUTCDate(), 23, 59, 59, 999)
  return charges.filter((c) => c.billedAt === null && c.chargeOn.getTime() <= end)
}

/** The words on the bill's line. */
export function chargeLineWords(orderNumber: string, description: string): string {
  return `${orderNumber} — one-time charge: ${description}`
}

/** The badge for a charge on the contract screen: "Billed" or the day it is due. */
export function chargeState(c: { billedAt: Date | null; chargeOn: Date }): string {
  return c.billedAt ? 'Billed' : `Bills from ${c.chargeOn.toISOString().slice(0, 10)}`
}
