import { settleFlowFee } from '@/lib/money/flow-fee-db'
import { needsVerifiedOwnerAt } from '@/lib/owner-proof'
import type { Prisma } from '@prisma/client'
import type { PaymentPath } from '@/lib/gl'
import { emit, type EmitParams } from '@/lib/events'
import { fromUnits } from '@/lib/money-display'
import { columnRefuses, fromPrismaDecimal, toDecimal, wholeForColumn } from '@/lib/money'
import { partiesOf } from '@/lib/money/invoice-parties'
import { mayPayFirm } from '@/lib/setup-gates'
import { bookEvent, billReceivedKey } from '@/lib/money/ledger-events'
import { appliedCreditsMinor, owedAfterCredits } from '@/lib/money/whole-cents'
import type { ItemKey } from '@/lib/setup-checklist'
import { tellPaidOrReport, type PaidFacts } from '@/lib/money/paid-notice'
import { closeChaseOnPayment } from '@/lib/money/money-owed-chase'
import { logPaymentRefusedIn } from '@/lib/money/payment-refused'

/**
 * The one payment write.
 *
 * Every write a payment against an invoice makes, in one place: the
 * `Payment` row, the invoice's `paid` and `status`, the expenses that rode
 * on it moved from INVOICED to PAID once it is paid in full, the
 * PAYMENT_RECORDED automation log — and the `invoice.paid` event, which
 * it returns rather than sends, for the caller to emit after the commit.
 * `POST /api/invoices/:id/payments` calls it inside its transaction; the
 * twin's performer calls it the same way, so a payment made from the chat
 * and one made from the screen cannot write different rows.
 *
 * What it does NOT do is decide whether this caller may pay this invoice.
 * That stays with the caller, before the transaction: the scope that
 * finds the invoice in the reader's own books, the `payments.record`
 * permission, and the one gate — `payGate` and `mayPayInvoiceReceipt` in
 * lib/invoice-match — that a payer pays only what came through the match.
 * This function trusts that the caller asked those questions.
 *
 * What it does refuse, in a sentence, because they are facts about the
 * invoice and not about the caller:
 *   · an invoice that cannot say who it is between (the row must say who
 *     paid whom);
 *   · a cancelled or already-paid invoice;
 *   · an amount that is not a whole positive number of cents;
 *   · more than the balance owed. Integer cents, so no rounding
 *     tolerance: a cent over is over;
 *   · on the paying side, a firm whose bank details nobody has checked
 *     (`mayPayFirm` in lib/setup-gates, the setup checklist's Bank
 *     details step, 2026-10-28). The refusal names the step. A supplier
 *     recording money that arrived is not refused: nothing leaves it.
 *
 * An amount the caller does not pass is the balance owed.
 *
 * Money in, money out: the caller speaks integer minor units; `Invoice.total`,
 * `Invoice.paid` and `Payment.amount` are Decimals in whole currency, and
 * the conversion happens here, through lib/money, once.
 */

type Tx = Prisma.TransactionClient

export interface InvoicePaymentInput {
  invoiceId: string
  /** Integer minor units. Omitted or null pays the balance owed. */
  amountCents?: number | null
  method?: string | null
  reference?: string | null
  /** The person who pressed it — `Payment.appliedById`, the event's actor. */
  appliedById: string
  /**
   * Whose book the payment is on. A program office in a client's seat
   * pays from the client's book; everyone else, their own company. The
   * side — payer or supplier recording a receipt — is read from this
   * against the invoice's parties, never from the recorder's own firm.
   */
  onBooksOf: string
  /** The seat used, where one was. Null for a payment on one's own book. */
  seatId?: string | null
  /** The firm and name of whoever recorded it, for the trail. */
  recordedBy: { companyId: string; companyName: string; personName: string }
  /**
   * The trail's reason, where the caller has a better one than "Recorded
   * by … at …" — a seated payment's trail, or the twin's rule cited.
   */
  reason?: string | null
  /**
   * Where the bill is paid as a line of a payment run (decision 205 item 2):
   * the line, how the run's money leaves, and the day it left. The payer's
   * books then read Dr 2100 / Cr 1210 Bank clearing keyed on the line, and
   * the bank's confirmation Dr 1210 / Cr 1200, exactly as a typed-in
   * receipt's run line. The client's own system posts no cash entry.
   */
  run?: { runItemId: string; path: PaymentPath; paidAt: Date } | null
}

export type InvoicePaymentRefusal = {
  ok: false
  code: 'NOT_FOUND' | 'NOT_ATTRIBUTED' | 'INVALID_STATE' | 'OVERPAYMENT' | 'VALIDATION' | 'BANK_NOT_CHECKED' | 'OWNER_NOT_VERIFIED'
  says: string
  /** Where the step is, for a refusal that names one by address (the proof rule). */
  href?: string
  field?: 'amount'
  /** The setup step the refusal names, where a skipped step is what refuses. */
  step?: ItemKey
}

export type InvoicePaymentRecorded = {
  ok: true
  payment: Prisma.PaymentGetPayload<{
    include: { payerCompany: { select: { name: true } }; receivedByCompany: { select: { name: true } } }
  }>
  status: 'PAID' | 'PARTIALLY_PAID'
  /** Which side recorded it: the firm paying, or the supplier recording money that arrived. */
  side: 'PAYER' | 'SUPPLIER'
  invoice: {
    id: string
    number: string
    currency: string
    totalCents: number
    paidCents: number
    outstandingCents: number
  }
  /** The reader's word for the document: the payer's invoice, the supplier's own bill. */
  doc: 'invoice' | 'bill'
  amountCents: number
  /**
   * The `invoice.paid` event, not yet emitted. Emit it with
   * `emitInvoicePaid` once the transaction has committed, never inside it.
   */
  event: EmitParams
  /**
   * What the supplier is told, by `emitInvoicePaid` after the commit. Null
   * where the supplier itself recorded money that arrived: nobody is told
   * of their own entry.
   */
  notice: PaidFacts | null
}

export type InvoicePaymentResult = InvoicePaymentRecorded | InvoicePaymentRefusal

export async function recordInvoicePayment(
  tx: Tx,
  input: InvoicePaymentInput
): Promise<InvoicePaymentResult> {
  const { invoiceId, method, reference, appliedById, onBooksOf, recordedBy } = input
  const seatId = input.seatId ?? null

  const invoice = await tx.invoice.findUnique({
    where: { id: invoiceId },
    select: {
      id: true,
      number: true,
      total: true,
      paid: true,
      status: true,
      currency: true,
      creditNotes: { select: { amount: true, appliedAt: true } },
      engagement: { select: { msa: { select: { vendorId: true, clientId: true } } } },
      workOrder: { select: { issuedById: true, issuedToId: true } },
      invoiceLines: {
        select: { sellContract: { select: { companyId: true, clientCompanyId: true } } },
      },
    },
  })
  if (!invoice) return { ok: false, code: 'NOT_FOUND', says: 'Invoice not found' }

  const parties = partiesOf({
    agreement: invoice.engagement.msa,
    order: invoice.workOrder,
    lines: invoice.invoiceLines.map((l) => l.sellContract).filter((c) => c != null),
  })
  if (!parties.vendor || !parties.client) {
    return {
      ok: false,
      code: 'NOT_ATTRIBUTED',
      says:
        `Invoice ${invoice.number} cannot say who it is between, so a payment against it ` +
        `cannot say who paid whom. ${parties.says}`,
    }
  }
  const { vendor: billedBy, client: billedTo } = parties
  const payer = onBooksOf === billedTo.id
  const doc = payer ? 'invoice' : 'bill'
  const Doc = payer ? 'Invoice' : 'Bill'
  const currency = invoice.currency

  if (invoice.status === 'CANCELLED') {
    return { ok: false, code: 'INVALID_STATE', says: `Cannot record payment on a cancelled ${doc}` }
  }
  if (invoice.status === 'VOID') {
    return {
      ok: false,
      code: 'INVALID_STATE',
      says: `${Doc} ${invoice.number} was voided, so it takes no payment. Record the payment against the bill that replaced it.`,
    }
  }
  const columnSays = columnRefuses(currency)
  if (columnSays) return { ok: false, code: 'VALIDATION', says: columnSays }
  if (invoice.status === 'PAID') {
    return { ok: false, code: 'INVALID_STATE', says: `${Doc} is already fully paid` }
  }

  // No money leaves a company formed under the proof rule until it has a
  // verified Owner (founder, 2026-11-11), in the gate's own sentence naming
  // the step. The paying company only; a company formed before the rule
  // answers ok, so nothing changes for it. One door, so the payment route
  // and the twin's performer read it alike.
  if (payer) {
    const owner = await needsVerifiedOwnerAt(billedTo.id, 'PAY', tx as unknown as Parameters<typeof needsVerifiedOwnerAt>[2])
    if (!owner.ok) {
      // Kept like any other refusal, on this transaction, before it is said.
      await logPaymentRefusedIn(tx, {
        companyId: billedTo.id, byPersonId: appliedById, door: 'INVOICE_PAY', why: 'OWNER_NOT_VERIFIED',
        says: owner.says, invoiceId, number: invoice.number,
      })
      return { ok: false, code: 'OWNER_NOT_VERIFIED', says: owner.says, href: owner.href }
    }
  }

  // No money leaves for a firm whose bank details nobody checked. Only
  // the paying side: a supplier recording what arrived moves no money.
  if (payer) {
    const bank = await mayPayFirm(billedTo.id, billedBy.id, tx as unknown as Parameters<typeof mayPayFirm>[2])
    if (!bank.ok) {
      await logPaymentRefusedIn(tx, {
        companyId: billedTo.id, byPersonId: appliedById, door: 'INVOICE_PAY', why: 'BANK_NOT_CHECKED',
        says: bank.says, invoiceId, number: invoice.number,
      })
      return { ok: false, code: 'BANK_NOT_CHECKED', says: bank.says, step: bank.step }
    }
  }

  const totalCents = fromPrismaDecimal(invoice.total, currency).minor
  const paidCents = fromPrismaDecimal(invoice.paid, currency).minor
  // An applied credit note is off the debt: the credited part is never
  // paid (M7 review). The receivables book reads the same figure.
  const creditedCents = appliedCreditsMinor(invoice.creditNotes ?? [], currency)
  const { netMinor: netCents, owedMinor: owedCents } = owedAfterCredits({
    totalMinor: totalCents, paidMinor: paidCents, creditedMinor: creditedCents,
  })
  const money = (minor: number) => fromUnits(toDecimal({ minor, currency }), currency)

  if (owedCents <= 0) {
    return { ok: false, code: 'INVALID_STATE', says: `${Doc} ${invoice.number} has nothing left owed on it.` }
  }

  const amountCents = input.amountCents ?? owedCents
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    return {
      ok: false,
      code: 'VALIDATION',
      says: 'A payment is a positive amount in whole cents. Enter what actually arrived.',
      field: 'amount',
    }
  }

  // LEGACY_RULES.md §4.8: no overpayment.
  if (amountCents > owedCents) {
    return {
      ok: false,
      code: 'OVERPAYMENT',
      says:
        `${money(amountCents)} is more than the ${money(owedCents)} still owed on ` +
        `${doc} ${invoice.number}. Record what actually arrived, or raise a credit note for the difference.`,
      field: 'amount',
    }
  }

  // Before the write, the bill row is locked, as the void and the credit
  // note lock it, and asked again: a credit note applied a moment ago has
  // changed what is owed, and this refuses rather than overpay (M7 review).
  await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${invoiceId} FOR UPDATE`
  const again = await tx.invoice.findUnique({
    where: { id: invoiceId },
    select: { paid: true, creditNotes: { select: { amount: true, appliedAt: true } } },
  })
  if (
    !again ||
    fromPrismaDecimal(again.paid, currency).minor !== paidCents ||
    appliedCreditsMinor(again.creditNotes, currency) !== creditedCents
  ) {
    return {
      ok: false,
      code: 'INVALID_STATE',
      says: `${Doc} ${invoice.number} was paid or changed while this was read. Nothing was written again.`,
    }
  }

  const newPaidCents = paidCents + amountCents
  const status: 'PAID' | 'PARTIALLY_PAID' = newPaidCents >= netCents ? 'PAID' : 'PARTIALLY_PAID'
  // Numbers for the log and the event, as they always were; text for the
  // Decimal columns, so no float reaches them (M1, whole cents).
  const amount = toDecimal({ minor: amountCents, currency })
  const newPaid = toDecimal({ minor: newPaidCents, currency })
  const amountColumn = wholeForColumn(amountCents, currency)
  const newPaidColumn = wholeForColumn(newPaidCents, currency)

  // Conditional on the figure it was read at, before anything else is
  // written: two presses at once (the receipt's page and the chat's Pay
  // card, or one press twice) both read the same paid figure, and only the
  // first finds the invoice still at it. The second writes nothing, so the
  // payer's book never holds two payments for one balance and the supplier
  // is told once. The same guard the typed-in receipt's write keeps.
  const moved = await tx.invoice.updateMany({
    where: { id: invoiceId, paid: invoice.paid, status: { notIn: ['PAID', 'CANCELLED', 'VOID'] } },
    data: { paid: newPaidColumn, status },
  })
  if (moved.count !== 1) {
    return {
      ok: false,
      code: 'INVALID_STATE',
      says: `${Doc} ${invoice.number} was paid or changed while this was read. Nothing was written again.`,
    }
  }

  const payment = await tx.payment.create({
    data: {
      invoiceId,
      amount: amountColumn,
      currency,
      method: method ?? null,
      reference: reference ?? null,
      // Who paid and whose account it landed in — read off the paper, not
      // off the recorder, so the row says the same thing whichever side
      // recorded it.
      payerCompanyId: billedTo.id,
      receivedByCompanyId: billedBy.id,
      ...(input.run ? { receivedAt: input.run.paidAt } : {}),
      appliedAt: new Date(),
      appliedById,
    },
    include: {
      payerCompany: { select: { name: true } },
      receivedByCompany: { select: { name: true } },
    },
  })
  // The cash on the books of the firm it landed with, on this transaction (M3).
  await bookEvent(tx, {
    kind: 'PAYMENT_RECEIVED', paymentId: payment.id, receivedByCompanyId: billedBy.id, payerCompanyId: billedTo.id,
    amountCents, currency, receivedAt: payment.receivedAt, billNumber: invoice.number,
  })
  // And off the payer's payable, where the bill was booked on its books as
  // an invoice receipt when it arrived (decision 205 item 1): Dr 2100 / Cr
  // 1200, keyed apart from the receiver's entry on the same payment.
  const payerReceipt = await tx.journalEntry.findUnique({
    where: { source_sourceId: { source: 'VENDOR_BILL', sourceId: billReceivedKey(invoiceId) } },
    select: { companyId: true, reverses: { select: { id: true } } },
  })
  if (payerReceipt && payerReceipt.companyId === billedTo.id && !payerReceipt.reverses) {
    if (input.run) {
      // Paid as a run line (decision 205 item 2): through 1210 on Etyme's
      // bank file, cleared to cash by the bank's confirmation; nothing on
      // the client's own system's path, whose answer marks it paid.
      await bookEvent(tx, {
        kind: 'RUN_LINE_PAID', runItemId: input.run.runItemId, payerCompanyId: billedTo.id,
        amountCents, currency, paidAt: input.run.paidAt, receiptNumber: invoice.number, path: input.run.path,
      })
      if (input.run.path === 'ETYME_FILE') {
        await bookEvent(tx, {
          kind: 'BANK_CONFIRMED', confirmationKey: input.run.runItemId, companyId: billedTo.id,
          amountCents, currency, confirmedAt: input.run.paidAt, ref: `bill ${invoice.number}`,
        })
      }
    } else {
      await bookEvent(tx, {
        kind: 'RECEIPT_PAID', paymentId: `${payment.id}:payer`, payerCompanyId: billedTo.id,
        amountCents, currency, paidAt: payment.receivedAt, receiptNumber: invoice.number,
      })
    }
  }

  // Paid in full: the expenses that rode on this invoice are paid. When an
  // invoice falls due is its own `dueAt`; no cycle is completed here.
  if (status === 'PAID') {
    await tx.expense.updateMany({ where: { invoiceId, status: 'INVOICED' }, data: { status: 'PAID' } })
  }

  await tx.automationLog.create({
    data: {
      companyId: onBooksOf,
      action: 'PAYMENT_RECORDED',
      summary:
        `Payment of ${money(amountCents)} recorded on ${doc} ${invoice.number}. ` +
        (status === 'PAID' ? `${Doc} now fully paid.` : `${money(netCents - newPaidCents)} outstanding.`),
      reason:
        input.reason ??
        `Recorded by ${recordedBy.personName} at ${recordedBy.companyName}, ${payer ? 'paying' : 'receiving'}`,
      payload: {
        paymentId: payment.id,
        recordedBy: {
          personId: appliedById,
          companyId: recordedBy.companyId,
          side: payer ? 'PAYER' : 'SUPPLIER',
          // Null on all but a seated payment, and the one fact a client
          // asking "on whose authority" needs.
          seatId,
          onBooksOf,
        },
        invoiceId,
        invoiceNumber: invoice.number,
        amount,
        method: method ?? undefined,
        reference: reference ?? undefined,
        newPaid,
        newStatus: status,
      },
      reversible: true,
    },
  })

  // Not emitted here. The event is written on its own connection, so a
  // rollback of the caller's transaction after this point would leave an
  // `invoice.paid` for a payment that does not exist. It is returned, and
  // the caller emits it after the commit through `emitInvoicePaid`.
  const event: EmitParams = {
    type: 'invoice.paid',
    companyId: recordedBy.companyId,
    subjectType: 'Invoice',
    subjectId: invoiceId,
    actorPersonId: appliedById,
    payload: {
      invoiceNumber: invoice.number,
      paymentId: payment.id,
      amount,
      method: method ?? undefined,
      reference: reference ?? undefined,
      paidToDate: newPaid,
      status,
      // A part payment and a final payment are the same event type with a
      // different answer here, and an ERP consumer needs to tell them apart.
      settled: status === 'PAID',
    },
  }

  return {
    ok: true,
    payment,
    status,
    side: payer ? 'PAYER' : 'SUPPLIER',
    invoice: {
      id: invoice.id,
      number: invoice.number,
      currency,
      totalCents,
      paidCents: newPaidCents,
      outstandingCents: netCents - newPaidCents,
    },
    doc,
    amountCents,
    event,
    // The bill the supplier raised on Etyme is this invoice, so the notice
    // names it and opens it.
    notice: payer
      ? {
          paymentId: payment.id,
          payerName: payment.payerCompany?.name ?? billedTo.name ?? 'Your client',
          vendorCompanyId: billedBy.id,
          number: invoice.number,
          amountCents,
          currency,
          paidAt: payment.receivedAt,
          payerReference: reference ?? null,
          suppliersBill: { id: invoice.id, number: invoice.number },
        }
      : null,
  }
}

/**
 * Send the `invoice.paid` event of a payment that has committed, and tell
 * the supplier it was paid (lib/money/paid-notice), once.
 *
 * Call it after `prisma.$transaction(...)` has returned, never inside the
 * callback: a payment rolled back must leave no event and no notice
 * behind. A refusal emits nothing and tells nobody. The twin's performer
 * passes its own actor, so the event says the twin recorded it under the
 * person it acts for; the supplier reads the same notice either way.
 */
export async function emitInvoicePaid(
  result: InvoicePaymentResult,
  actor?: Pick<EmitParams, 'actorKind' | 'actorTwinKind'>
): Promise<{ id: string } | null> {
  if (!result.ok) return null
  await closeChaseOnPayment(result.invoice.id)
  // Decision 175/189: the supplier's 2% flow fee settles from this payment,
  // once per invoice, recorded for the monthly statement. Never fails the payment.
  if (result.payment?.id) {
    await settleFlowFee({ invoiceId: result.invoice.id, status: result.status, paymentId: result.payment.id })
      .catch((err) => console.error('flow fee: settling from a payment failed', err))
  }
  const [event] = await Promise.all([
    emit({ ...result.event, ...(actor ?? {}) }),
    result.notice ? tellPaidOrReport(result.notice, 'invoice payment') : Promise.resolve(0),
  ])
  return event
}
