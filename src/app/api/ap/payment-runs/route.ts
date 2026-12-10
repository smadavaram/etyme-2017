import { NextRequest, NextResponse } from 'next/server'
import { needsVerifiedOwnerAt, gateRefusal } from '@/lib/owner-proof'
import { hasPermission } from '@/lib/permissions'
import { getCallerContext, realPersonId, refusalFor } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { minorFromWhole } from '@/lib/money'
import { appliedCreditsMinor, owedAfterCredits } from '@/lib/money/whole-cents'
import { payersBook } from '@/lib/money/payers-acceptance-read'
import { mayPayKeyedReceipt } from '@/lib/money/keyed-receipt'
import { mayPayInvoiceReceipt } from '@/lib/invoice-match'
import { receiptParties } from '@/lib/money/payee-bank'
import { staffOnly } from '@/lib/seat'
import { readRunFile } from '@/lib/money/run-file-read'
import { readConfirmBody, confirmedLine } from '@/lib/money/run-confirm'
import { confirmRunPayments, paidRunAdvice, adviceItems, ADVICE_ITEM_SELECT } from '@/lib/money/run-confirm-door'
import { RUN_ITEM_SOURCE_SELECT, runItemSources, gateForRunItem } from '@/lib/money/run-item-source'
import { recordKeyedPayment } from '@/lib/money/keyed-payment'
import { logPaymentRefused } from '@/lib/money/payment-refused'
import { paymentReference } from '@/lib/money/run-file'
import { tellPaidOrReport, toldSays } from '@/lib/money/paid-notice'
import { payWaitsAt } from '@/lib/money/pay-waits'
import { mayOpen, refusal, PAYABLE } from '@/lib/money/desks'
import { approverSays } from '@/lib/money/pay-desk'
import { reportError } from '@/lib/alerts'
import { spendCheck } from '@/lib/identity/second-check'
import type { CheckAct } from '@/lib/identity/second-check-words'
import {
  PAYMENT_RUN_ACT, RUN_CHECK_SAYS, runCheckOffered, checkApprovesRun, releasedWithCheck,
} from '@/lib/money/payment-run-check'
import type { CompanyKind } from '@/lib/company-defaults'
import {
  proposeRun, remittanceAdvice, mayApproveRun,
  type PayableBill,
} from '@/lib/ap-delay'

/**
 * Payment runs — how money actually leaves.
 *
 * Not one bill at a time with a date typed on it. In batches: one
 * currency, one day, one file to the bank, one remittance advice per
 * supplier. Everything in `ap-delay.ts` measures `VendorBill.paidAt` and
 * until now nothing set it except a clerk.
 *
 * ── Four refusals, and they are refusals rather than warnings ────────
 *
 * **One currency per run**, because a run is a payment file and a file is
 * denominated. A total across two currencies is a total of nothing, and
 * the place it would be discovered is the bank rejecting the file.
 *
 * **A bill enters one run at a time.** The schema carries the unique key
 * and `proposeRun` says it in words before the database has to.
 *
 * **A disputed bill never enters a run.** Paying something you are
 * arguing about ends the argument in the supplier's favor and no status
 * change undoes it.
 *
 * **The approver is not the creator.** The oldest segregation of duties
 * there is: one person who can both assemble and release a payment file
 * is the entire control on money leaving the building.
 *
 * ── And every exclusion carries a reason ─────────────────────────────
 *
 * A bill that silently misses a run is a supplier who telephones, and
 * "it was not picked up" is not an answer anybody can act on.
 */

/** GET — what a run scheduled for a given day would contain. */
export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const notStaff = staffOnly(caller, 'Payment runs')
  if (notStaff) return notStaff
  if (!caller.company) {
    return NextResponse.json(
      { error: { code: 'NO_COMPANY', message: 'A payment run belongs to whoever pays' } },
      { status: 403 }
    )
  }
  if (!mayOpen(caller.permissions, PAYABLE)) {
    return NextResponse.json(refusal(PAYABLE), { status: 403 })
  }

  const companyId = caller.company.id
  const url = new URL(request.url)

  // ── ?export=<run>: an approved run as a file for the payer's own system ──
  //
  // Etyme never moves money (founder, 2026-11-12). The file is read by the
  // seat that may release the run, every line through the payment gate as
  // it stands today, and the pay-to details it carries are recorded in the
  // access log before it leaves (lib/money/run-file-read). `&format=csv`
  // answers the file itself; otherwise JSON, so the screen can say what
  // was left out and why before it saves the file.
  const exportId = url.searchParams.get('export')
  if (exportId != null) {
    if (!hasPermission(caller.permissions, 'payments.record')) {
      return NextResponse.json(
        { error: { code: 'FORBIDDEN', message: refusalFor(caller, { doing: 'Downloading a payment run', needs: 'payments.record' }) } },
        { status: 403 }
      )
    }
    if (!exportId) {
      return NextResponse.json({ error: { code: 'VALIDATION', message: 'Which run?', field: 'export' } }, { status: 422 })
    }
    const read = await readRunFile(caller, companyId, exportId)
    if (!read.ok) {
      return NextResponse.json({ error: { code: read.code, message: read.says } }, { status: read.status })
    }
    if (url.searchParams.get('format') === 'csv') {
      return new NextResponse(read.file.csv, {
        headers: {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': `attachment; filename="${read.file.filename}"`,
        },
      })
    }
    return NextResponse.json({
      data: {
        runId: read.runId,
        filename: read.file.filename,
        csv: read.file.csv,
        rows: read.file.rows,
        held: read.file.held,
        totals: read.file.totals,
        says: read.file.says,
      },
    })
  }

  const currency = (url.searchParams.get('currency') ?? 'USD').toUpperCase()
  const scheduledFor = url.searchParams.get('scheduledFor')
    ? new Date(String(url.searchParams.get('scheduledFor')))
    : new Date()

  if (Number.isNaN(scheduledFor.getTime())) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'That date could not be read', field: 'scheduledFor' } },
      { status: 422 }
    )
  }

  const [{ payable, runs: loaded }, payWaits] = await Promise.all([loadPayable(companyId), payWaitsAt(companyId)])
  const proposed = proposeRun(payable, currency, scheduledFor)

  // Approve it is drawn only where the route would take it: the same
  // verdict the PATCH reads (`mayApproveRun`), for this reader. The person
  // who assembled a draft reads who approves it instead (walk 2 of the
  // Owner rules, 2026-11-12). Where the reader may not run payments at
  // all, the page draws no run buttons, so nothing is said per run.
  const reader = realPersonId(caller) ?? ''
  const whoApproves = approverSays(caller.company.kind as CompanyKind)
  const mayRelease = hasPermission(caller.permissions, 'payments.record')
  const checkOffered = runCheckOffered()
  const runs = loaded.map(({ createdById, approvedById, secondCheckEventId, ...r }) => {
    const released = releasedWithCheck({ status: r.status, createdById, approvedById, approvedAt: r.approvedAt, secondCheckEventId })
    const verdict = r.status === 'DRAFT' && mayRelease
      ? mayApproveRun({ status: r.status, createdById }, reader, whoApproves)
      : null
    return {
      ...r,
      // Approving pays, so where the company waits for a verified Owner
      // Approve it is not drawn; the page's own payWaits line says why,
      // with its link, once rather than per run.
      // Where this deployment does not offer the run's second check, the
      // PATCH refuses every approval, so the button is not drawn; the
      // reason is said once, on `runCheck`, not per run.
      approve: verdict ? (payWaits || !checkOffered ? { may: false, says: null } : { may: verdict.ok, says: verdict.ok ? null : verdict.says }) : null,
      // An approved run with no fresh second check behind it: nothing leaves on it (WBS M6).
      checked: r.status === 'APPROVED' ? !!secondCheckEventId : null,
      held: released.ok ? null : released.says,
      // A paid run's advice says the day its confirmation paid it.
      advice: r.status === 'PAID' ? remittanceAdvice(paidRunAdvice(r), caller.company!.name) : [],
    }
  })

  return NextResponse.json({
    data: {
      // Where the company still waits for a verified Owner, the gate's own
      // sentence and its link; the page draws no Mark it paid beside it,
      // because the route would refuse it (lib/money/pay-waits).
      payWaits,
      currencies: [...new Set(payable.map((b) => b.currency.toUpperCase()))].sort(),
      proposed: {
        currency: proposed.currency,
        scheduledFor: proposed.scheduledFor,
        totalCents: proposed.totalCents,
        vendors: proposed.vendors,
        lines: proposed.lines,
        excluded: proposed.excluded.map((e) => ({
          billId: e.bill.id,
          number: e.bill.number,
          vendorName: e.bill.vendorName,
          totalCents: e.bill.totalCents,
          reason: e.reason,
          says: e.says,
        })),
        says: proposed.says,
      },
      advice: remittanceAdvice(proposed, caller.company.name),
      runs,
      // Said once for the page, not per run: whether a run can be approved here at all.
      runCheck: { offered: checkOffered, says: checkOffered ? null : RUN_CHECK_SAYS.notOffered },
      note:
        'One currency, one day, one advice per supplier. An invoice receipt that misses a run is ' +
        'listed with the reason — "it was not picked up" is not an answer anybody can act on.',
    },
  })
}

/** POST — assemble a draft run. */
export async function POST(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const notStaff = staffOnly(caller, 'Payment runs')
  if (notStaff) return notStaff
  if (!caller.company) {
    return NextResponse.json(
      { error: { code: 'NO_COMPANY', message: 'A payment run belongs to whoever pays' } },
      { status: 403 }
    )
  }
  if (!hasPermission(caller.permissions, 'payments.record')) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: refusalFor(caller, { doing: 'Assembling a payment run', needs: 'payments.record' }) } },
      { status: 403 }
    )
  }

  const companyId = caller.company.id
  const body = await request.json().catch(() => ({}))
  const currency = String(body.currency ?? 'USD').toUpperCase()
  const scheduledFor = body.scheduledFor ? new Date(String(body.scheduledFor)) : new Date()

  if (Number.isNaN(scheduledFor.getTime())) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'That date could not be read', field: 'scheduledFor' } },
      { status: 422 }
    )
  }

  const nextRunDate = body.nextRunDate ? new Date(String(body.nextRunDate)) : null
  if (nextRunDate && Number.isNaN(nextRunDate.getTime())) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'That date could not be read', field: 'nextRunDate' } },
      { status: 422 }
    )
  }
  const { payable } = await loadPayable(companyId)
  const proposed = proposeRun(payable, currency, scheduledFor, { nextRunDate })

  if (proposed.lines.length === 0) {
    return NextResponse.json(
      { error: { code: 'NOTHING_TO_PAY', message: proposed.says } },
      { status: 422 }
    )
  }

  // Only the bills somebody asked for, where they asked for a subset.
  const only: string[] | null = Array.isArray(body.billIds)
    ? body.billIds.map((s: unknown) => String(s))
    : null
  // A bill sent through Etyme goes in the run beside the typed-in ones
  // (decision 205 item 2): its line names the Invoice, never a VendorBill.
  const lines = only ? proposed.lines.filter((l) => only.includes(l.billId)) : proposed.lines

  if (lines.length === 0) {
    return NextResponse.json(
      {
        error: {
          code: 'NOTHING_TO_PAY',
          message:
            'None of the invoice receipts named are payable in this run. Every one of them is on the ' +
            'excluded list with a reason.',
        },
      },
      { status: 422 }
    )
  }

  const total = lines.reduce((n, l) => n + l.amountCents, 0)
  const advice = remittanceAdvice({ ...proposed, lines }, caller.company.name)
  const adviceByVendor = new Map(advice.map((a) => [a.vendorCompanyId, a.text]))

  // A bill enters one live run. Two presses of Assemble at the same moment
  // both read the bill as free, and the database's key holds only inside
  // one run, so the write waits its turn for this payer and asks again
  // (M7 review). The second press is refused, naming the bill.
  const typedIds = lines.filter((l) => !l.onEtyme).map((l) => l.billId)
  const sentIds = lines.filter((l) => l.onEtyme).map((l) => l.billId)
  const run = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payment-run:${companyId}`}))`
    const taken = await tx.paymentRunItem.findFirst({
      where: {
        run: { status: { in: ['DRAFT', 'APPROVED'] } },
        OR: [{ vendorBillId: { in: typedIds } }, { invoiceId: { in: sentIds } }],
      },
      select: { vendorBill: { select: { number: true } }, invoice: { select: { number: true } } },
    })
    if (taken) return { taken: taken.vendorBill?.number ?? taken.invoice?.number ?? 'One invoice receipt' }
    return tx.paymentRun.create({
    data: {
      companyId,
      currency: proposed.currency,
      status: 'DRAFT',
      scheduledFor,
      nextRunDate,
      totalCents: total,
      createdById: realPersonId(caller),
      items: {
        create: lines.map((l) => ({
          ...(l.onEtyme ? { invoiceId: l.billId } : { vendorBillId: l.billId }),
          amountCents: l.amountCents,
          remittance: adviceByVendor.get(l.vendorCompanyId) ?? null,
        })),
      },
    },
    select: {
      id: true, currency: true, status: true, scheduledFor: true, totalCents: true,
      items: { select: { id: true, vendorBillId: true, invoiceId: true, amountCents: true } },
    },
    })
  })
  if ('taken' in run) {
    return NextResponse.json(
      {
        error: {
          code: 'ALREADY_IN_A_RUN',
          message: `${run.taken} went into another run a moment ago, so this run was not assembled. Open Payment runs again to see it.`,
        },
      },
      { status: 422 }
    )
  }

  return NextResponse.json(
    {
      data: {
        run,
        advice,
        note:
          `Draft run of ${lines.length} invoice receipt${lines.length === 1 ? '' : 's'} in ` +
          `${proposed.currency}. It releases nothing until somebody other than you ` +
          `approves it — one person who can both assemble and release a payment file is ` +
          `the entire control on money leaving the building.`,
      },
    },
    { status: 201 }
  )
}

/** PATCH — approve a draft, or mark an approved run paid. */
export async function PATCH(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const notStaff = staffOnly(caller, 'Payment runs')
  if (notStaff) return notStaff
  if (!caller.company) {
    return NextResponse.json(
      { error: { code: 'NO_COMPANY', message: 'A payment run belongs to whoever pays' } },
      { status: 403 }
    )
  }
  if (!hasPermission(caller.permissions, 'payments.record')) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: refusalFor(caller, { doing: 'Releasing a payment run', needs: 'payments.record' }) } },
      { status: 403 }
    )
  }

  const companyId = caller.company.id
  const body = await request.json().catch(() => ({}))
  const id = String(body.id ?? '')
  const action = String(body.action ?? '')

  if (action === 'confirm') {
    const done = await confirmRunPayments(caller, companyId, body)
    return NextResponse.json(done.body, { status: done.status })
  }

  if (!id || !['approve', 'pay', 'cancel'].includes(action)) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION',
          message: 'Which run, and one of approve, pay or cancel?',
          field: id ? 'action' : 'id',
        },
      },
      { status: 422 }
    )
  }

  const run = await prisma.paymentRun.findUnique({
    where: { id },
    select: {
      id: true, companyId: true, status: true, currency: true, createdById: true,
      scheduledFor: true, totalCents: true,
      items: { select: RUN_ITEM_SOURCE_SELECT },
    },
  })
  if (!run || run.companyId !== companyId) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'No such payment run here' } },
      { status: 404 }
    )
  }

  const personId = realPersonId(caller)

  if (action === 'cancel') {
    if (run.status === 'PAID') {
      return NextResponse.json(
        {
          error: {
            code: 'ALREADY_PAID',
            message:
              'The money has gone. Cancelling the run would not bring it back — record a ' +
              'refund or a credit from the supplier instead.',
          },
        },
        { status: 422 }
      )
    }
    // A line this run already paid is money gone: the run is not cancelled
    // over it, and the refusal names each one. Paid by this run reads as
    // the receipt paid past what it owed when the run was assembled.
    // A typed-in receipt or a bill sent through Etyme, read one way.
    const paidHere = await runItemSources(run.items)
    const gone = paidHere
      .filter((i) => i.paidCents > i.totalCents - i.amountCents)
      .map((i) => `${i.vendorName}’s invoice ${i.number}`)
    if (gone.length > 0) {
      return NextResponse.json(
        {
          error: {
            code: 'ALREADY_PAID',
            message:
              `${gone.join(', ')} ${gone.length === 1 ? 'is' : 'are'} already paid from this run, so the run is not cancelled. ` +
              'Record a refund or a credit from the supplier for money that should come back.',
          },
        },
        { status: 422 }
      )
    }
    // Conditional on the state it was read in: a cancel that races a
    // confirmation never lands over a run that has just paid.
    const cancelled = await prisma.paymentRun.updateMany({
      where: { id, status: { in: ['DRAFT', 'APPROVED'] } },
      data: { status: 'CANCELLED' },
    })
    if (cancelled.count !== 1) {
      return NextResponse.json(
        { error: { code: 'ALREADY_PAID', message: 'This run was paid or changed while this was read. Open it again to see where it stands.' } },
        { status: 409 }
      )
    }
    return NextResponse.json({
      data: { id, status: 'CANCELLED', note: 'Cancelled. Every invoice receipt in it is payable again.' },
    })
  }

  if (action === 'approve') {
    const verdict = mayApproveRun(
      { status: run.status, createdById: run.createdById },
      personId ?? '',
      approverSays(caller.company.kind as CompanyKind),
    )
    if (!verdict.ok) {
      return NextResponse.json(
        { error: { code: 'SEGREGATION', message: verdict.says } },
        { status: 422 }
      )
    }
    // Approving a run is an act that pays, so it waits for a verified Owner
    // like the release does (founder, 2026-11-11; Layer 7 money review,
    // 2026-11-16), in the gate's own sentence, logged before it is said.
    const approveOwner = await needsVerifiedOwnerAt(companyId, 'PAY')
    if (!approveOwner.ok) {
      await logPaymentRefused({ companyId, byPersonId: personId, door: 'RUN_APPROVE', why: 'OWNER_NOT_VERIFIED', says: approveOwner.says, runId: run.id })
      return NextResponse.json(gateRefusal(approveOwner), { status: 403 })
    }
    // A fresh second check for this run, by the approver, spent once
    // (record 86; WBS M6). Refused, never approved without it.
    if (!runCheckOffered()) {
      await logPaymentRefused({ companyId, byPersonId: personId, door: 'RUN_APPROVE', why: 'SECOND_CHECK', says: RUN_CHECK_SAYS.notOffered, runId: run.id })
      return NextResponse.json({ error: { code: 'NOT_READY', message: RUN_CHECK_SAYS.notOffered } }, { status: 503 })
    }
    if (!body.proof) {
      return NextResponse.json(
        { error: { code: 'SECOND_CHECK', message: RUN_CHECK_SAYS.needed, act: PAYMENT_RUN_ACT, subjectId: run.id } },
        { status: 403 }
      )
    }
    const spent = await spendCheck({ proof: body.proof, personId: personId!, companyId, act: PAYMENT_RUN_ACT as CheckAct, subjectId: run.id })
    if (!spent.ok) {
      await logPaymentRefused({ companyId, byPersonId: personId, door: 'RUN_APPROVE', why: 'SECOND_CHECK', says: spent.says, runId: run.id })
      return NextResponse.json({ error: { code: spent.code, message: spent.says } }, { status: spent.status })
    }
    const passedId = spent.check.passedId
    const [passed, spentRow, holder] = await Promise.all([
      prisma.securityEvent.findUnique({ where: { id: passedId }, select: { id: true, event: true, actorPersonId: true, targetKind: true, targetId: true, at: true } }),
      prisma.securityEvent.findUnique({ where: { id: `used_${passedId}` }, select: { event: true, targetKind: true, targetId: true } }),
      prisma.paymentRun.findFirst({ where: { secondCheckEventId: passedId }, select: { id: true } }),
    ])
    const now = new Date()
    const checked = checkApprovesRun({ runId: run.id, approverId: personId!, passed, spent: spentRow, heldByRunId: holder?.id ?? null, now })
    if (!checked.ok) {
      await logPaymentRefused({ companyId, byPersonId: personId, door: 'RUN_APPROVE', why: 'SECOND_CHECK', says: checked.says, runId: run.id })
      return NextResponse.json({ error: { code: 'SECOND_CHECK', message: checked.says } }, { status: 403 })
    }
    // Conditional on the run still being the draft that was read.
    const approved = await prisma.paymentRun.updateMany({
      where: { id, status: 'DRAFT' },
      data: { status: 'APPROVED', approvedById: personId, approvedAt: now, secondCheckEventId: passedId },
    })
    if (approved.count !== 1) {
      return NextResponse.json(
        { error: { code: 'INVALID_STATE', message: 'This run was approved, cancelled or changed while this was read. Open it again to see where it stands.' } },
        { status: 409 }
      )
    }
    const updated = { id, status: 'APPROVED', totalCents: run.totalCents, currency: run.currency }
    return NextResponse.json({
      data: {
        run: updated,
        note:
          `Approved by somebody other than whoever assembled it, after a fresh second check. Nothing is paid until the ` +
          `run is marked paid — approval is a decision, not a transfer.`,
      },
    })
  }

  // action === 'pay'
  if (run.status !== 'APPROVED') {
    return NextResponse.json(
      {
        error: {
          code: 'NOT_APPROVED',
          message:
            `This run is ${run.status.toLowerCase()}. Money leaves on an approved run and ` +
            `on nothing else.`,
        },
      },
      { status: 422 }
    )
  }

  // "Mark it paid" says what the confirmation says: the payer's reference
  // and the day the money left (the founder, 2026-11-12). A press without
  // them is refused in a sentence naming the field, which the row draws.
  const reference = String(body.reference ?? '').trim()
  const paidOn = String(body.paidOn ?? body.paidAt ?? '').trim().slice(0, 10)
  if (!reference) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', field: 'reference', message: 'Enter the reference your bank or payment system gave this payment, then mark it paid.' } },
      { status: 422 }
    )
  }
  if (!paidOn) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', field: 'paidOn', message: 'Enter the day the money left, then mark it paid.' } },
      { status: 422 }
    )
  }
  // The proof rule (founder, 2026-11-11): a company formed under it releases
  // no money to a firm until it has a verified Owner, in the gate's own
  // sentence naming the step. Before any write.
  const owner = await needsVerifiedOwnerAt(companyId, 'PAY')
  // Every rule's refusal of the release is kept before it is said.
  const refusedRelease = (why: 'MATCH_FAILED' | 'BANK_NOT_CHECKED' | 'OWNER_NOT_VERIFIED', says: string) =>
    logPaymentRefused({ companyId, byPersonId: personId, door: 'RUN_RELEASE', why, says, runId: run.id })
  if (!owner.ok) {
    await refusedRelease('OWNER_NOT_VERIFIED', owner.says)
    return NextResponse.json(gateRefusal(owner), { status: 403 })
  }

  // ── Checked again at the moment money leaves ────────────────────────
  //
  // A run approved on Monday and released on Friday pays Friday's facts.
  // One receipt that no longer passes stops the release, named, rather
  // than leaving the run to pay part of a file somebody approved whole:
  // cancel the run, and the next one leaves that receipt out with why.
  //
  // And no money to a firm whose bank details nobody checked: the same
  // gate, read once per receipt, its bank hold told in the bank's own
  // words (the setup checklist's Bank details step), never as a receipt
  // that fails the check. Each sentence is the one the receipt's own Pay
  // and the confirmation say, for this reader. Never payroll: a run pays
  // firms only.
  const stopped: string[] = []
  const unchecked: string[] = []
  for (const i of await runItemSources(run.items)) {
    const gate = await gateForRunItem(i, personId)
    if (!gate || gate.ok) continue
    if (gate.code === 'BANK_NOT_CHECKED') {
      if (!unchecked.includes(gate.says)) unchecked.push(gate.says)
    } else stopped.push(gate.says)
  }
  if (stopped.length > 0) {
    const message =
      `This run is not released: ${stopped.length === 1 ? 'one invoice receipt in it' : `${stopped.length} invoice receipts in it`} ` +
      `no longer ${stopped.length === 1 ? 'passes' : 'pass'} the three-way check. ${stopped.join(' ')} ` +
      `Cancel the run and assemble it again.`
    await refusedRelease('MATCH_FAILED', message)
    return NextResponse.json({ error: { code: 'MATCH_FAILED', message } }, { status: 422 })
  }
  if (unchecked.length > 0) {
    const message = `This run is not released. ${unchecked.join(' ')} Cancel the run and assemble it again without them, or check their details first.`
    await refusedRelease('BANK_NOT_CHECKED', message)
    return NextResponse.json({ error: { code: 'BANK_NOT_CHECKED', step: 'BANK', message } }, { status: 409 })
  }

  // Every line through the one write a run's line makes, and every supplier
  // paid told once, exactly as a confirmation typed for the whole run does:
  // "Mark it paid" is that confirmation, with one reference and one day.
  const done = await confirmRunPayments(caller, companyId, { id, reference, paidOn })
  return NextResponse.json(done.body, { status: done.status })
}

// ── Shared loading ────────────────────────────────────────────────────

async function loadPayable(companyId: string) {
  const [bills, liveRuns] = await Promise.all([
    prisma.vendorBill.findMany({
      where: { companyId, status: { notIn: ['CANCELLED'] } },
      select: {
        id: true, number: true, currency: true, totalCents: true, paidCents: true,
        dueAt: true, status: true, buyContractId: true, periodStart: true, periodEnd: true,
        paymentBlockReason: true, paymentBlockReleasedAt: true,
        vendorCompany: { select: { id: true, name: true } },
        paymentRunItems: {
          where: { run: { status: { in: ['DRAFT', 'APPROVED'] } } },
          select: { runId: true },
        },
      },
      orderBy: { dueAt: 'asc' },
      take: 5_000,
    }),
    prisma.paymentRun.findMany({
      where: { companyId },
      select: {
        id: true, currency: true, status: true, scheduledFor: true, paidAt: true,
        totalCents: true, createdById: true, approvedById: true, approvedAt: true, secondCheckEventId: true,
        items: { select: ADVICE_ITEM_SELECT, orderBy: { id: 'asc' } },
        createdBy: { select: { name: true } },
        approvedBy: { select: { name: true } },
        _count: { select: { items: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
  ])

  // A week the payer has not accepted keeps the invoice over it out of
  // every run. Asked only of what a run could otherwise pay — approved,
  // with something left owing, against a buy contract and a period.
  // Received or approved: the match is the approval (CLAUDE.md, "No
  // approved-for-payment status exists or is added"), so a received receipt
  // that passes the one gate is payable without a separate Approve.
  const askable = (status: string) => status === 'APPROVED' || status === 'RECEIVED'
  const notAccepted = new Map<string, string>()
  for (const b of bills) {
    if (!askable(b.status) || b.totalCents - b.paidCents <= 0) continue
    if (!b.buyContractId || !b.periodStart || !b.periodEnd) continue
    const book = await payersBook({
      buyContractId: b.buyContractId, periodStart: b.periodStart, periodEnd: b.periodEnd, then: 'pay',
    })
    if (book && book.waiting.length > 0) notAccepted.set(b.id, book.notAccepted)
  }

  // And the one gate a payment asks (lib/money/keyed-receipt): approved
  // once is not payable for ever. A receipt whose order has since filled,
  // or whose week another receipt was paid for, is left out with why.
  const refused = new Map<string, string>()
  const matched = new Set<string>()
  for (const b of bills) {
    if (!askable(b.status) || b.totalCents - b.paidCents <= 0 || notAccepted.has(b.id)) continue
    const gate = await mayPayKeyedReceipt(b.id)
    if (gate && !gate.ok) refused.set(b.id, gate.says)
    else if (gate?.ok) matched.add(b.id)
  }

  const payable: PayableBill[] = bills.map((b) => ({
    notAccepted: notAccepted.get(b.id) ?? null,
    refused: refused.get(b.id) ?? null,
    matched: matched.has(b.id),
    id: b.id,
    number: b.number,
    vendorCompanyId: b.vendorCompany.id,
    vendorName: b.vendorCompany.name,
    currency: b.currency,
    totalCents: b.totalCents,
    paidCents: b.paidCents,
    dueAt: b.dueAt,
    status: b.status,
    inRunId: b.paymentRunItems[0]?.runId ?? null,
    // Record 205 item 1: a payment block set by invoice verification, until a person releases it.
    blocked: b.paymentBlockReason && !b.paymentBlockReleasedAt ? b.paymentBlockReason : null,
  }))
  payable.push(...(await onEtymeReceipts(companyId)))

  // A paid run says who confirmed it, when, and the payer's reference,
  // read from the payment rows its confirmation wrote, so a reload keeps
  // what the person who brought the file back saw.
  const paidIds = liveRuns.filter((r) => r.status === 'PAID').map((r) => r.id)
  const confirmations = paidIds.length === 0 ? [] : await prisma.payment.findMany({
    where: {
      payerCompanyId: companyId,
      method: 'PAYMENT_RUN',
      OR: [
        { vendorBill: { paymentRunItems: { some: { runId: { in: paidIds } } } } },
        { invoice: { paymentRunItems: { some: { runId: { in: paidIds } } } } },
      ],
    },
    select: {
      reference: true, appliedAt: true,
      appliedBy: { select: { name: true } },
      vendorBill: { select: { paymentRunItems: { where: { runId: { in: paidIds } }, select: { runId: true } } } },
      invoice: { select: { paymentRunItems: { where: { runId: { in: paidIds } }, select: { runId: true } } } },
    },
    take: 5_000,
  })
  const byRun = new Map<string, { appliedAt: Date | null; appliedByName: string | null; reference: string | null }[]>()
  for (const p of confirmations) {
    for (const i of [...(p.vendorBill?.paymentRunItems ?? []), ...(p.invoice?.paymentRunItems ?? [])]) {
      const list = byRun.get(i.runId) ?? []
      list.push({ appliedAt: p.appliedAt, appliedByName: p.appliedBy?.name ?? null, reference: p.reference })
      byRun.set(i.runId, list)
    }
  }
  const runs = await Promise.all(liveRuns.map(async (r) => ({
    ...r,
    items: await adviceItems(r.items),
    confirmed: r.status === 'PAID' ? confirmedLine(r.id, byRun.get(r.id) ?? []) : null,
  })))

  return { payable, runs }
}

/**
 * The bills suppliers sent this company through Etyme (record 205 item 2,
 * walk step 13): each an open item in the proposal beside the typed-in
 * ones, through the one gate (`mayPayInvoiceReceipt`), which also holds
 * one whose bank nobody confirmed. Submitted and not paid; the gate says
 * the rest.
 */
async function onEtymeReceipts(companyId: string): Promise<PayableBill[]> {
  const rows = await prisma.invoice.findMany({
    where: {
      status: { notIn: ['DRAFT', 'ISSUED', 'CANCELLED', 'VOID', 'PAID'] },
      OR: [
        { payerId: companyId },
        { engagement: { msa: { clientId: companyId } } },
        { workOrder: { issuedById: companyId } },
        { invoiceLines: { some: { sellContract: { clientCompanyId: companyId } } } },
      ],
    },
    select: {
      id: true, number: true, currency: true, total: true, paid: true, dueAt: true,
      creditNotes: { select: { amount: true, appliedAt: true } },
      paymentRunItems: { where: { run: { status: { in: ['DRAFT', 'APPROVED'] } } }, select: { runId: true } },
    },
    orderBy: { dueAt: 'asc' },
    take: 5_000,
  })
  const out: PayableBill[] = []
  for (const r of rows) {
    // Who it is between, by the same cascade the payment gate reads.
    const parties = await receiptParties(r.id)
    if (!parties || parties.client.id !== companyId) continue
    const vendor = parties.vendor
    const gate = await mayPayInvoiceReceipt(r.id)
    out.push({
      id: r.id, number: r.number, vendorCompanyId: vendor.id, vendorName: vendor.name,
      // Minor units by the currency's own exponent, after applied credit notes (M1; M7 review).
      currency: r.currency,
      totalCents: owedAfterCredits({ totalMinor: minorFromWhole(r.total, r.currency), paidMinor: 0, creditedMinor: appliedCreditsMinor(r.creditNotes, r.currency) }).netMinor,
      paidCents: minorFromWhole(r.paid, r.currency),
      dueAt: r.dueAt, status: 'RECEIVED', onEtyme: true,
      inRunId: r.paymentRunItems[0]?.runId ?? null,
      matched: !!gate?.ok, refused: gate && !gate.ok ? gate.says : gate ? null : 'This bill could not be read, so it is not paid.',
    })
  }
  return out
}
