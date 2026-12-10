/**
 * Pay periods written down once, and read back as written (WBS M5, T2, T3).
 *
 * The Owner's answers, 2026-11-17 (docs/decisions/92):
 *   1. The first pay-period Sunday is Dec 27 (2026). It is the company's
 *      own setting (`payFirstPeriodStart`), never a constant here.
 *   2. A holiday added later never moves pay days already written.
 *      Holidays affect only periods not yet written.
 *
 * So a period is computed once by the one rule (`payPeriodHolding` in
 * lib/pay-dates, moved off a day nobody works by the company's calendar),
 * written as a `PayPeriod` row, and from then on read from the row. A
 * period already written is never rewritten: `periodsToWrite` leaves it
 * out, and `periodFor` prefers the row to the arithmetic.
 *
 * Pure: no database. The door to the rows is lib/money/stored-pay-periods-db.
 *
 * All four schedules are written (Sharath, 2026-12-08, docs/decisions/191:
 * pay frequency is always the company's choice): every week and every
 * other week from the company's first Sunday; twice a month split at its
 * two pay days; once a month by calendar month (`periodHolding` in
 * lib/money/pay-periods).
 *
 * What this file refuses, in a sentence, rather than guesses:
 *   - a weekly or two-week company that has not said which Sunday its
 *     first period starts on;
 *   - a period that overlaps a row written under a schedule the company
 *     no longer uses: the row keeps its pay day (record 92), and two
 *     overlapping periods would name two pay days;
 *   - a final-pay deadline: that is state law, and no deadline is given
 *     until etyme-regulatory confirms one with its source.
 */

import { createHash } from 'crypto'
import type { DayOffRule, PayPeriod, PayPeriodOn, PayRhythm } from '@/lib/pay-dates'
import { periodHolding, isWeekShape } from '@/lib/money/pay-periods'

const DAY = 86_400_000
const plus = (key: string, days: number) =>
  new Date(Date.parse(`${key}T00:00:00.000Z`) + days * DAY).toISOString().slice(0, 10)
const keyOf = (d: Date | string) => (typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10))

/** A written period, as the row holds it. Dates are calendar days. */
export interface StoredPeriod {
  id?: string
  periodStart: Date | string
  periodEnd: Date | string
  calcDate: Date | string
  payDate: Date | string
  frequency: string
  fileHash?: string | null
  fileGeneratedAt?: Date | string | null
}

/** A period ready to write: the row's columns, as calendar days. */
export interface PeriodToWrite {
  periodStart: string
  periodEnd: string
  calcDate: string
  payDate: string
  frequency: PayPeriod
}

export const FIRST_SUNDAY_NOT_SET =
  'No pay period can be written until the Owner or an Admin sets the Sunday the first pay period starts on, in Settings.'
/** The most periods one write may add: a year of weekly periods. */
export const MOST_PERIODS_PER_WRITE = 53

export type WriteRefusal = { ok: false; message: string }

/**
 * The periods to write up to and including the one holding `through`,
 * leaving out every period already written.
 *
 * Where the walk starts: every week and every other week, the company's
 * first period, since nothing before the first Sunday is paid. Twice a
 * month and once a month, the period holding the earlier of today and
 * `through`: the first Sunday is kept for a switch back and never read
 * (record 95), and no period is written for months nobody asked about.
 *
 * Idempotent: written twice with the same answers, the second write adds
 * nothing. A holiday added between the two writes moves only periods the
 * first write did not reach.
 *
 * A row written under another schedule (the company switched after it was
 * written) keeps its days. It is history where it ended before the walk
 * starts; where it overlaps or follows the walk's start, the write is
 * refused in a sentence, never written beside it.
 */
export function periodsToWrite(
  rhythm: PayRhythm,
  rule: DayOffRule,
  through: string,
  written: readonly StoredPeriod[],
  opts: { today?: string } = {},
): { ok: true; periods: PeriodToWrite[] } | WriteRefusal {
  const today = opts.today ?? keyOf(new Date())
  const week = isWeekShape(rhythm)
  const firstDay = week ? rhythm.payFirstPeriodStart ?? null : (through < today ? through : today)
  if (!firstDay) return { ok: false, message: FIRST_SUNDAY_NOT_SET }
  const first = periodHolding(firstDay, rhythm, rule)
  if (!first) return { ok: false, message: FIRST_SUNDAY_NOT_SET }
  // A written day never moves (record 92), so nothing is written past the
  // holidays anybody can know: a year from today at most.
  const limit = plus(today, 365)
  if (through > limit) return { ok: false, message: tooFarSays(limit) }
  const have = new Set(written.map((w) => `${keyOf(w.periodStart)}|${keyOf(w.periodEnd)}`))
  const isOwn = (w: StoredPeriod) => {
    const q = periodHolding(keyOf(w.periodStart), rhythm, rule)
    return Boolean(q && q.start === keyOf(w.periodStart) && q.end === keyOf(w.periodEnd))
  }
  const stray = written.find((w) => !isOwn(w) && keyOf(w.periodEnd) >= first.start)
  if (stray) return { ok: false, message: rhythmChangedSays(stray) }
  const out: PeriodToWrite[] = []
  let p: PayPeriodOn | null = first
  while (p && p.start <= through && out.length < MOST_PERIODS_PER_WRITE) {
    if (!have.has(`${p.start}|${p.end}`)) {
      out.push({ periodStart: p.start, periodEnd: p.end, calcDate: p.calcOn, payDate: p.payOn, frequency: rhythm.payPeriod })
    }
    p = periodHolding(plus(p.end, 1), rhythm, rule)
  }
  return { ok: true, periods: out }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const short = (k: string) => `${MONTHS[Number(k.slice(5, 7)) - 1]} ${Number(k.slice(8, 10))}, ${k.slice(0, 4)}`

export function tooFarSays(limit: string): string {
  return `Pay periods are written at most a year ahead, through ${limit}, because holidays further out are not known and a written pay day never moves.`
}

export function rhythmChangedSays(w: StoredPeriod): string {
  return `The pay period ${short(keyOf(w.periodStart))} to ${short(keyOf(w.periodEnd))} was written under a pay rhythm the company no longer uses. ` +
    'Its pay day stays as written. A period under the new rhythm is written only where it starts after this one ends.'
}

/** A written row in the shape every payroll reader already takes. */
export function asPeriodOn(s: StoredPeriod): PayPeriodOn {
  const calcOn = keyOf(s.calcDate)
  const payOn = keyOf(s.payDate)
  // The row keeps the day as written; the unmoved day is not stored, so a
  // reader comparing the two reads "not moved" rather than a guess.
  return { start: keyOf(s.periodStart), end: keyOf(s.periodEnd), calcOn, payOn, calcOnUnmoved: calcOn, payOnUnmoved: payOn }
}

/** The written period holding this day, or null. */
export function storedHolding(day: Date | string, written: readonly StoredPeriod[], frequency?: string): StoredPeriod | null {
  const k = keyOf(day)
  return written.find((w) => (!frequency || w.frequency === frequency) && keyOf(w.periodStart) <= k && k <= keyOf(w.periodEnd)) ?? null
}

/**
 * The period holding this day: the written row where there is one, so a
 * holiday added after it was written moves nothing; else the arithmetic,
 * for a period not written yet.
 */
export function periodFor(
  day: Date | string,
  written: readonly StoredPeriod[],
  rhythm: PayRhythm,
  rule: DayOffRule = {},
): PayPeriodOn | null {
  // A row written under another frequency, or under a first Sunday the
  // company has since moved, is not this rhythm's period: it could never
  // be run (payroll-run asks the computed period), and Settings says the
  // Payroll page uses the new periods at once. So the row is read only
  // where it is the same two dates the rhythm gives; what it then keeps
  // is its pay day, as written (docs/decisions/92).
  const computed = periodHolding(day, rhythm, rule)
  const row = storedHolding(day, written, rhythm.payPeriod)
  if (row && (!computed || (keyOf(row.periodStart) === computed.start && keyOf(row.periodEnd) === computed.end))) return asPeriodOn(row)
  return computed
}

/**
 * A period the arithmetic gave, read as written where its row exists: the
 * same two dates under the same schedule. Every list of periods (the
 * Payroll picker, a run's answer, a worker's own page) reads through
 * here, so a holiday added after a period was written moves its pay day
 * nowhere (docs/decisions/92; M7 review).
 */
export function asWritten(p: PayPeriodOn, written: readonly StoredPeriod[], frequency: string): PayPeriodOn {
  const row = written.find((w) => w.frequency === frequency && keyOf(w.periodStart) === p.start && keyOf(w.periodEnd) === p.end)
  return row ? asPeriodOn(row) : p
}

// ── T2: the pay file handed to the outside provider ───────────────────

/** The fingerprint of a pay file: the same file twice is the same hash. */
export function payFileHash(csv: string): string {
  return createHash('sha256').update(csv, 'utf8').digest('hex')
}

/**
 * Said when a period's file is made again and differs from the one made
 * before: the provider may already hold the first. Null where this is the
 * first file, or the same file again.
 */
export function fileChangedSays(
  previousHash: string | null | undefined,
  previousAt: Date | string | null | undefined,
  newHash: string,
  opts: { paidAlready?: boolean } = {},
): string | null {
  if (!previousHash || previousHash === newHash) return null
  const when = previousAt ? ` on ${keyOf(previousAt)}` : ''
  // A file made after a run was paid lists only the remainder: replacing
  // the first with it would reverse pay already sent.
  if (opts.paidAlready) {
    return `This pay file differs from the one made${when}. It lists only what is still to pay, so send it to the provider as an addition to the first, never in its place.`
  }
  return `This pay file differs from the one made${when}. Nothing was paid in between, so if the provider already has the first, tell them this one replaces it.`
}

// ── T3: the pay stub ───────────────────────────────────────────────────

/** One row of the pay file, as much as a stub needs. */
export interface StubSource {
  buyContractId: string
  person: { id: string; name: string }
  payCurrency: string
  /** Hours still to pay in the period (the file's hours column). */
  hours: number
  /** Gross pay still to pay, in minor units (the file's gross column). */
  grossCents: number
  overtimeHours: number
  premiumCents: number
  rates: ReadonlyArray<{ rateCents: number; hours: number }> | null
  rateCents: number | null
}

export interface StubToWrite {
  personId: string
  buyContractId: string
  currency: string
  /** Hundredths of an hour: the column is a whole number and hours are not. */
  hours: number
  grossCents: number
  lines: {
    hoursUnit: 'hundredths'
    periodStart: string
    periodEnd: string
    payDate: string
    rates: Array<{ rateCents: number; hours: number }>
    overtimeHours: number
    premiumCents: number
  }
}

/**
 * The stubs for one written period, one per person and line, from exactly
 * the figures the pay file carried. A row with nothing to pay has no stub.
 * A row with no rate is refused, never stubbed at zero.
 */
export function stubsFor(
  period: StoredPeriod,
  rows: readonly StubSource[],
): { stubs: StubToWrite[]; refused: Array<{ name: string; says: string }> } {
  const p = asPeriodOn(period)
  const stubs: StubToWrite[] = []
  const refused: Array<{ name: string; says: string }> = []
  for (const r of rows) {
    if (!(r.hours > 0) && !(r.grossCents > 0)) continue
    const rates = r.rates && r.rates.length > 0
      ? r.rates.map((x) => ({ rateCents: x.rateCents, hours: x.hours }))
      : r.rateCents != null ? [{ rateCents: r.rateCents, hours: r.hours }] : []
    if (rates.length === 0) {
      refused.push({ name: r.person.name, says: `${r.person.name} has hours with no pay rate, so no pay stub is written.` })
      continue
    }
    stubs.push({
      personId: r.person.id,
      buyContractId: r.buyContractId,
      currency: r.payCurrency || 'USD',
      hours: Math.round(r.hours * 100),
      grossCents: r.grossCents,
      lines: {
        hoursUnit: 'hundredths',
        periodStart: p.start,
        periodEnd: p.end,
        payDate: p.payOn,
        rates,
        overtimeHours: r.overtimeHours,
        premiumCents: r.premiumCents,
      },
    })
  }
  return { stubs, refused }
}

// ── T3: final pay ──────────────────────────────────────────────────────

export const FINAL_PAY_DEADLINE_NOT_CONFIRMED =
  'The state deadline for final pay is not confirmed yet, so Etyme gives no deadline. Check it with HR before the last day.'

/**
 * The final-pay check for a placement that ends: the first written pay
 * day on or after her last day on site, and the state deadline as null
 * with the sentence saying why. Where no written period holds a pay day on
 * or after the last day, that too is said.
 */
export function finalPayCheck(
  lastDay: Date | string,
  written: readonly StoredPeriod[],
  frequency?: string,
): { nextPayDay: string | null; deadline: null; says: string } {
  const last = keyOf(lastDay)
  const holding = storedHolding(last, written, frequency)
  const next = holding ? keyOf(holding.payDate) : null
  const lead = next
    ? `Her last day is ${last}; the regular pay day for that period is ${next}.`
    : `Her last day is ${last}, and no pay period holding it is written yet.`
  return { nextPayDay: next, deadline: null, says: `${lead} ${FINAL_PAY_DEADLINE_NOT_CONFIRMED}` }
}

// ── T4: a dry run of one cycle, with no database ──────────────────────

export interface DryRunResult {
  period: PayPeriodOn
  writtenNow: number
  stubs: StubToWrite[]
  refused: Array<{ name: string; says: string }>
  fileHash: string
  totalGrossCents: Record<string, number>
}

/**
 * One cycle walked end to end on data handed in: write the periods up to
 * `day`, take the one holding it, stub its rows, hash its file. Totals are
 * kept per currency and never added across currencies.
 */
export function dryRunCycle(args: {
  rhythm: PayRhythm
  rule: DayOffRule
  day: string
  written: readonly StoredPeriod[]
  rows: readonly StubSource[]
  csv: string
}): { ok: true; result: DryRunResult } | WriteRefusal {
  const w = periodsToWrite(args.rhythm, args.rule, args.day, args.written)
  if (!w.ok) return w
  const all: StoredPeriod[] = [...args.written, ...w.periods]
  const row = storedHolding(args.day, all, args.rhythm.payPeriod)
  if (!row) return { ok: false, message: `${args.day} is before the first pay period, so there is no cycle to run.` }
  const { stubs, refused } = stubsFor(row, args.rows)
  const totalGrossCents: Record<string, number> = {}
  for (const s of stubs) totalGrossCents[s.currency] = (totalGrossCents[s.currency] ?? 0) + s.grossCents
  return {
    ok: true,
    result: { period: asPeriodOn(row), writtenNow: w.periods.length, stubs, refused, fileHash: payFileHash(args.csv), totalGrossCents },
  }
}
