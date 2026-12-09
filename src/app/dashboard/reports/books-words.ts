import type { OwnerFigures, JournalRow } from '@/lib/money/ledger-views'

/**
 * The words on the Books and Journal tabs, one list each, so a unit test
 * reads every field the screen shows (records 196, 197).
 */

type Cents = Exclude<{ [K in keyof OwnerFigures]: OwnerFigures[K] extends number ? K : never }[keyof OwnerFigures], 'marginBps'>

/** The owner's figures, in plain words. No debit, no credit. */
export const BOOKS_STATS: { key: Cents; label: string }[] = [
  { key: 'earnedCents', label: 'Earned (billed)' },
  { key: 'costCents', label: 'Cost of the hours' },
  { key: 'marginCents', label: 'Margin' },
  { key: 'owedToYouCents', label: 'Owed to you' },
  { key: 'youOweSuppliersCents', label: 'You owe suppliers' },
  { key: 'deliveredNotInvoicedCents', label: 'Accepted, not invoiced yet' },
  { key: 'wagesOwedCents', label: 'Wages owed' },
]

/** The margin as a share of what was earned. */
export function marginSays(bps: number | null): string {
  return bps == null ? 'Nothing billed yet' : `${(bps / 100).toFixed(1)}% of earned`
}

export const SOURCE_WORD: Record<string, string> = {
  TIMESHEET: 'Week accepted',
  REVERSAL: 'Acceptance withdrawn',
  INVOICE: 'Bill sent',
  VENDOR_BILL: 'Invoice receipt',
  PAYMENT: 'Payment',
  PAYMENT_RUN: 'Payment run',
  CREDIT_NOTE: 'Credit note',
  PAYROLL: 'Payroll released',
}

/** The accountant's columns, each with the value it sorts and exports by. */
export const JOURNAL_COLUMNS = [
  { key: 'date', label: 'Date', value: (r: JournalRow) => r.postedAt },
  { key: 'source', label: 'Event', value: (r: JournalRow) => SOURCE_WORD[r.source] ?? r.source },
  { key: 'person', label: 'Person', value: (r: JournalRow) => r.assignment.person ?? '' },
  { key: 'client', label: 'Client', value: (r: JournalRow) => r.assignment.client ?? '' },
  { key: 'order', label: 'Order', value: (r: JournalRow) => r.assignment.order ?? '' },
  { key: 'line', label: 'Line', value: (r: JournalRow) => r.assignment.line ?? '' },
  { key: 'period', label: 'Period', value: (r: JournalRow) => r.assignment.period },
  { key: 'lines', label: 'Lines', value: (r: JournalRow) => r.lines.map((l) => `${l.debitCents > 0 ? 'Dr' : 'Cr'} ${l.code} ${l.debitCents || l.creditCents}`).join('; ') },
  { key: 'debit', label: 'Amount', value: (r: JournalRow) => r.lines.reduce((n, l) => n + l.debitCents, 0) },
  { key: 'balanced', label: 'Check', value: (r: JournalRow) => (r.balanced ? 'Balanced' : 'Out of balance') },
] as const
