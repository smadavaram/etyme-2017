/**
 * Voiding a sent bill: one credit note for the whole bill, releasing its
 * lines so the weeks, expenses and milestones on it can be billed again.
 *
 * A draft is withdrawn (`lib/money/bill-withdraw`); a bill that has been
 * raised or sent is the customer's document too, so it is never deleted.
 * It is voided: it keeps its number and total, reads VOID, and a credit
 * note for the whole total sits against it. The credit note's lines
 * (`CreditNoteLine`) name every week, expense and milestone the bill
 * carried, at the line's own cents, because the invoice lines themselves
 * are deleted so the database's one-line-per-week-per-contract guard lets
 * the week be billed again.
 *
 * Refused, each in a sentence, rather than guessed:
 *   - a draft (withdraw it instead);
 *   - a bill with money received against it (a refund is not ruled);
 *   - a bill already credited in part (crediting the rest on top of a
 *     void is not ruled);
 *   - a bill whose lines do not add to its total, or with tax on a line
 *     (the credit would not equal what it releases).
 *
 * Pure: no database.
 */

import { CREDIT_REASONS, type CreditReason } from '@/lib/ar-ageing'
import { amount } from '@/lib/money-display'

/** Statuses a bill may be voided from: raised or sent, nothing paid. */
export const VOIDABLE: readonly string[] = ['ISSUED', 'SUBMITTED', 'HELD', 'DISPUTED']

export interface VoidLine {
  timesheetId: string | null
  expenseId: string | null
  milestoneId: string | null
  sellContractId: string | null
  amountCents: number
  taxAmountCents: number | null
}

export interface VoidInput {
  number: string
  status: string
  currency: string
  /** Invoice.total, in minor units. */
  totalMinor: number
  /** Invoice.paid, in minor units. */
  paidMinor: number
  paymentCount: number
  creditNoteCount: number
  lines: readonly VoidLine[]
  reasonCode: string
  note: string | null
}

export type VoidVerdict =
  | {
      ok: true
      reasonCode: CreditReason
      amountMinor: number
      release: { timesheetId: string | null; expenseId: string | null; milestoneId: string | null; sellContractId: string | null; amountCents: number }[]
    }
  | { ok: false; status: 409 | 422; code: string; says: string; field?: string }

export function voidVerdict(i: VoidInput): VoidVerdict {
  const s = i.status.toUpperCase()
  if (s === 'DRAFT') {
    return { ok: false, status: 409, code: 'INVALID_STATE', says: `Bill ${i.number} is a draft nobody has sent. Withdraw it instead.` }
  }
  if (s === 'VOID' || s === 'CANCELLED') {
    return { ok: false, status: 409, code: 'INVALID_STATE', says: `Bill ${i.number} is already ${s === 'VOID' ? 'void' : 'cancelled'}.` }
  }
  if (i.paidMinor > 0 || i.paymentCount > 0 || s === 'PAID' || s === 'PARTIALLY_PAID') {
    return {
      ok: false, status: 409, code: 'MONEY_RECEIVED',
      says: `Bill ${i.number} has money received against it, so it cannot be voided. Paying a customer back is a refund, and refunds are not built yet.`,
    }
  }
  if (!VOIDABLE.includes(s)) {
    return { ok: false, status: 409, code: 'INVALID_STATE', says: `Bill ${i.number} reads ${s.toLowerCase()}, and only a raised or sent bill is voided.` }
  }
  if (i.creditNoteCount > 0) {
    return {
      ok: false, status: 409, code: 'ALREADY_CREDITED',
      says: `Bill ${i.number} already has a credit note against it. Voiding it on top of that is not ruled yet, so credit the rest instead.`,
    }
  }
  if (i.lines.length === 0) {
    return { ok: false, status: 409, code: 'NO_LINES', says: `Bill ${i.number} has no lines to release. Credit it instead.` }
  }
  if (i.lines.some((l) => (l.taxAmountCents ?? 0) !== 0)) {
    return { ok: false, status: 409, code: 'TAX_NOT_RULED', says: `Bill ${i.number} carries tax on a line. Voiding a taxed bill is not ruled yet, so credit it instead.` }
  }
  const lineSum = i.lines.reduce((n, l) => n + l.amountCents, 0)
  if (lineSum !== i.totalMinor) {
    return {
      ok: false, status: 409, code: 'HEADER_TOTAL',
      says: `Bill ${i.number} totals ${amount(i.totalMinor, i.currency)} but its lines add to ${amount(lineSum, i.currency)}, so a void would not match what it releases.`,
    }
  }
  if (!CREDIT_REASONS.includes(i.reasonCode as CreditReason)) {
    return { ok: false, status: 422, code: 'VALIDATION', field: 'reasonCode', says: `Pick why bill ${i.number} is being voided.` }
  }
  if (i.reasonCode === 'OTHER_SAY_WHY' && (!i.note || i.note.trim().length < 10)) {
    return { ok: false, status: 422, code: 'VALIDATION', field: 'note', says: 'Say in a sentence why, when the reason is something else.' }
  }
  return {
    ok: true,
    reasonCode: i.reasonCode as CreditReason,
    amountMinor: lineSum,
    release: i.lines.map((l) => ({
      timesheetId: l.timesheetId, expenseId: l.expenseId, milestoneId: l.milestoneId,
      sellContractId: l.sellContractId, amountCents: l.amountCents,
    })),
  }
}

/** What the void dialog posts. One shape, read by the route and the screen's contract test. */
export function voidBody(reasonCode: string, note: string): { reasonCode: string; note: string | null } {
  const n = note.trim()
  return { reasonCode, note: n ? n : null }
}
