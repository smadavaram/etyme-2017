import { amount } from '@/lib/money-display'

/**
 * What is still to pay on a bill or an invoice receipt, said plainly, and
 * said loudly where the payments recorded against it exceed its total.
 *
 * The walk of 2026-12-09 (D4) found a receipt with $9,600.00 paid on a
 * $4,800.00 total reading "Paid in full". More paid than owed is never
 * good news: it is a payment recorded twice, or a total that changed
 * under its payments. The screen says which figure is too much, and never
 * settles it on its own. Pure: no database, no React.
 */
export interface StillToPay {
  /** The figure in the "Still to pay" cell. */
  figure: string
  /** True where the payments exceed the total. */
  overpaid: boolean
  /** The sentence under the figures where they disagree, else null. */
  says: string | null
}

export function stillToPay(totalMinor: number, paidMinor: number, currency: string): StillToPay {
  const left = totalMinor - paidMinor
  if (left > 0) return { figure: amount(left, currency), overpaid: false, says: null }
  if (left === 0) return { figure: 'Paid in full', overpaid: false, says: null }
  const over = amount(-left, currency)
  const twice = totalMinor > 0 && paidMinor === totalMinor * 2
  return {
    figure: twice ? 'Paid twice' : `Paid ${over} too much`,
    overpaid: true,
    says: twice
      ? `Paid twice: ${amount(paidMinor, currency)} is recorded against a total of ${amount(totalMinor, currency)}. Check the payments below before anything more is paid.`
      : `Paid more than the total: ${amount(paidMinor, currency)} is recorded against ${amount(totalMinor, currency)}, ${over} too much. Check the payments below.`,
  }
}
