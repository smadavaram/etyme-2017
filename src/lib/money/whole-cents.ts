/**
 * Whole cents (M1). `Invoice.total`, `Invoice.paid`, `Payment.amount` and
 * `CreditNote.amount` are Decimals in whole currency. Every sum over them
 * is taken here in integer minor units, by the currency's own exponent,
 * and only the final figure goes back to a column, as text.
 */
import { minorFromWhole } from '@/lib/money'

type Whole = { toString(): string } | number

/** The sum of whole-currency figures, in minor units, with no float added. */
export function sumMinor(values: readonly Whole[], currency: string): number {
  return values.reduce<number>((n, v) => n + minorFromWhole(v, currency), 0)
}

/** What a bill's receipts add up to, and whether they settle it. */
export function rollUpFigures(total: Whole, receipts: readonly Whole[], currency: string): { paidMinor: number; totalMinor: number; settled: boolean } {
  const paidMinor = sumMinor(receipts, currency)
  const totalMinor = minorFromWhole(total, currency)
  return { paidMinor, totalMinor, settled: paidMinor >= totalMinor }
}

/**
 * What applied credit notes take off a bill, in minor units. Only a note
 * that is applied counts: a held one is a promise that has not reached
 * the books (the same rule the receivables book reads, api/ar/book).
 */
export function appliedCreditsMinor(notes: readonly { amount: Whole; appliedAt: Date | string | null }[], currency: string): number {
  return sumMinor(notes.filter((n) => n.appliedAt != null).map((n) => n.amount), currency)
}

/**
 * What a bill still owes once its applied credits are off the total
 * (M7 review): the credited part is never paid, so every door that takes
 * or proposes a payment reads the debt here. Never below zero.
 */
export function owedAfterCredits(i: { totalMinor: number; paidMinor: number; creditedMinor: number }): { netMinor: number; owedMinor: number; settled: boolean } {
  const netMinor = Math.max(0, i.totalMinor - Math.max(0, i.creditedMinor))
  return { netMinor, owedMinor: Math.max(0, netMinor - i.paidMinor), settled: i.paidMinor >= netMinor }
}
