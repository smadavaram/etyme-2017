/**
 * The supplier's flow fee, settled from the payment (decisions 175, 177,
 * 189, 208). One door: `settleFlowFee`, called once a client invoice's
 * payment has committed (`emitInvoicePaid`), for every way a payment is
 * recorded (the invoice's own page, a payment run marked paid, the twin).
 *
 * - The fee applies only where Etyme itself is the MSP running the client's
 *   program on the day the payment settled (decision 210, `feeRulesAt`). A
 *   flow with no MSP, or another MSP's, earns Etyme nothing.
 * - The fee is the supplier rate of Etyme's own configuration, 2% of what
 *   settled, on the supplier, never the client's money.
 * - Only a payment that leaves the client invoice PAID earns it, and only
 *   where both firms are on Etyme and the invoice was issued and its payment
 *   recorded in Etyme (rule 8, `flowFeeApplies`). A payment recorded as
 *   settled outside Etyme earns nothing.
 * - Day 61 (rule 5): a payment that settles inside the supplier's 60 free
 *   days is recorded at $0.00, with the sentence, so the Owner reads why.
 * - Once per invoice (the charge's source key), so a retry never charges
 *   twice. It is a charge row, an open item on Etyme's side, and it is
 *   invoiced once a cycle on the monthly statement (`issueFlowStatement`),
 *   never charged by itself.
 */
import { prisma as defaultDb } from '@/lib/db'
import type { PrismaClient } from '@prisma/client'
import { recordCharge, type BillingDeps } from './billing-db'
import { PRICING, bpOf } from './pricing-flow'
import { cycle, cycleStart, firstChargedDay, flowFeeApplies } from './tenant-fee'
import { issueEtymeInvoice } from './etyme-books-db'
import { TAX_NOT_CALCULATED } from './billing-module'
import { firstOwnBusinessOn } from './own-business'
import { reportError } from '@/lib/alerts'
import { feeRulesAt } from './fee-rules-db'

type Db = PrismaClient

export type FlowFeeOutcome =
  | { charged: true; chargeId: string; feeCents: number; basisCents: number; says: string }
  | { charged: false; says: string }

const dollars = (c: number) => `$${(c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** Which cycle of the supplier's a day falls in (0 = the activation's own). */
export function cycleIndexOn(activatedAt: Date, on: Date): number {
  let n = 0
  while (cycleStart(activatedAt, n + 1).getTime() <= on.getTime()) n++
  return n
}

/**
 * Where the supplier's 60 free days start (decision 209, answer 1): its
 * recorded activation, else the first act of its own business. Never the
 * day it signed up. Null: the clock has not started.
 */
export function trialClockStart(i: { activatedAt: Date | null; firstOwnBusinessOn: Date | null }): Date | null {
  return i.activatedAt ?? i.firstOwnBusinessOn
}

const NOT_STARTED = 'The 60 free days have not started: they start when the firm places someone or issues its own bill.'

async function clockOf(c: { id: string; activatedAt: Date | null }, db: Db): Promise<Date | null> {
  return trialClockStart({ activatedAt: c.activatedAt, firstOwnBusinessOn: c.activatedAt ? null : await firstOwnBusinessOn(c.id, db) })
}

/**
 * The fee one settled invoice earns, pure. Day 61 by the day: a payment on
 * a free day earns $0.00; the supplier's fee is flat, with no cap and no
 * minimum, so the cycle's fee is the sum of its payments' fees.
 */
export function flowFeeFor(i: { settledCents: number; settledOn: Date; supplierActivatedAt: Date; supplierBp?: number }): { feeCents: number; free: boolean } {
  const free = i.settledOn.getTime() < firstChargedDay(i.supplierActivatedAt).getTime()
  return { feeCents: free ? 0 : bpOf(i.settledCents, i.supplierBp ?? PRICING.flowSellerBp), free }
}

export async function settleFlowFee(
  r: { invoiceId: string; status: string; paymentId: string },
  deps: BillingDeps & { now?: Date } = {},
): Promise<FlowFeeOutcome> {
  const db = (deps.db ?? defaultDb) as Db
  if (r.status !== 'PAID') return { charged: false, says: 'The fee is charged only when the client invoice is paid, never when it is issued.' }
  const payment = await db.payment.findUnique({
    where: { id: r.paymentId },
    select: { receivedAt: true, settledAt: true, settledVia: true, payerCompanyId: true, receivedByCompanyId: true },
  })
  const invoice = await db.invoice.findUnique({ where: { id: r.invoiceId }, select: { id: true, number: true, total: true, currency: true, status: true } })
  if (!payment || !invoice || !payment.receivedByCompanyId || !payment.payerCompanyId) return { charged: false, says: 'This payment names no supplier and client, so it carries no flow fee.' }
  const [supplier, client] = await Promise.all([
    db.company.findUnique({ where: { id: payment.receivedByCompanyId }, select: { id: true, claimedAt: true, activatedAt: true } }),
    db.company.findUnique({ where: { id: payment.payerCompanyId }, select: { claimedAt: true } }),
  ])
  if (!supplier) return { charged: false, says: 'The supplier is not on Etyme, so this payment carries no flow fee.' }
  const rule = flowFeeApplies({
    clientOnRecord: client?.claimedAt != null,
    supplierOnRecord: supplier.claimedAt != null,
    issuedInEtyme: true,
    paymentMatchedInEtyme: payment.settledVia !== 'OUTSIDE',
    invoiceStatus: invoice.status,
  })
  if (!rule.applies) return { charged: false, says: rule.why }
  // The fee follows the cash (191): the day it became paid where the rail or staff said so, else the day it was recorded as received.
  const settledOn = payment.settledAt ?? payment.receivedAt
  // Decision 210: Etyme's fee applies only when Etyme is the MSP in the flow, by its own configuration.
  const msp = await feeRulesAt(payment.payerCompanyId, settledOn, db)
  if (!msp.applies) return { charged: false, says: msp.why }
  const supplierBp = msp.rules.supplierBp
  const pct = `${supplierBp / 100}%`

  // Etyme bills in US dollars (177). A fee on another currency is never added to a dollar statement, and never converted by guess.
  const currency = (invoice.currency ?? '').toUpperCase()
  if (currency !== 'USD') {
    const says = `Flow fee on ${invoice.number}: not worked out. It settled in ${currency || 'no named currency'}, and Etyme bills in US dollars; a fee is never converted by guess. A person checks it.`
    void reportError(`Flow fee left for a person (invoice ${invoice.id}): ${says}`, new Error(says))
    return { charged: false, says }
  }
  const basisCents = Math.round(Number(invoice.total) * 100)
  // The tenant's clock: its activation, else its first own-business act (209); none yet, nothing is charged.
  const activatedAt = await clockOf(supplier, db)
  if (!activatedAt) return { charged: false, says: `Flow fee on ${invoice.number}: ${dollars(0)}. ${NOT_STARTED}` }
  const { feeCents, free } = flowFeeFor({ settledCents: basisCents, settledOn, supplierActivatedAt: activatedAt, supplierBp })
  // The cycle it is stated in is the one open when it is recorded: a payment
  // dated into a cycle that has ended would miss that cycle's issued statement.
  const recordedOn = deps.now ?? new Date()
  let n = cycleIndexOn(activatedAt, settledOn.getTime() > recordedOn.getTime() ? settledOn : recordedOn)
  // A cycle closed early already has its statement, which never changes: the fee goes on the next one.
  while (await db.etymeInvoice.findUnique({ where: { sourceKey: `flow-statement:${supplier.id}:${n}` }, select: { id: true } })) n++
  const c = cycle(activatedAt, n)
  const charge = await recordCharge({
    tenantCompanyId: supplier.id, kind: 'FLOW_SELLER', amountCents: feeCents, currency: invoice.currency,
    sourceKey: `flow-seller:${invoice.id}`, basisCents, rateBp: supplierBp,
    periodStart: c.start, periodEnd: c.end,
  }, deps)
  if (!charge.sourceInvoiceId) {
    await db.billingCharge.update({ where: { id: charge.id }, data: { sourceInvoiceId: invoice.id, sourcePaymentId: r.paymentId } })
  }
  const says = free
    ? `Flow fee on ${invoice.number}: ${dollars(0)}. ${dollars(basisCents)} settled inside your 60 free days; the ${pct} starts on day 61.`
    : `Flow fee on ${invoice.number}: ${dollars(feeCents)}, ${pct} of the ${dollars(basisCents)} settled. It is on your next monthly statement.`
  return { charged: true, chargeId: charge.id, feeCents, basisCents, says }
}

/**
 * The monthly statement for a supplier's cycle (decision 177): one Etyme
 * invoice carrying a flow-fee line for every settled payment in the cycle,
 * and the $0.00 tax line. Issued once per cycle by its source key; an issued
 * statement never changes, and a payment that settles after it lands on the
 * next one. Refused in a sentence while the cycle is still running, unless
 * `closeNow` (a person closing it early, for a walk or the month close).
 */
export async function issueFlowStatement(
  i: { companyId: string; cycleIndex?: number; now?: Date; closeNow?: boolean; byPersonId?: string | null },
  db: Db = defaultDb as Db,
) {
  const now = i.now ?? new Date()
  const supplier = await db.company.findUnique({ where: { id: i.companyId }, select: { id: true, activatedAt: true } })
  if (!supplier) return { ok: false as const, says: 'There is no such firm.' }
  const activatedAt = await clockOf(supplier, db)
  if (!activatedAt) return { ok: false as const, says: NOT_STARTED }
  const n = i.cycleIndex ?? Math.max(0, cycleIndexOn(activatedAt, now) - (i.closeNow ? 0 : 1))
  const c = cycle(activatedAt, n)
  if (!i.closeNow && c.end.getTime() >= now.getTime()) return { ok: false as const, says: 'This cycle is still running. Its statement is issued the day after it ends.' }
  const charges = await db.billingCharge.findMany({
    where: { tenantCompanyId: i.companyId, kind: 'FLOW_SELLER', periodStart: c.start, status: { notIn: ['VOID', 'REVERSED'] } },
    orderBy: { createdAt: 'asc' },
  })
  if (charges.length === 0) return { ok: false as const, says: 'Nothing settled in this cycle, so there is no flow fee to state.' }
  // A statement of $0.00 would read "to pay" for ever: nobody can pay nothing, and nobody can confirm it.
  if (charges.every((x) => x.amountCents === 0)) return { ok: false as const, says: 'Every payment in this cycle settled inside the 60 free days, so nothing is owed and no statement is issued.' }
  const numbers = new Map(
    (await db.invoice.findMany({ where: { id: { in: charges.map((x) => x.sourceInvoiceId).filter((x): x is string => !!x) } }, select: { id: true, number: true } }))
      .map((x) => [x.id, x.number]),
  )
  const lines = charges.map((x) => ({
    kind: 'FLOW_SELLER' as const,
    description: `Flow fee, 2% of ${dollars(x.basisCents ?? 0)} settled on ${numbers.get(x.sourceInvoiceId ?? '') ?? 'a client invoice'}`,
    quantity: 1, unitCents: x.amountCents, amountCents: x.amountCents,
  }))
  const issued = await issueEtymeInvoice({
    tenantCompanyId: i.companyId, kind: 'SUBSCRIPTION', taxNote: TAX_NOT_CALCULATED,
    lines: [...lines, { kind: 'TAX', description: TAX_NOT_CALCULATED, quantity: 1, unitCents: 0, amountCents: 0 }],
    periodStart: c.start, periodEnd: c.end, dueDays: 30,
    sourceKey: `flow-statement:${i.companyId}:${n}`, byPersonId: i.byPersonId ?? null, now,
  }, db)
  // Each fee the statement carries leaves Not live: it is invoiced on the statement now, and open until the statement is paid.
  if (issued.ok) {
    await db.billingCharge.updateMany({
      where: { id: { in: charges.map((x) => x.id) }, status: { in: ['NOT_LIVE', 'AWAITING_APPROVAL'] } },
      data: { status: 'ON_STATEMENT', issuedAt: issued.invoice.issuedAt },
    })
  }
  return issued
}

/** The supplier's ended cycles that hold fees not yet on a statement, oldest first: a missed night is caught up. */
export async function flowCyclesDue(companyId: string, now: Date, db: Db = defaultDb as Db): Promise<number[]> {
  const supplier = await db.company.findUnique({ where: { id: companyId }, select: { id: true, activatedAt: true } })
  if (!supplier) return []
  const activatedAt = await clockOf(supplier, db)
  if (!activatedAt) return []
  const open = await db.billingCharge.findMany({
    where: { tenantCompanyId: companyId, kind: 'FLOW_SELLER', periodEnd: { lt: now }, status: { in: ['NOT_LIVE', 'AWAITING_APPROVAL'] } },
    select: { periodStart: true }, distinct: ['periodStart'],
  })
  return [...new Set(open.filter((o) => o.periodStart).map((o) => cycleIndexOn(activatedAt, o.periodStart!)))].sort((a, b) => a - b)
}
