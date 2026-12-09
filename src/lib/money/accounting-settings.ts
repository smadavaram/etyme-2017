/**
 * The company's accounting rules on top of the one ledger (record 203).
 * Each policy that differs between employers is a setting with a default.
 * Pure: no database. The door that reads and writes the company row is
 * accounting-settings-db.ts.
 *
 *   row 2   payment path per kind of payment: Etyme's bank file or own ERP
 *   row 6   who remits payroll taxes: the payroll provider or the firm
 *   row 7   the salary run opens N working days before pay day
 *   row 11  W-2 pay waits on client approval or employer acceptance (202)
 */

import type { PaymentPath } from '@/lib/gl'

export type PaymentKind = 'PAYROLL' | 'VENDOR'
export type TaxRemitter = 'PROVIDER' | 'FIRM'
export type W2PayWaitsOn = 'CLIENT_APPROVAL' | 'EMPLOYER_ACCEPTANCE'

export interface AccountingSettings {
  paymentPath: Record<PaymentKind, PaymentPath>
  payrollTaxRemitter: TaxRemitter
  salaryRunLeadDays: number
  w2PayWaitsOn: W2PayWaitsOn
}

export const DEFAULT_ACCOUNTING_SETTINGS: AccountingSettings = {
  paymentPath: { PAYROLL: 'ETYME_FILE', VENDOR: 'ETYME_FILE' },
  payrollTaxRemitter: 'PROVIDER',
  salaryRunLeadDays: 3,
  w2PayWaitsOn: 'CLIENT_APPROVAL',
}

export const MAX_LEAD_DAYS = 10

/** The company row's columns, as written. */
export interface AccountingRow {
  paymentPathPayroll?: string | null
  paymentPathVendor?: string | null
  payrollTaxRemitter?: string | null
  salaryRunLeadDays?: number | null
  w2PayWaitsOn?: string | null
}
/** What a valid change writes: never null. */
export type AccountingWrite = { [K in keyof AccountingRow]?: NonNullable<AccountingRow[K]> }
export type AccountingChanges = Partial<Record<keyof AccountingRow, unknown>>

const PATHS = ['ETYME_FILE', 'OWN_ERP'] as const
const REMITTERS = ['PROVIDER', 'FIRM'] as const
const WAITS = ['CLIENT_APPROVAL', 'EMPLOYER_ACCEPTANCE'] as const
const one = <T extends string>(list: readonly T[], v: unknown, d: T): T => (list as readonly unknown[]).includes(v) ? (v as T) : d

/** What a company row holds, the defaults where it said nothing. */
export function accountingSettingsFrom(row: AccountingRow | null | undefined): AccountingSettings {
  const d = DEFAULT_ACCOUNTING_SETTINGS
  const lead = row?.salaryRunLeadDays
  return {
    paymentPath: {
      PAYROLL: one(PATHS, row?.paymentPathPayroll, d.paymentPath.PAYROLL),
      VENDOR: one(PATHS, row?.paymentPathVendor, d.paymentPath.VENDOR),
    },
    payrollTaxRemitter: one(REMITTERS, row?.payrollTaxRemitter, d.payrollTaxRemitter),
    salaryRunLeadDays: Number.isInteger(lead) && lead! >= 0 && lead! <= MAX_LEAD_DAYS ? lead! : d.salaryRunLeadDays,
    w2PayWaitsOn: one(WAITS, row?.w2PayWaitsOn, d.w2PayWaitsOn),
  }
}

const SAYS: Record<keyof AccountingRow, string> = {
  paymentPathPayroll: 'Salaries are paid by Etyme’s bank file or your own system. Choose one.',
  paymentPathVendor: 'Suppliers are paid by Etyme’s bank file or your own system. Choose one.',
  payrollTaxRemitter: 'Payroll taxes are paid by your payroll provider or by your firm. Choose one.',
  salaryRunLeadDays: `The salary run opens 0 to ${MAX_LEAD_DAYS} working days before pay day. Give a whole number.`,
  w2PayWaitsOn: 'W-2 pay waits on the client’s approval or on your acceptance of the week. Choose one.',
}

/** Checks the changes, refusing the first wrong one in a sentence. Writes nothing. */
export function checkAccountingSettings(c: AccountingChanges): { ok: true; row: AccountingWrite } | { ok: false; field: string; message: string } {
  for (const k of Object.keys(c)) if (!(k in SAYS)) return { ok: false, field: k, message: `${k} is not an accounting setting.` }
  const bad = (field: keyof AccountingRow) => ({ ok: false as const, field, message: SAYS[field] })
  const row: AccountingWrite = {}
  for (const f of ['paymentPathPayroll', 'paymentPathVendor'] as const) {
    if (f in c) { if (!(PATHS as readonly unknown[]).includes(c[f])) return bad(f); row[f] = c[f] as string }
  }
  if ('payrollTaxRemitter' in c) { if (!(REMITTERS as readonly unknown[]).includes(c.payrollTaxRemitter)) return bad('payrollTaxRemitter'); row.payrollTaxRemitter = c.payrollTaxRemitter as string }
  if ('salaryRunLeadDays' in c) {
    const n = c.salaryRunLeadDays
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > MAX_LEAD_DAYS) return bad('salaryRunLeadDays')
    row.salaryRunLeadDays = n
  }
  if ('w2PayWaitsOn' in c) { if (!(WAITS as readonly unknown[]).includes(c.w2PayWaitsOn)) return bad('w2PayWaitsOn'); row.w2PayWaitsOn = c.w2PayWaitsOn as string }
  return { ok: true, row }
}

/**
 * The day the salary run opens: N working days before pay day (row 7).
 * Working days skip Saturday, Sunday and any day in `holidays` (YYYY-MM-DD).
 */
export function salaryRunOpens(payDay: Date, leadDays: number, holidays: ReadonlySet<string> = new Set()): Date {
  const d = new Date(Date.UTC(payDay.getUTCFullYear(), payDay.getUTCMonth(), payDay.getUTCDate()))
  let left = leadDays
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() - 1)
    const dow = d.getUTCDay()
    if (dow !== 0 && dow !== 6 && !holidays.has(d.toISOString().slice(0, 10))) left--
  }
  return d
}
