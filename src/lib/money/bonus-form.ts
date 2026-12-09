/**
 * The bonus form on a Payroll row (T6): a one-off bonus recorded through
 * the one off-cycle door (POST /api/payroll/off-cycle, reason BONUS). The
 * route decides everything: W-2 only, the reason in a sentence, paid once.
 * This only says whether the row offers the form, and turns what was typed
 * into the body the route reads, refusing what it cannot read exactly.
 *
 * Pure: no database, safe for the browser.
 */
import { minorPerUnit } from '@/lib/money'
import { paidByPayroll } from '@/lib/money/paid-through'

/** Every field the form draws, for the contract test against the route. */
export const BONUS_FORM_FIELDS = ['amountCents', 'payOn', 'note'] as const

/** A bonus is offered on a row payroll pays: an employee's own line, no supplier between. */
export function offersBonus(row: { contractType: string; vendorCompany: { id: string } | null; sellContractId: string | null }): boolean {
  return Boolean(row.sellContractId) && paidByPayroll({ contractType: row.contractType, vendorCompanyId: row.vendorCompany?.id ?? null })
}

export type BonusBody =
  | { ok: true; body: { sellContractId: string; personId: string; reason: 'BONUS'; amountCents: number; payOn: string; periodStart: string; note: string } }
  | { ok: false; field: (typeof BONUS_FORM_FIELDS)[number]; says: string }

/**
 * The body posted for a bonus. The amount is typed in whole currency and
 * sent in minor units, refused where it carries more places than the
 * currency holds; the period is the one the pay day falls in, else the
 * row's own.
 */
export function bonusBody(
  row: { sellContractId: string; personId: string; currency: string; periodStart: string },
  typed: { amount?: string; payOn?: string; note?: string }
): BonusBody {
  const n = Number((typed.amount ?? '').trim())
  if (!typed.amount?.trim() || !Number.isFinite(n) || n <= 0) return { ok: false, field: 'amountCents', says: 'Give the bonus an amount above zero.' }
  const minor = n * minorPerUnit(row.currency)
  const cents = Math.round(minor)
  if (Math.abs(minor - cents) > 1e-6) return { ok: false, field: 'amountCents', says: `The amount has more decimal places than ${row.currency} holds.` }
  const payOn = (typed.payOn ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(payOn)) return { ok: false, field: 'payOn', says: 'Give the day the bonus is paid.' }
  return {
    ok: true,
    body: {
      sellContractId: row.sellContractId, personId: row.personId, reason: 'BONUS',
      amountCents: cents, payOn, periodStart: row.periodStart, note: (typed.note ?? '').trim(),
    },
  }
}
