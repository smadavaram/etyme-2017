/**
 * B6 (decision 189, answer 5): the payment rail only matches and records.
 * A client payment the rail reports becomes PAID only when `railMatch` says
 * what arrived is what the row asked: same currency, same whole cents, a
 * rail reference. The PAID update and the event's processedAt are written in
 * one transaction, so a retry either finds both or reworks both. A mismatch,
 * an unknown payment, or a reference already on another payment leaves the
 * event open (processedAt null) for staff, with the reason: an alert to
 * staff, and an AutomationLog row on the firm the payment belongs to where
 * one is found. An event once processed is never reopened. A match writes
 * an AutomationLog row in the same transaction as PAID. Nothing here moves
 * money.
 *
 * Not built here: no pay link for a client Payment carries its id yet
 * (the only link creator is for Etyme's own charges), and the payment's
 * firms are not notified; those are named as open.
 */

import { Prisma, type PrismaClient } from '@prisma/client'
import { prisma as defaultDb } from '@/lib/db'
import { paymentStep, railMatch } from './tenant-fee'
import { reportError } from '@/lib/alerts'

type Db = PrismaClient

export interface RailReport {
  eventId: string; type: string; paymentId: string
  paidCents: number | null; paidCurrency: string | null; railReference: string | null
  /** The provider says the money arrived (payment_status 'paid'). Absent is read as settled, for callers before the field. */
  settled?: boolean
}

export type RailResult =
  | { ok: true; paymentId: string; already: boolean }
  | { ok: false; says: string }

/** Payment.amount is a Decimal in whole currency; the match reads whole cents, or nothing. */
export function amountToCents(amount: Prisma.Decimal | string | number): number | null {
  const c = new Prisma.Decimal(amount).mul(100)
  return c.isInteger() ? c.toNumber() : null
}

export async function recordRailPayment(r: RailReport, deps: { db?: Db; now?: Date } = {}): Promise<RailResult> {
  const db = deps.db ?? defaultDb
  const now = deps.now ?? new Date()
  const seen = await db.paymentWebhookEvent.findUnique({ where: { id: r.eventId } })
  if (seen?.processedAt) return { ok: true, paymentId: r.paymentId, already: true }
  const pay = await db.payment.findUnique({ where: { id: r.paymentId }, select: { id: true, amount: true, currency: true, status: true, railReference: true, receivedByCompanyId: true } })
  // Left open for staff: the event row (never reopening one already
  // processed), an alert, and a row on the firm's own log where there is one.
  const left = async (says: string): Promise<RailResult> => {
    await db.paymentWebhookEvent.upsert({ where: { id: r.eventId }, create: { id: r.eventId, type: r.type, processedAt: null }, update: {} })
    void reportError(`Payment rail report ${r.eventId} left for staff (payment ${r.paymentId}): ${says}`, new Error(says))
    if (pay?.receivedByCompanyId) {
      await db.automationLog.create({
        data: {
          companyId: pay.receivedByCompanyId, action: 'RAIL_REPORT_LEFT_OPEN',
          summary: `A payment rail report was not matched to this payment, so staff check it`,
          reason: says, payload: { paymentId: pay.id, eventId: r.eventId, paidCents: r.paidCents, paidCurrency: r.paidCurrency, railReference: r.railReference },
          reversible: false,
        },
      }).catch((e) => reportError('Writing a rail report left open failed:', e))
    }
    return { ok: false, says }
  }
  const ref = r.railReference?.trim() || null

  if (!pay) return left('No payment matches this rail report, so staff check it.')
  if (r.settled === false) return left('The payment provider has not said this money arrived yet, so the payment stays reported.')

  if (pay.status === 'PAID') {
    if (ref && pay.railReference === ref) {
      await db.paymentWebhookEvent.upsert({ where: { id: r.eventId }, create: { id: r.eventId, type: r.type, processedAt: now }, update: { processedAt: now } })
      return { ok: true, paymentId: pay.id, already: true }
    }
    return left('This payment is already paid under another reference, so staff check the second report.')
  }

  const askedCents = amountToCents(pay.amount)
  if (askedCents == null) return left('The payment’s amount is not whole cents, so staff check it.')
  const m = railMatch({ askedCents, askedCurrency: pay.currency, paidCents: r.paidCents, paidCurrency: r.paidCurrency, railReference: ref })
  if (!m.ok) return left(m.says)
  const step = paymentStep(pay.status as 'REPORTED', { by: 'RAIL', act: 'MATCH', railReference: ref! })
  if (!step.ok) return left(step.says)

  const other = await db.payment.findUnique({ where: { railReference: ref! }, select: { id: true } })
  if (other && other.id !== pay.id) return left('This rail reference already marked another payment paid, so staff check it.')

  try {
    const done = await db.$transaction(async (tx) => {
      // Guarded on REPORTED, so two reports racing mark it paid once.
      const u = await tx.payment.updateMany({
        where: { id: pay.id, status: 'REPORTED' },
        data: { status: 'PAID', settledVia: 'ETYME_RAIL', settledAt: now, railReference: ref },
      })
      if (u.count !== 1) return false
      await tx.paymentWebhookEvent.upsert({ where: { id: r.eventId }, create: { id: r.eventId, type: r.type, processedAt: now }, update: { processedAt: now } })
      // Something the system did unprompted, on a money record: said in a sentence.
      if (pay.receivedByCompanyId) {
        await tx.automationLog.create({
          data: {
            companyId: pay.receivedByCompanyId, action: 'RAIL_PAYMENT_MATCHED',
            summary: `Payment marked paid through the rail, reference ${ref}`,
            reason: `The payment provider reported ${r.paidCents} minor units in ${r.paidCurrency} under ${ref}, the same amount and currency the payment asked for.`,
            payload: { paymentId: pay.id, eventId: r.eventId, railReference: ref },
            reversible: false,
          },
        })
      }
      return true
    })
    if (!done) {
      // Another delivery of a report may have marked it paid a moment ago.
      const now2 = await db.payment.findUnique({ where: { id: pay.id }, select: { status: true, railReference: true } })
      if (now2?.status === 'PAID' && now2.railReference === ref) {
        await db.paymentWebhookEvent.upsert({ where: { id: r.eventId }, create: { id: r.eventId, type: r.type, processedAt: now }, update: {} })
        return { ok: true, paymentId: pay.id, already: true }
      }
      return left('This payment changed while the report was read, so staff check it.')
    }
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const now2 = await db.payment.findUnique({ where: { id: pay.id }, select: { status: true, railReference: true } })
      if (now2?.status === 'PAID' && now2.railReference === ref) return { ok: true, paymentId: pay.id, already: true }
      return left('This rail reference already marked another payment paid, so staff check it.')
    }
    throw e
  }
  return { ok: true, paymentId: pay.id, already: false }
}
