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
