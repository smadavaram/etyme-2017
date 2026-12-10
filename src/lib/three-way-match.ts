/**
 * Three-way match: purchase order ↔ receipt ↔ invoice.
 *
 * In a purchasing system nobody pays for goods that were never receipted.
 * The receipt is the independent witness that what is being billed actually
 * arrived. Contingent labour has the same shape and usually skips the
 * control: hours are billed, somebody eyeballs the total, it gets paid.
 *
 *   purchase order   what was authorized, and how much is left
 *   receipt          the APPROVED timesheet — hours a manager signed for
 *   invoice          what the vendor is asking for
 *
 * The whole point is that these are three independent records and the match
 * is what makes them trustworthy together. An invoice that fails cannot be
 * approved — not "is flagged for review", cannot.
 *
 * Money is in cents throughout, as everywhere else in the schema. The one
 * place that is not — Invoice.total, a Decimal in whole currency, shared
 * with Payment — is reconciled by the HEADER_TOTAL check rather than by
 * assumption. That assumption is exactly what produced a $1.10/hr
 * submission earlier in this codebase.
 */

import { amount } from '@/lib/money-display'
import { minorFromWhole } from '@/lib/money'

export type MatchCode =
  | 'RECEIPT'       // every line is backed by an approved timesheet
  | 'QUANTITY'      // billed hours equal approved hours
  | 'PRICE'         // billed rate equals the contracted rate
  | 'EXTENSION'     // hours × rate equals the line amount
  | 'DUPLICATE'     // no timesheet billed more than once
  | 'PERIOD'        // the work was done in the period being billed
  | 'CONTRACT_PERIOD' // the invoice bills a period the contract recognizes
  | 'HEADER_TOTAL'  // the invoice header equals the sum of its lines
  | 'PO_REQUIRED'   // an invoice against a PO-mandated contract has one
  | 'PO_STATUS'     // the PO is open and covers the period
  | 'PO_BALANCE'    // the PO has room for this invoice
  | 'AMOUNT'        // a typed-in receipt's total is the accepted hours at the contract rate

/**
 * Which failures a human may wave through.
 *
 * Not all of them, and the split is not a matter of taste. Paying twice for
 * the same work, paying for hours nobody approved, and arithmetic that does
 * not add up are not judgment calls — no amount of seniority makes them
 * correct, so no signature unlocks them. Everything else is a commercial
 * variance that AP resolves every day: a rate amendment not yet keyed, a
 * timesheet approved after the cut-off, a purchase order being topped up.
 *
 * A control with no exception path is not stricter, it is bypassed. Finance
 * pays those invoices outside the system and the ledger stops being true.
 */
export const OVERRIDABLE: Record<MatchCode, boolean> = {
  RECEIPT: false,      // nobody witnessed the work
  DUPLICATE: false,    // paying twice is never an option
  EXTENSION: false,    // arithmetic is not an opinion
  HEADER_TOTAL: false, // nor is addition
  QUANTITY: true,      // hours under query
  // A timesheet approved after the cut-off is legitimately billed on the
  // next invoice, which is a commercial variance AP resolves daily rather
  // than an arithmetic fault. The reason says how far out it is, so
  // somebody can tell a late timesheet from a mistake.
  PERIOD: true,
  // A period the contract does not recognize is usually a one-off — a
  // final invoice on a mid-month termination, a first part-period. Real,
  // and worth somebody saying so once rather than the invoice being
  // impossible to raise.
  CONTRACT_PERIOD: true,
  // Not waivable. A rate that has genuinely changed is a contract
  // amendment, effective from the day it changed and approved by somebody
  // with authority (src/lib/contract-rate.ts). Waiving it here would record
  // the real price in a free-text note on one invoice, leave the contract
  // saying something else, and fail identically next month.
  PRICE: false,
  PO_REQUIRED: true,   // PO being raised retrospectively
  PO_STATUS: true,     // PO being reopened or extended
  PO_BALANCE: true,    // PO being topped up
  // Not waivable. Only a typed-in invoice receipt that does not state its
  // hours and its rate is checked on its total alone, and a total that
  // differs could be hours (a judgment call) or the rate (never one).
  // Nobody can tell which from a total, so nobody waives it: enter the
  // hours and the rate from the supplier's invoice and the check says
  // which it is.
  AMOUNT: false,
}

/**
 * What each check is called, for the person reading it.
 *
 * CLAUDE.md: *explain in a sentence, not a code.* The invoice screen
 * kept its own list of pretty names beside the codes, two codes were
 * missing from it, and an AP clerk opening a failed match read
 * `CONTRACT_PERIOD` as the heading of the exception. A list of names
 * that lives away from the checks goes stale the next time a check is
 * added, so the name belongs to the check.
 *
 * The code stays in the payload. It is what the override route, the
 * waivability table and the exception queue are keyed on — for the
 * machine, never on a screen.
 */
export const CHECK_NAME: Record<MatchCode, string> = {
  RECEIPT: 'Every line has a signed timesheet behind it',
  QUANTITY: 'The hours billed are the hours signed',
  PRICE: 'The rates billed are the rates agreed',
  EXTENSION: 'Every line multiplies out',
  DUPLICATE: 'Nothing here has been billed before',
  PERIOD: 'The work was done in the period being billed',
  CONTRACT_PERIOD: "The bill's dates sit inside the contract's billing period",
  HEADER_TOTAL: 'The total is the sum of the lines',
  PO_REQUIRED: 'There is a purchase order to bill against',
  PO_STATUS: 'The purchase order is open and covers the work',
  PO_BALANCE: 'The order has money left',
  AMOUNT: 'The amount is the accepted hours at the agreed rate',
}

/**
 * The same thing said in three or four words, for a summary line, a
 * queue row or a chip — where the full name would not fit and a code
 * would be reached for instead. Written as what is wrong, because that
 * is what a person is reading a summary to find out.
 */
export const CHECK_PHRASE: Record<MatchCode, string> = {
  RECEIPT: 'hours nobody signed for',
  QUANTITY: 'hours that are not the hours signed',
  PRICE: 'a rate nobody agreed',
  EXTENSION: 'a line that does not multiply out',
  DUPLICATE: 'work billed twice',
  PERIOD: 'work done outside the period billed',
  CONTRACT_PERIOD: 'dates crossing two billing periods',
  HEADER_TOTAL: 'a total that is not the sum of the lines',
  PO_REQUIRED: 'no purchase order',
  PO_STATUS: 'a purchase order closed or out of date',
  PO_BALANCE: 'a purchase order with no room left',
  AMOUNT: 'an amount that is not the hours accepted at the agreed rate',
}

export interface MatchOverride {
  code: MatchCode
  reason: string
  byName: string
  at: Date
}

export interface MatchCheck {
  code: MatchCode
  /**
   * What a person calls this check. Filled by the engine from
   * `CHECK_NAME` on every check it returns, so a screen never has to
   * keep a second list and never falls back to the code.
   */
  name?: string
  outcome: 'PASS' | 'FAIL' | 'OVERRIDDEN'
  /** Whether a human may wave this failure through at all. */
  overridable?: boolean
  /** Present when somebody has. Never silently permitted. */
  overriddenBy?: { name: string; reason: string; at: string }
  /** Plain English. An AP clerk reads this, not the code. */
  reason: string
  /** Lines involved, when a failure is line-specific. */
  lines?: string[]
}

export interface InvoiceLineFacts {
  id: string
  timesheetId: string | null
  /** An expense line: no hours, the approved expense is the receipt. */
  expenseId?: string | null
  /** A milestone line: no hours, the client's acceptance is the receipt. */
  milestoneId?: string | null
  /** A one-time charge line: no hours, the charge on its sales order is the receipt. */
  orderChargeId?: string | null
  personName: string
  hours: number
  rateCents: number
  amountCents: number
  /**
   * What this line is worth above plain hours × rate, because somebody
   * signed a premium for a week that went over the line.
   *
   * Recomputed from the overtime decisions behind the timesheet, never
   * read off the invoice — which is what keeps this a check rather than
   * a restatement. Absent where there is no decision to read: on every
   * expense line, on straight-time work, and on every invoice raised
   * before overtime became a decision, where the check is exactly what
   * it always was.
   */
  premiumCents?: number | null
  /** The sell line it bills, where known (decision 198). */
  sellContractId?: string | null
  /**
   * The days of the week this line bills. A week across a month end is
   * two lines with different service periods (decision 198); absent means
   * the whole week.
   */
  servicePeriodStart?: Date | null
  servicePeriodEnd?: Date | null
}

/** The receipt behind an expense line. */
export interface ExpenseFacts {
  id: string
  /** APPROVED before it was billed; INVOICED or PAID once it has been. */
  status: string
  totalCents: number
  /**
   * When it was incurred, where the caller holds the receipt against a
   * period of its own — a typed-in invoice receipt. Absent on the
   * platform's own bills, where the expense rides on the bill it was
   * approved for and the period check never asked about it.
   */
  periodStart?: Date
  periodEnd?: Date
  /** Whose expense, for the sentence. */
  personName?: string
  /**
   * What the firm paying this invoice itself accepted of the expense, in
   * cents (the founder, 2026-10-19: an expense is accepted like a week).
   * The receipt behind an expense line is that acceptance, for exactly
   * its amount. Null where the payer has not accepted it, which is no
   * receipt. Absent only where the caller did not read it — the
   * employer's approval then stands as it did before.
   */
  acceptedCents?: number | null
}

/** The receipt behind a milestone line. */
export interface MilestoneFacts {
  id: string
  /** ACCEPTED before it was billed; INVOICED once it has been. */
  status: string
  amountCents: number
}

/**
 * The receipt behind a one-time charge line: the charge as it stands on
 * its sales order (lib/money/one-time-charge). The line bills exactly
 * that amount, on a bill drawn on that order, and no other.
 */
export interface ChargeFacts {
  id: string
  /** The amount on the sales order, in minor units. */
  amountCents: number
  /** The order the charge is on. */
  orderId: string
  /** What it is for, for the sentence. */
  description?: string
  /**
   * Set where the check is read for the firm paying and that firm has
   * not agreed the charge: the sentence that holds it. A supplier's own
   * line on an order is not the payer's acceptance of it.
   */
  notAgreedSays?: string | null
}

export interface TimesheetFacts {
  id: string
  status: string
  approvedHours: number
  /** The rate on the contract this timesheet belongs to. */
  contractRateCents: number
  /**
   * When the work was actually done.
   *
   * The engine had every other fact about a timesheet and not this one, so
   * an August invoice could carry a July timesheet and pass every check.
   * The hours were approved, they matched, the rate was right, the
   * arithmetic added up and nothing was billed twice — and the work was
   * done in a month nobody was billing for.
   */
  periodStart: Date
  periodEnd: Date
  /** True when some other invoice already has a line for this timesheet. */
  alreadyBilledOnInvoiceId?: string | null
}

export interface PurchaseOrderFacts {
  id: string
  number: string
  status: string
  amountCents: number
  /** Already consumed by other live invoices against this PO. */
  consumedCents: number
  startDate: Date
  endDate: Date | null
}

export interface MatchInput {
  invoice: {
    id: string
    /** Header total in cents, converted from the Decimal at the boundary. */
    totalCents: number
    periodStart: Date
    periodEnd: Date
    /**
     * The period the contract says it should be billing, where the terms
     * are known. Null on an invoice whose contract carries none.
     *
     * The invoice period used to be invented from whichever timesheets
     * were waiting — four weekly ones produced "28 July to 24 August",
     * which is in no contract and matches no purchase order window.
     */
    contractPeriod?: { start: Date; end: Date; label: string } | null
  }
  lines: InvoiceLineFacts[]
  timesheets: Record<string, TimesheetFacts>
  /** Receipts for expense lines, by expense id. */
  expenses?: Record<string, ExpenseFacts>
  /** Receipts for milestone lines, by milestone id. */
  milestones?: Record<string, MilestoneFacts>
  /** Receipts for one-time charge lines, by charge id. */
  charges?: Record<string, ChargeFacts>
  po: PurchaseOrderFacts | null
  /** True when this client requires a PO before anything can be paid. */
  poRequired: boolean
  /** Exceptions already recorded against this invoice. */
  overrides?: MatchOverride[]
  /**
   * Where the caller found the same work already on another document the
   * engine cannot see — an earlier invoice receipt holding the week, the
   * expense or the milestone — the sentence naming it. It fails the
   * duplicate check, which nobody may waive. Absent on the platform's own
   * bills, where the unique key on a line's timesheet does this job.
   */
  heldElsewhere?: string | null
  /**
   * The sentence for a line with no receipt behind it, by line id, where
   * the caller knows why better than "no approved timesheet": an expense
   * that was never approved, a week that is not on this buy line, a
   * milestone on another order.
   */
  receiptSays?: Record<string, string>
  /**
   * What the order's window means to whoever the check is read for.
   *
   *   CHECK  the firm being asked to pay, whose order it is (the default).
   *          Work outside the window fails PO_STATUS, which that firm may
   *          waive with a reason, or answer by moving its order's dates.
   *   SAY    the firm sending the bill. The order is its buyer's, and the
   *          seller can neither waive the window nor move it. A line's
   *          dates are its own (ratified 2026-09-19: "a line outside its
   *          order's window is a sentence on the screen, not a
   *          correction"), so the window is said in `notes` and stops
   *          nothing. A closed order, a ceiling with no room, a missing
   *          order and every other check still refuse.
   *
   * Found on the second Tapin walk: Brightmoor's award put Ravi's line,
   * starting Oct 19, on the order Brightmoor had raised from Oct 30.
   * Tapin's bill failed "starts before PO opens", only Brightmoor could
   * waive it, and Brightmoor could not see a bill that was never sent.
   */
  orderWindow?: 'CHECK' | 'SAY'
}

export interface MatchResult {
  /** True when nothing is outstanding — including anything overridden. */
  matched: boolean
  /** True only when it matched on the facts, with no human waiver. */
  cleanMatch: boolean
  checks: MatchCheck[]
  /** One line for a list view or an approval screen. */
  summary: string
  /** What the PO looks like after this invoice, when there is one. */
  poAfter: { remainingCents: number; utilisationPercent: number } | null
  /**
   * Sentences said beside the verdict that stop nothing: where the work
   * runs outside its order's window, read for the firm sending the bill
   * (`orderWindow: 'SAY'`). Empty where there is nothing to say; the
   * engine always sets it, and a result built by hand may leave it out.
   */
  notes?: string[]
}

/**
 * Extension rounding. hours × rate in cents rarely lands on a whole cent —
 * 7.33h at $133.33 is 977.3089 — so a single cent of drift per line is
 * arithmetic, not a discrepancy. Anything larger is a real difference and
 * is reported as one.
 */
const EXTENSION_TOLERANCE_CENTS = 1

/** Hours are recorded to two decimals; compare at that precision. */
function hoursEqual(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.005
}

function day(d: Date): string {
  return d.toISOString().slice(0, 10)
}

/**
 * A date as the AP clerk reads it — "Aug 31, 2026" — never the machine's
 * "2026-08-31". `day` stays for comparing two dates as strings; this is
 * only for a sentence. Read in UTC, because a work period is a date and
 * not a moment.
 */
function plain(d: Date): string {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

/** "the one line" · "all 3 lines" — a count of one is not "All 1 lines". */
function allLines(n: number): string {
  return n === 1 ? 'The line is' : n === 2 ? 'Both lines are' : `All ${n} lines are`
}

/**
 * The one formatter, under the name the sentences in this file already
 * use. It was a local divide by a hundred with a hard `$` in front of
 * it — right for dollars and silently wrong for anything else, and
 * "nothing else in the codebase should divide by a hundred, because
 * nothing else knows whether a hundred is the right number".
 *
 * The match does not yet carry the invoice's currency down to the
 * sentence — `MatchInput` has the cents and not the code — so this is
 * `DEFAULT_CURRENCY`, which is the documented gap rather than a
 * decision. Threading the real currency through is a change to the
 * input shape and its callers.
 */
const money = (cents: number): string => amount(cents)

export function threeWayMatch(input: MatchInput): MatchResult {
  const { invoice, lines, timesheets, po, poRequired } = input
  const checks: MatchCheck[] = []

  // ── An invoice with no lines is not an invoice ──
  if (lines.length === 0) {
    return {
      matched: false,
      cleanMatch: false,
      checks: [{
        code: 'RECEIPT',
        name: CHECK_NAME.RECEIPT,
        outcome: 'FAIL',
        overridable: false,
        reason: 'This invoice has no lines, so there is nothing to match against',
      }],
      summary: 'No lines to match',
      poAfter: null,
      notes: [],
    }
  }

  // ── RECEIPT — is every line witnessed? ──
  // An hours line is witnessed by an approved timesheet. An expense line
  // is witnessed by the payer's own acceptance of the expense behind it,
  // for exactly the amount accepted — a receipt for a different number is
  // no receipt.
  const expenses = input.expenses ?? {}
  const milestones = input.milestones ?? {}
  // A one-time charge line is witnessed by the charge on the sales order
  // this bill is drawn on, for exactly the amount the order says. Why it
  // is not, in a sentence, or null where it is.
  const charges = input.charges ?? {}
  const chargeSays = (l: InvoiceLineFacts): string | null => {
    if (!l.orderChargeId) return null
    const c = charges[l.orderChargeId]
    if (!c) return 'A one-time charge on this bill is not on any sales order.'
    const named = c.description ? `One-time charge “${c.description}”` : 'A one-time charge'
    if (!po || c.orderId !== po.id) return `${named} is on another sales order than the one this bill is drawn on.`
    if (c.amountCents !== l.amountCents) return `${named} is ${money(c.amountCents)} on its sales order and ${money(l.amountCents)} on this bill.`
    return c.notAgreedSays ?? null
  }
  const unreceipted = lines.filter(l => {
    if (l.orderChargeId) return chargeSays(l) !== null
    if (l.milestoneId) {
      const m = milestones[l.milestoneId]
      return !m || !['ACCEPTED', 'INVOICED'].includes(m.status) || m.amountCents !== l.amountCents
    }
    if (l.expenseId) {
      const e = expenses[l.expenseId]
      if (!e || !['APPROVED', 'INVOICED', 'PAID'].includes(e.status)) return true
      // The payer's own acceptance where it was read; the approved total otherwise.
      const receipt = e.acceptedCents === undefined ? e.totalCents : e.acceptedCents
      return receipt === null || receipt !== l.amountCents
    }
    if (!l.timesheetId) return true
    const ts = timesheets[l.timesheetId]
    return !ts || ts.status !== 'APPROVED'
  })
  const expenseLines = lines.filter(l => l.expenseId || l.milestoneId).length
  const chargeLines = lines.filter(l => l.orderChargeId).length
  const said = unreceipted.flatMap(l => {
    const says = input.receiptSays?.[l.id] ?? chargeSays(l)
    return says ? [says] : []
  })
  checks.push(unreceipted.length === 0
    ? {
        code: 'RECEIPT', outcome: 'PASS',
        reason: chargeLines
          ? `${allLines(lines.length)} backed by an approved timesheet, an accepted expense, an accepted milestone or a one-time charge on its sales order`
          : expenseLines
          ? `${allLines(lines.length)} backed by an approved timesheet, an accepted expense or an accepted milestone`
          : `${allLines(lines.length)} backed by an approved timesheet`,
      }
    : {
        code: 'RECEIPT',
        outcome: 'FAIL',
        reason: said.length === unreceipted.length
          ? said.join(' ')
          : unreceipted.length === lines.length
            ? 'No line on this invoice is backed by an approved timesheet or expense'
            : `${unreceipted.length} of ${lines.length} lines ${unreceipted.length === 1 ? 'has' : 'have'} no approved timesheet or expense behind them`,
        lines: unreceipted.map(l => l.id),
      })

  // ── DUPLICATE — has any of this work been billed before? ──
  // Two ways it goes wrong: the same timesheet twice on this invoice, or a
  // timesheet already billed on another. The database blocks the second via
  // a unique constraint; this reports it in words rather than a 500.
  // Decision 198: one week across a month end is two lines, one per
  // month, with different service periods. It is billed twice only when
  // the same week, on the same sell line, bills overlapping days twice.
  // A line with no service period bills the whole week.
  const overlaps = (a: InvoiceLineFacts, b: InvoiceLineFacts) => {
    const aFrom = a.servicePeriodStart?.getTime() ?? -Infinity
    const aTo = a.servicePeriodEnd?.getTime() ?? Infinity
    const bFrom = b.servicePeriodStart?.getTime() ?? -Infinity
    const bTo = b.servicePeriodEnd?.getTime() ?? Infinity
    return aFrom <= bTo && bFrom <= aTo
  }
  const repeated = new Set<string>()
  lines.forEach((a, i) => {
    if (!a.timesheetId) return
    for (const b of lines.slice(i + 1)) {
      if (b.timesheetId === a.timesheetId
        && (a.sellContractId ?? null) === (b.sellContractId ?? null)
        && overlaps(a, b)) repeated.add(a.timesheetId)
    }
  })
  const repeatedHere = [...repeated]
  const billedElsewhere = lines.filter(l => {
    const ts = l.timesheetId ? timesheets[l.timesheetId] : null
    return ts?.alreadyBilledOnInvoiceId && ts.alreadyBilledOnInvoiceId !== invoice.id
  })
  // An expense or a milestone named twice on one invoice is the same
  // mistake as a week named twice.
  const repeatedSums = (key: 'expenseId' | 'milestoneId' | 'orderChargeId') => {
    const n = new Map<string, number>()
    for (const l of lines) if (l[key]) n.set(l[key]!, (n.get(l[key]!) ?? 0) + 1)
    return [...n.values()].filter(c => c > 1).length
  }
  const sumsTwice = repeatedSums('expenseId') + repeatedSums('milestoneId')
  // A one-time charge is billed once: twice on one bill is twice.
  const chargesTwice = repeatedSums('orderChargeId')
  checks.push(repeatedHere.length === 0 && billedElsewhere.length === 0 && sumsTwice === 0 && chargesTwice === 0 && !input.heldElsewhere
    ? { code: 'DUPLICATE', outcome: 'PASS', reason: 'No timesheet is billed more than once' }
    : {
        code: 'DUPLICATE',
        outcome: 'FAIL',
        reason: input.heldElsewhere
          ? input.heldElsewhere
          : chargesTwice > 0 && sumsTwice === 0 && repeatedHere.length === 0 && billedElsewhere.length === 0
          ? `${chargesTwice} one-time charge${chargesTwice === 1 ? ' appears' : 's appear'} on more than one line of this invoice`
          : sumsTwice > 0 && repeatedHere.length === 0 && billedElsewhere.length === 0
          ? `${sumsTwice} expense${sumsTwice === 1 ? ' or milestone appears' : 's or milestones appear'} on more than one line of this invoice`
          : repeatedHere.length > 0
          ? `${repeatedHere.length} timesheet${repeatedHere.length === 1 ? ' appears' : 's appear'} on more than one line of this invoice`
          : `${billedElsewhere.length} timesheet${billedElsewhere.length === 1 ? ' was' : 's were'} already billed on another invoice`,
        lines: billedElsewhere.map(l => l.id),
      })

  // ── PERIOD — was the work done in the period being billed? ──
  //
  // Overlap, not containment. A weekly timesheet running Monday 27 July to
  // Sunday 2 August is ordinary and correct on an August invoice, and a
  // check that failed it would be switched off by the second month. What
  // is wrong is work that falls entirely outside the period — that is
  // revenue in the wrong month, and a purchase order paying for work it
  // never covered.
  // An expense held against a period of its own is asked the same
  // question: an expense incurred in July on an August receipt.
  const workedWhen = (l: InvoiceLineFacts): { periodStart: Date; periodEnd: Date } | null => {
    if (l.timesheetId) return timesheets[l.timesheetId] ?? null
    const e = l.expenseId ? expenses[l.expenseId] : null
    return e?.periodStart && e?.periodEnd ? { periodStart: e.periodStart, periodEnd: e.periodEnd } : null
  }
  const outsidePeriod = lines.filter(l => {
    const ts = workedWhen(l)
    if (!ts) return false // RECEIPT already said this line has no witness
    return ts.periodEnd < invoice.periodStart || ts.periodStart > invoice.periodEnd
  })

  const straddling = lines.filter(l => {
    const ts = l.timesheetId ? timesheets[l.timesheetId] : null
    if (!ts) return false
    if (ts.periodEnd < invoice.periodStart || ts.periodStart > invoice.periodEnd) return false
    return ts.periodStart < invoice.periodStart || ts.periodEnd > invoice.periodEnd
  })

  // Nothing to say where no line has a timesheet behind it. RECEIPT has
  // already failed and a second failure about the same absence is noise.
  if (lines.some(l => workedWhen(l) != null)) {
    checks.push(outsidePeriod.length === 0
      ? {
          code: 'PERIOD',
          outcome: 'PASS',
          reason: straddling.length > 0
            ? `Work falls in this period, with ${straddling.length} timesheet${straddling.length === 1 ? ' that straddles' : 's that straddle'} the boundary`
            : 'All work was done in the period being billed',
        }
      : {
          code: 'PERIOD',
          outcome: 'FAIL',
          reason: outsidePeriod.map(l => {
            const ts = workedWhen(l)!
            return l.expenseId
              ? `${l.personName}: expense incurred ${plain(ts.periodStart)} to ${plain(ts.periodEnd)}, billed on a ${plain(invoice.periodStart)}–${plain(invoice.periodEnd)} invoice`
              : `${l.personName}: worked ${plain(ts.periodStart)} to ${plain(ts.periodEnd)}, billed on a ${plain(invoice.periodStart)}–${plain(invoice.periodEnd)} invoice`
          }).join('; '),
          lines: outsidePeriod.map(l => l.id),
        })
  }

  // ── CONTRACT_PERIOD — is this a period the contract bills? ──
  //
  // A contract that bills monthly bills for the month. How the hours
  // arrived is the consultant's business and the approver's; it changes
  // nothing about what is billed or when.
  //
  // **Inside, not identical.** This asked for the invoice's dates to
  // EQUAL the contract's period, and no bill raised from the weeks
  // somebody actually signed ever does: three signed weeks inside one
  // August run the 8th to the 26th, and every invoice on a seeded
  // client's book failed on this check and on nothing else. A bill for
  // the weeks signed so far, or for the days a placement was live in
  // its first or last month, is a PART-PERIOD bill — the ordinary
  // thing, because the receipt is what a bill is matched to and the
  // receipt here is the signed week.
  //
  // What is genuinely wrong is a bill whose dates CROSS a boundary.
  // Four weekly sheets producing "28 July to 24 August" is a period in
  // no contract, matching no purchase order window and reconciling
  // against nothing the client holds. That is what this check is for,
  // and it still fails — in a sentence naming the period it spilled
  // out of, so somebody can split the bill rather than guess.
  const cp = invoice.contractPeriod
  if (cp) {
    const startsBefore = day(invoice.periodStart) < day(cp.start)
    const endsAfter = day(invoice.periodEnd) > day(cp.end)
    const whole =
      day(cp.start) === day(invoice.periodStart) && day(cp.end) === day(invoice.periodEnd)

    const spills =
      startsBefore && endsAfter
        ? `It starts before ${cp.label} begins on ${plain(cp.start)} and runs past the end of it on ${plain(cp.end)}`
        : startsBefore
          ? `It starts before ${cp.label} begins on ${plain(cp.start)}`
          : `It runs past the end of ${cp.label}, which ends ${plain(cp.end)}`

    checks.push(!startsBefore && !endsAfter
      ? {
          code: 'CONTRACT_PERIOD',
          outcome: 'PASS',
          reason: whole
            ? `Bills ${cp.label}, which is what the contract bills`
            : `Bills ${plain(invoice.periodStart)} to ${plain(invoice.periodEnd)}, part of ${cp.label} — the period the contract bills. Part of a period is a part-period bill, not a period the contract does not have.`,
        }
      : {
          code: 'CONTRACT_PERIOD',
          outcome: 'FAIL',
          reason: `Bills ${plain(invoice.periodStart)} to ${plain(invoice.periodEnd)}. ${spills}, so this bill covers more than one billing period. Bill each period on its own.`,
        })
  }

  // ── QUANTITY — do billed hours equal approved hours? ──
  // Decision 198: one week may sit on a bill as two lines, its own month's
  // days and an earlier month's, so the hours checked are the week's lines
  // added together against what was approved for the days they bill.
  const billedOnWeek = new Map<string, number>()
  for (const l of lines) {
    if (l.timesheetId) billedOnWeek.set(l.timesheetId, (billedOnWeek.get(l.timesheetId) ?? 0) + Number(l.hours))
  }
  const wrongHours = lines.filter(l => {
    const ts = l.timesheetId ? timesheets[l.timesheetId] : null
    return ts && !hoursEqual(Math.round(billedOnWeek.get(l.timesheetId!)! * 100) / 100, ts.approvedHours)
  })
  checks.push(wrongHours.length === 0
    ? { code: 'QUANTITY', outcome: 'PASS', reason: 'Billed hours match the hours approved' }
    : {
        code: 'QUANTITY',
        outcome: 'FAIL',
        // Said once per week, however many lines it sits on.
        reason: [...new Set(wrongHours.map(l => {
          const ts = timesheets[l.timesheetId!]
          return `${l.personName}: billed ${Math.round(billedOnWeek.get(l.timesheetId!)! * 100) / 100}h, approved ${ts.approvedHours}h`
        }))].join('; '),
        lines: wrongHours.map(l => l.id),
      })

  // ── PRICE — does the billed rate equal the contract? ──
  const wrongRate = lines.filter(l => {
    const ts = l.timesheetId ? timesheets[l.timesheetId] : null
    return ts && l.rateCents !== ts.contractRateCents
  })
  checks.push(wrongRate.length === 0
    ? { code: 'PRICE', outcome: 'PASS', reason: 'Billed rates match the contracted rates' }
    : {
        code: 'PRICE',
        outcome: 'FAIL',
        reason: wrongRate.map(l => {
          const ts = timesheets[l.timesheetId!]
          return `${l.personName}: billed ${money(l.rateCents)}/hr, contracted ${money(ts.contractRateCents)}/hr`
        }).join('; '),
        lines: wrongRate.map(l => l.id),
      })

  // ── EXTENSION — does hours × rate, plus what was signed, equal the line? ──
  // An expense line has no hours and no rate; its amount is the expense
  // itself, and RECEIPT has already held it to the approved figure.
  //
  // A week over the line is worth more than hours × rate, and by exactly
  // as much as whoever approved it said — so the sum this check expects
  // is the plain extension plus that premium, recomputed from the
  // decision rather than taken from the invoice. Where nobody decided a
  // premium there is nothing to add and this is the arithmetic it has
  // always been.
  const extensionOf = (l: InvoiceLineFacts): number =>
    Math.round(l.hours * l.rateCents) + (l.premiumCents ?? 0)

  const badMath = lines.filter(l =>
    !l.expenseId && !l.milestoneId && !l.orderChargeId && Math.abs(extensionOf(l) - l.amountCents) > EXTENSION_TOLERANCE_CENTS
  )
  checks.push(badMath.length === 0
    ? { code: 'EXTENSION', outcome: 'PASS', reason: 'Every line multiplies out correctly' }
    : {
        code: 'EXTENSION',
        outcome: 'FAIL',
        reason: badMath.map(l =>
          l.premiumCents
            ? `${l.personName}: ${l.hours}h × ${money(l.rateCents)} plus ${money(l.premiumCents)} of approved overtime is ${money(extensionOf(l))}, billed ${money(l.amountCents)}`
            : `${l.personName}: ${l.hours}h × ${money(l.rateCents)} is ${money(Math.round(l.hours * l.rateCents))}, billed ${money(l.amountCents)}`
        ).join('; '),
        lines: badMath.map(l => l.id),
      })

  // ── HEADER_TOTAL — does the invoice equal its own lines? ──
  // This is also where the cents/Decimal boundary is checked rather than
  // trusted.
  const lineSum = lines.reduce((s, l) => s + l.amountCents, 0)
  checks.push(lineSum === invoice.totalCents
    ? { code: 'HEADER_TOTAL', outcome: 'PASS', reason: `Header total ${money(invoice.totalCents)} equals the sum of lines` }
    : {
        code: 'HEADER_TOTAL',
        outcome: 'FAIL',
        reason: `Header says ${money(invoice.totalCents)} but the lines add to ${money(lineSum)}`,
      })

  // ── The purchase order ──
  let poAfter: MatchResult['poAfter'] = null
  const notes: string[] = []

  if (!po) {
    checks.push(poRequired
      ? { code: 'PO_REQUIRED', outcome: 'FAIL', reason: 'This client requires a purchase order before an invoice can be paid' }
      : { code: 'PO_REQUIRED', outcome: 'PASS', reason: 'No purchase order required' })
  } else {
    checks.push({ code: 'PO_REQUIRED', outcome: 'PASS', reason: `Raised against PO ${po.number}` })

    // PO_STATUS — open, and covering the work, not just the header.
    //
    // This compared the invoice's own period to the PO. An invoice headed
    // August against a PO starting in August passed, while the work being
    // billed was done in July and nobody had authorized it — the same hole
    // as PERIOD, from the other side.
    //
    // A purchase order authorizes spend over a window. What matters is
    // when the work was done, so the window is tested against the earliest
    // and latest work on the invoice, and falls back to the header period
    // only where no line has a timesheet behind it to ask.
    const worked = lines
      .map(l => (l.timesheetId ? timesheets[l.timesheetId] : null))
      .filter((ts): ts is TimesheetFacts => ts != null)

    const firstDay = worked.length
      ? new Date(Math.min(...worked.map(ts => ts.periodStart.getTime())))
      : invoice.periodStart
    const lastDay = worked.length
      ? new Date(Math.max(...worked.map(ts => ts.periodEnd.getTime())))
      : invoice.periodEnd

    const open = po.status === 'OPEN'
    const coversStart = firstDay >= po.startDate
    const coversEnd = po.endDate === null || lastDay <= po.endDate

    if (open && !(coversStart && coversEnd) && input.orderWindow === 'SAY') {
      // Read for the firm sending the bill: said, never a refusal.
      const window = orderWindowSays({ number: po.number, startDate: po.startDate, endDate: po.endDate }, { firstDay, lastDay })!
      notes.push(window)
      checks.push({ code: 'PO_STATUS', outcome: 'PASS', reason: window })
    } else {
      checks.push(open && coversStart && coversEnd
        ? {
            code: 'PO_STATUS',
            outcome: 'PASS',
            reason: `PO ${po.number} is open and covers the work from ${plain(firstDay)} to ${plain(lastDay)}`,
          }
        : {
            code: 'PO_STATUS',
            outcome: 'FAIL',
            reason: !open
              ? `PO ${po.number} is ${po.status.toLowerCase()}`
              : !coversStart
                ? `Work starts ${plain(firstDay)}, before PO ${po.number} opens on ${plain(po.startDate)}`
                : `Work runs to ${plain(lastDay)}, past PO ${po.number} ending ${plain(po.endDate!)}`,
          })
    }

    // PO_BALANCE — is there room left?
    const remainingBefore = po.amountCents - po.consumedCents
    const remainingAfter = remainingBefore - invoice.totalCents
    checks.push(remainingAfter >= 0
      ? {
          code: 'PO_BALANCE',
          outcome: 'PASS',
          reason: `${money(remainingAfter)} left on PO ${po.number} after this invoice`,
        }
      : {
          code: 'PO_BALANCE',
          outcome: 'FAIL',
          reason: `PO ${po.number} has ${money(remainingBefore)} left; this invoice is ${money(invoice.totalCents)}, over by ${money(-remainingAfter)}`,
        })

    poAfter = {
      remainingCents: remainingAfter,
      utilisationPercent: po.amountCents === 0
        ? 0
        : Math.round(((po.consumedCents + invoice.totalCents) / po.amountCents) * 100),
    }
  }

  // ── Apply exceptions ──
  // A recorded override resolves a failure but never erases it: the check
  // stays visible as OVERRIDDEN, with who and why. Addendum E's rule holds
  // here too — warn, capture a reason, proceed, but never silently permit.
  const overrides = input.overrides ?? []
  for (const check of checks) {
    // The name goes on every check the engine returns, passing or
    // failing, so no screen keeps a second list of them.
    check.name = CHECK_NAME[check.code]
    check.overridable = OVERRIDABLE[check.code]
    if (check.outcome !== 'FAIL') continue
    const waiver = overrides.find(o => o.code === check.code)
    if (!waiver) continue
    if (!OVERRIDABLE[check.code]) continue // a waiver on this is not honored
    check.outcome = 'OVERRIDDEN'
    check.overriddenBy = {
      name: waiver.byName,
      reason: waiver.reason,
      at: waiver.at.toISOString(),
    }
  }

  const failures = checks.filter(c => c.outcome === 'FAIL')
  const waived = checks.filter(c => c.outcome === 'OVERRIDDEN')

  return {
    matched: failures.length === 0,
    cleanMatch: failures.length === 0 && waived.length === 0,
    checks,
    summary: failures.length === 0
      ? waived.length === 0
        ? `Matched — ${lines.length} line${lines.length === 1 ? '' : 's'}, ${money(invoice.totalCents)}, every hour approved`
        : `Matched with ${waived.length} exception${waived.length === 1 ? '' : 's'} — ${waived.map(w => CHECK_PHRASE[w.code]).join(', ')}`
      : failures.length === 1
        ? failures[0].reason
        : `${failures.length} checks failed — ${failures[0].reason}`,
    poAfter,
    notes,
  }
}

/**
 * Where the work on a bill runs outside the window of the order it is
 * on, the sentence the firm sending it reads. Null where the window
 * covers the work.
 *
 * Said, never applied: a line keeps its own dates (ratified 2026-09-19),
 * and the order is its buyer's. The seller can neither move the order's
 * dates nor waive them, so a refusal here would leave a bill nobody can
 * send. The buyer reads the same window as a check on its own order
 * when it pays, and may move the dates or record why it pays anyway.
 */
export function orderWindowSays(
  po: { number: string; startDate: Date; endDate: Date | null },
  work: { firstDay: Date; lastDay: Date },
): string | null {
  const after = 'The bill is still sent: a line keeps its own dates, and the firm that raised the order can change the order\u2019s.'
  if (work.firstDay < po.startDate) {
    return `Work starts ${plain(work.firstDay)}, before order ${po.number} opens on ${plain(po.startDate)}. ${after}`
  }
  if (po.endDate !== null && work.lastDay > po.endDate) {
    return `Work runs to ${plain(work.lastDay)}, past order ${po.number} ending ${plain(po.endDate)}. ${after}`
  }
  return null
}

/**
 * Invoice.total is a Decimal in whole currency; lines are minor units.
 * Convert in one marked place so the boundary is greppable, and round
 * rather than truncate — truncation loses a cent per invoice and finance
 * notices.
 *
 * The currency decides the exponent (`minorFromWhole` in lib/money): a
 * dong or a yen total is its own minor units, never × 100. A caller that
 * passes no currency is read as a two-decimal currency, which is what
 * every caller meant before 2026-10-27; a caller that may meet a dong
 * passes the invoice's currency.
 */
export function decimalToCents(d: { toString(): string }, currency: string = 'USD'): number {
  return minorFromWhole(d, currency)
}

// ═════════════════════════════════════════════════════════════════════
// THE SAME CONTROL, POINTED THE OTHER WAY
// ═════════════════════════════════════════════════════════════════════
//
// Everything above matches an invoice we ISSUE. The identical control
// belongs on the invoices we RECEIVE, and it is the side where the money
// actually leaves — a wrong sell invoice gets queried by the client, a
// wrong supplier bill gets paid.
//
// The match had forty-two tests and was never called from bill intake, so
// a sub-vendor could bill hours nobody accepted against a purchase order
// with no room left and the bill went straight in. The engine existed;
// nothing asked it anything.
//
//   purchase order   what we authorized the supplier to bill
//   receipt          the hours WE accepted for pay, not the ones the
//                    client approved — those are two different facts and
//                    the margin sits between them
//   bill             what the supplier is asking for
//
// The receipt being employer acceptance rather than client approval is
// the whole reason this is not a copy of the code above. The client
// approves forty; we accept thirty-eight; the supplier bills forty. That
// is a real disagreement worth two pounds an hour and it is invisible if
// the bill is matched against the client's number.

export interface VendorBillFacts {
  id: string
  /** Their number, not ours. */
  number: string
  totalCents: number
  currency: string
  periodStart: Date | null
  periodEnd: Date | null
  /** Hours the supplier says they are billing, where the bill says. */
  hours?: number | null
  /** The rate the supplier billed at, where the bill says. */
  rateCents?: number | null
  /** Set where another bill from this supplier already carries this number, or this work. */
  duplicateOfBillId?: string | null
  /**
   * The sentence naming the earlier receipt and the week it already holds,
   * where the duplicate is the work rather than the number.
   */
  duplicateSays?: string | null
}

export interface AcceptedWork {
  /** Hours WE accepted for pay across the billed period. */
  hours: number
  /** The rate the buy contract says we pay. */
  contractRateCents: number
  /** The earliest and latest work accepted, for the period test. */
  firstDay: Date
  lastDay: Date
  /** How many separate acceptances make it up. Zero means nothing witnessed. */
  count: number
}

export interface VendorBillMatchInput {
  bill: VendorBillFacts
  /** Null where no accepted work could be found at all. */
  accepted: AcceptedWork | null
  po: PurchaseOrderFacts | null
  poRequired: boolean
  overrides?: MatchOverride[]
  /**
   * Where the invoice covers a week the paying firm has not accepted, the
   * sentence naming it and who must accept it (`notAcceptedSays` in
   * lib/money/payers-acceptance). It fails the receipt check, which no
   * signature can waive — the founder's rule of 2026-09-28: accept the
   * week first. Empty or absent where every week is accepted.
   */
  notAccepted?: string | null
  /**
   * What the accepted hours come to at the contract rate on each day they
   * were worked, in the receipt's currency — or null where that cannot be
   * said (no rate on the line, a different currency). Absent where the
   * caller does not ask for the amount check at all.
   *
   * Read only where the receipt does not state both its hours and its
   * rate: where it does, the hours, the rate and the arithmetic are each
   * checked on their own and the total follows from them. A typed-in
   * receipt is stored as a total, so at the moment it is paid this is
   * the only check that can hold it to the accepted hours.
   */
  expectedCents?: number | null
  /**
   * What the accepted weeks are worth above their accepted hours at the
   * agreed rate: the overtime the client decided when it signed them, at
   * the multiplier on this buy line, less any hour the client banked or
   * has not decided (lib/money/client-overtime, the founder, 2026-10-19).
   * Already inside `expectedCents`; added here to the arithmetic of a
   * receipt that states its hours and its rate. Zero or absent where
   * every week is plain hours × rate.
   */
  overtimeCents?: number | null
}

/**
 * Match a supplier bill against what we authorized and what we accepted.
 *
 * Returns the same `MatchResult` shape as the sell-side match, so one
 * exception queue and one screen serve both.
 */
export function matchVendorBill(input: VendorBillMatchInput): MatchResult {
  const { bill, accepted, po, poRequired } = input
  const checks: MatchCheck[] = []

  // ── DUPLICATE — the most expensive AP error there is ──
  checks.push(
    bill.duplicateOfBillId
      ? {
          code: 'DUPLICATE',
          outcome: 'FAIL',
          reason: bill.duplicateSays ?? `${bill.number} is already recorded from this supplier`,
        }
      : { code: 'DUPLICATE', outcome: 'PASS', reason: 'No other invoice carries this number' }
  )

  // ── RECEIPT — did anybody here accept this work? ──
  //
  // Every week of it. One accepted week beside one nobody here accepted
  // used to pass this check and fail only the quantity one, which is
  // waivable — so a clerk could say why and pay for the week nobody had
  // accepted. A week the payer has not accepted is a missing receipt.
  checks.push(
    input.notAccepted
      ? { code: 'RECEIPT', outcome: 'FAIL', reason: input.notAccepted }
      : accepted && accepted.count > 0
      ? {
          code: 'RECEIPT',
          outcome: 'PASS',
          reason: `${accepted.hours}h accepted for pay across ${accepted.count} record${accepted.count === 1 ? '' : 's'}`,
        }
      : {
          code: 'RECEIPT',
          outcome: 'FAIL',
          reason:
            'Nothing here accepted any hours for this supplier over this period. The invoice ' +
            'is the only record that the work happened.',
        }
  )

  if (accepted && accepted.count > 0) {
    // ── QUANTITY — what they billed against what we accepted ──
    if (bill.hours != null) {
      checks.push(
        hoursEqual(bill.hours, accepted.hours)
          ? { code: 'QUANTITY', outcome: 'PASS', reason: 'Invoiced hours match the hours we accepted' }
          : {
              code: 'QUANTITY',
              outcome: 'FAIL',
              reason:
                `Invoiced ${bill.hours}h, we accepted ${accepted.hours}h. The client's ` +
                `approval is a different number again — this one is what we agreed to pay for.`,
            }
      )
    }

    // ── PRICE — at the rate the buy contract says ──
    if (bill.rateCents != null) {
      checks.push(
        bill.rateCents === accepted.contractRateCents
          ? { code: 'PRICE', outcome: 'PASS', reason: 'Invoiced at the contracted pay rate' }
          : {
              code: 'PRICE',
              outcome: 'FAIL',
              reason:
                `Invoiced ${money(bill.rateCents)}/hr, the buy contract says ` +
                `${money(accepted.contractRateCents)}/hr`,
            }
      )
    }

    // ── EXTENSION — the arithmetic on the face of the bill ──
    if (bill.hours != null && bill.rateCents != null) {
      const overtime = input.overtimeCents ?? 0
      const expected = Math.round(bill.hours * bill.rateCents) + overtime
      const what =
        overtime > 0
          ? `${bill.hours}h × ${money(bill.rateCents)} plus ${money(overtime)} of overtime the client decided`
          : overtime < 0
            ? `${bill.hours}h × ${money(bill.rateCents)} less ${money(-overtime)} for hours the client banked or has not decided`
            : `${bill.hours}h × ${money(bill.rateCents)}`
      checks.push(
        Math.abs(expected - bill.totalCents) <= EXTENSION_TOLERANCE_CENTS
          ? { code: 'EXTENSION', outcome: 'PASS', reason: 'The invoice multiplies out correctly' }
          : {
              code: 'EXTENSION',
              outcome: 'FAIL',
              reason: `${what} is ${money(expected)}, invoiced ${money(bill.totalCents)}`,
            }
      )
    }

    // ── AMOUNT — a total with nothing stated under it ──
    //
    // Payment is strict (CLAUDE.md, "Nine decisions", item 3): what is
    // paid is the accepted hours at the contract rate. A receipt that says
    // what hours and rate it bills is held to them above; one that says
    // only a total is held to what those come to. Exact to the cent the
    // arithmetic allows, never within a tolerance: the twin's half a per
    // cent decides what it raises, not what is paid.
    if (input.expectedCents !== undefined && !(bill.hours != null && bill.rateCents != null)) {
      const expected = input.expectedCents
      const withOvertime =
        (input.overtimeCents ?? 0) > 0
          ? `, with ${money(input.overtimeCents!)} of overtime the client decided`
          : (input.overtimeCents ?? 0) < 0
            ? `, less ${money(-input.overtimeCents!)} for hours the client banked or has not decided`
            : ''
      checks.push(
        expected == null
          ? {
              code: 'AMOUNT',
              outcome: 'FAIL',
              reason:
                'The agreed rate for these days could not be read in this currency, so what the ' +
                'accepted hours come to cannot be said',
            }
          : Math.abs(expected - bill.totalCents) <= EXTENSION_TOLERANCE_CENTS
            ? {
                code: 'AMOUNT',
                outcome: 'PASS',
                reason: `${money(bill.totalCents)} is the ${accepted.hours}h accepted at the agreed rate${withOvertime}`,
              }
            : {
                code: 'AMOUNT',
                outcome: 'FAIL',
                reason:
                  `Invoiced ${money(bill.totalCents)}; the ${accepted.hours}h accepted at the agreed ` +
                  `rate${withOvertime} come to ${money(expected)}. Enter the hours and the rate from the invoice ` +
                  `to see which of the two differs`,
              }
      )
    }

    // ── PERIOD — overlap, not containment ──
    if (bill.periodStart && bill.periodEnd) {
      const outside =
        accepted.lastDay < bill.periodStart || accepted.firstDay > bill.periodEnd
      checks.push(
        outside
          ? {
              code: 'PERIOD',
              outcome: 'FAIL',
              reason:
                `The work we accepted runs ${plain(accepted.firstDay)} to ` +
                `${plain(accepted.lastDay)}, and the invoice covers ${plain(bill.periodStart)} to ` +
                `${plain(bill.periodEnd)}. Those do not meet.`,
            }
          : { code: 'PERIOD', outcome: 'PASS', reason: 'The accepted work falls in the invoiced period' }
      )
    }
  }

  // ── The purchase order ──
  let poAfter: MatchResult['poAfter'] = null

  if (!po) {
    checks.push(
      poRequired
        ? {
            code: 'PO_REQUIRED',
            outcome: 'FAIL',
            reason:
              'This supplier invoices against a purchase order and none is on this invoice. ' +
              'Without one there is no ceiling to draw down and no record of what was ' +
              'authorized.',
          }
        : { code: 'PO_REQUIRED', outcome: 'PASS', reason: 'No purchase order required for this supplier' }
    )
  } else {
    checks.push({ code: 'PO_REQUIRED', outcome: 'PASS', reason: `Raised against PO ${po.number}` })

    const first = accepted?.firstDay ?? bill.periodStart ?? po.startDate
    const last = accepted?.lastDay ?? bill.periodEnd ?? po.startDate
    const open = po.status === 'OPEN'
    const coversStart = first >= po.startDate
    const coversEnd = po.endDate === null || last <= po.endDate

    checks.push(
      open && coversStart && coversEnd
        ? {
            code: 'PO_STATUS',
            outcome: 'PASS',
            reason: `PO ${po.number} is open and covers ${plain(first)} to ${plain(last)}`,
          }
        : {
            code: 'PO_STATUS',
            outcome: 'FAIL',
            reason: !open
              ? `PO ${po.number} is ${po.status.toLowerCase()}`
              : !coversStart
                ? `Work starts ${plain(first)}, before PO ${po.number} opens on ${plain(po.startDate)}`
                : `Work runs to ${plain(last)}, past PO ${po.number} ending ${plain(po.endDate!)}`,
          }
    )

    const remainingBefore = po.amountCents - po.consumedCents
    const remainingAfter = remainingBefore - bill.totalCents
    checks.push(
      remainingAfter >= 0
        ? {
            code: 'PO_BALANCE',
            outcome: 'PASS',
            reason: `${money(remainingAfter)} left on PO ${po.number} after this invoice`,
          }
        : {
            code: 'PO_BALANCE',
            outcome: 'FAIL',
            reason:
              `PO ${po.number} has ${money(remainingBefore)} left; this invoice is ` +
              `${money(bill.totalCents)}, over by ${money(-remainingAfter)}`,
          }
    )

    poAfter = {
      remainingCents: remainingAfter,
      utilisationPercent:
        po.amountCents === 0
          ? 0
          : Math.round(((po.consumedCents + bill.totalCents) / po.amountCents) * 100),
    }
  }

  // ── Exceptions, on exactly the same terms as the sell side ──
  const overrides = input.overrides ?? []
  for (const check of checks) {
    // The name goes on every check the engine returns, passing or
    // failing, so no screen keeps a second list of them.
    check.name = CHECK_NAME[check.code]
    check.overridable = OVERRIDABLE[check.code]
    if (check.outcome !== 'FAIL') continue
    const waiver = overrides.find((o) => o.code === check.code)
    if (!waiver) continue
    if (!OVERRIDABLE[check.code]) continue
    check.outcome = 'OVERRIDDEN'
    check.overriddenBy = { name: waiver.byName, reason: waiver.reason, at: waiver.at.toISOString() }
  }

  const failures = checks.filter((c) => c.outcome === 'FAIL')
  const waived = checks.filter((c) => c.outcome === 'OVERRIDDEN')

  return {
    matched: failures.length === 0,
    cleanMatch: failures.length === 0 && waived.length === 0,
    checks,
    summary:
      failures.length === 0
        ? waived.length === 0
          ? `Matched — ${bill.number}, ${money(bill.totalCents)}, every hour accepted here`
          : `Matched with ${waived.length} exception${waived.length === 1 ? '' : 's'} — ${waived.map((w) => CHECK_PHRASE[w.code]).join(', ')}`
        : failures.length === 1
          ? failures[0].reason
          : `${failures.length} checks failed — ${failures[0].reason}`,
    poAfter,
    notes: [],
  }
}

// ── The exception queue ───────────────────────────────────────────────

export interface Exception {
  /** Whatever failed the match — a bill or an invoice. */
  id: string
  reference: string
  counterparty: string
  currency: string
  amountCents: number
  /** Days since it arrived. */
  ageDays: number
  result: MatchResult
  /** Failures that no signature can unlock. */
  hardFailures: MatchCode[]
  /** Failures somebody with authority may record an exception against. */
  waivableFailures: MatchCode[]
  says: string
}

/**
 * Everything that failed, worst first.
 *
 * "Worst" is not the largest amount. It is whether anybody can do
 * anything about it: a duplicate payment or unwitnessed hours cannot be
 * waived by anyone at any level, so those go to the top regardless of
 * size. Sorting a control queue by value puts the £40,000 rate query
 * above the £900 duplicate, and the duplicate is the one that is
 * definitely wrong.
 */
export function exceptionQueue(
  items: {
    id: string
    reference: string
    counterparty: string
    currency: string
    amountCents: number
    receivedAt: Date
    result: MatchResult
  }[],
  now: Date
): Exception[] {
  const DAY = 86_400_000

  return items
    .filter((i) => !i.result.matched)
    .map((i) => {
      const failed = i.result.checks.filter((c) => c.outcome === 'FAIL').map((c) => c.code)
      const hard = failed.filter((c) => !OVERRIDABLE[c])
      const soft = failed.filter((c) => OVERRIDABLE[c])
      return {
        id: i.id,
        reference: i.reference,
        counterparty: i.counterparty,
        currency: i.currency,
        amountCents: i.amountCents,
        ageDays: Math.max(0, Math.floor((now.getTime() - i.receivedAt.getTime()) / DAY)),
        result: i.result,
        hardFailures: hard,
        waivableFailures: soft,
        says:
          hard.length > 0
            ? `${i.result.summary} Nobody can wave this through: ` +
              `${hard.map((c) => CHECK_PHRASE[c]).join(' and ')} ` +
              `${hard.length === 1 ? 'is' : 'are'} not a judgment call.`
            : `${i.result.summary} Somebody with authority may record an exception and say why.`,
      }
    })
    .sort((a, b) => {
      // Unwaivable first, then oldest, then largest.
      if ((b.hardFailures.length > 0 ? 1 : 0) !== (a.hardFailures.length > 0 ? 1 : 0)) {
        return (b.hardFailures.length > 0 ? 1 : 0) - (a.hardFailures.length > 0 ? 1 : 0)
      }
      if (b.ageDays !== a.ageDays) return b.ageDays - a.ageDays
      return b.amountCents - a.amountCents
    })
}
