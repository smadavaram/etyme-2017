/**
 * What an affiliate earns (records 127 and 129). Pure: no database, no
 * clock, no payment. Every figure is integer cents.
 *
 * An affiliate only refers. It earns a share of the subscription a tenant
 * actually paid: the charge per contractor plus the platform fee, nothing
 * else. Usage and consulting have no input here. Nothing in this file, or
 * in the affiliate files beside it, reads a sell line, a buy line, a margin
 * or a placement; `__tests__/invariants/affiliate-isolation.test.ts`
 * fails the build if one ever does.
 *
 * The rate (decision 175, the REFERRAL track, replacing record 140's 40% /
 * 20%): 30% (3000 basis points) for the tenant's first twelve PAID months,
 * counted from its first paid month, then 10% for as long as it pays. A
 * month nobody paid for does not use up the thirty. Entries already written
 * at the old rate stay as they were; nothing is recomputed.
 * A receipt covering several months (a yearly platform fee) earns its
 * commission a month at a time across the months it covers, each month
 * rated by its own paid-month number. Rounded down to the cent once, on
 * the full payment before any tax: never more than the rate says.
 */

export const AFFILIATE_TERMS = { firstYearBp: 3000, afterBp: 1500, firstYearMonths: 24 } as const

/** Record 140: a payout below this rolls forward into the next statement. */
export const PAYOUT_MINIMUM_CENTS = 5000

const isCents = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0

/** Whole months added to a date in UTC; a 31st lands on the last day of a shorter month. */
export function addMonthsUtc(d: Date, n: number): Date {
  const y = d.getUTCFullYear()
  const m = d.getUTCMonth() + n
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()))
}

/** Which month since activation a date falls in (the day of activation starts month 1), or null before it. */
export function monthFromActivation(activatedAt: Date, on: Date): number | null {
  if (on.getTime() < activatedAt.getTime()) return null
  let m = (on.getUTCFullYear() - activatedAt.getUTCFullYear()) * 12 + (on.getUTCMonth() - activatedAt.getUTCMonth()) + 1
  while (m > 1 && addMonthsUtc(activatedAt, m - 1).getTime() > on.getTime()) m--
  while (addMonthsUtc(activatedAt, m).getTime() <= on.getTime()) m++
  return m
}

export function rateBpFor(month: number): number {
  return month <= AFFILIATE_TERMS.firstYearMonths ? AFFILIATE_TERMS.firstYearBp : AFFILIATE_TERMS.afterBp
}

/** How many months a receipt's period covers: a month or less is one; a year is twelve. */
export function monthsCovered(periodStart: Date, periodEnd: Date): number {
  if (!(periodEnd.getTime() > periodStart.getTime())) return 0
  return monthFromActivation(periodStart, new Date(periodEnd.getTime() - 1)) ?? 1
}

export interface AccrualSlice { monthIndex: number; sliceStart: Date; paidMonth: number; basisCents: number; rateBp: number; commissionCents: number }

export type Accrual =
  | { ok: true; basisCents: number; commissionCents: number; slices: AccrualSlice[] }
  | { ok: false; says: string }

/**
 * The commission one paid receipt earns, month by month. Only the two
 * subscription figures are read. `paidMonthsBefore` is how many months the
 * tenant's earlier receipts covered, so this receipt's first month is paid
 * month `paidMonthsBefore + 1`. The basis is shared evenly across the
 * months (the odd cents to the first ones), and the commission is rounded
 * down once on the whole payment: the slices add up to exactly that.
 */
export function accrualOf(i: { paidMonthsBefore: number; periodStart: Date; periodEnd: Date; contractorCents: number; platformFeeCents: number }): Accrual {
  if (!isCents(i.contractorCents) || !isCents(i.platformFeeCents)) {
    return { ok: false, says: 'A subscription receipt is whole cents and never negative; no commission is worked out on anything else.' }
  }
  if (!isCents(i.paidMonthsBefore)) return { ok: false, says: 'The number of months already paid is a whole number, so no commission is worked out.' }
  const months = monthsCovered(i.periodStart, i.periodEnd)
  if (months === 0) return { ok: false, says: 'The period must end after it starts, so no commission is worked out on it.' }
  const basisCents = i.contractorCents + i.platformFeeCents
  const each = Math.floor(basisCents / months)
  const odd = basisCents - each * months
  const slices: AccrualSlice[] = []
  let weighted = 0
  let paidSoFar = 0
  for (let k = 0; k < months; k++) {
    const paidMonth = i.paidMonthsBefore + k + 1
    const rateBp = rateBpFor(paidMonth)
    const b = each + (k < odd ? 1 : 0)
    weighted += b * rateBp
    const upTo = Math.floor(weighted / 10000)
    slices.push({ monthIndex: k, sliceStart: addMonthsUtc(i.periodStart, k), paidMonth, basisCents: b, rateBp, commissionCents: upTo - paidSoFar })
    paidSoFar = upTo
  }
  return { ok: true, basisCents, commissionCents: paidSoFar, slices }
}

/** The statement a month's slice falls in: its own month, or the current one where its month has passed. */
export function sliceStatementMonth(sliceStart: Date, now: Date): string {
  const a = statementMonthOf(sliceStart)
  const b = statementMonthOf(now)
  return a > b ? a : b
}

export type Clawback = { ok: true; clawbackCents: number } | { ok: false; says: string }

/**
 * What a refund or chargeback takes back: the same share of what the
 * receipt paid as the share of the receipt reversed. Reversing the whole
 * receipt, in one part or many, takes back exactly what it paid.
 */
export function clawbackOf(i: {
  earnedCents: number
  receiptBasisCents: number
  reversedBasisBeforeCents: number
  clawedBeforeCents: number
  reversalBasisCents: number
}): Clawback {
  const { earnedCents, receiptBasisCents, reversedBasisBeforeCents, clawedBeforeCents, reversalBasisCents } = i
  for (const n of [earnedCents, receiptBasisCents, reversedBasisBeforeCents, clawedBeforeCents, reversalBasisCents]) {
    if (!isCents(n)) return { ok: false, says: 'A reversal is whole cents and never negative.' }
  }
  const cumulative = reversedBasisBeforeCents + reversalBasisCents
  if (cumulative > receiptBasisCents) return { ok: false, says: 'A reversal cannot be larger than what the receipt held, less what was already reversed.' }
  if (earnedCents === 0 || receiptBasisCents === 0) return { ok: true, clawbackCents: 0 }
  const target = Number((BigInt(earnedCents) * BigInt(cumulative)) / BigInt(receiptBasisCents))
  return { ok: true, clawbackCents: Math.max(0, target - clawedBeforeCents) }
}

/** YYYY-MM of a day, in UTC. */
export function statementMonthOf(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

export interface StatementFigures {
  earnedCents: number
  clawedBackCents: number
  carriedInCents: number
  netCents: number
  entryCount: number
}

/** Whether a positive balance is large enough to pay out (record 140); below the minimum it rolls forward. */
export function meetsPayoutMinimum(netCents: number): boolean {
  return Number.isInteger(netCents) && netCents >= PAYOUT_MINIMUM_CENTS
}

/**
 * One affiliate's month from its ledger entries (signed: a clawback is
 * negative). A negative net is carried into the next month; Etyme never
 * collects from an affiliate, it takes the amount off the next payout.
 */
export function buildStatement(i: { carriedInCents: number; entries: { commissionCents: number }[] }): StatementFigures {
  let earned = 0
  let clawed = 0
  for (const e of i.entries) {
    if (e.commissionCents >= 0) earned += e.commissionCents
    else clawed += -e.commissionCents
  }
  return { earnedCents: earned, clawedBackCents: clawed, carriedInCents: i.carriedInCents, netCents: i.carriedInCents + earned - clawed, entryCount: i.entries.length }
}

/** An affiliate never earns on a tenant it owns or holds a seat at. */
export function selfReferral(i: { affiliateOwnCompanyId: string | null; affiliateSeatCompanyIds: string[]; tenantCompanyId: string }): boolean {
  return i.affiliateOwnCompanyId === i.tenantCompanyId || i.affiliateSeatCompanyIds.includes(i.tenantCompanyId)
}
