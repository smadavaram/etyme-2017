import { reportingErrors } from '@/lib/alerts'
import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, realPersonId } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { staffOnly } from '@/lib/seat'
import { hasPermission } from '@/lib/permissions'
import { booksFor, noteMoneyRead } from '@/lib/money/seated-books'
import { mayReleasePaymentBlock } from '@/lib/money/invoice-verification'

/**
 * POST /api/ap/bills/:id/release-block   { reason }
 *
 * Releases the payment block invoice verification set (record 205 item 1).
 * A person releases it, with a reason; the block's own reason stays on the
 * record beside who released it and when. The receipt is then an open item
 * due, proposed by the next payment run. Who: a seat that records payments.
 */
export const POST = reportingErrors('ap/bills/release-block POST', async (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const notStaff = staffOnly(caller, 'Invoice receipts')
  if (notStaff) return notStaff
  if (!caller.company) {
    return NextResponse.json({ error: { code: 'NO_COMPANY', message: 'An invoice receipt is owed by a company' } }, { status: 403 })
  }
  const { books: reading, error: booksError } = await booksFor(caller, request)
  if (booksError) return booksError
  if (!hasPermission(reading.caller.permissions, 'payments.record')) {
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'Releasing a payment block is done by somebody whose role pays invoices.' } }, { status: 403 })
  }
  const by = realPersonId(caller)
  if (!by) {
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'A payment block is released by a person, and this request names none.' } }, { status: 403 })
  }
  const { id } = await params
  const body = await request.json().catch(() => ({}))
  const reason = String(body.reason ?? '').trim()
  if (reason.length < 5) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Say why the difference is accepted. It stays on the record beside the block.', field: 'reason' } }, { status: 422 })
  }
  const bill = await prisma.vendorBill.findUnique({
    where: { id },
    select: { id: true, companyId: true, number: true, paymentBlockReason: true, paymentBlockReleasedAt: true },
  })
  if (!bill || bill.companyId !== reading.companyId) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'No such invoice receipt here' } }, { status: 404 })
  }
  noteMoneyRead(reading, `Payment block on ${bill.number} released`)
  // The poster is kept on the block's own log row, written with the block.
  const blocked = await prisma.automationLog.findFirst({
    where: { companyId: bill.companyId, action: 'PAYMENT_BLOCKED', payload: { path: ['vendorBillId'], equals: id } },
    select: { payload: true }, orderBy: { at: 'desc' },
  })
  const postedById = (blocked?.payload as { postedById?: string | null } | null)?.postedById ?? null
  const may = mayReleasePaymentBlock({ postedById, blockedReason: bill.paymentBlockReleasedAt ? null : bill.paymentBlockReason }, by)
  if (!may.ok) return NextResponse.json({ error: { code: 'INVALID_STATE', message: may.says } }, { status: 409 })

  const now = new Date()
  await prisma.$transaction([
    prisma.vendorBill.update({ where: { id }, data: { paymentBlockReleasedById: by, paymentBlockReleasedAt: now } }),
    prisma.automationLog.create({
      data: {
        companyId: bill.companyId, action: 'PAYMENT_BLOCK_RELEASED',
        summary: `Payment block on invoice receipt ${bill.number} released.`,
        reason: reason, payload: { vendorBillId: id, block: bill.paymentBlockReason, byPersonId: by }, reversible: false,
      },
    }),
  ])
  return NextResponse.json({ data: { id, released: true, says: `${bill.number} is an open item due, and the next payment run proposes it.` } })
})
