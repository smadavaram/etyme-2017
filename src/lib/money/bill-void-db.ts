/**
 * Voiding a sent bill against the database. The arithmetic and every
 * refusal are in `lib/money/bill-void`; this reads the bill, asks it,
 * and writes the void in one transaction:
 *
 *   - one CreditNote for the whole total, applied now, posted to the
 *     bill's own period, with one CreditNoteLine per week, expense and
 *     milestone it released;
 *   - the bill's lines deleted and the bill marked VOID (number and total
 *     kept: it is the customer's document too);
 *   - an expense it carried back to approved and unbilled, a milestone
 *     back to accepted, and a week's overtime answer unstamped unless
 *     another live bill still carries that week;
 *   - an INVOICE_VOIDED row saying who voided it and why.
 *
 * Nothing is booked to the journal. Raising or sending a bill books
 * nothing (revenue was booked when the week was signed, and stays
 * earned), so a void that releases the lines to be billed again is no
 * revenue given up. A credit note that concedes money is booked by the
 * credit-note route, not here.
 *
 * The bill row is locked first, so a credit note issued at the same
 * moment waits and then finds the bill void (the credit-note route locks
 * the same row). A bill whose only tie to its two firms is its lines is
 * refused: deleting the lines would leave nobody able to read the void.
 */

import { reverseBooking, billReceivedKey } from '@/lib/money/ledger-events'
import { prisma } from '@/lib/db'
import { invoicesRaisedBy } from '@/lib/money/invoice-parties'
import { fromPrismaDecimal, wholeForColumn } from '@/lib/money'
import { amount } from '@/lib/money-display'
import { closeOvertaken } from '@/lib/twin/ledger'
import { voidVerdict } from '@/lib/money/bill-void'

export type VoidResult =
  | { ok: true; number: string; creditNoteId: string; amountMinor: number; currency: string; released: number; says: string }
  | { ok: false; status: 404 | 409 | 422; code: string; says: string; field?: string }

const READ = {
  id: true, number: true, status: true, workOrderId: true, engagement: { select: { msaId: true } }, currency: true, total: true, paid: true, issuedAt: true, periodEnd: true,
  invoiceLines: { select: { timesheetId: true, expenseId: true, milestoneId: true, orderChargeId: true, sellContractId: true, amountCents: true, taxAmountCents: true } },
  _count: { select: { payments: true, creditNotes: true } },
} as const

export async function voidBill(a: {
  invoiceId: string
  companyId: string
  by: { personId: string | null; name: string }
  reasonCode: string
  note: string | null
  now?: Date
}): Promise<VoidResult> {
  const now = a.now ?? new Date()
  const found = await prisma.invoice.findFirst({ where: { id: a.invoiceId, ...invoicesRaisedBy(a.companyId) }, select: { id: true } })
  if (!found) return { ok: false, status: 404, code: 'NOT_FOUND', says: 'No such bill of yours. A bill is voided by the firm that raised it.' }

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${a.invoiceId} FOR UPDATE`
      const inv = await tx.invoice.findUniqueOrThrow({ where: { id: a.invoiceId }, select: READ })
      if (!inv.engagement.msaId && !inv.workOrderId) {
        throw new Refused({
          ok: false, status: 422, code: 'NO_PARTIES',
          says: `Bill ${inv.number} names no agreement and no order, so once voided nobody could read it. Issue a credit note against it instead.`,
        })
      }
      const verdict = voidVerdict({
        number: inv.number, status: inv.status, currency: inv.currency,
        totalMinor: fromPrismaDecimal(inv.total, inv.currency).minor,
        paidMinor: fromPrismaDecimal(inv.paid, inv.currency).minor,
        paymentCount: inv._count.payments, creditNoteCount: inv._count.creditNotes,
        lines: inv.invoiceLines, reasonCode: a.reasonCode, note: a.note,
      })
      if (!verdict.ok) throw new Refused(verdict)


      // Status moves only from where it was read: a payment recorded a
      // moment ago moves the bill and this refuses.
      const moved = await tx.invoice.updateMany({ where: { id: inv.id, status: inv.status, paid: inv.paid }, data: { status: 'VOID' } })
      if (moved.count !== 1) throw new Refused({ ok: false, status: 409, code: 'INVALID_STATE', says: `Bill ${inv.number} changed a moment ago. Open it again before voiding it.` })

      const credit = await tx.creditNote.create({
        data: {
          invoiceId: inv.id,
          amount: wholeForColumn(verdict.amountMinor, inv.currency),
          reasonCode: verdict.reasonCode,
          note: a.note,
          appliedAt: now,
          createdById: a.by.personId,
          lines: { create: verdict.release },
        },
        select: { id: true },
      })

      const timesheetIds = [...new Set(verdict.release.map((l) => l.timesheetId).filter((x): x is string => !!x))]
      const expenseIds = verdict.release.map((l) => l.expenseId).filter((x): x is string => !!x)
      const milestoneIds = verdict.release.map((l) => l.milestoneId).filter((x): x is string => !!x)

      // A one-time charge the bill carried is released with its line: the credit note corrects it, and it may be billed again.
      const chargeIds = inv.invoiceLines.map((l) => l.orderChargeId).filter((x): x is string => !!x)
      // The bill's revenue entry comes off the books by a reversal, never an
      // edit (record 196). A bill sent before M8 has none, and nothing is reversed.
      await reverseBooking(tx, { source: 'INVOICE', sourceId: inv.id, at: new Date(), memo: `Bill ${inv.number} voided` })
      // And the payer's invoice receipt of it (decision 205 item 1), where one was booked.
      await reverseBooking(tx, { source: 'VENDOR_BILL', sourceId: billReceivedKey(inv.id), at: new Date(), memo: `Bill ${inv.number} voided by the supplier` })
      await tx.invoiceLine.deleteMany({ where: { invoiceId: inv.id } })
      if (chargeIds.length > 0) {
        await tx.orderCharge.updateMany({ where: { id: { in: chargeIds } }, data: { billedAt: null } })
      }
      if (expenseIds.length > 0) {
        await tx.expense.updateMany({ where: { id: { in: expenseIds }, invoiceId: inv.id, status: 'INVOICED' }, data: { status: 'APPROVED', invoiceId: null } })
      }
      if (milestoneIds.length > 0) {
        await tx.orderMilestone.updateMany({ where: { id: { in: milestoneIds }, status: 'INVOICED' }, data: { status: 'ACCEPTED' } })
      }
      if (timesheetIds.length > 0) {
        const elsewhere = await tx.invoiceLine.findMany({
          where: { timesheetId: { in: timesheetIds }, invoice: { status: { notIn: ['VOID', 'CANCELLED'] } } },
          select: { timesheetId: true },
        })
        const kept = new Set(elsewhere.map((l) => l.timesheetId))
        const free = timesheetIds.filter((t) => !kept.has(t))
        if (free.length > 0) {
          await tx.overtimeDecision.updateMany({ where: { timesheetId: { in: free }, billedAt: { not: null } }, data: { billedAt: null } })
        }
      }

      const said = amount(verdict.amountMinor, inv.currency)
      const why = a.note ? `${verdict.reasonCode}: ${a.note}` : verdict.reasonCode
      await tx.automationLog.create({
        data: {
          companyId: a.companyId,
          action: 'INVOICE_VOIDED',
          summary: `Bill ${inv.number} voided: ${said} credited, ${verdict.release.length} line(s) billable again`,
          reason: `${a.by.name} voided bill ${inv.number}: ${why}`.slice(0, 1000),
          payload: {
            invoiceId: inv.id, invoiceNumber: inv.number, creditNoteId: credit.id, amountMinor: verdict.amountMinor,
            currency: inv.currency, voidedByPersonId: a.by.personId, reasonCode: verdict.reasonCode, note: a.note,
            timesheetIds, expenseIds, milestoneIds,
          },
          reversible: false,
        },
      })
      await closeOvertaken(tx, {
        companyId: a.companyId, entity: { type: 'Invoice', id: inv.id }, action: 'bill.send',
        what: `Voided by ${a.by.name}`, by: a.by, now,
      })

      return {
        ok: true as const,
        number: inv.number, creditNoteId: credit.id, amountMinor: verdict.amountMinor, currency: inv.currency,
        released: verdict.release.length,
        says: `Bill ${inv.number} is void. ${said} credited, and its ${verdict.release.length} line(s) can be billed again.`,
      }
    })
  } catch (err) {
    if (err instanceof Refused) return err.verdict
    throw err
  }
}

class Refused extends Error {
  constructor(readonly verdict: Extract<VoidResult, { ok: false }>) {
    super(verdict.says)
  }
}
