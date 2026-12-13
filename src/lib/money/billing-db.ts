import { chargeIsSettledOrClosed } from './billing-status'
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
  ACTION_CREDITS, countSeats, creditsFor, flowCharges, KIND_SAYS, linkStateFor, marginFlag, mayActOnCredits, packageOf, PACKAGES,
  seatMonthCharge, TRIAL_CREDITS, type ActionClass, type ChargeKind, type FlowOrigin, type PackageKey,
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
  // A fee on a monthly statement is paid through the statement, never a link of its own.
  if (ch.status === 'LINK_ISSUED' || ch.status === 'ON_STATEMENT' || chargeIsSettledOrClosed(ch.status)) return ch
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

/** The firm's credit balance (decision 175): packages and the trial add, completed actions draw. */
export async function creditBalance(companyId: string, db: Db = defaultDb): Promise<number> {
  const agg = await db.creditLedgerEntry.aggregate({ where: { tenantCompanyId: companyId }, _sum: { credits: true } })
  return agg._sum.credits ?? 0
}

/** Which package a paid charge bought, read from its amount (each package has its own price). */
export function packageByCents(cents: number): PackageKey | null {
  return (Object.keys(PACKAGES) as PackageKey[]).find((k) => PACKAGES[k].cents === cents) ?? null
}

/**
 * A firm buys a package (decision 175): one charge, one link, no card on
 * file. The credits land when the payment does. Packages are the sold unit;
 * the small top-up path stays off.
 */
export async function buyPackage(i: { companyId: string; personId: string; packageKey: unknown; key: string }, deps: BillingDeps = {}) {
  const p = packageOf(i.packageKey)
  if (!p.ok) return { ok: false as const, says: p.says }
  const charge = await recordCharge({ tenantCompanyId: i.companyId, kind: 'CREDIT_PACK', amountCents: p.cents, sourceKey: `credits:${i.companyId}:${i.key}`, createdByPersonId: i.personId }, deps)
  return { ok: true as const, charge, credits: p.credits }
}

/** The trial's 100 credits, granted once per tenant, never twice. */
export async function grantTrialCredits(companyId: string, db: Db = defaultDb) {
  const sourceKey = `trial:${companyId}`
  const found = await db.creditLedgerEntry.findUnique({ where: { sourceKey } })
  if (found) return { granted: false as const, entry: found }
  const entry = await db.creditLedgerEntry.create({ data: { tenantCompanyId: companyId, kind: 'TRIAL', cents: 0, credits: TRIAL_CREDITS, sourceKey } })
  return { granted: true as const, entry }
}

/**
 * Whether an action on Etyme's AI may start, read from the firm's credits:
 * enough for its class. An own-key action always may and draws nothing.
 */
export async function creditGate(companyId: string, ownKey: boolean, db: Db = defaultDb, actionClass: ActionClass = 'QUICK') {
  return mayActOnCredits({ ownKey, balanceCredits: ownKey ? 0 : await creditBalance(companyId, db), actionClass })
}

/**
 * Records one finished AI action (§12): the class, who acted and the real
 * cost go on its run row; a COMPLETED action on Etyme's AI draws its class's
 * credits once. A failed action draws nothing, and its cost stays Etyme's
 * own line on the run. The firm's own key is metered at 0 credits.
 */
export async function drawCredits(
  i: {
    companyId: string; actionClass: ActionClass; completed: boolean; ownKey: boolean; actorPersonId: string | null
    servingModel: string; skillKey: string; agentRunId: string | null; key: string
  },
  db: Db = defaultDb,
) {
  const credits = creditsFor({ actionClass: i.actionClass, completed: i.completed, ownKey: i.ownKey })
  if (i.agentRunId) {
    await db.agentRun.update({ where: { id: i.agentRunId }, data: { actionClass: i.actionClass, actorPersonId: i.actorPersonId, creditsDrawn: credits } }).catch(() => null)
  }
  if (credits === 0) return null
  const sourceKey = `draw:${i.agentRunId ?? i.key}`
  const found = await db.creditLedgerEntry.findUnique({ where: { sourceKey } })
  if (found) return found
  return db.creditLedgerEntry.create({
    data: {
      tenantCompanyId: i.companyId, kind: 'DRAW', cents: 0, credits: -credits, actionClass: i.actionClass, actorPersonId: i.actorPersonId,
      servingModel: i.servingModel, skillKey: i.skillKey, agentRunId: i.agentRunId, sourceKey,
    },
  })
}

// ── Seats and flow ──────────────────────────────────────────────────────

/** The firm's billable seats on a day: the one reader the seat charge and the Plan & billing statement share. */
export async function readSeatCount(companyId: string, on: Date, deps: BillingDeps = {}): Promise<number> {
  const db = deps.db ?? defaultDb
  const rows = await db.context.findMany({
    where: { companyId },
    select: { type: true, revokedAt: true, role: { select: { permissions: true, name: true } } },
  })
  return countSeats(rows.map((r) => ({ type: r.type, revokedAt: r.revokedAt, holdsWork: holdsADesk(r.role?.permissions ?? null), roleName: r.role?.name ?? null })), on)
}

/** One month of seats for one firm, recorded once. Nothing is recorded inside the free days. */
export async function chargeSeatMonth(i: { companyId: string; monthStart: Date; monthEnd: Date; personId?: string | null }, deps: BillingDeps = {}) {
  const db = deps.db ?? defaultDb
  const company = await db.company.findUnique({ where: { id: i.companyId }, select: { activatedAt: true, createdAt: true, billingExempt: true } })
  if (!company) return { ok: false as const, says: 'There is no such firm.' }
  if (company.billingExempt) return { ok: false as const, says: 'This firm is not billed.' }
  const seats = await readSeatCount(i.companyId, i.monthStart, deps)
  const lifetime = await db.lifetimeGrant.findUnique({ where: { tenantCompanyId: i.companyId }, select: { id: true } })
  const due = seatMonthCharge({ startedAt: company.activatedAt ?? company.createdAt, monthStart: i.monthStart, seats, shape: lifetime ? 'LIFETIME' : 'MONTHLY' })
  if (!due.owed) return { ok: false as const, says: due.why }
  const charge = await recordCharge({
    tenantCompanyId: i.companyId, kind: 'SEATS', amountCents: due.amountCents, seatCount: due.seats,
    periodStart: i.monthStart, periodEnd: i.monthEnd, sourceKey: `seats:${i.companyId}:${i.monthStart.toISOString().slice(0, 7)}`,
    createdByPersonId: i.personId ?? null,
  }, deps)
  return { ok: true as const, charge }
}

// The flow fee is not charged per payment. Decision 189 bills it once a
// cycle from settled payments (clientCycleFee and supplierCycleFee in
// tenant-fee), with the cap, the minimum, day 61 and rule 8. The per-payment
// chargeFlow was removed so the two can never both be wired.

/** A person sets whose flow a sell line is (decision 175), with a reason; every change is ledgered. */
export async function setFlowOrigin(i: { sellContractId: string; to: FlowOrigin; byPersonId: string; reason: string }, deps: BillingDeps = {}) {
  const db = deps.db ?? defaultDb
  const reason = (i.reason ?? '').trim()
  if (!reason) return { ok: false as const, says: 'Say why this flow is the firm’s own or one Etyme originated.' }
  if (i.to !== 'OWNED' && i.to !== 'ORIGINATED') return { ok: false as const, says: 'A flow is either the firm’s own or one Etyme originated.' }
  const line = await db.sellContract.findUnique({ where: { id: i.sellContractId }, select: { id: true, flowOrigin: true, companyId: true } })
  if (!line) return { ok: false as const, says: 'There is no such line.' }
  if (line.flowOrigin === i.to) return { ok: true as const, changed: false }
  const now = deps.now ?? new Date()
  await db.$transaction([
    db.flowOriginChange.create({ data: { sellContractId: line.id, from: line.flowOrigin, to: i.to, byPersonId: i.byPersonId, reason, at: now } }),
    db.sellContract.update({ where: { id: line.id }, data: { flowOrigin: i.to, flowOriginSetById: i.byPersonId, flowOriginSetAt: now } }),
  ])
  void emit({ type: 'billing.flow_origin_set', companyId: line.companyId, subjectType: 'SellContract', subjectId: line.id, actorPersonId: i.byPersonId, payload: { from: line.flowOrigin, to: i.to, reason } })
  return { ok: true as const, changed: true }
}

// ── The provider's paid report ─────────────────────────────────────────

/**
 * Marks a charge paid from a verified report, once per event. A credit pack
 * adds its credits; a seat month becomes a subscription receipt, so an
 * affiliate earns on it through the existing ledger.
 */
export async function recordPaid(
  r: { eventId: string; type: string; chargeId: string | null; linkId: string | null; reference: string | null; /** False: the provider says the money has not arrived (a bank debit still on its way). */ settled?: boolean },
  deps: BillingDeps = {},
): Promise<{ ok: true; chargeId: string; already: boolean } | { ok: false; says: string }> {
  const db = deps.db ?? defaultDb
  const now = deps.now ?? new Date()
  const seen = await db.paymentWebhookEvent.findUnique({ where: { id: r.eventId } })
  // Only an event that finished is a repeat; one stopped halfway is worked again.
  if (seen?.processedAt) return { ok: true, chargeId: seen.chargeId ?? r.chargeId ?? '', already: true }
  const charge = r.chargeId
    ? await db.billingCharge.findUnique({ where: { id: r.chargeId } })
    : r.linkId ? await db.billingCharge.findFirst({ where: { linkId: r.linkId } }) : null
  const keep = (processedAt: Date | null) => db.paymentWebhookEvent.upsert({
    where: { id: r.eventId }, create: { id: r.eventId, type: r.type, chargeId: charge?.id ?? null, processedAt }, update: { chargeId: charge?.id ?? null, processedAt },
  })
  if (!charge) { await keep(null); return { ok: false, says: 'No charge matches this payment.' } }
  if (charge.status === 'PAID') { await keep(now); return { ok: true, chargeId: charge.id, already: true } }
  // Rule 6 (189): paid only when the money arrived. The event stays open; the provider's later report that the debit settled marks it paid.
  if (r.settled === false) { await keep(null); return { ok: false, says: 'The payment provider has not said this money arrived yet, so the charge stays unpaid.' } }
  if (chargeIsSettledOrClosed(charge.status)) {
    // Money arrived on a charge that was voided or reversed. It is never swallowed: the webhook is refused and the event stays open.
    await keep(null)
    // No event type for this exists yet (lib/events is conversation's); the refusal and the open event are the record.
    console.error(`billing: payment event ${r.eventId} arrived on ${charge.status} charge ${charge.id}`)
    return { ok: false, says: 'A payment arrived on a charge that was voided or reversed. Etyme staff check it before anything is recorded.' }
  }
  await db.$transaction(async (tx) => {
    await tx.billingCharge.update({ where: { id: charge.id }, data: { status: 'PAID', paidAt: now, receiptRef: r.reference } })
    if (charge.kind === 'CREDIT_PACK') {
      const pkg = packageByCents(charge.amountCents)
      await tx.creditLedgerEntry.create({
        data: {
          tenantCompanyId: charge.tenantCompanyId, kind: pkg ? 'PACKAGE' : 'PURCHASE', cents: charge.amountCents,
          credits: pkg ? PACKAGES[pkg].credits : null, packageKey: pkg, chargeId: charge.id, sourceKey: `purchase:${charge.id}`,
        },
      })
    }
    await tx.paymentWebhookEvent.upsert({
      where: { id: r.eventId }, create: { id: r.eventId, type: r.type, chargeId: charge.id, processedAt: now }, update: { chargeId: charge.id, processedAt: now },
    })
  })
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
  const { capView } = await import('./ai-caps-db')
  const [balanceCredits, draws, charges, ctx, flow, caps, lifetime] = await Promise.all([
    creditBalance(companyId, db),
    db.creditLedgerEntry.findMany({ where: { tenantCompanyId: companyId, kind: 'DRAW', createdAt: { gte: from, lt: to } }, select: { credits: true, servingModel: true, actionClass: true } }),
    db.billingCharge.findMany({ where: { tenantCompanyId: companyId }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, kind: true, amountCents: true, currency: true, status: true, linkUrl: true, createdAt: true, paidAt: true, rateBp: true } }),
    db.context.findMany({ where: { companyId }, select: { type: true, revokedAt: true, role: { select: { permissions: true, name: true } } } }),
    db.billingCharge.groupBy({ by: ['kind', 'rateBp'], where: { tenantCompanyId: companyId, kind: { in: ['FLOW_BUYER', 'FLOW_SELLER'] } }, _sum: { amountCents: true }, _count: { _all: true } }),
    capView(companyId, now, db),
    db.lifetimeGrant.findUnique({ where: { tenantCompanyId: companyId }, select: { tierKey: true, maxSeats: true } }),
  ])
  const byModel = new Map<string, { model: string; credits: number; actions: number }>()
  const byClass = new Map<string, { actionClass: string; credits: number; actions: number }>()
  let used = 0
  for (const d of draws) {
    const c = -(d.credits ?? 0)
    used += c
    const m = d.servingModel ?? 'Not recorded'
    const rm = byModel.get(m) ?? { model: m, credits: 0, actions: 0 }
    rm.credits += c; rm.actions += 1; byModel.set(m, rm)
    const k = d.actionClass ?? 'Not recorded'
    const rc = byClass.get(k) ?? { actionClass: k, credits: 0, actions: 0 }
    rc.credits += c; rc.actions += 1; byClass.set(k, rc)
  }
  return {
    balanceCredits,
    drawsThisMonth: {
      credits: used, actions: draws.length,
      byClass: [...byClass.values()].sort((a, b) => b.credits - a.credits),
      byModel: [...byModel.values()].sort((a, b) => b.credits - a.credits),
    },
    // A link is shown as payable only once it was issued; a waiting or not-live charge has none.
    charges: charges.map((c) => ({ ...c, linkUrl: c.status === 'LINK_ISSUED' ? c.linkUrl : null })),
    flowByRate: flow.map((f) => ({ kind: f.kind, rateBp: f.rateBp ?? 0, cents: f._sum.amountCents ?? 0, count: f._count._all })),
    lifetime,
    seatsToday: countSeats(ctx.map((r) => ({ type: r.type, revokedAt: r.revokedAt, holdsWork: holdsADesk(r.role?.permissions ?? null), roleName: r.role?.name ?? null })), now),
    caps: { trial: caps.trial, day: caps.day, tz: caps.tz, tenantDay: caps.tenantDay, people: caps.people },
  }
}

/** The margin guardrail over the month (§10.7): each class's measured cost against its list price; a flag is for review only. */
export async function marginReview(companyId: string | null, from: Date, to: Date, db: Db = defaultDb) {
  const rows = await db.agentRun.groupBy({
    by: ['actionClass'], where: { ...(companyId ? { companyId } : {}), at: { gte: from, lt: to }, actionClass: { not: null }, verdict: 'PASS' },
    _sum: { costMicros: true }, _count: { _all: true },
  })
  return rows.filter((r) => r.actionClass && r.actionClass in ACTION_CREDITS).map((r) => ({
    actionClass: r.actionClass as ActionClass, completedActions: r._count._all, costMicros: r._sum.costMicros ?? 0,
    ...marginFlag({ actionClass: r.actionClass as ActionClass, completedActions: r._count._all, costMicros: r._sum.costMicros ?? 0 }),
  }))
}
