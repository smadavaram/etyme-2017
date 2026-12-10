import { accountingSettingsFor } from '@/lib/money/accounting-settings-db'
import { getCallerContext, realPersonId } from '@/lib/api-context'
import { needsVerifiedOwnerAt } from '@/lib/owner-proof'
import { prisma } from '@/lib/db'
import { RUN_ITEM_SOURCE_SELECT, runItemSources, gateForRunItem, type RunItemSource } from '@/lib/money/run-item-source'
import { recordInvoicePayment, emitInvoicePaid } from '@/lib/money/invoice-payment'
import { confirmRun, readConfirmBody, type RunLineFacts } from '@/lib/money/run-confirm'
import { recordKeyedPayment } from '@/lib/money/keyed-payment'
import { logPaymentRefused } from '@/lib/money/payment-refused'
import { paymentReference } from '@/lib/money/run-file'
import { tellPaidOrReport, toldSays } from '@/lib/money/paid-notice'
import { reportError } from '@/lib/alerts'
import { remittanceAdvice } from '@/lib/ap-delay'
import { receiptParties } from '@/lib/money/payee-bank'
import { releasedWithCheck } from '@/lib/money/payment-run-check'

/**
 * The confirmation from the payer's own system, as one function the
 * payment-runs route and the invoice-lines answer both call, so there is
 * one way to mark a receipt paid from a confirmation (Layer 9, slice 3).
 * Moved unchanged from the payment-runs route; it returns the status and
 * the body and the route wraps them.
 */
type CallerCtx = NonNullable<Awaited<ReturnType<typeof getCallerContext>>['caller']>

export async function confirmRunPayments(
  caller: CallerCtx,
  companyId: string,
  body: Record<string, unknown>,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const read = readConfirmBody(body)
  if (!read.ok) {
    return { status: 422, body: { error: { code: 'VALIDATION', message: read.says, field: read.field } } }
  }
  const personId = realPersonId(caller)
  if (!personId) {
    return { status: 403, body: { error: { code: 'FORBIDDEN', message: 'A payment is recorded by a person, and this request names none.' } } }
  }
  // Nothing is marked paid on an approved run that has no fresh second check behind it (WBS M6).
  const held = await prisma.paymentRun.findUnique({
    where: { id: read.runId },
    select: { companyId: true, status: true, createdById: true, approvedById: true, approvedAt: true, secondCheckEventId: true },
  })
  if (held && held.companyId === companyId) {
    const released = releasedWithCheck(held)
    if (!released.ok) {
      await logPaymentRefused({ companyId, byPersonId: personId, door: 'RUN_CONFIRM', why: 'SECOND_CHECK', says: released.says, runId: read.runId })
      return { status: 422, body: { error: { code: 'NOT_APPROVED', message: released.says } } }
    }
  }
  // In a client's program the payer is the client, whose book this is, and the
  // person acts as the office's seat there. The record names both (`seatMayPay`
  // in `lib/money/seated-books` decided whether the seat's role may pay at all).
  const seated = caller.company!.id !== companyId
  const payerName = seated
    ? (await prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }))?.name ?? caller.company!.name
    : caller.company!.name
  const appliedByName = seated ? `${caller.person.name} (seat of ${caller.company!.name})` : caller.person.name

  let runCurrency = ''
  // The supplier is told the moment its line commits, line by line, so a
  // failure on a later line never leaves an earlier payment untold: a
  // retry refuses that line as already paid and would never tell it.
  const told = new Map<string, number>()
  const paidAts: Date[] = []
  // A receipt the payment gate refuses today, read once per line.
  const gateRefused = new Map<string, { says: string; code: string }>()
  const lineOf = new Map<string, { billId: string; number: string }>()
  // Which kind of document each line pays: typed in, or sent through Etyme.
  const kindOf = new Map<string, RunItemSource['kind']>()
  const vendorPath = (await accountingSettingsFor(companyId)).paymentPath.VENDOR
  let result: Awaited<ReturnType<typeof confirmRun>>
  try {
    result = await confirmRun(
      {
        ownerGate: async () => {
          const g = await needsVerifiedOwnerAt(companyId, 'PAY')
          return g.ok ? { ok: true } : { ok: false, says: g.says, href: g.href }
        },
        loadRun: async () => {
          const run = await prisma.paymentRun.findUnique({
            where: { id: read.runId },
            select: {
              id: true, companyId: true, status: true, currency: true,
              items: { select: RUN_ITEM_SOURCE_SELECT, orderBy: { id: 'asc' } },
            },
          })
          if (!run || run.companyId !== companyId) return null
          runCurrency = run.currency
          const sources = await runItemSources(run.items)
          for (const src of sources) {
            lineOf.set(paymentReference(src.runItemId), { billId: src.billId, number: src.number })
            kindOf.set(src.billId, src.kind)
          }
          const lines: RunLineFacts[] = sources.map((src) => ({
            runItemId: src.runItemId,
            billId: src.billId,
            number: src.number,
            vendorName: src.vendorName,
            vendorCompanyId: src.vendorCompanyId,
            amountCents: src.amountCents,
            currency: src.currency,
            totalCents: src.totalCents,
            paidCents: src.paidCents,
            status: src.status,
            receivedAt: src.receivedAt,
          }))
          return { id: run.id, status: run.status, currency: run.currency, lines }
        },
        gateSays: async (billId) => {
          const gate = await gateForRunItem({ kind: kindOf.get(billId) ?? 'RECEIPT', billId }, personId)
          if (!gate) return 'This invoice receipt could not be read, so it is not marked paid.'
          if (!gate.ok) gateRefused.set(billId, { says: gate.says, code: gate.code })
          return gate.ok ? null : gate.says
        },
        pay: async (row) => {
          // A bill the supplier sent through Etyme is paid by the one write
          // for such bills, as this run's line (decision 205 item 2).
          if (kindOf.get(row.billId) === 'ON_ETYME') {
            const inv = await prisma.$transaction((tx) =>
              recordInvoicePayment(tx, {
                invoiceId: row.billId,
                amountCents: row.amountCents,
                method: 'PAYMENT_RUN',
                reference: row.payerReference,
                appliedById: personId,
                onBooksOf: companyId,
                recordedBy: { companyId: caller.company!.id, companyName: caller.company!.name, personName: appliedByName },
                reason: `Paid in payment run ${read.runId} (${paymentReference(row.runItemId)}), recorded by ${appliedByName} at ${payerName}`,
                run: { runItemId: row.runItemId, path: vendorPath, paidAt: row.paidAt },
              })
            )
            if (!inv.ok) return { ok: false, says: inv.says }
            paidAts.push(row.paidAt)
            // The event once; the supplier told once, counted for the answer.
            await emitInvoicePaid({ ...inv, notice: null }).catch((e) => reportError('Emitting a payment run line paid', e))
            told.set(inv.payment.id, inv.notice ? await tellPaidOrReport(inv.notice, 'a payment run line paid') : 0)
            return { ok: true, paymentId: inv.payment.id }
          }
          const out = await prisma.$transaction((tx) =>
            recordKeyedPayment(tx, {
              billId: row.billId,
              payerCompanyId: companyId,
              payerName,
              vendorCompanyId: row.vendorCompanyId,
              vendorName: row.vendorName,
              number: row.number,
              currency: row.currency,
              amountCents: row.amountCents,
              expectPaidCents: row.expectPaidCents,
              paidAt: row.paidAt,
              payerReference: row.payerReference,
              etymeReference: paymentReference(row.runItemId),
              runId: read.runId,
              runItemId: row.runItemId,
              path: vendorPath,
              appliedById: personId,
              appliedByName,
            })
          )
          if (out.ok) {
            paidAts.push(row.paidAt)
            told.set(out.paymentId, await tellPaidOrReport(out.notice, 'a payment run line paid'))
          }
          return out
        },
      },
      read.by === 'FILE' ? { by: 'FILE', csv: read.csv } : { by: 'TYPED', reference: read.reference, paidOn: read.paidOn }
    )
  } finally {
    // The run is paid once every line in it is, even where a later line
    // failed: what committed is on the run.
    if (paidAts.length > 0) {
      const left = await prisma.paymentRunItem.count({
        where: {
          runId: read.runId,
          OR: [
            { vendorBill: { status: { notIn: ['PAID', 'CANCELLED'] } } },
            { invoice: { status: { notIn: ['PAID', 'CANCELLED', 'VOID'] } } },
          ],
        },
      })
      if (left === 0) {
        const last = paidAts.reduce((d, x) => (x > d ? x : d), paidAts[0])
        const flipped = await prisma.paymentRun.updateMany({ where: { id: read.runId, status: 'APPROVED' }, data: { status: 'PAID', paidAt: last } })
        // The advice kept on each line is what the supplier is sent: it
        // now says the day the confirmation paid, not the scheduled day.
        if (flipped.count === 1) {
          await rewriteAdvice(read.runId, last, payerName).catch((e) => reportError('Rewriting a paid run’s remittance advice', e))
        }
      }
    }
  }

  if (!result.ok) {
    if (result.code === 'OWNER_NOT_VERIFIED') {
      await logPaymentRefused({ companyId, byPersonId: personId, door: 'RUN_CONFIRM', why: 'OWNER_NOT_VERIFIED', says: result.says, runId: read.runId })
    }
    return { status: result.status, body: { error: { code: result.code, message: result.says, ...(result.href ? { href: result.href } : {}) } } }
  }

  // A row the payment gate refused (the three-way check or the bank) is
  // kept before the answer goes; a row refused for its own figures is the
  // file being read, and the one write keeps its own refusals.
  for (const r of result.refused) {
    const line = r.reference ? lineOf.get(r.reference) : undefined
    const gate = line ? gateRefused.get(line.billId) : undefined
    if (!line || !gate || !r.says.endsWith(gate.says)) continue
    await logPaymentRefused({
      companyId, byPersonId: personId, door: 'RUN_CONFIRM',
      why: gate.code === 'BANK_NOT_CHECKED' ? 'BANK_NOT_CHECKED' : 'MATCH_FAILED',
      says: r.says, vendorBillId: line.billId, runId: read.runId, number: line.number,
    })
  }

  return {
    status: 200,
    body: {
    data: {
      runId: read.runId,
      currency: runCurrency,
      paid: result.paid.map((p) => ({
        reference: paymentReference(p.runItemId), number: p.number, vendorName: p.vendorName,
        amountMinor: p.amountCents, currency: p.currency, paidOn: p.paidAt.toISOString().slice(0, 10),
        payerReference: p.payerReference, paymentId: p.paymentId,
        suppliersTold: told.get(p.paymentId) ?? 0,
      })),
      refused: result.refused,
      says:
        result.says +
        (result.paid.length > 0
          ? ` ${toldSays(result.paid.map((p) => ({ vendorName: p.vendorName, told: told.get(p.paymentId) ?? 0 })))}`
          : ''),
    },
    },
  }
}

// ── A paid run's advice ───────────────────────────────────────────────

/** A run line as its advice reads it: what it paid, to whom, by which document. */
export type AdviceItem = {
  billId: string
  amountCents: number
  bill: { number: string; dueAt: Date; vendorCompany: { id: string; name: string } }
}

/** The advice select for a run's lines: a typed-in receipt or a bill sent through Etyme. */
export const ADVICE_ITEM_SELECT = {
  id: true, vendorBillId: true, invoiceId: true, amountCents: true,
  vendorBill: { select: { number: true, dueAt: true, vendorCompany: { select: { id: true, name: true } } } },
  invoice: { select: { id: true, number: true, dueAt: true } },
} as const

type AdviceRow = {
  id: string
  vendorBillId: string | null
  invoiceId: string | null
  amountCents: number
  vendorBill: { number: string; dueAt: Date; vendorCompany: { id: string; name: string } } | null
  invoice: { id: string; number: string; dueAt: Date } | null
}

/** Each line in the advice's shape; a sent bill's supplier read by the payment gate's own cascade. */
export async function adviceItems<T extends AdviceRow>(rows: T[]): Promise<(AdviceItem & { id: string })[]> {
  const out: (AdviceItem & { id: string })[] = []
  for (const r of rows) {
    if (r.vendorBill && r.vendorBillId) {
      out.push({ id: r.id, billId: r.vendorBillId, amountCents: r.amountCents, bill: r.vendorBill })
    } else if (r.invoice) {
      const parties = await receiptParties(r.invoice.id)
      if (!parties) continue
      out.push({
        id: r.id, billId: r.invoice.id, amountCents: r.amountCents,
        bill: { number: r.invoice.number, dueAt: r.invoice.dueAt, vendorCompany: parties.vendor },
      })
    }
  }
  return out
}

type RunWithItems = {
  currency: string
  scheduledFor: Date
  paidAt: Date | null
  items: AdviceItem[]
}

/** The advice's input for a run, dated by its confirmation where it paid. */
export function paidRunAdvice(run: RunWithItems) {
  return {
    currency: run.currency,
    scheduledFor: run.scheduledFor,
    paidOn: run.paidAt,
    lines: run.items.map((i) => ({
      billId: i.billId,
      billNumber: i.bill.number,
      vendorCompanyId: i.bill.vendorCompany.id,
      vendorName: i.bill.vendorCompany.name,
      amountCents: i.amountCents,
      dueAt: i.bill.dueAt,
    })),
  }
}

/** Each line's kept advice, written again once the run is confirmed paid. */
async function rewriteAdvice(runId: string, paidOn: Date, payerName: string) {
  const run = await prisma.paymentRun.findUnique({
    where: { id: runId },
    select: { currency: true, scheduledFor: true, paidAt: true, items: { select: ADVICE_ITEM_SELECT } },
  })
  if (!run) return
  const items = await adviceItems(run.items)
  const advice = remittanceAdvice({ ...paidRunAdvice({ ...run, items }), paidOn }, payerName)
  const byVendor = new Map(advice.map((a) => [a.vendorCompanyId, a.text]))
  for (const i of items) {
    const text = byVendor.get(i.bill.vendorCompany.id)
    if (text) await prisma.paymentRunItem.update({ where: { id: i.id }, data: { remittance: text } })
  }
}
