/**
 * B5, decision 189 rule 6, on Etyme's own invoices: the staff queue of
 * payments a firm reported, confirmed against the bank's proof or refused,
 * and refunds of a paid invoice, asked for by one staff member and approved
 * by another (maker-checker). Every decision reads `paymentStep` or
 * `mayApproveRefund`; nothing here works out a figure of its own.
 *
 * Etyme never moves money. How a refunded Etyme invoice is corrected (a
 * credit note under 177, the firm's paid-through month, the platform
 * month's collected figure, a record that the money was sent) is not ruled
 * in 189 or 191. So a refund may be asked for and refused, and an approval
 * runs every maker-checker gate and then refuses in a sentence: nothing is
 * approved, and nobody is told to send money, until that is ruled.
 *
 * A decision locks the invoice row first, so two staff deciding the same
 * report or the same invoice's refunds at once are served one at a time:
 * the second reads what the first did.
 */

import { randomUUID } from 'node:crypto'
import type { Prisma, PrismaClient } from '@prisma/client'
import { prisma as defaultDb } from '@/lib/db'
import { markEtymeInvoicePaid } from './etyme-books-db'
import { mayApproveRefund, paymentStep, type RecordedBy } from './tenant-fee'

type Db = PrismaClient
type Says = { ok: false; says: string }

const lockInvoice = (tx: Prisma.TransactionClient, id: string) => tx.$queryRaw`SELECT id FROM "EtymeInvoice" WHERE id = ${id} FOR UPDATE`

export const REFUND_NOT_RULED =
  'How a refunded Etyme invoice is corrected on the books (credit note, paid-through month) is not ruled yet, so no refund is approved on Etyme. The request stays waiting.'

/**
 * Staff confirm a reported (or unannounced) payment against the bank's
 * proof, under a lock on the invoice. An invoice already paid is refused,
 * naming that it was recorded already, never answered as a success.
 */
export async function confirmReportedPayment(i: { invoiceId: string; bankProof: string; byPersonId: string; paidOn?: Date; now?: Date; /** The status the staff member saw when pressing Confirm; a change since is refused. */ seen?: string }, db: Db = defaultDb): Promise<{ ok: true; already: false } | Says> {
  return db.$transaction(async (tx) => {
    await lockInvoice(tx, i.invoiceId)
    const inv = await tx.etymeInvoice.findUnique({ where: { id: i.invoiceId }, select: { status: true, number: true } })
    if (!inv) return { ok: false as const, says: 'There is no such invoice.' }
    if (inv.status === 'PAID') return { ok: false as const, says: `${inv.number} was already recorded as paid. Nothing was changed.` }
    if (i.seen && i.seen !== inv.status) return { ok: false as const, says: `Somebody decided ${inv.number} a moment ago. Reload to see it.` }
    const r = await markEtymeInvoicePaid({ invoiceId: i.invoiceId, reference: i.bankProof, byPersonId: i.byPersonId, paidOn: i.paidOn, now: i.now }, tx as unknown as Db)
    return r.ok ? { ok: true as const, already: false as const } : r
  })
}

/** Staff refuse a firm's report: the invoice reads due again, and the report keeps the reason. One transaction, under the lock. */
export async function refuseReportedPayment(i: { invoiceId: string; reason: string; byPersonId: string; now?: Date }, db: Db = defaultDb): Promise<{ ok: true } | Says> {
  const now = i.now ?? new Date()
  return db.$transaction(async (tx) => {
    await lockInvoice(tx, i.invoiceId)
    const inv = await tx.etymeInvoice.findUnique({ where: { id: i.invoiceId } })
    if (!inv) return { ok: false as const, says: 'There is no such invoice.' }
    const from = inv.status === 'PAID' ? 'PAID' : inv.status === 'REPORTED' ? 'REPORTED' : null
    const step = paymentStep(from, { by: 'STAFF', act: 'REFUSE', reason: i.reason, personId: i.byPersonId }, inv.reportedByPersonId)
    if (!step.ok) return step
    const moved = await tx.etymeInvoice.updateMany({ where: { id: inv.id, status: 'REPORTED' }, data: { status: 'ISSUED' } })
    if (moved.count === 0) return { ok: false as const, says: 'Somebody decided this report a moment ago. Reload to see it.' }
    await tx.etymeInvoicePaymentReport.updateMany({ where: { invoiceId: inv.id, outcome: null }, data: { outcome: 'REFUSED', decidedByPersonId: i.byPersonId, decidedAt: now, proofReference: `Refused: ${i.reason.trim()}` } })
    return { ok: true as const }
  })
}

/** Who recorded an Etyme invoice's payment: the staff member who confirmed it, else the rail when a charge matched it. */
function recordedByOf(inv: { confirmedByPersonId: string | null; chargeId: string | null }): RecordedBy {
  if (inv.confirmedByPersonId) return { kind: 'PERSON', personId: inv.confirmedByPersonId }
  if (inv.chargeId) return { kind: 'RAIL' }
  return null
}

async function approvedCents(invoiceId: string, db: Db): Promise<number> {
  const rows = await db.paymentRefund.findMany({ where: { etymeInvoiceId: invoiceId, status: 'APPROVED' }, select: { amountCents: true } })
  return rows.reduce((n, r) => n + r.amountCents, 0)
}

/**
 * The maker's half: one staff member asks for a refund of a paid invoice.
 * No bank reference is asked for: none exists before the refund is sent.
 * The request carries its own key.
 */
export async function requestRefund(i: { invoiceId: string; amountCents: number; reason: string; byPersonId: string }, db: Db = defaultDb) {
  if (!i.byPersonId?.trim()) return { ok: false as const, says: 'Say who is asking for this refund.' }
  if (!i.reason?.trim()) return { ok: false as const, says: 'Say why this payment is refunded.' }
  const key = `request:${i.invoiceId}:${randomUUID()}`
  const inv = await db.etymeInvoice.findUnique({ where: { id: i.invoiceId } })
  if (!inv) return { ok: false as const, says: 'There is no such invoice.' }
  if (inv.status !== 'PAID') return { ok: false as const, says: 'Only a payment confirmed as paid is refunded.' }
  if (!Number.isInteger(i.amountCents) || i.amountCents <= 0) return { ok: false as const, says: 'A refund is above zero, in whole cents.' }
  if ((await approvedCents(inv.id, db)) + i.amountCents > inv.totalCents) return { ok: false as const, says: 'This refund is more than is left of the payment.' }
  const refund = await db.paymentRefund.create({ data: { etymeInvoiceId: inv.id, sourceKey: key, requestedByPersonId: i.byPersonId, reason: i.reason.trim(), amountCents: i.amountCents } })
  return { ok: true as const, refund }
}

/**
 * The checker's half. Approve reads `mayApproveRefund`: never the person who
 * asked, never the person who recorded the payment, never past what is left.
 * Refuse is also another person's: the one who asked withdraws nothing by
 * refusing their own request.
 */
export async function decideRefund(i: { refundId: string; approve: boolean; byPersonId: string; now?: Date }, db: Db = defaultDb): Promise<{ ok: true; status: 'REFUSED' } | Says> {
  const now = i.now ?? new Date()
  const r = await db.paymentRefund.findUnique({ where: { id: i.refundId } })
  if (!r) return { ok: false, says: 'There is no such refund.' }
  if (!r.etymeInvoiceId) return { ok: false, says: 'This refund is of a firm’s own client payment, which is not decided on this screen.' }
  const inv = await db.etymeInvoice.findUnique({ where: { id: r.etymeInvoiceId } })
  if (!inv) return { ok: false, says: 'The invoice this refund names is missing. A person checks it.' }
  if (i.approve) {
    const gate = mayApproveRefund({
      recordedBy: recordedByOf(inv), requestedByPersonId: r.requestedByPersonId, approverPersonId: i.byPersonId,
      paymentStatus: inv.status, refundStatus: r.status, refundCents: r.amountCents, paymentCents: inv.totalCents,
      alreadyRefundedCents: await approvedCents(inv.id, db),
    })
    if (!gate.ok) return gate
    return { ok: false, says: REFUND_NOT_RULED }
  } else {
    if (!i.byPersonId?.trim()) return { ok: false, says: 'Say who refuses this refund.' }
    if (r.requestedByPersonId === i.byPersonId) return { ok: false, says: 'You asked for this refund, so another person decides it.' }
    if (r.status !== 'REQUESTED') return { ok: false, says: 'This refund was already decided.' }
  }
  const moved = await db.paymentRefund.updateMany({ where: { id: r.id, status: 'REQUESTED' }, data: { status: 'REFUSED', approvedByPersonId: i.byPersonId, decidedAt: now } })
  if (moved.count === 0) return { ok: false, says: 'This refund was already decided.' }
  return { ok: true, status: 'REFUSED' }
}

/** The staff queue: reported payments waiting, paid invoices that may be refunded, and refunds waiting or decided. Firm names only. */
export async function readStaffPayments(db: Db = defaultDb) {
  const [reported, paid, refunds] = await Promise.all([
    db.etymeInvoice.findMany({ where: { status: 'REPORTED' }, orderBy: { reportedAt: 'asc' }, take: 100 }),
    db.etymeInvoice.findMany({ where: { status: 'PAID' }, orderBy: { paidAt: 'desc' }, take: 50 }),
    db.paymentRefund.findMany({ where: { etymeInvoiceId: { not: null } }, orderBy: { at: 'desc' }, take: 100 }),
  ])
  const invIds = [...new Set(refunds.map((r) => r.etymeInvoiceId as string))]
  const refundInvs = invIds.length ? await db.etymeInvoice.findMany({ where: { id: { in: invIds } } }) : []
  const allInvs = [...reported, ...paid, ...refundInvs]
  const firmIds = [...new Set(allInvs.map((x) => x.tenantCompanyId))]
  const firms = firmIds.length ? await db.company.findMany({ where: { id: { in: firmIds } }, select: { id: true, name: true } }) : []
  const firmName = (id: string) => firms.find((f) => f.id === id)?.name ?? 'Unknown firm'
  const invOf = (id: string) => allInvs.find((x) => x.id === id)
  const head = (x: (typeof allInvs)[number]) => ({ id: x.id, number: x.number, firm: firmName(x.tenantCompanyId), totalCents: x.totalCents, currency: x.currency })
  return {
    reported: reported.map((x) => ({ ...head(x), reportReference: x.reportReference, reportedAt: x.reportedAt, reportedByPersonId: x.reportedByPersonId })),
    paid: paid.map((x) => ({ ...head(x), paidAt: x.paidAt, confirmedByPersonId: x.confirmedByPersonId })),
    refunds: refunds.map((r) => {
      const x = invOf(r.etymeInvoiceId as string)
      return { id: r.id, status: r.status, amountCents: r.amountCents, reason: r.reason, sourceKey: r.sourceKey, at: r.at, decidedAt: r.decidedAt, requestedByPersonId: r.requestedByPersonId, approvedByPersonId: r.approvedByPersonId, invoice: x ? head(x) : null }
    }),
  }
}
