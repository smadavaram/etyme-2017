/**
 * A rate or terms change puts the contract on a new order (decision 213,
 * "contracts structure", item 3; Pax 2026-12-13).
 *
 * The contract stays the parent. The new order is raised through the one
 * order door with every rule it holds; the contract moves to it; the old
 * order reads Closed on this contract from the day before the new one
 * starts. The old order itself is closed only when no other contract is
 * still on it: one order serves many contracts (decision 47), and five
 * contractors on one PO do not lose it because one of them got a raise.
 *
 * What the rate is stays where it always was: a rate change goes through
 * the rate door (RateHistory, with its approval), never written here.
 *
 * Pure: the ask, read and checked. No database in here.
 */

export type ChangeKind = 'RATE' | 'TERMS'

export type ReplaceAsk =
  | { ok: true; change: ChangeKind; reason: string; from: Date; rateCents: number | null }
  | { ok: false; says: string; field: string }

const DAY = 24 * 60 * 60 * 1000

function dayOf(v: unknown): Date | null {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null
  const d = new Date(`${v}T00:00:00.000Z`)
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * The ask to replace this contract's order, or what is wrong with it.
 * `body.rate` is in cents, like the rate door; it is asked for on a rate
 * change and refused on a terms change, so a terms change never moves
 * a rate by accident.
 */
export function readReplaceAsk(
  body: Record<string, unknown>,
  current: { short: 'SO' | 'PO'; number: string; startDate: Date },
): ReplaceAsk {
  const change = String(body.change ?? '').toUpperCase()
  if (change !== 'RATE' && change !== 'TERMS') {
    return { ok: false, says: 'Say what changed: the rate or the terms.', field: 'change' }
  }
  const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
  if (reason.length < 3) {
    return { ok: false, says: `Say why ${current.short} ${current.number} is being replaced.`, field: 'reason' }
  }
  const from = dayOf(body.startDate)
  if (!from) return { ok: false, says: 'Give the day the new order starts.', field: 'startDate' }
  if (from.getTime() <= current.startDate.getTime()) {
    return {
      ok: false,
      says: `The new order starts after ${current.short} ${current.number}, which started ${current.startDate.toISOString().slice(0, 10)}.`,
      field: 'startDate',
    }
  }
  let rateCents: number | null = null
  if (change === 'RATE') {
    if (typeof body.rate !== 'number' || !Number.isInteger(body.rate) || body.rate < 0) {
      return { ok: false, says: 'Give the new rate.', field: 'rate' }
    }
    rateCents = body.rate
  } else if (body.rate !== undefined && body.rate !== null && body.rate !== '') {
    return { ok: false, says: 'A terms change keeps the rate. To change the rate, choose a rate change.', field: 'rate' }
  }
  return { ok: true, change, reason, from, rateCents }
}

/** The last day the old order runs on this contract: the day before the new one starts. */
export function lastDayBefore(from: Date): Date {
  return new Date(from.getTime() - DAY)
}

/**
 * Whether the old order closes. Only when this contract was the last one
 * on it, and only an order still open; a closed or cancelled order stays
 * as its issuer left it.
 */
export function oldOrderCloses(args: { othersStillOn: number; status: string }): boolean {
  return args.othersStillOn === 0 && (args.status === 'OPEN' || args.status === 'DRAFT')
}
