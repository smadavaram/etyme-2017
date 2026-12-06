/**
 * The billing ledger (decision 169): charges, payment links, credits and the
 * provider's paid reports. Every money row is written here and nowhere else.
 *
 * A charge is always recorded. Whether a payable link goes out is decided by
 * `linkStateFor`: no payment key, never; a key but the charge type not
 * switched live by a person, it waits. Nothing here moves money on its own.
 */

import type { PrismaClient } from '@prisma/client'
import { prisma as defaultDb } from '@/lib/db'
import { emit } from '@/lib/events'
import { createPaymentLink, hasPaymentKey } from './pay-link'
import {
  balanceOf, countSeats, creditPurchaseOk, drawCents, flowCharges, KIND_SAYS, linkStateFor, mayActOnCredits,
  seatMonthCharge, type ChargeKind,
} from './pricing-flow'
import { markSubscriptionPaid } from './affiliate-receipts'
import { holdsADesk } from '@/lib/nav-table'

type Db = PrismaClient
type Env = Record<string, string | undefined>
export interface BillingDeps { db?: Db; env?: Env; fetch?: typeof fetch; now?: Date }

export const SYSTEM_PAYMENTS = 'system:payment-provider'

async function typeLive(db: Db, kind: ChargeKind): Promise<boolean> {
  const s = await db.chargeTypeSwitch.findUnique({ where: { kind }, select: { live: true } })
  return s?.live === true
}

/** Records one charge, once per source key, and issues its link where the rules allow. */
export async function recordCharge(
  c: {
    tenantCompanyId: string; kind: ChargeKind; amountCents: number; currency?: string; sourceKey: string
    periodStart?: Date; periodEnd?: Date; seatCount?: number; basisCents?: number; rateBp?: number; createdByPersonId?: string | null
  },
  deps: BillingDeps = {},
) {
  const db = deps.db ?? defaultDb
  const env = deps.env ?? process.env
  const found = await db.billingCharge.findUnique({ where: { sourceKey: c.sourceKey } })
  if (found) return found
  const state = linkStateFor({ hasKey: hasPaymentKey(env), typeLive: await typeLive(db, c.kind) })
  const currency = (c.currency ?? 'USD').toUpperCase()
  const row = await db.billingCharge.create({
    data: {
      tenantCompanyId: c.tenantCompanyId, kind: c.kind, amountCents: c.amountCents, currency, sourceKey: c.sourceKey,
      periodStart: c.periodStart ?? null, periodEnd: c.periodEnd ?? null, seatCount: c.seatCount ?? null,
      basisCents: c.basisCents ?? null, rateBp: c.rateBp ?? null, createdByPersonId: c.createdByPersonId ?? null,
      status: state === 'LINK_ISSUED' ? 'AWAITING_APPROVAL' : state,
    },
  })
  const issued = state === 'LINK_ISSUED' ? await issueLink(row.id, deps) : row
  void emit({
    type: 'billing.charge_recorded', companyId: c.tenantCompanyId, subjectType: 'BillingCharge', subjectId: row.id,
    actorPersonId: c.createdByPersonId ?? null, actorKind: c.createdByPersonId ? 'PERSON' : 'AUTOMATION',
    payload: { kind: c.kind, amountCents: c.amountCents, currency, status: issued.status },
  })
  return issued
}

/** Creates the payable link for a charge that may have one. A failure leaves the charge waiting. */
export async function issueLink(chargeId: string, deps: BillingDeps = {}) {
  const db = deps.db ?? defaultDb
  const ch = await db.billingCharge.findUniqueOrThrow({ where: { id: chargeId } })
  if (ch.status === 'LINK_ISSUED' || ch.status === 'PAID' || ch.status === 'VOID') return ch
  const link = await createPaymentLink(
    { chargeId: ch.id, amountCents: ch.amountCents, currency: ch.currency, description: `Etyme: ${KIND_SAYS[ch.kind as ChargeKind]}` },
    { env: deps.env, fetch: deps.fetch },
  )
  if (!link.ok) return ch
  return db.billingCharge.update({ where: { id: ch.id }, data: { status: 'LINK_ISSUED', linkId: link.id, linkUrl: link.url, issuedAt: deps.now ?? new Date() } })
}

/** A person's switch for one charge type. Etyme staff only; the route proves it. */
export async function setChargeTypeLive(kind: ChargeKind, live: boolean, personId: string, reason: string, deps: BillingDeps = {}) {
  const db = deps.db ?? defaultDb
  const now = deps.now ?? new Date()
  const row = await db.chargeTypeSwitch.upsert({
    where: { kind }, create: { kind, live, setByPersonId: personId, setAt: now, reason }, update: { live, setByPersonId: personId, setAt: now, reason },
  })
  void emit({ type: 'billing.charge_type_switched', companyId: null, subjectType: 'ChargeTypeSwitch', subjectId: row.id, actorPersonId: personId, payload: { kind, live, reason } })
  return row
}

// ── Credits ────────────────────────────────────────────────────────────

export async function creditBalance(companyId: string, db: Db = defaultDb): Promise<number> {
  const agg = await db.creditLedgerEntry.aggregate({ where: { tenantCompanyId: companyId }, _sum: { cents: true } })
  return agg._sum.cents ?? 0
}

/** A firm buys credits: one charge, one link. The credits land when the payment does. */
export async function buyCredits(i: { companyId: string; personId: string; cents: unknown; key: string }, deps: BillingDeps = {}) {
  const ok = creditPurchaseOk(i.cents)
  if (!ok.ok) return { ok: false as const, says: ok.says }
  const charge = await recordCharge({ tenantCompanyId: i.companyId, kind: 'CREDIT_PACK', amountCents: i.cents as number, sourceKey: `credits:${i.companyId}:${i.key}`, createdByPersonId: i.personId }, deps)
  return { ok: true as const, charge }
}

/**
 * Whether an action on Etyme's AI may start, read from the firm's balance.
 * An own-key action always may and draws nothing.
 */
export async function creditGate(companyId: string, ownKey: boolean, db: Db = defaultDb) {
  return mayActOnCredits({ ownKey, balanceCents: ownKey ? 0 : await creditBalance(companyId, db) })
}

/** Draws one action's cost from the balance, recording the model that served it. Once per run. */
export async function drawCredits(
  i: { companyId: string; costMicros: number | null; servingModel: string; skillKey: string; agentRunId: string | null; key: string },
  db: Db = defaultDb,
) {
  const cents = drawCents(i.costMicros)
  const sourceKey = `draw:${i.agentRunId ?? i.key}`
  const found = await db.creditLedgerEntry.findUnique({ where: { sourceKey } })
  if (found) return found
  return db.creditLedgerEntry.create({
    data: { tenantCompanyId: i.companyId, kind: 'DRAW', cents: -cents, servingModel: i.servingModel, skillKey: i.skillKey, agentRunId: i.agentRunId, sourceKey },
  })
}

// ── Seats and flow ──────────────────────────────────────────────────────

/** One month of seats for one firm, recorded once. Nothing is recorded inside the free days. */
export async function chargeSeatMonth(i: { companyId: string; monthStart: Date; monthEnd: Date; personId?: string | null }, deps: BillingDeps = {}) {
  const db = deps.db ?? defaultDb
  const company = await db.company.findUnique({ where: { id: i.companyId }, select: { activatedAt: true, createdAt: true, billingExempt: true } })
  if (!company) return { ok: false as const, says: 'There is no such firm.' }
  if (company.billingExempt) return { ok: false as const, says: 'This firm is not billed.' }
  const rows = await db.context.findMany({
    where: { companyId: i.companyId },
    select: { type: true, revokedAt: true, role: { select: { permissions: true } } },
  })
  const seats = countSeats(rows.map((r) => ({ type: r.type, revokedAt: r.revokedAt, holdsWork: holdsADesk(r.role?.permissions ?? null) })), i.monthStart)
  const due = seatMonthCharge({ startedAt: company.activatedAt ?? company.createdAt, monthStart: i.monthStart, seats })
  if (!due.owed) return { ok: false as const, says: due.why }
  const charge = await recordCharge({
    tenantCompanyId: i.companyId, kind: 'SEATS', amountCents: due.amountCents, seatCount: due.seats,
    periodStart: i.monthStart, periodEnd: i.monthEnd, sourceKey: `seats:${i.companyId}:${i.monthStart.toISOString().slice(0, 7)}`,
    createdByPersonId: i.personId ?? null,
  }, deps)
  return { ok: true as const, charge }
}

/** The 2% + 2% on one settled payment: one charge to the buyer, one to the seller. */
export async function chargeFlow(
  i: { settlementKey: string; buyerCompanyId: string; sellerCompanyId: string; settledCents: number; currency: string; personId?: string | null },
  deps: BillingDeps = {},
) {
  const f = flowCharges({ settledCents: i.settledCents, currency: i.currency })
  if (!f.ok) return f
  const base = { currency: f.currency, basisCents: i.settledCents, createdByPersonId: i.personId ?? null }
  const buyer = await recordCharge({ ...base, tenantCompanyId: i.buyerCompanyId, kind: 'FLOW_BUYER', amountCents: f.buyerCents, rateBp: 200, sourceKey: `flow:${i.settlementKey}:buyer` }, deps)
  const seller = await recordCharge({ ...base, tenantCompanyId: i.sellerCompanyId, kind: 'FLOW_SELLER', amountCents: f.sellerCents, rateBp: 200, sourceKey: `flow:${i.settlementKey}:seller` }, deps)
  return { ok: true as const, buyer, seller }
}

// ── The provider's paid report ─────────────────────────────────────────

/**
 * Marks a charge paid from a verified report, once per event. A credit pack
 * adds its credits; a seat month becomes a subscription receipt, so an
 * affiliate earns on it through the existing ledger.
 */
export async function recordPaid(
  r: { eventId: string; type: string; chargeId: string | null; linkId: string | null; reference: string | null },
  deps: BillingDeps = {},
): Promise<{ ok: true; chargeId: string; already: boolean } | { ok: false; says: string }> {
  const db = deps.db ?? defaultDb
  const now = deps.now ?? new Date()
  if (await db.paymentWebhookEvent.findUnique({ where: { id: r.eventId } })) {
    return { ok: true, chargeId: r.chargeId ?? '', already: true }
  }
  const charge = r.chargeId
    ? await db.billingCharge.findUnique({ where: { id: r.chargeId } })
    : r.linkId ? await db.billingCharge.findFirst({ where: { linkId: r.linkId } }) : null
  await db.paymentWebhookEvent.create({ data: { id: r.eventId, type: r.type, chargeId: charge?.id ?? null } })
  if (!charge) return { ok: false, says: 'No charge matches this payment.' }
  if (charge.status === 'PAID') return { ok: true, chargeId: charge.id, already: true }
  await db.billingCharge.update({ where: { id: charge.id }, data: { status: 'PAID', paidAt: now, receiptRef: r.reference } })
  if (charge.kind === 'CREDIT_PACK') {
    await db.creditLedgerEntry.create({
      data: { tenantCompanyId: charge.tenantCompanyId, kind: 'PURCHASE', cents: charge.amountCents, chargeId: charge.id, sourceKey: `purchase:${charge.id}` },
    })
  }
  if (charge.kind === 'SEATS' && charge.periodStart && charge.periodEnd) {
    await markSubscriptionPaid({
      tenantCompanyId: charge.tenantCompanyId, periodStart: charge.periodStart, periodEnd: charge.periodEnd,
      contractorCents: charge.amountCents, platformFeeCents: 0, currency: charge.currency, paidAt: now,
      reference: r.reference, reason: `Seats paid by payment link (charge ${charge.id}).`,
    }, { personId: SYSTEM_PAYMENTS, staff: true }, now, db).catch(() => null)
  }
  void emit({ type: 'billing.charge_paid', companyId: charge.tenantCompanyId, subjectType: 'BillingCharge', subjectId: charge.id, actorKind: 'SERVICE', payload: { kind: charge.kind, amountCents: charge.amountCents, currency: charge.currency } })
  return { ok: true, chargeId: charge.id, already: false }
}

// ── The Owner's view ────────────────────────────────────────────────────

export type { BillingView } from './pricing-flow'
import type { BillingView } from './pricing-flow'

export async function readBilling(companyId: string, from: Date, to: Date, db: Db = defaultDb, now: Date = new Date()): Promise<BillingView> {
  const [balanceCents, draws, charges, ctx] = await Promise.all([
    creditBalance(companyId, db),
    db.creditLedgerEntry.findMany({ where: { tenantCompanyId: companyId, kind: 'DRAW', createdAt: { gte: from, lt: to } }, select: { cents: true, servingModel: true } }),
    db.billingCharge.findMany({ where: { tenantCompanyId: companyId }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, kind: true, amountCents: true, currency: true, status: true, linkUrl: true, createdAt: true, paidAt: true } }),
    db.context.findMany({ where: { companyId }, select: { type: true, revokedAt: true, role: { select: { permissions: true } } } }),
  ])
  const byModel = new Map<string, { model: string; cents: number; actions: number }>()
  for (const d of draws) {
    const m = d.servingModel ?? 'Not recorded'
    const row = byModel.get(m) ?? { model: m, cents: 0, actions: 0 }
    row.cents += -d.cents; row.actions += 1
    byModel.set(m, row)
  }
  return {
    balanceCents,
    drawsThisMonth: { cents: balanceOf(draws) * -1, actions: draws.length, byModel: [...byModel.values()].sort((a, b) => b.cents - a.cents) },
    // A link is shown as payable only once it was issued; a waiting or not-live charge has none.
    charges: charges.map((c) => ({ ...c, linkUrl: c.status === 'LINK_ISSUED' ? c.linkUrl : null })),
    seatsToday: countSeats(ctx.map((r) => ({ type: r.type, revokedAt: r.revokedAt, holdsWork: holdsADesk(r.role?.permissions ?? null) })), now),
  }
}
