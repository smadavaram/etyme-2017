import type { Prisma } from '@prisma/client'
import { DEFAULT_ACCOUNTS, onCreditNote, onInvoice, onPayment, onPayrollRelease, onReceipt, onSupplierInvoice, wellFormed, type Entry } from '@/lib/gl'

/**
 * One journal entry for every money event (M3, Dec 20 release).
 *
 * Each event the money routes write is booked on the same transaction as
 * the row that records it, keyed on the event's own id, so the books and
 * the record commit together and a retry never books twice
 * (`JournalEntry` is unique on source and source id).
 *
 *   PAYMENT      a payment received against a bill, or on account, booked
 *                by the firm it landed with; or an invoice receipt paid on
 *                its own, booked by the payer.
 *   PAYMENT_RUN  one line of a payment run paid, booked by the payer and
 *                keyed on the run line. Its Payment row books no PAYMENT
 *                entry, so cash leaves the books once.
 *   CREDIT_NOTE  a credit note applied, booked by the firm that raised the
 *                bill, in the bill's own period. A held note is not on the
 *                books until it is applied.
 *   VENDOR_BILL  an invoice receipt typed in, booked by the payer: GR/IR
 *                (2160) cleared at what the accepted weeks received, AP
 *                (2100) at what was billed, and any difference to a named
 *                price or quantity variance (record 196).
 *   INVOICE      a bill sent, booked by the firm that sent it: Dr AR /
 *                Cr Revenue (and sales tax where the bill carries it).
 *   PAYROLL      a payroll release, booked by the employer: Accrued wages
 *                cleared, against the provider's figures where known, else
 *                gross to Payroll clearing.
 *   TIMESHEET    a week accepted (lib/money/acceptance-journal).
 *   REVERSAL     a withdrawn acceptance, the original's lines swapped.
 *
 * Amounts are integer cents in the event's own currency. Nothing here
 * converts one currency into another.
 */

export type LedgerSource = 'PAYMENT' | 'PAYMENT_RUN' | 'CREDIT_NOTE' | 'VENDOR_BILL' | 'INVOICE' | 'PAYROLL' | 'TIMESHEET' | 'REVERSAL'

export interface Booking {
  companyId: string
  source: LedgerSource
  sourceId: string
  currency: string
  entry: Entry
  clientCompanyId?: string | null
  projectOrderId?: string | null
  /** The person the posting is about, where there is one. */
  personId?: string | null
  /** Where this booking reverses another: that one's source and id. */
  reverses?: { source: LedgerSource; sourceId: string } | null
}

export type MoneyEvent =
  | { kind: 'PAYMENT_RECEIVED'; paymentId: string; receivedByCompanyId: string; payerCompanyId?: string | null; amountCents: number; currency: string; receivedAt: Date; billNumber: string | null }
  | { kind: 'RECEIPT_PAID'; paymentId: string; payerCompanyId: string; amountCents: number; currency: string; paidAt: Date; receiptNumber: string; projectOrderId?: string | null }
  | { kind: 'RUN_LINE_PAID'; runItemId: string; payerCompanyId: string; amountCents: number; currency: string; paidAt: Date; receiptNumber: string; projectOrderId?: string | null }
  | { kind: 'CREDIT_APPLIED'; creditNoteId: string; issuerCompanyId: string; clientCompanyId?: string | null; amountCents: number; currency: string; billPostedAt: Date; billNumber: string; reasonCode: string }
  | { kind: 'RECEIPT_TYPED_IN'; vendorBillId: string; payerCompanyId: string; amountCents: number; currency: string; receivedAt: Date; receiptNumber: string; projectOrderId?: string | null }
  | { kind: 'BILL_SENT'; invoiceId: string; issuerCompanyId: string; clientCompanyId?: string | null; amountCents: number; taxCents?: number | null; currency: string; sentAt: Date; billNumber: string; projectOrderId?: string | null }
  | { kind: 'PAYROLL_RELEASED'; releaseKey: string; employerCompanyId: string; personId: string; amountCents: number; currency: string; releasedAt: Date; label: string; provider: { netPayCents: number; withholdingsCents: number; employerTaxesCents: number } | null }

/** What the accepted weeks behind an invoice receipt put on GR/IR, still open. */
export interface Received {
  hoursBilledCents: number
  hoursBilled: number
  received: { cents: number; hours: number } | null
}

/** Why an event cannot be booked, in a sentence. */
export class NotBookable extends Error {}

/** The one entry an event books. Refuses a figure it cannot stand behind. */
export function bookingFor(ev: MoneyEvent, matched?: Received): Booking {
  if (!Number.isInteger(ev.amountCents) || ev.amountCents <= 0) {
    throw new NotBookable(`A money event is booked only for a whole, positive number of cents; this one carried ${ev.amountCents}.`)
  }
  if (!ev.currency) throw new NotBookable('A money event with no currency is not booked: an amount means nothing without one.')
  switch (ev.kind) {
    case 'PAYMENT_RECEIVED': {
      const ref = ev.billNumber ? `bill ${ev.billNumber}` : 'account, not yet placed against a bill'
      return {
        companyId: ev.receivedByCompanyId, source: 'PAYMENT', sourceId: ev.paymentId, currency: ev.currency,
        clientCompanyId: ev.payerCompanyId ?? null,
        entry: onReceipt(ev.amountCents, ev.receivedAt, ref),
      }
    }
    case 'RECEIPT_PAID':
      return {
        companyId: ev.payerCompanyId, source: 'PAYMENT', sourceId: ev.paymentId, currency: ev.currency,
        projectOrderId: ev.projectOrderId ?? null,
        entry: onPayment(ev.amountCents, ev.paidAt, `invoice receipt ${ev.receiptNumber}`, '2100'),
      }
    case 'RUN_LINE_PAID':
      return {
        companyId: ev.payerCompanyId, source: 'PAYMENT_RUN', sourceId: ev.runItemId, currency: ev.currency,
        projectOrderId: ev.projectOrderId ?? null,
        entry: onPayment(ev.amountCents, ev.paidAt, `invoice receipt ${ev.receiptNumber} in a payment run`, '2100'),
      }
    case 'CREDIT_APPLIED':
      return {
        companyId: ev.issuerCompanyId, source: 'CREDIT_NOTE', sourceId: ev.creditNoteId, currency: ev.currency,
        clientCompanyId: ev.clientCompanyId ?? null,
        entry: onCreditNote(ev.amountCents, ev.billPostedAt, `bill ${ev.billNumber}`, ev.reasonCode),
      }
    case 'RECEIPT_TYPED_IN': {
      const m = matched ?? { hoursBilledCents: 0, hoursBilled: 0, received: null }
      return {
        companyId: ev.payerCompanyId, source: 'VENDOR_BILL', sourceId: ev.vendorBillId, currency: ev.currency,
        projectOrderId: ev.projectOrderId ?? null,
        entry: onSupplierInvoice({
          postedAt: ev.receivedAt, ref: ev.receiptNumber, billedCents: ev.amountCents,
          hoursBilledCents: m.hoursBilledCents, hoursBilled: m.hoursBilled, received: m.received,
        }),
      }
    }
    case 'BILL_SENT':
      return {
        companyId: ev.issuerCompanyId, source: 'INVOICE', sourceId: ev.invoiceId, currency: ev.currency,
        clientCompanyId: ev.clientCompanyId ?? null, projectOrderId: ev.projectOrderId ?? null,
        entry: onInvoice(ev.amountCents, ev.sentAt, `bill ${ev.billNumber}`, ev.taxCents ?? 0),
      }
    case 'PAYROLL_RELEASED':
      return {
        companyId: ev.employerCompanyId, source: 'PAYROLL', sourceId: ev.releaseKey, currency: ev.currency,
        personId: ev.personId,
        entry: onPayrollRelease({ postedAt: ev.releasedAt, ref: ev.label, grossCents: ev.amountCents, provider: ev.provider }),
      }
  }
}

type Tx = Prisma.TransactionClient

/**
 * Writes the booking on the caller's transaction. Returns the entry's id;
 * an event already booked returns the entry it already has and writes
 * nothing.
 */
export async function book(tx: Tx, b: Booking): Promise<string> {
  const problems = wellFormed(b.entry)
  if (problems.length > 0) throw new NotBookable(`The entry does not balance: ${problems.join(' ')}`)

  const already = await tx.journalEntry.findUnique({
    where: { source_sourceId: { source: b.source, sourceId: b.sourceId } },
    select: { id: true },
  })
  if (already) return already.id

  const codes = [...new Set(b.entry.lines.map((l) => l.accountCode))]
  const accounts = await chart(tx, b.companyId, codes)
  const reversalOfId = b.reverses
    ? (await tx.journalEntry.findUnique({
        where: { source_sourceId: { source: b.reverses.source, sourceId: b.reverses.sourceId } },
        select: { id: true, reverses: { select: { id: true } } },
      }).then((o) => (o && !o.reverses ? o.id : null)))
    : null
  const head = await tx.journalEntry.create({
    data: {
      companyId: b.companyId, postedAt: b.entry.postedAt, source: b.source, sourceId: b.sourceId,
      memo: b.entry.memo, projectOrderId: b.projectOrderId ?? null, reversalOfId,
      lines: {
        create: b.entry.lines.map((l) => ({
          accountId: accounts.get(l.accountCode)!,
          debitCents: l.debitCents, creditCents: l.creditCents, currency: b.currency,
          clientCompanyId: b.clientCompanyId ?? null, personId: b.personId ?? null, memo: l.memo ?? null,
        })),
      },
    },
    select: { id: true },
  })
  return head.id
}

/** The event, described and booked in one call. */
export async function bookEvent(tx: Tx, ev: MoneyEvent): Promise<string> {
  if (ev.kind === 'RECEIPT_TYPED_IN') return book(tx, bookingFor(ev, await receivedFor(tx, ev.vendorBillId, ev.payerCompanyId)))
  return book(tx, bookingFor(ev))
}

/**
 * What the weeks on an invoice receipt received in the payer's books and
 * is still open on GR/IR: the goods receipts booked at their acceptance,
 * less what other invoice receipts on the same weeks already cleared.
 */
export async function receivedFor(tx: Tx, vendorBillId: string, payerCompanyId: string): Promise<Received> {
  const lines = await tx.vendorBillLine.findMany({
    where: { vendorBillId }, select: { timesheetId: true, hours: true, amountCents: true },
  })
  const hourLines = lines.filter((l) => l.timesheetId && l.hours != null)
  const hoursBilledCents = hourLines.reduce((n, l) => n + l.amountCents, 0)
  const hoursBilled = Math.round(hourLines.reduce((n, l) => n + Number(l.hours), 0) * 100) / 100
  const weeks = [...new Set(hourLines.map((l) => l.timesheetId!))]
  if (weeks.length === 0) return { hoursBilledCents, hoursBilled, received: null }

  const sigs = await tx.workAssertion.findMany({
    where: { timesheetId: { in: weeks } }, select: { id: true, companyId: true, hours: true, state: true },
  })
  const postings = await tx.orderPosting.findMany({
    where: { source: 'TIMESHEET', sourceId: { in: sigs.map((s) => s.id) } }, select: { id: true },
  })
  const reversals = await tx.orderPosting.findMany({
    where: { reversalOfId: { in: postings.map((p) => p.id) } }, select: { id: true },
  })
  const ids = [...postings, ...reversals].map((p) => p.id)
  const keys = [...ids, ...ids.map((id) => `gr:${id}`)]
  const grir = await tx.journalLine.findMany({
    where: {
      account: { code: '2160', companyId: payerCompanyId },
      entry: { companyId: payerCompanyId, source: { in: ['TIMESHEET', 'REVERSAL'] }, sourceId: { in: keys } },
    },
    select: { debitCents: true, creditCents: true },
  })
  if (grir.length === 0) return { hoursBilledCents, hoursBilled, received: null }
  // Already cleared by another invoice receipt on these weeks.
  const others = await tx.vendorBillLine.findMany({
    where: { timesheetId: { in: weeks }, vendorBillId: { not: vendorBillId }, vendorBill: { companyId: payerCompanyId } },
    select: { vendorBillId: true },
  })
  const otherIds = [...new Set(others.map((o) => o.vendorBillId))]
  const cleared = otherIds.length === 0 ? [] : await tx.journalLine.findMany({
    where: {
      account: { code: '2160', companyId: payerCompanyId },
      entry: { companyId: payerCompanyId, source: 'VENDOR_BILL', sourceId: { in: [...otherIds, ...otherIds.map((x) => `${x}:reversal`)] } },
    },
    select: { debitCents: true, creditCents: true },
  })
  const open = grir.reduce((n, l) => n + l.creditCents - l.debitCents, 0) - cleared.reduce((n, l) => n + l.debitCents - l.creditCents, 0)
  const hours = sigs.filter((s) => s.companyId === payerCompanyId && s.state === 'LIVE').reduce((n, s) => n + Number(s.hours), 0)
  return { hoursBilledCents, hoursBilled, received: open > 0 ? { cents: open, hours: Math.round(hours * 100) / 100 } : null }
}

/** The company's accounts for these codes, the starting chart filled in where missing. */
async function chart(tx: Tx, companyId: string, codes: string[]): Promise<Map<string, string>> {
  const read = async () =>
    new Map((await tx.ledgerAccount.findMany({ where: { companyId, code: { in: codes } }, select: { id: true, code: true } })).map((a) => [a.code, a.id]))
  let have = await read()
  const missing = DEFAULT_ACCOUNTS.filter((a) => codes.includes(a.code) && !have.has(a.code))
  if (missing.length > 0) {
    await tx.ledgerAccount.createMany({
      data: missing.map((a) => ({ companyId, code: a.code, name: a.name, type: a.type, normalSide: a.normalSide })),
      skipDuplicates: true,
    })
    have = await read()
  }
  const lacking = codes.filter((c) => !have.has(c))
  if (lacking.length > 0) throw new NotBookable(`No account ${lacking.join(', ')} on this company’s chart, so the entry is not booked.`)
  return have
}

/**
 * Reverses an event's entry when the record it booked is withdrawn (a
 * receipt cancelled before anything was paid on it). The original stays;
 * a second entry with every line swapped, dated the day of the reversal,
 * points at it. Nothing booked means nothing to reverse, and a second call
 * returns the reversal it already wrote.
 */
export async function reverseBooking(
  tx: Tx,
  a: { source: LedgerSource; sourceId: string; at: Date; memo: string }
): Promise<string | null> {
  const original = await tx.journalEntry.findUnique({
    where: { source_sourceId: { source: a.source, sourceId: a.sourceId } },
    select: { id: true, companyId: true, projectOrderId: true, reverses: { select: { id: true } }, lines: { select: { accountId: true, debitCents: true, creditCents: true, currency: true, clientCompanyId: true, personId: true, memo: true } } },
  })
  if (!original) return null
  if (original.reverses) return original.reverses.id
  const head = await tx.journalEntry.create({
    data: {
      companyId: original.companyId, postedAt: a.at, source: a.source, sourceId: `${a.sourceId}:reversal`,
      memo: a.memo, projectOrderId: original.projectOrderId, reversalOfId: original.id,
      lines: {
        create: original.lines.map((l) => ({
          accountId: l.accountId, debitCents: l.creditCents, creditCents: l.debitCents, currency: l.currency,
          clientCompanyId: l.clientCompanyId, personId: l.personId, memo: l.memo,
        })),
      },
    },
    select: { id: true },
  })
  return head.id
}
