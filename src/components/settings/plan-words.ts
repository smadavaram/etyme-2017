/**
 * The words and shapes behind the two plan screens (records 126, 127, 138):
 * the Superadmin "Subscriptions" panel and the Owner's "Your Etyme plan"
 * panel in Settings. Pure, no database. The money is decided in
 * lib/money (statement, receipt door); this only says it.
 */

import { paidThroughDay } from '@/lib/money/paid-through-day'

/** One firm on the staff list: metadata only (record 138). */
export interface SubscriptionRow {
  companyId: string
  firm: string
  /** YYYY-MM-DD, or null where nothing is paid yet. */
  paidThrough: string | null
  /** Null where the amount cannot be counted: the screen says "Not known". */
  dueMonthlyCents: number | null
}

export function subscriptionRow(f: { id: string; name: string; paidThrough: Date | null }, dueMonthlyCents: number | null): SubscriptionRow {
  return {
    companyId: f.id,
    firm: f.name,
    paidThrough: paidThroughDay(f.paidThrough),
    dueMonthlyCents,
  }
}

export const dollars = (cents: number | null): string =>
  cents == null ? 'Not known' : `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const paidThroughSays = (d: string | null): string => (d ? `Paid through ${d}` : 'Nothing paid yet')

export const statementHref = (companyId: string) => `/api/payroll/statement?companyId=${encodeURIComponent(companyId)}`

/** Every field the receipt route refuses without, and the label that asks for it. */
export const RECORD_PAYMENT_FIELDS = [
  { key: 'tenantCompanyId', label: 'Firm' },
  { key: 'periodStart', label: 'Period starts' },
  { key: 'periodEnd', label: 'Period ends (that whole day)' },
  { key: 'paidOn', label: 'Day the money arrived' },
  { key: 'contractor', label: 'Per-contractor charges, in dollars' },
  { key: 'platformFee', label: 'Platform fee, in dollars (optional)' },
  { key: 'reference', label: 'Bank reference (optional)' },
  { key: 'reason', label: 'How you know it was paid' },
] as const

export type PaymentForm = Record<(typeof RECORD_PAYMENT_FIELDS)[number]['key'], string>

export const EMPTY_PAYMENT: PaymentForm = {
  tenantCompanyId: '', periodStart: '', periodEnd: '', paidOn: '', contractor: '', platformFee: '', reference: '', reason: '',
}

const toCents = (s: string): number | null => {
  const t = s.trim().replace(/[$,]/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null
  const [w, f = ''] = t.split('.')
  return Number(w) * 100 + Number(f.padEnd(2, '0'))
}

/** The form as the route's body. Dollars become whole cents without floating arithmetic. */
export function receiptPayload(f: PaymentForm): Record<string, unknown> {
  return {
    tenantCompanyId: f.tenantCompanyId.trim(),
    periodStart: f.periodStart.trim(),
    periodEnd: f.periodEnd.trim(),
    paidOn: f.paidOn.trim(),
    contractorCents: toCents(f.contractor),
    platformFeeCents: f.platformFee.trim() ? toCents(f.platformFee) : 0,
    reference: f.reference.trim() || undefined,
    reason: f.reason,
  }
}

/** Which form field a route's field name belongs to, to draw its error under it. */
export const formFieldOf = (routeField: string | undefined): string | undefined =>
  routeField === 'contractorCents' ? 'contractor' : routeField === 'platformFeeCents' ? 'platformFee' : routeField

export const HOW_TO_PAY = 'A payment link for every charge. No card is kept on file. We record your payment when it arrives.'

/** What the Owner's panel reads; the route answers null for anybody who is not the firm's Owner. */
export interface OwnPlan {
  paidThrough: string | null
  dueMonthlyCents: number | null
  says: string
  statementHref: string
}
