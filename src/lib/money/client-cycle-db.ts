/**
 * B1/B2: the client's cycle, written (decisions 175, 177, 189, 191, 209).
 * One door: `issueClientCycle`. It reads the record, asks the pure rules
 * (`clientCycleStatement`) and writes, once per cycle by source key:
 *
 * - the client's statement: its seat tier (decision 210), its 1% fee (or its share where an
 *   agency absorbs), extra lines for earlier months, and the $0.00 tax line;
 * - each absorbing agency's invoice for its slice of the client's fee;
 * - a credit note against an earlier statement that comes to less now.
 *
 * Which payments count is rule 8 (`flowFeeApplies`): an invoice issued in
 * Etyme, paid in full, its payment recorded in Etyme, both firms on Etyme,
 * in US dollars. And only where Etyme itself was the MSP running the client's
 * program the day the payment settled (decision 210, `fee-rules-db`): a
 * client whose program Etyme does not run carries no client fee and no
 * minimum, only its seat tier. Nothing here moves money; Etyme bills only
 * its own fees.
 */
import type { PrismaClient } from '@prisma/client'
import { prisma as defaultDb } from '@/lib/db'
import { reportError } from '@/lib/alerts'
import { clientLineWhere } from './team-lines'
import { TAX_NOT_CALCULATED, monthKey, FLOW_TERMS } from './billing-module'
import { readSeatCount } from './billing-db'
import { issueCreditNote, issueEtymeInvoice } from './etyme-books-db'
import { cycleIndexOn, trialClockStart } from './flow-fee-db'
import { clientCycleStatement, ratesAt, siteSpans, startedOn, type EarlierCycle, type SellLineFact } from './client-cycle'
import { configuredFeeRules, mspWindowsFor } from './fee-rules-db'
import { clipToFeeWindows, feeRulesOn } from './fee-rules'
import { absorbNow, cycle, flowFeeApplies, lateMonthOf, type ConsultantSpan, type Settlement } from './tenant-fee'

type Db = PrismaClient
export const SYSTEM_CLIENT_CYCLE = 'system:client-cycle'
const DAY_MS = 86_400_000

export const clientStatementKey = (clientId: string, n: number) => `client-cycle:${clientId}:${n}`
const absorbedKey = (clientId: string, n: number, agencyId: string) => `client-fee-absorbed:${clientId}:${n}:${agencyId}`
const creditKey = (clientId: string, m: number, n: number) => `client-fee-credit:${clientId}:${m}:${n}`

/** The settled payments, rates, spans and agencies behind one client's fees, from the record. */
async function factsFor(clientId: string, db: Db) {
  const client = await db.company.findUnique({ where: { id: clientId }, select: { claimedAt: true } })
  // Decision 210: the fee is the MSP's own rule set, and Etyme's applies only where Etyme is that MSP.
  const [windows, rulesByMsp] = await Promise.all([mspWindowsFor(clientId, db), configuredFeeRules(db)])
  const payments = await db.payment.findMany({
    where: { payerCompanyId: clientId, invoiceId: { not: null } },
    select: { id: true, invoiceId: true, receivedAt: true, settledAt: true, settledVia: true, receivedByCompanyId: true },
  })
  const invoiceIds = [...new Set(payments.map((p) => p.invoiceId!))]
  const invoices = invoiceIds.length ? await db.invoice.findMany({
    where: { id: { in: invoiceIds } },
    select: { id: true, status: true, currency: true, periodStart: true, invoiceLines: { select: { personId: true, sellContractId: true, amountCents: true, servicePeriodStart: true } } },
  }) : []
  const agencyIds = [...new Set(payments.map((p) => p.receivedByCompanyId).filter((x): x is string => !!x))]
  const onRecord = new Set((await db.company.findMany({ where: { id: { in: agencyIds }, claimedAt: { not: null } }, select: { id: true } })).map((c) => c.id))
  const refunds = payments.length ? await db.paymentRefund.findMany({ where: { paymentId: { in: payments.map((p) => p.id) }, status: 'APPROVED' } }) : []

  const settlements: Settlement[] = []
  const agencyOf: Record<string, string> = {}
  for (const inv of invoices) {
    const ps = payments.filter((p) => p.invoiceId === inv.id)
    const agency = ps[0]?.receivedByCompanyId ?? null
    const rule = flowFeeApplies({
      clientOnRecord: client?.claimedAt != null, supplierOnRecord: agency != null && onRecord.has(agency),
      issuedInEtyme: true, paymentMatchedInEtyme: ps.every((p) => p.settledVia !== 'OUTSIDE'), invoiceStatus: inv.status,
    })
    if (!rule.applies || !agency) continue
    // The fee follows the cash: the day the payment that cleared it settled.
    const on = new Date(Math.max(...ps.map((p) => (p.settledAt ?? p.receivedAt).getTime())))
    // No MSP with fee rules ran the program that day: the payment, and any refund of it, carries no fee.
    if (!feeRulesOn({ windows, on, rulesByMsp }).applies) continue
    // A line with no person (a milestone, a one-time charge) has no bill rate, so the cycle refuses rather than guess its cap.
    const people = new Map<string, { cents: number; serviceOn: Date }>()
    for (const l of inv.invoiceLines) {
      const id = l.personId ?? `line-without-a-person:${inv.id}`
      const serviceOn = l.servicePeriodStart ?? inv.periodStart
      const was = people.get(id)
      people.set(id, { cents: (was?.cents ?? 0) + l.amountCents, serviceOn: was && was.serviceOn < serviceOn ? was.serviceOn : serviceOn })
    }
    for (const [contractorId, p] of people) {
      settlements.push({ contractorId, agencyId: agency, cents: p.cents, currency: inv.currency, on, serviceOn: p.serviceOn })
      agencyOf[contractorId] ??= agency
    }
    for (const r of refunds.filter((x) => ps.some((p) => p.id === x.paymentId))) {
      // A refund on a bill for two or more people is not split by guess: its cycle refuses (no service day).
      const only = people.size === 1 ? [...people.entries()][0] : null
      settlements.push({ contractorId: only?.[0] ?? `refund:${r.id}`, agencyId: agency, cents: -r.amountCents, currency: inv.currency, on: r.decidedAt ?? r.at, paymentSettledOn: on, paymentServiceOn: only?.[1].serviceOn ?? null })
    }
  }

  // The client's own lines, less the member lines of outcome work (record 120): a hidden team member is
  // never counted on the client's statement, and brings no minimum, because she is not on its site.
  const lines = await db.sellContract.findMany({
    where: clientLineWhere({ clientCompanyId: clientId, state: { not: 'DRAFT' } }),
    select: { personId: true, companyId: true, state: true, billRate: true, rateUnit: true, statedHoursPerUnit: true, startDate: true, endDate: true },
    orderBy: { startDate: 'asc' },
  })
  // On site means a line somebody activated: one waiting on its papers, or called off, brings no minimum.
  const consultants: ConsultantSpan[] = clipToFeeWindows(siteSpans(lines as SellLineFact[]), windows, rulesByMsp)
  const sellerOf = new Map<string, string>()
  for (const l of lines) sellerOf.set(l.personId, l.companyId)
  for (const [p, a] of sellerOf) agencyOf[p] ??= a
  return { settlements, consultants, agencyOf, lines }
}

/** What each earlier cycle was invoiced, credited and billed extra, from Etyme's own invoices. */
async function earlierCycles(clientId: string, upTo: number, activatedAt: Date, sellLines: readonly SellLineFact[], db: Db): Promise<EarlierCycle[]> {
  const out: EarlierCycle[] = []
  const statements = await db.etymeInvoice.findMany({ where: { sourceKey: { startsWith: `client-cycle:${clientId}:` } }, select: { id: true, sourceKey: true } })
  const lines = statements.length ? await db.etymeInvoiceLine.findMany({ where: { invoiceId: { in: statements.map((s) => s.id) }, kind: 'CLIENT_FEE' } }) : []
  const absorbedHeads = await db.etymeInvoice.findMany({ where: { sourceKey: { startsWith: `client-fee-absorbed:${clientId}:` } }, select: { sourceKey: true, totalCents: true } })
  const credits = await db.etymeCreditNote.findMany({ where: { sourceKey: { startsWith: `client-fee-credit:${clientId}:` } }, select: { sourceKey: true, amountCents: true } })
  for (let m = 0; m < upTo; m++) {
    const own = statements.find((s) => s.sourceKey === clientStatementKey(clientId, m))
    const month = monthKey(cycle(activatedAt, m).start)
    const invoicedOwn = own ? lines.filter((l) => l.invoiceId === own.id && lateMonthOf(l.description) == null).reduce((n, l) => n + l.amountCents, 0) : 0
    const absorbed = absorbedHeads.filter((h) => h.sourceKey.startsWith(`client-fee-absorbed:${clientId}:${m}:`))
    out.push({
      cycleIndex: m,
      invoicedCents: invoicedOwn + absorbed.reduce((n, h) => n + h.totalCents, 0),
      creditedBeforeCents: credits.filter((c) => c.sourceKey?.startsWith(`client-fee-credit:${clientId}:${m}:`)).reduce((n, c) => n + c.amountCents, 0),
      extraBilledBeforeCents: lines.filter((l) => lateMonthOf(l.description) === month).reduce((n, l) => n + l.amountCents, 0),
      absorbed: absorbed.length > 0,
      // That month's own rates: a later raise never bills it again.
      rates: ratesAt(sellLines, cycle(activatedAt, m).end),
    })
  }
  return out
}

/**
 * Issues one client's statement for one cycle, once. Refused in a sentence
 * while the cycle runs, before the client's clock starts, or where a rule
 * refuses the cycle; refused too where nothing is owed (a $0.00 statement
 * nobody can pay).
 */
export async function issueClientCycle(i: { clientId: string; cycleIndex: number; now?: Date }, db: Db = defaultDb as Db) {
  const now = i.now ?? new Date()
  const company = await db.company.findUnique({ where: { id: i.clientId }, select: { id: true, activatedAt: true, billingExempt: true } })
  if (!company) return { ok: false as const, says: 'There is no such firm.' }
  if (company.billingExempt) return { ok: false as const, says: 'This firm is not billed.' }
  const activatedAt = trialClockStart({ activatedAt: company.activatedAt, firstOwnBusinessOn: null })
  if (!activatedAt) return { ok: false as const, says: 'The 60 free days have not started, so nothing is billed.' }
  const n = i.cycleIndex
  const c = cycle(activatedAt, n)
  if (c.end.getTime() + 86_400_000 > now.getTime()) return { ok: false as const, says: 'This cycle is still running. Its statement is issued the day after it ends.' }
  const key = clientStatementKey(i.clientId, n)
  const found = await db.etymeInvoice.findUnique({ where: { sourceKey: key } })
  if (found) return { ok: true as const, already: true, invoiceId: found.id }

  const facts = await factsFor(i.clientId, db)
  const absorbRows = await db.clientFeeAbsorbChange.findMany({ where: { clientCompanyId: i.clientId, at: { lte: new Date(c.end.getTime() + DAY_MS - 1) } } })
  const endExcl = c.end.getTime() + DAY_MS
  const serving = new Set<string>()
  for (const s of facts.settlements) {
    const t = (s.cents >= 0 ? (s.serviceOn ?? s.on) : (s.paymentServiceOn ?? s.on)).getTime()
    if (t >= c.start.getTime() && t < endExcl && s.agencyId) serving.add(s.agencyId)
  }
  for (const l of facts.lines) if (startedOn(l) && l.startDate.getTime() < endExcl && (l.endDate == null || l.endDate.getTime() >= c.start.getTime())) serving.add(l.companyId)
  const agencyIds = [...serving].sort()
  const absorbOf: Record<string, boolean> = {}
  for (const a of agencyIds) absorbOf[a] = absorbNow(absorbRows.filter((r) => r.supplierCompanyId === a).map((r) => ({ seq: r.seq, absorb: r.toAbsorb })))

  const r = clientCycleStatement({
    clientActivatedAt: activatedAt, cycleIndex: n, settlements: facts.settlements, rates: ratesAt(facts.lines as SellLineFact[], c.end),
    consultants: facts.consultants, agencyOf: facts.agencyOf, agencyIds, absorbOf,
    seats: { count: await readSeatCount(i.clientId, c.start, { db }), lifetime: !!(await db.lifetimeGrant.findUnique({ where: { tenantCompanyId: i.clientId }, select: { id: true } })) },
    earlier: await earlierCycles(i.clientId, n, activatedAt, facts.lines as SellLineFact[], db),
  })
  if (!r.ok) return r
  for (const left of r.leftForAPerson) void reportError(`Client fee left for a person (client ${i.clientId}, cycle ${left.cycleIndex}): ${left.says}`, new Error(left.says))

  const absorbedIssued = []
  for (const a of r.absorbed) {
    const inv = await issueEtymeInvoice({
      tenantCompanyId: a.agencyId, kind: 'SUBSCRIPTION', taxNote: TAX_NOT_CALCULATED,
      lines: [
        { kind: 'CLIENT_FEE_ABSORBED', description: `${a.says}, ${monthKey(c.start)}`, quantity: 1, unitCents: a.cents, amountCents: a.cents },
        { kind: 'TAX', description: TAX_NOT_CALCULATED, quantity: 1, unitCents: 0, amountCents: 0 },
      ],
      periodStart: c.start, periodEnd: c.end, dueDays: FLOW_TERMS.netDays, sourceKey: absorbedKey(i.clientId, n, a.agencyId), now,
    }, db)
    if (!inv.ok) return inv
    absorbedIssued.push(inv.invoice.id)
  }
  const credited = []
  for (const cr of r.credits) {
    const against = await db.etymeInvoice.findUnique({ where: { sourceKey: clientStatementKey(i.clientId, cr.cycleIndex) }, select: { id: true } })
    if (!against) { void reportError(`Client fee credit with no statement (client ${i.clientId}, cycle ${cr.cycleIndex})`, new Error('no statement')); continue }
    const note = await issueCreditNote({ invoiceId: against.id, amountCents: cr.cents, reason: `Client fee for ${monthKey(cycle(activatedAt, cr.cycleIndex).start)} worked out again after a refund or a later payment.`, byPersonId: SYSTEM_CLIENT_CYCLE, sourceKey: creditKey(i.clientId, cr.cycleIndex, n), now }, db)
    if (note.ok) credited.push(note.creditNote.id)
    else void reportError(`Client fee credit refused (client ${i.clientId}, cycle ${cr.cycleIndex}): ${note.says}`, new Error(note.says))
  }
  if (r.totalCents === 0) return { ok: false as const, says: 'Nothing is owed for this cycle, so no statement is issued.', absorbedIssued, credited }
  const issued = await issueEtymeInvoice({
    tenantCompanyId: i.clientId, kind: 'SUBSCRIPTION', taxNote: TAX_NOT_CALCULATED, lines: r.clientLines,
    periodStart: c.start, periodEnd: c.end, dueDays: FLOW_TERMS.netDays, sourceKey: key, now,
  }, db)
  if (!issued.ok) return issued
  return { ok: true as const, already: issued.already, invoiceId: issued.invoice.id, totalCents: issued.invoice.totalCents, absorbedIssued, credited }
}

/** The client's cycles that ended and have no statement after the last one issued, oldest first: a missed night is caught up. */
export async function clientCyclesDue(clientId: string, now: Date, db: Db = defaultDb as Db): Promise<number[]> {
  const company = await db.company.findUnique({ where: { id: clientId }, select: { activatedAt: true } })
  if (!company?.activatedAt) return []
  const current = cycleIndexOn(company.activatedAt, now)
  const issued = await db.etymeInvoice.findMany({ where: { sourceKey: { startsWith: `client-cycle:${clientId}:` } }, select: { sourceKey: true } })
  const last = Math.max(-1, ...issued.map((s) => Number(s.sourceKey.split(':').pop())))
  const due: number[] = []
  for (let n = last + 1; n < current; n++) due.push(n)
  return due
}
