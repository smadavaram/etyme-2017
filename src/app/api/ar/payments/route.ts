import { NextRequest, NextResponse } from 'next/server'
import { bookEvent } from '@/lib/money/ledger-events'
import { invoicesRaisedBy } from '@/lib/money/invoice-parties'
import { hasPermission } from '@/lib/permissions'
import { getCallerContext, realPersonId, refusalFor } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { staffOnly } from '@/lib/seat'
import { mayOpen, refusal, RECEIVABLE } from '@/lib/money/desks'
import { fromPrismaDecimal, typedAmount, wholeForColumn } from '@/lib/money'
import { rollUpFigures, appliedCreditsMinor, owedAfterCredits } from '@/lib/money/whole-cents'
import { unappliedCash, applyReceipt, type Receipt } from '@/lib/ar-ageing'

/**
 * Cash application — the receipt that names nothing.
 *
 * ── Why this route exists ────────────────────────────────────────────
 *
 * `Payment.invoiceId` was made nullable so that genuinely unapplied cash
 * could be RECORDED. Nothing wrote it. So the schema said the problem was
 * solved and the AR screen carried a gap line admitting it was not:
 *
 *   "N payments arrived and were never keyed against an invoice. They are
 *    not in any figure on this screen — money you have and cannot count is
 *    a different problem from money you are owed, and the queue for
 *    placing it is not built yet."
 *
 * Adding a nullable column is not building a feature. This is the write,
 * the queue and the placing.
 *
 * ── Three verbs ──────────────────────────────────────────────────────
 *
 *   POST    a receipt arrived. Invoice optional — that is the whole point.
 *   GET     what is sitting unplaced, with payer, amount and date.
 *   PATCH   place one against an invoice.
 *
 * The refusals live in `applyReceipt` and are arithmetic, so they are
 * tested as arithmetic: a receipt already placed, a currency that does
 * not match, an invoice already settled, and — the one that loses money —
 * a receipt bigger than the debt, which would mark the invoice paid and
 * leave the excess existing nowhere.
 */

/** Draft and cancelled invoices are not things cash is applied to. */
const NOT_APPLICABLE = ['DRAFT', 'CANCELLED', 'VOID']

// ── The queue ─────────────────────────────────────────────────────────

export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const notStaff = staffOnly(caller, 'Cash we cannot place')
  if (notStaff) return notStaff

  if (!caller.company) {
    return NextResponse.json(
      { error: { code: 'NO_COMPANY', message: 'Receipts land in a company’s account' } },
      { status: 403 }
    )
  }
  if (!mayOpen(caller.permissions, RECEIVABLE)) {
    return NextResponse.json(refusal(RECEIVABLE), { status: 403 })
  }

  const companyId = caller.company.id
  const now = new Date()

  const rows = await prisma.payment.findMany({
    // A payment that settles an invoice receipt somebody typed in names
    // that receipt (`vendorBillId`); it is placed already, never cash
    // waiting to be placed.
    where: { invoiceId: null, vendorBillId: null, receivedByCompanyId: companyId },
    select: {
      id: true, amount: true, currency: true, method: true, reference: true,
      receivedAt: true, appliedAt: true, invoiceId: true,
      payerCompany: { select: { id: true, name: true } },
    },
    orderBy: { receivedAt: 'desc' },
    take: 2_000,
  })

  const receipts: Receipt[] = rows.map((r) => ({
    id: r.id,
    payerCompanyId: r.payerCompany?.id ?? null,
    payerName: r.payerCompany?.name ?? null,
    currency: r.currency,
    amountMinor: fromPrismaDecimal(r.amount, r.currency).minor,
    receivedAt: r.receivedAt,
    reference: r.reference,
    appliedToInvoiceId: r.invoiceId,
    appliedAt: r.appliedAt,
  }))

  const books = unappliedCash(receipts, now)

  return NextResponse.json({
    data: {
      asOf: now.toISOString(),
      books: books.map((b) => ({
        currency: b.currency,
        totalMinor: b.totalMinor,
        oldestDays: b.oldestDays,
        says: b.says,
        receipts: b.receipts.map((r) => ({
          id: r.id,
          payerName: r.payerName,
          payerCompanyId: r.payerCompanyId,
          currency: r.currency,
          amountMinor: r.amountMinor,
          receivedAt: r.receivedAt,
          reference: r.reference,
        })),
      })),
      note:
        'Money that arrived and was never keyed against a bill. It is not netted ' +
        'against what you are owed — until somebody says these are the same money, they ' +
        'are two separate facts, and netting them hides both.',
    },
  })
}

// ── Recording a receipt ───────────────────────────────────────────────

export async function POST(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const notStaff = staffOnly(caller, 'Recording a receipt')
  if (notStaff) return notStaff

  if (!caller.company) {
    return NextResponse.json(
      { error: { code: 'NO_COMPANY', message: 'Receipts land in a company’s account' } },
      { status: 403 }
    )
  }
  if (!hasPermission(caller.permissions, 'payments.record')) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: refusalFor(caller, { doing: 'Recording a receipt', needs: 'payments.record' }) } },
      { status: 403 }
    )
  }

  const companyId = caller.company.id
  const body = await request.json().catch(() => ({}))

  const currency = String(body.currency ?? 'USD').toUpperCase()
  const typed = typedAmount(body.amount, currency, 'A receipt is money arriving, so a positive amount')
  if (!typed.ok) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: typed.says, field: 'amount' } },
      { status: 422 }
    )
  }
  const amountMinor = typed.minor

  const receivedAt = body.receivedAt ? new Date(String(body.receivedAt)) : new Date()
  if (Number.isNaN(receivedAt.getTime())) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'That receivedAt could not be read', field: 'receivedAt' } },
      { status: 422 }
    )
  }

  const invoiceId = body.invoiceId ? String(body.invoiceId) : null
  const payerCompanyId = body.payerCompanyId ? String(body.payerCompanyId) : null

  // Where an invoice IS named, the same arithmetic applies as when one is
  // chosen later. A receipt keyed straight onto an invoice it cannot
  // settle is the same mistake, made earlier.
  if (invoiceId) {
    const inv = await loadInvoice(invoiceId, companyId)
    if (!inv) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'No such bill of ours', field: 'invoiceId' } },
        { status: 404 }
      )
    }
    const verdict = applyReceipt(
      {
        currency,
        amountMinor: amountMinor,
        appliedToInvoiceId: null,
      },
      inv.forArithmetic
    )
    if (!verdict.ok) {
      return NextResponse.json(
        { error: { code: verdict.refusal!, message: verdict.says, field: 'invoiceId' } },
        { status: 422 }
      )
    }
  }

  const created = await prisma.$transaction(async (tx) => {
    // The bill row is locked and asked again (M7 review): two receipts keyed
    // at the same moment, or a void a moment ago, and the second finds the
    // first done instead of writing an overpayment.
    if (invoiceId) {
      await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${invoiceId} FOR UPDATE`
      const now = await loadInvoice(invoiceId, companyId, tx)
      if (!now) throw new ReceiptRefused('NOT_FOUND', 'That bill was voided or cancelled a moment ago, so it takes no receipt.')
      const again = applyReceipt({ currency, amountMinor, appliedToInvoiceId: null }, now.forArithmetic)
      if (!again.ok) throw new ReceiptRefused(again.refusal!, again.says)
    }
    const payment = await tx.payment.create({
      data: {
        invoiceId,
        payerCompanyId,
        receivedByCompanyId: companyId,
        amount: wholeForColumn(amountMinor, currency),
        currency,
        method: body.method ? String(body.method) : null,
        reference: body.reference ? String(body.reference) : null,
        receivedAt,
        appliedAt: invoiceId ? new Date() : null,
        appliedById: invoiceId ? realPersonId(caller) : null,
      },
      select: { id: true, amount: true, currency: true, receivedAt: true, invoiceId: true },
    })

    if (invoiceId) await rollUpInvoice(tx, invoiceId)
    // The cash on this firm's books, on this transaction (M3). Placing it
    // against a bill later moves no cash and books nothing new.
    const billNumber = invoiceId
      ? (await tx.invoice.findUnique({ where: { id: invoiceId }, select: { number: true } }))?.number ?? null
      : null
    await bookEvent(tx, {
      kind: 'PAYMENT_RECEIVED', paymentId: payment.id, receivedByCompanyId: companyId, payerCompanyId,
      amountCents: amountMinor, currency, receivedAt: payment.receivedAt, billNumber,
    })
    return payment
  }).catch((err: unknown) => {
    if (err instanceof ReceiptRefused) return err
    throw err
  })
  if (created instanceof ReceiptRefused) {
    return NextResponse.json({ error: { code: created.code, message: created.message, field: 'invoiceId' } }, { status: 422 })
  }

  return NextResponse.json(
    {
      data: {
        payment: created,
        note: invoiceId
          ? 'Recorded and placed against the bill.'
          : 'Recorded as unapplied cash. It is on the queue with the payer, the amount and ' +
            'the date — which is what somebody matches by hand — and it is counted as money ' +
            'held rather than money owed.',
      },
    },
    { status: 201 }
  )
}

// ── Placing one ───────────────────────────────────────────────────────

export async function PATCH(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const notStaff = staffOnly(caller, 'Placing a receipt')
  if (notStaff) return notStaff

  if (!caller.company) {
    return NextResponse.json(
      { error: { code: 'NO_COMPANY', message: 'Receipts land in a company’s account' } },
      { status: 403 }
    )
  }
  if (!hasPermission(caller.permissions, 'payments.record')) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: refusalFor(caller, { doing: 'Placing a receipt', needs: 'payments.record' }) } },
      { status: 403 }
    )
  }

  const companyId = caller.company.id
  const body = await request.json().catch(() => ({}))
  const paymentId = String(body.paymentId ?? '')
  const invoiceId = String(body.invoiceId ?? '')

  if (!paymentId || !invoiceId) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION',
          message: 'Which receipt, and against which bill?',
          field: paymentId ? 'invoiceId' : 'paymentId',
        },
      },
      { status: 422 }
    )
  }

  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    select: {
      id: true, amount: true, currency: true, invoiceId: true,
      receivedByCompanyId: true, vendorBillId: true,
    },
  })
  // A payment that settles an invoice receipt is placed already: it is
  // not cash this firm may put against one of its own bills.
  if (!payment || payment.receivedByCompanyId !== companyId || payment.vendorBillId) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'No such receipt of ours' } },
      { status: 404 }
    )
  }

  const inv = await loadInvoice(invoiceId, companyId)
  if (!inv) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'No such bill of ours', field: 'invoiceId' } },
      { status: 404 }
    )
  }

  const verdict = applyReceipt(
    {
      currency: payment.currency,
      amountMinor: fromPrismaDecimal(payment.amount, payment.currency).minor,
      appliedToInvoiceId: payment.invoiceId,
    },
    inv.forArithmetic
  )

  if (!verdict.ok) {
    return NextResponse.json(
      { error: { code: verdict.refusal!, message: verdict.says } },
      { status: 422 }
    )
  }

  const placed = await prisma.$transaction(async (tx) => {
    // Locked and asked again, as recording one is (M7 review).
    await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${invoiceId} FOR UPDATE`
    const now = await loadInvoice(invoiceId, companyId, tx)
    if (!now) throw new ReceiptRefused('NOT_FOUND', 'That bill was voided or cancelled a moment ago, so it takes no receipt.')
    const again = applyReceipt(
      { currency: payment.currency, amountMinor: fromPrismaDecimal(payment.amount, payment.currency).minor, appliedToInvoiceId: null },
      now.forArithmetic
    )
    if (!again.ok) throw new ReceiptRefused(again.refusal!, again.says)
    // Only a receipt still unplaced: the same receipt placed twice at once lands once.
    const moved = await tx.payment.updateMany({
      where: { id: paymentId, invoiceId: null },
      data: { invoiceId, appliedAt: new Date(), appliedById: realPersonId(caller) },
    })
    if (moved.count !== 1) throw new ReceiptRefused('ALREADY_APPLIED', 'This receipt was placed a moment ago. Nothing was written again.')
    await rollUpInvoice(tx, invoiceId)
    return null
  }).catch((err: unknown) => {
    if (err instanceof ReceiptRefused) return err
    throw err
  })
  if (placed instanceof ReceiptRefused) {
    return NextResponse.json({ error: { code: placed.code, message: placed.message } }, { status: 422 })
  }

  return NextResponse.json({
    data: {
      paymentId,
      invoiceId,
      invoiceOwesAfterMinor: verdict.invoiceOwesAfterMinor,
      note: verdict.says,
    },
  })
}

// ── Shared ────────────────────────────────────────────────────────────

/** A receipt refused inside its transaction, after the bill was locked and read again. */
class ReceiptRefused extends Error {
  constructor(readonly code: string, says: string) { super(says) }
}

async function loadInvoice(invoiceId: string, companyId: string, db: Pick<typeof prisma, 'invoice'> = prisma) {
  const inv = await db.invoice.findFirst({
    where: {
      id: invoiceId,
      // Ours to apply cash to means ours to have billed — said by the
      // agreement, the order, or a line on the invoice. An agreement is
      // optional, and a filter through a null relation matches nothing:
      // this asked the agreement alone, so a receipt against a bill with
      // no agreement behind it was refused as "no such invoice of ours".
      ...invoicesRaisedBy(companyId),
      status: { notIn: NOT_APPLICABLE },
    },
    select: { id: true, number: true, currency: true, total: true, paid: true, creditNotes: { select: { amount: true, appliedAt: true } } },
  })
  if (!inv) return null
  // What the bill owes after its applied credit notes: the credited part takes no cash (M7 review).
  const net = owedAfterCredits({
    totalMinor: fromPrismaDecimal(inv.total, inv.currency).minor, paidMinor: 0,
    creditedMinor: appliedCreditsMinor(inv.creditNotes, inv.currency),
  }).netMinor

  return {
    row: inv,
    forArithmetic: {
      number: inv.number,
      currency: inv.currency,
      totalMinor: net,
      paidMinor: fromPrismaDecimal(inv.paid, inv.currency).minor,
    },
  }
}

/**
 * The invoice header follows its receipts, never the other way round.
 *
 * `Invoice.paid` is a Decimal and every screen reads it, so it has to
 * agree with the rows underneath. Recomputed from the receipts rather
 * than incremented, because an increment and a retry produce a client who
 * has apparently paid twice.
 */
async function rollUpInvoice(
  tx: { payment: { findMany: Function }; invoice: { findUnique: Function; update: Function } },
  invoiceId: string
) {
  const inv = await tx.invoice.findUnique({
    where: { id: invoiceId },
    select: { currency: true, total: true, status: true, creditNotes: { select: { amount: true, appliedAt: true } } },
  })
  if (!inv) return

  const receipts = await tx.payment.findMany({
    where: { invoiceId },
    select: { amount: true },
  })

  // Whole cents (M1): summed as integers, so 100.10 + 200.20 settles a
  // 300.30 bill instead of falling a float's hair short of it.
  const figures = rollUpFigures(inv.total, receipts.map((r: { amount: { toString(): string } }) => r.amount), inv.currency)
  const paid = figures.paidMinor
  // Settled against what is owed after applied credit notes (M7 review).
  const { settled } = owedAfterCredits({ totalMinor: figures.totalMinor, paidMinor: paid, creditedMinor: appliedCreditsMinor(inv.creditNotes, inv.currency) })

  await tx.invoice.update({
    where: { id: invoiceId },
    data: {
      paid: wholeForColumn(paid, inv.currency),
      // Settled only when it is actually settled. A status is what
      // somebody typed; this is what the money says.
      // A paid bill that is no longer paid in full is owed again: part paid
      // where some came in, sent where none did. Never back to ISSUED,
      // which means raised and never sent (lib/money/bill-state), and so
      // would drop a debt from the book and from the chase.
      status: settled ? 'PAID' : inv.status === 'PAID' ? (paid > 0 ? 'PARTIALLY_PAID' : 'SUBMITTED') : inv.status,
    },
  })
}
