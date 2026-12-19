/**
 * What a client owes, when nothing it owes is a `VendorBill`.
 *
 * ── The empty page that lied ─────────────────────────────────────────
 *
 * A client opened Accounts payable and read "No supplier bills have
 * been recorded, so there is nothing to measure on the way out" — while
 * six invoices from its suppliers, unpaid, sat on Invoices one nav
 * entry away.
 *
 * Both records are right and neither is a duplicate of the other. The
 * vocabulary settles it (CLAUDE.md, "Bill, invoice receipt, payroll"):
 * **the party who issues a document names it.** A supplier issues its
 * invoice; the client receives it. On the platform that invoice is an
 * `Invoice` row raised by the supplier — the same row the supplier
 * reads as its receivable — and the client is its payer. `VendorBill`
 * is the other case: a bill a firm keys in from a supplier that is not
 * on the platform, or from a leg it buys rather than sells. A client
 * buying from suppliers who are all here has no `VendorBill` rows at
 * all, and never will.
 *
 * So a client's payables are the invoices its suppliers raised to it,
 * and this is the arithmetic for reading them as a payable book.
 *
 * ── What it refuses ──────────────────────────────────────────────────
 *
 * One book per currency, never added — a dollar invoice and a rupee
 * invoice make a number in neither. Outstanding, not total, because a
 * bill already paid is not owed. And where there is genuinely nothing,
 * it says so in the same sentence structure rather than showing a zero
 * that could be read as either "nothing owed" or "nothing recorded".
 *
 * No database in here, on purpose.
 */

import { amount } from '@/lib/money-display'
import { DRAWS_NOTHING, billStage, billStateWord } from '@/lib/money/bill-state'

/** A supplier's invoice, as this file needs to read it. Minor units. */
export interface SupplierInvoiceRow {
  id: string
  number: string
  /** The firm that raised it. Null where nothing behind it says who. */
  supplierName: string | null
  currency: string
  totalMinor: number
  paidMinor: number
  dueAt: Date
  status: string
}

/** One currency's payable book. Never added to another. */
export interface PayableBook {
  currency: string
  /** Still owed — total less paid, over the open invoices. */
  owedMinor: number
  /** The part of that which is past its due date. */
  overdueMinor: number
  /** How many invoices are still open in this currency. */
  openCount: number
}

/**
 * One line of the list, as the tile counts it (R5-6, Sharath's yes
 * 2026-12-13): the tile and the line read one test of open, so a line
 * that says it is owed is a line the tile counted.
 */
export interface SupplierInvoiceLine extends SupplierInvoiceRow {
  /** Counted in the tile: owed, and more than a cent left on it. */
  open: boolean
  /** What the line says, from the same test as the tile. */
  stateWord: string
}

export interface SupplierInvoiceLedger {
  books: PayableBook[]
  /** Every recorded invoice, soonest due first, each with the tile's own test. */
  rows: SupplierInvoiceLine[]
  /** How many of them are still open. */
  openCount: number
  /** What this says, as somebody would say it. */
  says: string
}

/**
 * Nothing is owed on these, whatever they total: never counted, and never
 * sent (lib/money/bill-state). A bill raised and not sent is owed by
 * nobody (walk 9, 2026-11-09: Brightmoor's unsent $22,080 read as owed).
 */
const NOT_OWED: readonly string[] = DRAWS_NOTHING

/** A cent of rounding is not a debt. */
const SETTLED_TOLERANCE_MINOR = 1

function outstanding(row: SupplierInvoiceRow): number {
  return row.totalMinor - row.paidMinor
}

function open(row: SupplierInvoiceRow): boolean {
  return !NOT_OWED.includes(row.status) && outstanding(row) > SETTLED_TOLERANCE_MINOR
}

/**
 * The word a line shows, read from the tile's test of open. An owed bill
 * says its stage to the payer (Submitted, Part paid, On hold, Disputed).
 * A bill that draws nothing says so (Cancelled, Void, Not submitted yet).
 * One stored as paid with more than a cent left says Part paid.
 * A sent bill with nothing left on it is closed whatever its stored status
 * still says: "Paid" where money cleared it, "Settled by credit" where a
 * credit note did. It used to print the stored status, so a bill a credit
 * note had cleared read "Submitted" on a line the tile did not count.
 */
export function payableLineWord(row: SupplierInvoiceRow): string {
  if (NOT_OWED.includes(row.status)) return billStateWord(row.status, 'PAYER')
  // Money decides, never the stored word: a bill marked paid with more
  // than a cent still owed is counted open, so its line says part paid.
  if (open(row)) return billStage(row.status) === 'PAID' ? 'Part paid' : billStateWord(row.status, 'PAYER')
  return row.paidMinor > 0 ? 'Paid' : 'Settled by credit'
}

/** A row with the tile's test and its word on it. */
export function payableLine(row: SupplierInvoiceRow): SupplierInvoiceLine {
  return { ...row, open: open(row), stateWord: payableLineWord(row) }
}

/**
 * What is still owed on one supplier invoice, by this file's own test of
 * open: nought on a cancelled, void or draft one, and on one paid to
 * within a cent. Cash flow reads it so its "invoice receipts due" is the
 * figure Accounts payable shows, invoice by invoice.
 */
export function owedOn(row: SupplierInvoiceRow): number {
  return open(row) ? outstanding(row) : 0
}

/**
 * The supplier invoices a company owes, read as a payable book.
 *
 * `now` is passed rather than read, so a test about an overdue bill is
 * a test about an overdue bill and not about the day it ran.
 */
export function supplierInvoicesOwed(
  rows: ReadonlyArray<SupplierInvoiceRow>,
  now: Date
): SupplierInvoiceLedger {
  const sorted = [...rows].sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
  const openRows = sorted.filter(open)

  const byCurrency = new Map<string, PayableBook>()
  for (const row of openRows) {
    const book = byCurrency.get(row.currency) ?? {
      currency: row.currency,
      owedMinor: 0,
      overdueMinor: 0,
      openCount: 0,
    }
    book.owedMinor += outstanding(row)
    if (row.dueAt.getTime() < now.getTime()) book.overdueMinor += outstanding(row)
    book.openCount += 1
    byCurrency.set(row.currency, book)
  }

  const books = [...byCurrency.values()].sort((a, b) => b.owedMinor - a.owedMinor)

  return {
    books,
    rows: sorted.map(payableLine),
    openCount: openRows.length,
    says: sentence(books, sorted.length, openRows.length),
  }
}

function sentence(books: PayableBook[], recorded: number, openCount: number): string {
  if (recorded === 0) {
    return (
      'Nothing has been recorded to pay. What you owe appears here as your suppliers ' +
      'invoice you for hours you have signed.'
    )
  }

  if (openCount === 0) {
    return (
      `${recorded} invoice receipt${recorded === 1 ? ' has' : 's have'} been recorded and ` +
      'every one is paid. Nothing is open.'
    )
  }

  // One book at a time, joined by a word rather than by addition.
  const money = books
    .map((b) => `${amount(b.owedMinor, b.currency)}${books.length > 1 ? ` in ${b.currency}` : ''}`)
    .join(' and ')

  const overdue = books.filter((b) => b.overdueMinor > 0)
  const late = overdue.length
    ? ` ${overdue.map((b) => amount(b.overdueMinor, b.currency)).join(' and ')} of that is past its due date.`
    : ''

  return (
    `${openCount} invoice receipt${openCount === 1 ? '' : 's'} open, ${money}.${late} ` +
    // It said "on Invoices, under “We owe”" until 2026-10-03, and a
    // client's menu says Invoice receipts and offers it no such switch.
    // The list is right under this sentence, so the sentence points there.
    'These are the invoices your suppliers sent you. Open one below to check it against ' +
    'the signed hours and pay it.'
  )
}

// ── What a firm owes in all ──────────────────────────────────────────

/** One currency's payables, from both ways a supplier's invoice reaches the record. */
export interface OwedInAllBook extends PayableBook {
  /** Of `openCount`, bills the supplier generated here. */
  fromBills: number
  /** Of `openCount`, invoice receipts keyed in on Accounts payable. */
  fromReceipts: number
}

/**
 * What a firm owes its suppliers, in one figure per currency, from one
 * door.
 *
 * A supplier's invoice reaches the record two ways: the supplier
 * generates it here (an `Invoice` we are the payer of), or we key in the
 * one it sent (a `VendorBill`). Computer Systems read "We owe $16,992" on
 * its invoice list — the generated bills only — and "$36,800" on
 * Accounts payable — the keyed-in ones only. Neither was what it owed.
 * Both screens now read this, and both halves are counted, because the
 * two doors refuse to hold the same hours twice
 * (lib/money/billed-elsewhere), so adding them is adding different debts.
 *
 * One book per currency, never added across.
 */
export function owedInAll(
  generated: ReadonlyArray<SupplierInvoiceRow>,
  keyed: ReadonlyArray<SupplierInvoiceRow>,
  now: Date
): { books: OwedInAllBook[]; says: string } {
  const byCurrency = new Map<string, OwedInAllBook>()
  const add = (row: SupplierInvoiceRow, from: 'fromBills' | 'fromReceipts') => {
    if (!open(row)) return
    const book = byCurrency.get(row.currency) ?? {
      currency: row.currency, owedMinor: 0, overdueMinor: 0, openCount: 0, fromBills: 0, fromReceipts: 0,
    }
    book.owedMinor += outstanding(row)
    if (row.dueAt.getTime() < now.getTime()) book.overdueMinor += outstanding(row)
    book.openCount += 1
    book[from] += 1
    byCurrency.set(row.currency, book)
  }
  for (const r of generated) add(r, 'fromBills')
  for (const r of keyed) add(r, 'fromReceipts')
  const books = [...byCurrency.values()].sort((a, b) => b.owedMinor - a.owedMinor)
  if (books.length === 0) return { books, says: 'Nothing is owed to any supplier.' }
  const money = books
    .map((b) => `${amount(b.owedMinor, b.currency)}${books.length > 1 ? ` in ${b.currency}` : ''}`)
    .join(' and ')
  const count = books.reduce((n, b) => n + b.openCount, 0)
  return { books, says: `You owe ${money} on ${count} invoice receipt${count === 1 ? '' : 's'}.` }
}
