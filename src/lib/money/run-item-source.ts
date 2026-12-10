import { fromPrismaDecimal } from '@/lib/money'
import { appliedCreditsMinor, owedAfterCredits } from '@/lib/money/whole-cents'
import { mayPayKeyedReceipt } from '@/lib/money/keyed-receipt'
import { mayPayInvoiceReceipt } from '@/lib/invoice-match'
import { receiptParties } from '@/lib/money/payee-bank'
import type { Prisma } from '@prisma/client'

/**
 * What a payment-run line pays, read one way (decision 205 item 2).
 *
 * A run line names exactly one of two things: an invoice receipt the payer
 * typed in (`vendorBillId`) or a bill the supplier sent through Etyme
 * (`invoiceId`). Every reader of a run — the draft, the file, the release,
 * the confirmation, the paid advice — reads it through here, so the two
 * kinds cannot be read two ways.
 */

export const RUN_ITEM_SOURCE_SELECT = {
  id: true,
  amountCents: true,
  vendorBillId: true,
  invoiceId: true,
  vendorBill: {
    select: {
      id: true, number: true, currency: true, totalCents: true, paidCents: true, status: true,
      receivedAt: true, dueAt: true, vendorCompanyId: true,
      vendorCompany: { select: { name: true } },
      workOrder: { select: { number: true } },
    },
  },
  invoice: {
    select: {
      id: true, number: true, currency: true, total: true, paid: true, status: true,
      receivedAt: true, submittedAt: true, issuedAt: true, periodEnd: true, dueAt: true,
      creditNotes: { select: { amount: true, appliedAt: true } },
      workOrder: { select: { number: true } },
    },
  },
} as const satisfies Prisma.PaymentRunItemSelect

export type RunItemRow = Prisma.PaymentRunItemGetPayload<{ select: typeof RUN_ITEM_SOURCE_SELECT }>

export interface RunItemSource {
  runItemId: string
  amountCents: number
  /** RECEIPT: typed in by the payer. ON_ETYME: sent by the supplier through Etyme. */
  kind: 'RECEIPT' | 'ON_ETYME'
  /** The VendorBill id or the Invoice id. */
  billId: string
  number: string
  currency: string
  totalCents: number
  paidCents: number
  /** PAID and CANCELLED read alike for both kinds; anything else is open. */
  status: string
  receivedAt: Date
  dueAt: Date
  vendorCompanyId: string
  vendorName: string
  orderNumber: string | null
}

/** A sent bill's status in a receipt's words: paid, cancelled, or open. */
export function invoiceStatusAsReceipt(status: string): string {
  if (status === 'PAID') return 'PAID'
  if (status === 'CANCELLED' || status === 'VOID') return 'CANCELLED'
  return status
}

/** Every line of a run as one shape. A sent bill whose parties cannot be read is left out. */
export async function runItemSources(items: RunItemRow[]): Promise<RunItemSource[]> {
  const out: RunItemSource[] = []
  for (const i of items) {
    if (i.vendorBill) {
      const b = i.vendorBill
      out.push({
        runItemId: i.id, amountCents: i.amountCents, kind: 'RECEIPT', billId: b.id, number: b.number,
        currency: b.currency, totalCents: b.totalCents, paidCents: b.paidCents, status: b.status,
        receivedAt: b.receivedAt, dueAt: b.dueAt, vendorCompanyId: b.vendorCompanyId,
        vendorName: b.vendorCompany.name, orderNumber: b.workOrder?.number ?? null,
      })
    } else if (i.invoice) {
      const v = i.invoice
      const parties = await receiptParties(v.id)
      if (!parties) continue
      out.push({
        runItemId: i.id, amountCents: i.amountCents, kind: 'ON_ETYME', billId: v.id, number: v.number,
        currency: v.currency,
        // What the bill owes after its applied credit notes (M7 review).
        totalCents: owedAfterCredits({ totalMinor: fromPrismaDecimal(v.total, v.currency).minor, paidMinor: 0, creditedMinor: appliedCreditsMinor(v.creditNotes, v.currency) }).netMinor,
        paidCents: fromPrismaDecimal(v.paid, v.currency).minor,
        status: invoiceStatusAsReceipt(v.status),
        receivedAt: v.receivedAt ?? v.submittedAt ?? v.issuedAt ?? v.periodEnd,
        dueAt: v.dueAt, vendorCompanyId: parties.vendor.id, vendorName: parties.vendor.name,
        orderNumber: v.workOrder?.number ?? null,
      })
    }
  }
  return out
}

export type RunItemGate = { ok: true } | { ok: false; code: string; says: string } | null

/** The one payment gate for a run line, by its kind. Null where the document cannot be read. */
export async function gateForRunItem(src: Pick<RunItemSource, 'kind' | 'billId'>, personId?: string | null): Promise<RunItemGate> {
  const gate = src.kind === 'RECEIPT'
    ? await mayPayKeyedReceipt(src.billId, personId ?? undefined)
    : await mayPayInvoiceReceipt(src.billId)
  if (!gate) return null
  return gate.ok ? { ok: true } : { ok: false, code: gate.code, says: gate.says }
}
