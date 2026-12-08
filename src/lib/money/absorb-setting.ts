/**
 * Rule 2 of decision 189: a supplier may choose to pay one client's 1% flow
 * fee itself. The choice is per client, the Owner's, and ledgered as
 * ClientFeeAbsorbChange rows: append-only, the highest seq is the state now,
 * no row means not absorbed. Pure: no database.
 */

import { absorbNow } from './tenant-fee'

export interface AbsorbEntry { seq: number; fromAbsorb: boolean; toAbsorb: boolean }

export interface AbsorbClientFacts {
  /** This supplier bills the client on at least one sell contract. */
  sellsTo: boolean
  /** The client is a firm on Etyme (rule 8: no fee applies otherwise). */
  clientOnEtyme: boolean
}

export type AbsorbStep =
  | { ok: true; row: { seq: number; fromAbsorb: boolean; toAbsorb: boolean; reason: string } }
  | { ok: false; says: string }

/** The state now, read from the ledger. */
export function absorbState(entries: readonly AbsorbEntry[]): boolean {
  return absorbNow(entries.map((e) => ({ seq: e.seq, absorb: e.toAbsorb })))
}

/** The next row to write, or a refusal in a sentence. */
export function nextAbsorbChange(entries: readonly AbsorbEntry[], facts: AbsorbClientFacts, toAbsorb: unknown, reason: unknown): AbsorbStep {
  if (typeof toAbsorb !== 'boolean') return { ok: false, says: 'Say whether you pay this client’s fee or the client does.' }
  const why = typeof reason === 'string' ? reason.trim() : ''
  if (!why) return { ok: false, says: 'Give a reason for the change. It is kept on the record.' }
  if (!facts.sellsTo) return { ok: false, says: 'You can pay the fee only for a client you bill on a contract.' }
  if (toAbsorb && !facts.clientOnEtyme) return { ok: false, says: 'This client is not on Etyme, so no client fee applies and there is nothing to pay.' }
  const now = absorbState(entries)
  if (now === toAbsorb) return { ok: false, says: toAbsorb ? 'You already pay this client’s fee.' : 'This client already pays its own fee.' }
  const seq = entries.reduce((m, e) => Math.max(m, e.seq), 0) + 1
  return { ok: true, row: { seq, fromAbsorb: now, toAbsorb, reason: why } }
}

/**
 * Who pays a client's fee for one service month, for the statement writer.
 * Decisions 189 and 191 do not say when a change takes effect, so this
 * answers only where nothing changed after the month began: then the
 * setting held for the whole month. A change dated on or after the first
 * of the month is refused in a sentence for a person to decide, never
 * guessed as "the next statement".
 */
export function absorbForMonth(
  entries: readonly (AbsorbEntry & { at: Date })[],
  month: string
): { ok: true; absorb: boolean } | { ok: false; says: string } {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { ok: false, says: 'A service month is YYYY-MM.' }
  const start = new Date(`${month}-01T00:00:00.000Z`)
  const before = entries.filter((e) => e.at < start)
  if (before.length !== entries.length) {
    return { ok: false, says: `Who pays this client’s fee changed on or after the start of ${month}, and when a change takes effect is not ruled yet. A person decides this month.` }
  }
  return { ok: true, absorb: absorbState(before) }
}

/**
 * What the screen says once the change is saved. It names no month the
 * change starts from, because when it takes effect is not ruled.
 */
export function absorbSavedSays(toAbsorb: boolean): string {
  return toAbsorb
    ? 'Saved. You pay this client’s fee. Which month it starts from is waiting on a ruling.'
    : 'Saved. The client pays its own fee. Which month it starts from is waiting on a ruling.'
}
