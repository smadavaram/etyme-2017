/**
 * A tenant's own statement: what its edition would charge, the day it is on,
 * and what is due. A statement, never a payment (Etyme never moves money).
 * The pure part is `statementOf`; `readOwnStatement` reads the record.
 */
import { paidThroughDay } from './paid-through-day'
import { clientLineWhere } from '@/lib/money/team-lines'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { invoicesRaisedBy } from '@/lib/money/invoice-parties'
import { amount } from '@/lib/money-display'
import { onSiteOf, headcount } from '@/app/api/program/figures'
import { runsOwnBusiness, trialOf, type PricedEdition, type TrialState } from '@/lib/money/pricing'
import { PRICING, CLIENT_FEE, seatMonthPriceCents } from '@/lib/money/pricing-flow'
import { readSeatCount } from '@/lib/money/billing-db'

/** The seat charge for a month: the adopted price book's seat price, times the firm's billable seats. */
export interface SeatCharge { seats: number; monthlyCents: number }

/** The flow line, said from the same price book the billing module bills from (decision 175, 2026-12-08). */
export const FLOW_SAYS =
  `Flow: the client pays ${PRICING.flowBuyerBp / 100}% of each active contractor’s billed month, capped by bill rate, at least ${amount(CLIENT_FEE.minimumCents)} a month; ` +
  `the supplier pays ${PRICING.flowSellerBp / 100}% of each payment settled through Etyme. Billed once a cycle.`
/** The sentence the statement prints where AI usage would be priced. */
export const USAGE_SAYS = 'AI is drawn from prepaid credit packages, only on completed actions.'

export interface Statement {
  edition: PricedEdition
  trial: TrialState
  activeContractors: number
  /** Billable team seats today: own domain plus internal role, or placed on the own domain (ruling 2026-12-14). */
  seats: number
  ownBusiness: { placements: number; invoices: number; pays: boolean }
  /** The month's seat charge; null where the seat count is not a count. */
  charge: SeatCharge | null
  /** Due this month for seats: nothing on trial, before activation, exempt or free. Null where unknown. Flow is billed per cycle on its own. */
  dueMonthlyCents: number | null
  prepaid: boolean
  flowSays: string
  usage: { cents: number | null; says: string }
  says: string
}

export function statementOf(i: {
  edition: PricedEdition
  activatedAt: Date | null
  paidThrough: Date | null
  billingExempt: boolean
  /** The firm holds a lifetime plan: its seats and access are bought. */
  lifetime?: boolean
  annualPrepaid: boolean
  activeContractors: number
  seats: number
  placements: number
  invoices: number
  now: Date
}): Statement {
  const trial = trialOf(i)
  // The tier's monthly price for the seat count (decision 210), plus $8 a seat past 25 (decision 220).
  const tier = seatMonthPriceCents(i.seats)
  const charge: SeatCharge | null =
    !tier.ok ? null
    : { seats: i.seats, monthlyCents: i.edition === 'USER' || i.seats === 0 ? 0 : tier.cents }
  const owes = trial.state === 'PAID' || trial.state === 'UNPAID'
  const dueMonthlyCents = charge == null ? null : owes ? charge.monthlyCents : 0
  const money = (c: SeatCharge | null) => (c ? amount(c.monthlyCents) : 'not known')
  const says =
    trial.state === 'FREE_USER' ? 'A free user inside another firm’s record. Nothing is due.'
    : trial.state === 'EXEMPT' ? 'An internal proving tenant. Nothing is due.'
    : trial.state === 'LIFETIME' ? 'A lifetime plan: seats and access are bought. Nothing is due for seats.'
    : trial.state === 'TRIAL' ? `Day ${trial.day} of ${PRICING.freeDays}, free. After day 60 this comes to ${money(charge)} a month.`
    : trial.state === 'NO_CLOCK' ? `Not activated yet, so the ${PRICING.freeDays} free days have not started. After them: ${money(charge)} a month.`
    : trial.state === 'PAID' ? `Paid through ${paidThroughDay(trial.paidThrough)}. ${money(charge)} a month.`
    : `Day ${trial.day}: the free days are over and nothing is paid. ${money(charge)} a month is owed; the tenant is read-only until it is recorded as paid.`
  return {
    edition: i.edition,
    trial,
    activeContractors: i.activeContractors,
    seats: i.seats,
    ownBusiness: { placements: i.placements, invoices: i.invoices, pays: runsOwnBusiness(i.placements, i.invoices) },
    charge,
    dueMonthlyCents,
    prepaid: i.annualPrepaid,
    flowSays: FLOW_SAYS,
    usage: { cents: null, says: USAGE_SAYS },
    says,
  }
}

/**
 * Reads the tenant's own record. Active contractors are people, one each,
 * on a line in progress: those a supplier sells (Starter) or those on site
 * at an Enterprise client, by the one on-site definition (`onSiteOf`).
 */
export async function readOwnStatement(companyId: string, now: Date = new Date()): Promise<Statement | null> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { edition: true, activatedAt: true, paidThrough: true, billingExempt: true, annualPrepaid: true },
  })
  if (!company) return null
  const side = company.edition === 'ENTERPRISE' ? { clientCompanyId: companyId } : { companyId }
  const [lines, placements, invoices] = await Promise.all([
    prisma.sellContract.findMany({ where: company.edition === 'ENTERPRISE' ? clientLineWhere(side) : side, select: { id: true, personId: true, companyId: true, clientCompanyId: true, state: true, billRate: true, billCurrency: true } }),
    prisma.sellContract.count({ where: { companyId, state: { not: 'DRAFT' } } }),
    prisma.invoice.count({
      where: { issuedAt: { not: null }, ...(invoicesRaisedBy(companyId) as Prisma.InvoiceWhereInput) },
    }),
  ])
  const { activeContractors } = headcount(lines, onSiteOf(lines))
  const seats = await readSeatCount(companyId, now)
  const lifetime = !!(await prisma.lifetimeGrant.findUnique({ where: { tenantCompanyId: companyId }, select: { id: true } }))
  return statementOf({ ...company, lifetime, activeContractors, seats, placements, invoices, now })
}
