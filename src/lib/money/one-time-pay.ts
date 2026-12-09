/**
 * One-time pay: a bonus paid to an employee outside the run.
 *
 * A bonus is an off-cycle payment (`api/payroll/off-cycle`, reason BONUS)
 * with its reason in a sentence (`checkOffCycle` in lib/pay-model). This
 * file holds the three things that differ from other off-cycle pay:
 *
 *   - who may have one: an employee paid by payroll. A 1099 or
 *     corp-to-corp line is paid as a supplier, on its invoice, never
 *     through payroll, so a bonus there is refused in a sentence;
 *   - its pay stub, written when it is recorded, because recording it is
 *     its release (docs/decisions/191: a stub per release);
 *   - its row on the period's pay file, under "Paid already", so the
 *     provider sees it and never pays it a second time.
 *
 * Pure: no database. The door to the rows is lib/money/one-time-pay-db.
 */

import { decimalsFor, wholeFromMinor } from '@/lib/money'
import { paidByPayroll, notPayrollSays } from '@/lib/money/paid-through'
import { asPeriodOn, type StoredPeriod } from '@/lib/money/stored-pay-periods'
import type { PayPeriodOn } from '@/lib/pay-dates'

export const BONUS = 'BONUS'

/** The sentence a bonus on a line payroll does not pay is refused with, or null where it may be paid. */
export function bonusRefusal(a: {
  personName: string
  line: { contractType: string | null | undefined; vendorCompanyId?: string | null; supplierSellContractId?: string | null; vendorName?: string | null } | null
}): string | null {
  if (!a.line) {
    return `${a.personName} has no pay line in force on that day, so there is nothing to pay a bonus on. Check the contract dates.`
  }
  const t = String(a.line.contractType ?? '').toUpperCase()
  if (t === 'IND_1099' && !a.line.vendorCompanyId) {
    return `${a.personName} is an independent contractor on a 1099 line, paid as a supplier on their own invoice and never through payroll. Add the amount to their next invoice instead.`
  }
  if (!paidByPayroll(a.line)) {
    return `A bonus is paid through payroll to an employee only. ${notPayrollSays({ personName: a.personName, contractType: a.line.contractType, vendorName: a.line.vendorName ?? null })}`
  }
  return null
}

export interface OneTimeStub {
  personId: string
  buyContractId: string
  currency: string
  hours: 0
  grossCents: number
  lines: {
    hoursUnit: 'hundredths'
    periodStart: string
    periodEnd: string
    /** The day the bonus was paid, never the period's own pay day. */
    payDate: string
    rates: never[]
    overtimeHours: 0
    premiumCents: 0
    oneTime: { reason: string; label: string; note: string }
  }
}

/** The stub a bonus writes: no hours, its whole amount, and its reason. */
export function oneTimeStub(a: {
  period: StoredPeriod
  personId: string
  buyContractId: string
  currency: string
  amountCents: number
  paidOn: string
  label: string
  note: string
}): OneTimeStub {
  const p = asPeriodOn(a.period)
  return {
    personId: a.personId,
    buyContractId: a.buyContractId,
    currency: a.currency || 'USD',
    hours: 0,
    grossCents: Math.abs(a.amountCents),
    lines: {
      hoursUnit: 'hundredths',
      periodStart: p.start,
      periodEnd: p.end,
      payDate: a.paidOn,
      rates: [],
      overtimeHours: 0,
      premiumCents: 0,
      oneTime: { reason: BONUS, label: a.label, note: a.note },
    },
  }
}

/**
 * The bonus a stub was written for, read off its fixed lines: its label
 * and the reason sentence recorded with it. Null on a stub for hours.
 */
export function bonusOnStub(lines: unknown): { label: string; reason: string } | null {
  const o = lines && typeof lines === 'object' ? (lines as { oneTime?: unknown }).oneTime : null
  if (!o || typeof o !== 'object') return null
  const t = o as { reason?: unknown; label?: unknown; note?: unknown }
  if (t.reason !== BONUS) return null
  return { label: typeof t.label === 'string' ? t.label : 'A one-off bonus', reason: typeof t.note === 'string' ? t.note : '' }
}

/** True where a pay day falls inside a written period, both ends counted. */
export function paidInside(paidOn: string, p: { start: string; end: string }): boolean {
  return paidOn >= p.start && paidOn <= p.end
}

export interface OneTimePaid {
  personName: string
  amountCents: number
  currency: string
  paidOn: string
  note: string
}

const major = (minor: number, ccy: string) => wholeFromMinor(minor, ccy).toFixed(decimalsFor(ccy))
const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)

/**
 * The pay file's rows for bonuses paid inside the period, in the file's
 * own columns (PAY_FILE_COLUMNS): no hours, nothing left to pay, the
 * amount under "Paid already", and the reason in the status.
 */
export function oneTimePayFileLines(paid: readonly OneTimePaid[], p: PayPeriodOn): string[] {
  return paid
    .filter((b) => paidInside(b.paidOn, p))
    .map((b) => {
      const ccy = b.currency || 'USD'
      return [
        cell(b.personName),
        '0',
        '',
        '0',
        major(0, ccy),
        major(0, ccy),
        major(Math.abs(b.amountCents), ccy),
        ccy,
        p.start,
        p.end,
        b.paidOn,
        cell(`One-off bonus, paid off cycle on ${b.paidOn}: ${b.note}`),
        '',
      ].join(',')
    })
}
