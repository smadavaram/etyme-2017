import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, type CallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { matchInvoice } from '@/lib/invoice-match'
import { OVERRIDABLE, decimalToCents, type MatchCode } from '@/lib/three-way-match'
import { OVER_BILL_CODES } from '@/lib/money/keyed-lines'
import { invoiceScope } from '@/lib/resolve-client-company'
import { booksFor, noteMoneyRead } from '@/lib/money/seated-books'
import { directionFrom, partiesOf } from '@/lib/money/invoice-parties'
import { waiveDesk } from '@/lib/money/pay-desk'
import type { CompanyKind } from '@/lib/company-defaults'

/**
 * POST   /api/invoices/:id/match/override   { code, reason }
 * DELETE /api/invoices/:id/match/override?code=PRICE
 * PATCH  /api/invoices/:id/match/override   { code }  — the second approver (M4)
 *
 * How an AP clerk resolves a variance by hand.
 *
 * Three rules, in order of how much trouble breaking them causes:
 *
 *   1. Only a check that actually failed can be waived. Pre-emptive
 *      exceptions are how a control quietly stops being one.
 *   2. Some checks can never be waived — paying twice, paying for hours
 *      nobody approved, arithmetic. No signature unlocks them, so the
 *      request is refused rather than recorded and ignored.
 *   3. A reason is required and travels with the invoice for good. Addendum
 *      E's rule: warn, capture a reason, proceed — never silently permit.
 *
 * Withdrawing an exception is deliberately as easy as granting one. A
 * waiver granted on Monday against a $4,800 invoice does not still cover
 * a $12,000 one on Friday: the amount at the time is recorded alongside
 * it, and since 2026-10-19 the match honors it only while the invoice is
 * for that total — the same rule as a typed-in receipt's. Before, the
 * amount was stored and nothing read it.
 *
 * And two gates in front of all three, added 2026-10-06. The invoice was
 * found by id alone, so any signed-in caller could waive a check on any
 * company's invoice. It is now found only in the reader's own books —
 * the client's, through the seat, where a program office sits at a
 * client's desk — and the waiving desk is asked (`waiveDesk` in
 * lib/money/pay-desk): the firm being asked to pay, at a desk that pays.
 */
async function deskFor(request: NextRequest, caller: CallerContext, id: string) {
  const notFound = NextResponse.json(
    { error: { code: 'NOT_FOUND', message: 'Invoice not found' } },
    { status: 404 }
  )
  const whose = caller.company ? await booksFor(caller, request) : null
  if (whose?.error) return { error: whose.error }
  const reading = whose?.books ?? null
  const scope = reading && invoiceScope(caller) ? reading.invoiceWhere : null
  if (!reading || !scope) return { error: notFound }

  const invoice = await prisma.invoice.findFirst({
    where: { id, ...scope },
    select: {
      id: true, number: true, total: true, currency: true,
      workOrder: { select: { issuedById: true, issuedToId: true } },
      engagement: {
        select: {
          msa: { select: { vendorId: true, clientId: true } },
          sellContracts: { select: { companyId: true }, take: 1 },
        },
      },
    },
  })
  if (!invoice) return { error: notFound }

  const direction = directionFrom(
    partiesOf({ agreement: invoice.engagement.msa, order: invoice.workOrder }),
    reading.companyId
  )
  const verdict = waiveDesk({
    permissions: reading.caller.permissions,
    direction,
    companyKind: reading.companyKind as CompanyKind,
    companyName: reading.companyName,
    seat: reading.seat ? { clientName: reading.seat.clientCompany.name, roleName: reading.seat.role.name } : null,
  })
  if (!verdict.mayWaive) {
    return {
      error: NextResponse.json(
        { error: { code: 'FORBIDDEN', message: verdict.says ?? 'Your role cannot waive a check.' } },
        { status: 403 }
      ),
    }
  }
  return { invoice, reading }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const { id } = await params
  const body = await request.json()
  const code = body.code as MatchCode
  const reason = String(body.reason ?? '').trim()

  if (!code || !(code in OVERRIDABLE)) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: `Unknown match check "${body.code}"`, field: 'code' } },
      { status: 422 }
    )
  }

  if (reason.length < 5) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION',
          message: 'Say why. This travels with the invoice and the next person to read it will be an auditor.',
          field: 'reason',
        },
      },
      { status: 422 }
    )
  }

  // Rule 2 — some things are not anybody's to wave through.
  if (!OVERRIDABLE[code]) {
    return NextResponse.json(
      {
        error: {
          code: 'NOT_OVERRIDABLE',
          message: refusal(code),
        },
      },
      { status: 403 }
    )
  }

  const desk = await deskFor(request, caller, id)
  if (desk.error) return desk.error
  const { invoice, reading } = desk
  noteMoneyRead(reading, `Invoice ${invoice.number} check waived`)

  // Rule 1 — only waive something that is actually failing right now.
  const before = await matchInvoice(id)
  const failing = before?.checks.find(c => c.code === code && c.outcome === 'FAIL')
  if (!failing) {
    return NextResponse.json(
      {
        error: {
          code: 'NOT_FAILING',
          message: `${label(code)} is not failing on this invoice, so there is nothing to waive`,
        },
      },
      { status: 409 }
    )
  }

  await prisma.invoiceMatchOverride.upsert({
    where: { invoiceId_code: { invoiceId: id, code } },
    create: {
      invoiceId: id,
      code,
      reason,
      byId: caller.person.id,
      invoiceTotalCentsAtOverride: decimalToCents(invoice.total, invoice.currency),
    },
    update: {
      reason,
      byId: caller.person.id,
      invoiceTotalCentsAtOverride: decimalToCents(invoice.total, invoice.currency),
      // Recorded again, it is a new judgment, dated today, and needs its second again (M4).
      createdAt: new Date(),
      secondById: null,
      secondAt: null,
    },
  })

  const after = await matchInvoice(id)

  await prisma.automationLog.create({
    data: {
      companyId: caller.company?.id ?? invoice.engagement.sellContracts[0]?.companyId ?? '',
      action: 'INVOICE_MATCH_OVERRIDDEN',
      summary: `${caller.person.name} waived ${label(code)} on invoice ${invoice.number}`,
      // The original failure is kept, not just the excuse for it.
      reason: `${failing.reason} — waived because: ${reason}`,
      payload: {
        invoiceId: id,
        code,
        originalFailure: failing.reason,
        invoiceTotal: Number(invoice.total),
        nowMatched: after?.matched ?? false,
      },
      reversible: true,
    },
  })

  return NextResponse.json({
    data: {
      invoiceId: id,
      code,
      waived: failing.reason,
      reason,
      by: caller.person.name,
      matched: after?.matched ?? false,
      cleanMatch: after?.cleanMatch ?? false,
      remainingFailures: after?.checks.filter(c => c.outcome === 'FAIL').map(c => c.reason) ?? [],
      awaitingSecond: after?.awaitingSecond ?? null,
      message: after?.awaitingSecond
        ? `Exception recorded. ${after.awaitingSecond}`
        : after?.matched
        ? `Exception recorded. The invoice can now be submitted, and carries the exception with it.`
        : `Exception recorded, but the invoice still does not match.`,
      // A waiver is for this total: once the invoice says another, it no
      // longer covers it (`matchInvoice` in lib/invoice-match).
      atTotal: invoice.total.toString(),
    },
  })
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const { id } = await params
  const code = request.nextUrl.searchParams.get('code')
  if (!code) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'code is required', field: 'code' } },
      { status: 422 }
    )
  }

  const desk = await deskFor(request, caller, id)
  if (desk.error) return desk.error
  noteMoneyRead(desk.reading, `Invoice ${desk.invoice.number} exception withdrawn`)

  const existing = await prisma.invoiceMatchOverride.findUnique({
    where: { invoiceId_code: { invoiceId: id, code } },
  })
  if (!existing) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'No such exception on this invoice' } },
      { status: 404 }
    )
  }

  await prisma.invoiceMatchOverride.delete({
    where: { invoiceId_code: { invoiceId: id, code } },
  })

  await prisma.automationLog.create({
    data: {
      companyId: caller.company?.id ?? '',
      action: 'INVOICE_MATCH_OVERRIDE_WITHDRAWN',
      summary: `${caller.person.name} withdrew the ${label(code as MatchCode)} exception`,
      reason: `Originally waived because: ${existing.reason}`,
      payload: { invoiceId: id, code },
      reversible: true,
    },
  })

  const after = await matchInvoice(id)
  return NextResponse.json({
    data: {
      invoiceId: id,
      code,
      matched: after?.matched ?? false,
      message: 'Exception withdrawn',
    },
  })
}

/**
 * The second approver on an over-bill (M4), as on a typed receipt. An
 * exception that lets a bill sent through Etyme be paid for more than stands
 * behind it (`OVER_BILL_CODES`) counts only once a second person at a desk
 * that pays agrees. Nobody seconds their own; a re-recorded exception needs
 * its second again.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const { id } = await params
  const body = await request.json().catch(() => ({}))
  const code = String(body.code ?? '')
  const desk = await deskFor(request, caller, id)
  if (desk.error) return desk.error
  const { invoice, reading } = desk
  const existing = await prisma.invoiceMatchOverride.findUnique({ where: { invoiceId_code: { invoiceId: id, code } } })
  const fail = (status: number, c: string, message: string) => NextResponse.json({ error: { code: c, message } }, { status })
  if (!existing) return fail(404, 'NOT_FOUND', `There is no exception on invoice ${invoice.number} for that check.`)
  if (!OVER_BILL_CODES.has(code)) return fail(409, 'NO_SECOND_NEEDED', `This exception does not bill more than stands behind invoice ${invoice.number}, so it needs no second approver.`)
  if (existing.byId === caller.person.id) return fail(403, 'FORBIDDEN', 'You recorded this exception, so a second person must agree to it.')
  const totalNow = decimalToCents(invoice.total, invoice.currency)
  if (existing.invoiceTotalCentsAtOverride !== totalNow) return fail(409, 'INVALID_STATE', `The exception was for another total than invoice ${invoice.number} now carries. Record the exception again first.`)
  if (existing.secondById) return fail(409, 'INVALID_STATE', `A second person already agreed to this exception on invoice ${invoice.number}.`)
  const before = await matchInvoice(id)
  if (!before?.checks.some((c) => c.code === code && c.outcome === 'FAIL')) return fail(409, 'NOT_FAILING', `${label(code as MatchCode)} is not failing on invoice ${invoice.number}, so there is nothing to agree to.`)
  noteMoneyRead(reading, `Invoice ${invoice.number} exception seconded`)
  // Guarded write: only the exception this person read. A re-recording in between changes it, and the second lands on nothing.
  const written = await prisma.invoiceMatchOverride.updateMany({
    where: { invoiceId: id, code, byId: existing.byId, reason: existing.reason, invoiceTotalCentsAtOverride: existing.invoiceTotalCentsAtOverride, secondById: null },
    data: { secondById: caller.person.id, secondAt: new Date() },
  })
  if (written.count !== 1) return fail(409, 'CONFLICT', `The exception on invoice ${invoice.number} changed while you were reading it. Open it again and read the new reason before agreeing.`)
  const after = await matchInvoice(id)
  await prisma.automationLog.create({
    data: {
      companyId: caller.company?.id ?? invoice.engagement.sellContracts[0]?.companyId ?? '',
      action: 'INVOICE_MATCH_OVERRIDE_SECONDED',
      summary: `${caller.person.name} agreed to the ${label(code as MatchCode)} exception on invoice ${invoice.number}`,
      reason: `Waived because: ${existing.reason}`,
      payload: { invoiceId: id, code, recordedById: existing.byId },
      reversible: true,
    },
  })
  return NextResponse.json({
    data: { invoiceId: id, code, secondBy: caller.person.name, matched: after?.matched ?? false, message: after?.matched ? 'Agreed. The invoice can now be paid, and carries the exception with it.' : 'Agreed, but the invoice still does not match.' },
  })
}

function label(code: MatchCode): string {
  const map: Record<MatchCode, string> = {
    RECEIPT: 'the receipt check',
    DUPLICATE: 'the duplicate check',
    QUANTITY: 'the hours variance',
    PERIOD: 'the billing period',
    CONTRACT_PERIOD: 'the contract billing period',
    PRICE: 'the rate variance',
    EXTENSION: 'the line arithmetic',
    HEADER_TOTAL: 'the invoice total',
    PO_REQUIRED: 'the purchase order requirement',
    PO_STATUS: 'the purchase order status',
    PO_BALANCE: 'the purchase order balance',
    AMOUNT: 'the amount',
  }
  return map[code] ?? code
}

/** Why a refusal is a refusal, in terms somebody can act on. */
function refusal(code: MatchCode): string {
  const map: Partial<Record<MatchCode, string>> = {
    DUPLICATE: 'This work is already on another invoice. Paying it twice is not something anyone can approve — void the duplicate instead.',
    RECEIPT: 'No approved timesheet stands behind these hours. Get the manager to approve the time; nobody can sign that away.',
    PRICE: 'The contract carries a different rate for this period. If the rate genuinely changed, amend the contract effective from the date it changed and have that approved — then the invoice matches because it is right, not because somebody signed it off.',
    EXTENSION: 'The line does not multiply out. Correct the figures rather than waiving them.',
    HEADER_TOTAL: 'The invoice total disagrees with its own lines. Correct the invoice rather than waiving it.',
  }
  return map[code] ?? 'This check cannot be waived.'
}
