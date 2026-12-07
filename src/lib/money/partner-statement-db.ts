/**
 * A referred firm's monthly statement for its referral partner (decision 176):
 * what the firm paid Etyme that month (seats, flow fees, AI credits), Etyme's
 * direct costs for it (the AI provider's charge from the gateway's metered
 * rows, payment fees, the hosting share), the profit and the partner's share.
 *
 * Reads Etyme's own charges and its own AI cost rows only: never a sell or
 * buy line, a contractor's pay, a rate or a margin. Payment fees are not on
 * the record yet, so the line reads 0 and says so until the provider's fee
 * is recorded with each payment.
 */

import type { PrismaClient } from '@prisma/client'
import { prisma as defaultDb } from '@/lib/db'
import { effectiveAffiliate } from './affiliate-registry'
import { monthFromActivation } from './affiliate-commission'
import { referralStatement, termsOf, type ReferralStatement, type RevenueKind } from './partner-tracks'

type Db = PrismaClient

const KIND: Record<string, RevenueKind> = { SEATS: 'SEATS', FLOW_BUYER: 'FLOW', FLOW_SELLER: 'FLOW', CREDIT_PACK: 'AI_CREDITS' }

export const PAYMENT_FEES_NOT_RECORDED = 'Payment fees are not on the record yet, so this line reads $0.00 until each payment records its fee.'

/** The month `YYYY-MM` as a UTC window. Null for anything else. */
export function monthWindow(ym: unknown): { from: Date; to: Date } | null {
  if (typeof ym !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) return null
  const [y, m] = ym.split('-').map(Number)
  return { from: new Date(Date.UTC(y, m - 1, 1)), to: new Date(Date.UTC(y, m, 1)) }
}

/**
 * The statement, for the partner the firm is attributed to and nobody else.
 * Null when the person is not that firm's referral partner.
 */
export async function readReferralStatement(
  i: { personId: string; tenantCompanyId: string; month: string },
  db: Db = defaultDb,
): Promise<{ ok: true; firm: string; statement: ReferralStatement; notes: string[] } | { ok: false; says: string }> {
  const w = monthWindow(i.month)
  if (!w) return { ok: false, says: 'Say the month as YYYY-MM.' }
  const me = await db.affiliate.findFirst({ where: { accountPersonId: i.personId }, select: { id: true } })
  const eff = await effectiveAffiliate(i.tenantCompanyId, db)
  if (!me || !eff || eff.affiliateId !== me.id) return { ok: false, says: 'This firm is not one you referred.' }
  const att = await db.affiliateAttribution.findUnique({ where: { tenantCompanyId: i.tenantCompanyId }, select: { activatedAt: true, track: true, referralFirstBp: true, referralFirstMonths: true, referralAfterBp: true } })
  if (!att || att.track !== 'REFERRAL') return { ok: false, says: 'This firm is not on the referral track.' }
  const month = monthFromActivation(att.activatedAt, new Date(w.to.getTime() - 1))
  if (month === null) return { ok: false, says: 'That month is before the firm started.' }

  const [paid, ai, firm] = await Promise.all([
    db.billingCharge.findMany({ where: { tenantCompanyId: i.tenantCompanyId, status: 'PAID', paidAt: { gte: w.from, lt: w.to } }, select: { kind: true, amountCents: true } }),
    db.agentRun.aggregate({ where: { companyId: i.tenantCompanyId, at: { gte: w.from, lt: w.to }, byTenantModel: false }, _sum: { costMicros: true } }),
    db.company.findUnique({ where: { id: i.tenantCompanyId }, select: { name: true } }),
  ])
  const byKind = new Map<RevenueKind, number>()
  for (const c of paid) {
    const k = KIND[c.kind]
    if (k) byKind.set(k, (byKind.get(k) ?? 0) + c.amountCents)
  }
  const got = referralStatement({
    month,
    revenue: [...byKind.entries()].map(([kind, cents]) => ({ kind, cents })),
    aiProviderMicros: ai._sum.costMicros ?? 0,
    paymentFeesCents: 0,
    terms: termsOf(att),
  })
  if (!got.ok) return got
  return { ok: true, firm: firm?.name ?? 'A firm', statement: got.statement, notes: [PAYMENT_FEES_NOT_RECORDED] }
}
