/**
 * B1/B2: what one client's cycle writes on Etyme's statements (decisions
 * 175, 177, 189, 191). Pure: it composes the rules in tenant-fee and never
 * works a figure out a second way.
 *
 * - The client's 1%, capped per contractor by bill-rate band, raised to the
 *   $199 minimum (`clientCycleFee`).
 * - Where an agency absorbs, its slice goes on the agency's statement; with
 *   more than one agency the minimum's top-up is split by settled share
 *   (`splitClientFee`, `statementLines`).
 * - The seat tier's price (`seatMonthCharge`, decision 210), plus $8 a seat past 25 (decision 220), nothing inside the free days.
 * - Every earlier cycle is worked out again: more than was invoiced is an
 *   extra line labeled with its month; less is a credit note (`creditNoteFor`).
 *   An issued statement is never edited.
 *
 * The supplier's own 2% is billed on its own statement (`issueFlowStatement`),
 * never here, so it is not written twice.
 */
import { seatMonthCharge, SEATS_PAST_TOP } from './pricing-flow'
import { TAX_NOT_CALCULATED, monthKey, type InvoiceLineDraft } from './billing-module'
import {
  clientCycleFee, creditNoteFor, cycle, splitClientFee, statementLines,
  type ConsultantSpan, type RateFact, type RateUnit, type Settlement,
} from './tenant-fee'
import { RUNNING_STATES } from '@/lib/document-stages/start-day'

/** One sell line to the client, as the fee reads it. */
export interface SellLineFact {
  personId: string; companyId: string; state: string
  billRate: number | null; rateUnit: RateUnit; statedHoursPerUnit: unknown
  startDate: Date; endDate: Date | null
}

/** A line the person started on: running, paused or since ended. One nobody activated, or called off, puts nobody on site. */
export const startedOn = (l: { state: string }) => RUNNING_STATES.includes(l.state)

/** Who was on site, and when: the lines somebody activated. The $199 minimum counts only these (189, answer 1). */
export function siteSpans(lines: readonly SellLineFact[]): ConsultantSpan[] {
  return lines.filter(startedOn).map((l) => ({ contractorId: l.personId, from: l.startDate, to: l.endDate }))
}

const hundredths = (d: unknown) => (d == null ? null : Math.round(Number(d) * 100))

/**
 * The rate in force for each contractor at a cycle's end: her latest line to
 * this client that had started by then. A line she started on is read before
 * one nobody activated; a line called off still gives the rate her payments
 * on it were billed at.
 */
export function ratesAt(lines: readonly SellLineFact[], end: Date): Record<string, RateFact> {
  const rates: Record<string, RateFact> = {}
  const from: Record<string, boolean> = {}
  for (const l of [...lines].sort((a, b) => a.startDate.getTime() - b.startDate.getTime())) {
    if (l.state === 'DRAFT') continue
    const started = startedOn(l)
    if (rates[l.personId] && (l.startDate.getTime() > end.getTime() || (from[l.personId] && !started))) continue
    const h = hundredths(l.statedHoursPerUnit)
    rates[l.personId] = {
      rateCents: l.billRate, unit: l.rateUnit, currency: 'USD',
      statedHundredthsPerDay: l.rateUnit === 'DAY' ? h : null, statedHundredthsPerMonth: l.rateUnit === 'MONTH' ? h : null,
    }
    from[l.personId] = started
  }
  return rates
}

export interface EarlierCycle {
  cycleIndex: number
  /** The client fee invoiced for that cycle: its CLIENT_FEE line, plus any absorbed slices. Zero where nothing was issued. */
  invoicedCents: number
  /** Credit notes already issued against that cycle's fee. */
  creditedBeforeCents: number
  /** Extra lines already billed for that cycle on later statements. */
  extraBilledBeforeCents: number
  /** An agency absorbed part of that cycle's fee. */
  absorbed: boolean
  /**
   * The rates in force at that cycle's end. A month is worked out again at
   * the rates it was worked at: read at this cycle's rates, a raise would
   * bill last month a second time. The writer always passes it.
   */
  rates?: Readonly<Record<string, RateFact>>
}

export interface ClientCycleFacts {
  clientActivatedAt: Date
  cycleIndex: number
  settlements: readonly Settlement[]
  rates: Readonly<Record<string, RateFact>>
  consultants: readonly ConsultantSpan[]
  /** Which agency supplies each contractor. */
  agencyOf: Readonly<Record<string, string>>
  /** Every agency serving the client in the cycle. */
  agencyIds: readonly string[]
  /** Each agency's absorb choice for this client in the cycle. Absent is off. */
  absorbOf: Readonly<Record<string, boolean>>
  /** Billable seats at the cycle's start. */
  seats: { count: number; lifetime?: boolean } | null
  earlier: readonly EarlierCycle[]
}

export type ClientCycleStatement =
  | { ok: false; says: string }
  | {
      ok: true
      start: Date; end: Date
      clientLines: InvoiceLineDraft[]
      absorbed: { agencyId: string; cents: number; says: string }[]
      credits: { cycleIndex: number; cents: number }[]
      leftForAPerson: { cycleIndex: number; says: string }[]
      totalCents: number
    }

const ABSORB_SKIP = 'An agency absorbed part of this month’s fee, and who owes a late difference on it is not ruled. A person decides it.'

export function clientCycleStatement(f: ClientCycleFacts): ClientCycleStatement {
  const c = cycle(f.clientActivatedAt, f.cycleIndex)
  const fee = clientCycleFee({ clientActivatedAt: f.clientActivatedAt, cycleIndex: f.cycleIndex, settlements: f.settlements, rates: f.rates, consultants: f.consultants })
  if (!fee.ok) return fee

  const agencies = f.agencyIds.map((agencyId) => ({ agencyId, agencyFeeCents: 0, absorb: f.absorbOf[agencyId] === true }))
  let slices: Record<string, number> | undefined
  if (agencies.length > 1 && agencies.some((a) => a.absorb)) {
    const s = splitClientFee({ fee, agencyOf: f.agencyOf, agencyIds: f.agencyIds, settlements: f.settlements })
    if (!s.ok) return s
    slices = s.slices
  }
  const split = fee.totalCents === 0 && agencies.length === 0 ? { ok: true as const, lines: [] } : statementLines({ clientFeeCents: fee.totalCents, agencies, slices })
  if (!split.ok) return split

  const clientLines: InvoiceLineDraft[] = []
  // Past 25 seats the firm stays on Tier 3 and pays $8 a month for each seat past 25 (decision 220).
  // A lifetime firm's seats are bought (Pax, 2026-12-13): no seat line, and its cap is held where a seat is given.
  if (f.seats) {
    const due = seatMonthCharge({ startedAt: f.clientActivatedAt, monthStart: c.start, seats: f.seats.count, shape: f.seats.lifetime ? 'LIFETIME' : 'MONTHLY' })
    const past = Math.max(0, (due.owed ? due.seats : 0) - SEATS_PAST_TOP.from)
    const pastWords = past > 0 ? ` (${past} past ${SEATS_PAST_TOP.from} at $${SEATS_PAST_TOP.centsEach / 100} each)` : ''
    if (due.owed) clientLines.push({ kind: 'SEATS', description: `${due.tier.name}, ${due.seats} team seat${due.seats === 1 ? '' : 's'}${pastWords}`, quantity: 1, unitCents: due.amountCents, amountCents: due.amountCents })
  }
  const clientFee = split.lines.filter((l) => l.tenant === 'CLIENT' && l.kind === 'CLIENT_FEE').reduce((n, l) => n + l.cents, 0)
  if (clientFee > 0) {
    const n = fee.activeOnChargedDays
    clientLines.push({ kind: 'CLIENT_FEE', description: `Client fee, ${n} active contractor${n === 1 ? '' : 's'} (1% of settled payments, capped by bill rate, $199 minimum)`, quantity: n, unitCents: 0, amountCents: clientFee })
  }
  const absorbed = split.lines
    .filter((l) => l.kind === 'CLIENT_FEE_ABSORBED' && l.cents > 0)
    .map((l) => ({ agencyId: l.agencyId!, cents: l.cents, says: l.says }))

  const credits: { cycleIndex: number; cents: number }[] = []
  const leftForAPerson: { cycleIndex: number; says: string }[] = []
  for (const e of [...f.earlier].sort((x, y) => x.cycleIndex - y.cycleIndex)) {
    if (e.cycleIndex >= f.cycleIndex) continue
    const again = clientCycleFee({ clientActivatedAt: f.clientActivatedAt, cycleIndex: e.cycleIndex, settlements: f.settlements, rates: e.rates ?? f.rates, consultants: f.consultants })
    if (!again.ok) { leftForAPerson.push({ cycleIndex: e.cycleIndex, says: again.says }); continue }
    const standing = e.invoicedCents + e.extraBilledBeforeCents - e.creditedBeforeCents
    if (again.totalCents === standing) continue
    if (e.absorbed) { leftForAPerson.push({ cycleIndex: e.cycleIndex, says: ABSORB_SKIP }); continue }
    const n = creditNoteFor({
      invoicedFeeCents: e.invoicedCents, creditedBeforeCents: e.creditedBeforeCents, extraBilledBeforeCents: e.extraBilledBeforeCents,
      recomputedFeeCents: again.totalCents,
      // The partner's share is not read here: no partner payout runs on client fees yet (For Pax).
      partnerShareBpAtInvoice: 0, partnerPaidCents: 0, partnerReversedBeforeCents: 0,
      serviceMonth: monthKey(again.start),
    })
    if (!n.ok) { leftForAPerson.push({ cycleIndex: e.cycleIndex, says: n.says }); continue }
    if (n.extraLine) clientLines.push({ kind: 'CLIENT_FEE', description: n.extraLine.says, quantity: 1, unitCents: n.extraLine.cents, amountCents: n.extraLine.cents })
    if (n.creditCents > 0) credits.push({ cycleIndex: e.cycleIndex, cents: n.creditCents })
  }

  const totalCents = clientLines.reduce((t, l) => t + l.amountCents, 0)
  clientLines.push({ kind: 'TAX', description: TAX_NOT_CALCULATED, quantity: 1, unitCents: 0, amountCents: 0 })
  return { ok: true, start: c.start, end: c.end, clientLines, absorbed, credits, leftForAPerson, totalCents }
}
