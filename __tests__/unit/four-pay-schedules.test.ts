import { describe, it, expect } from 'vitest'
import { periodHolding, periodAfter, periodsAround, periodsPayingBetween, paysByPeriod, periodShownSays, workerPayCalendar, runsByOwnPeriods } from '@/lib/money/pay-periods'
import { periodsToWrite, periodFor, storedHolding, type StoredPeriod } from '@/lib/money/stored-pay-periods'
import { DEFAULT_PAY_RHYTHM, type PayRhythm } from '@/lib/pay-dates'
import { generatePayCycles } from '@/lib/cycle-generator'
import { companyPayDaysToMark } from '@/lib/money/pay-day-period'

/**
 * Pay frequency is always the company's choice (Sharath, 2026-12-08,
 * docs/decisions/191): every week, every other week, twice a month and
 * once a month, each with the company's own pay days and the
 * nearest-working-day rule (a pay day on a day off moves to the working
 * day before, the shipped default).
 *
 * Calendar facts: Jan 15, 2027 is a Friday; Jan 31, 2027 and Feb 28, 2027
 * are Sundays; Dec 5, 2026 is a Saturday; Feb 29, 2028 is a Tuesday.
 */

const semi = (days: number[] = [15, 28], before = 3): PayRhythm =>
  ({ ...DEFAULT_PAY_RHYTHM, payPeriod: 'SEMIMONTHLY', payDaysOfMonth: days, payCalcDaysBefore: before, payFirstPeriodStart: null })
const monthly = (day = 28, before = 3): PayRhythm =>
  ({ ...DEFAULT_PAY_RHYTHM, payPeriod: 'MONTHLY', payDaysOfMonth: [day], payCalcDaysBefore: before, payFirstPeriodStart: '2026-12-27' })
const shape = (p: { start: string; end: string; calcOn: string; payOn: string } | null) => p && [p.start, p.end, p.calcOn, p.payOn]

describe('twice a month', () => {
  it('splits the month at the company’s two pay days: the 1st to the 15th, then the 16th to the last day', () => {
    expect(shape(periodHolding('2027-01-10', semi()))).toEqual(['2027-01-01', '2027-01-15', '2027-01-12', '2027-01-15'])
    expect(periodHolding('2027-01-20', semi())).toMatchObject({ start: '2027-01-16', end: '2027-01-31' })
  })

  it('pays a period on its last day, moved to the Friday before when that day is a Sunday', () => {
    const p = periodHolding('2027-01-20', semi())!
    expect([p.payOnUnmoved, p.payOn]).toEqual(['2027-01-31', '2027-01-29'])
  })

  it('ends February’s second period on the 28th, and on the 29th in a leap year', () => {
    expect(periodHolding('2027-02-20', semi())).toMatchObject({ start: '2027-02-16', end: '2027-02-28', payOn: '2027-02-26' })
    expect(periodHolding('2028-02-20', semi())).toMatchObject({ start: '2028-02-16', end: '2028-02-29', payOn: '2028-02-29' })
  })

  it('with pay days on the 10th and the 25th, a period runs from the 26th across the month end to the 10th', () => {
    expect(periodHolding('2027-01-05', semi([10, 25]))).toMatchObject({ start: '2026-12-26', end: '2027-01-10', payOn: '2027-01-08' })
  })

  it('periods follow one another with no gap and no overlap through a year', () => {
    let p = periodHolding('2027-01-01', semi())!
    for (let i = 0; i < 24; i++) {
      const next = periodAfter(p, semi())
      expect(Date.parse(next.start) - Date.parse(p.end)).toBe(86_400_000)
      p = next
    }
    expect(p.start).toBe('2028-01-01')
  })

  it('a holiday on the company’s calendar moves the pay day to the working day before', () => {
    expect(periodHolding('2027-01-10', semi(), { holidays: ['2027-01-15'] })!.payOn).toBe('2027-01-14')
  })
})

describe('once a month', () => {
  it('the period is the calendar month', () => {
    expect(periodHolding('2027-02-10', monthly())).toMatchObject({ start: '2027-02-01', end: '2027-02-28' })
    expect(periodHolding('2026-12-27', monthly())).toMatchObject({ start: '2026-12-01', end: '2026-12-31' })
  })

  it('paid on the 5th, November is paid in arrears in December, on the Friday before when the 5th is a Saturday', () => {
    const p = periodHolding('2026-11-15', monthly(5, 2))!
    expect(shape(p)).toEqual(['2026-11-01', '2026-11-30', '2026-12-03', '2026-12-04'])
    expect(p.payOnUnmoved).toBe('2026-12-05')
  })

  it('paid on the 28th, which means month end, the month is paid on its own last working day', () => {
    expect(periodHolding('2027-01-10', monthly())).toMatchObject({ payOnUnmoved: '2027-01-31', payOn: '2027-01-29' })
  })

  it('ignores the Sunday kept for a switch back: a month is never cut at it', () => {
    expect(periodHolding('2026-12-28', monthly())!.start).toBe('2026-12-01')
  })
})

describe('the four schedules on the Payroll page and the worker’s page', () => {
  it('payroll runs by the company’s own periods on every schedule, a weekly one only once its Sunday is set', () => {
    expect(runsByOwnPeriods(semi())).toBe(true)
    expect(runsByOwnPeriods(monthly())).toBe(true)
    expect(runsByOwnPeriods({ ...DEFAULT_PAY_RHYTHM, payPeriod: 'WEEKLY', payFirstPeriodStart: '2026-12-27' })).toBe(true)
    expect(runsByOwnPeriods({ ...DEFAULT_PAY_RHYTHM, payFirstPeriodStart: null })).toBe(false)
    // The Sunday-counted test the settings sentences read stays week-only.
    expect(paysByPeriod(monthly())).toBe(false)
  })

  it('the picker lists the month holding today, the next month and the earlier ones', () => {
    expect(periodsAround('2027-03-10', monthly(), {}, { earlier: 2, later: 1 })!.map((p) => p.start))
      .toEqual(['2027-03-01', '2027-04-01', '2027-02-01', '2027-01-01'])
  })

  it('cash flow finds each twice-a-month pay day in its window, on its moved day', () => {
    expect(periodsPayingBetween('2027-01-01', '2027-01-31', semi()).map((p) => p.payOn)).toEqual(['2027-01-15', '2027-01-29'])
  })

  it('a twice-a-month period on the Payroll page says how often and when, and never calls a last-day pay day a mistake', () => {
    const p = periodHolding('2027-01-10', semi())!
    expect(periodShownSays('Tapin', semi(), p)).toBe(
      'Tapin pays twice a month. This period is Jan 1 – Jan 15, 2027. Its pay is worked out Tue, Jan 12, 2027 and paid Fri, Jan 15, 2027.')
  })

  it('a worker’s own page keeps her line’s pay days on a twice-a-month or once-a-month firm rather than cut weeks from a Sunday', () => {
    expect(workerPayCalendar(monthly(), {}, 'SPLIT', { from: '2027-01-01', to: '2027-03-01' })).toBeNull()
  })
})

describe('stored periods on all four schedules', () => {
  it('twice a month writes two periods a month, each with its pay day as the rule gives it on the day it is written', () => {
    const r = periodsToWrite(semi(), {}, '2027-01-31', [], { today: '2027-01-02' })
    expect(r.ok && r.periods.map((p) => [p.periodStart, p.periodEnd, p.payDate, p.frequency])).toEqual([
      ['2027-01-01', '2027-01-15', '2027-01-15', 'SEMIMONTHLY'],
      ['2027-01-16', '2027-01-31', '2027-01-29', 'SEMIMONTHLY'],
    ])
  })

  it('a twice-a-month or once-a-month company needs no first Sunday to have its periods written', () => {
    expect(periodsToWrite(semi(), {}, '2027-01-15', [], { today: '2027-01-02' }).ok).toBe(true)
  })

  it('a written once-a-month pay day stays as written when a holiday is added on it later', () => {
    const w = periodsToWrite(monthly(5, 2), {}, '2026-11-30', [], { today: '2026-12-01' })
    if (!w.ok) throw new Error(w.message)
    expect(w.periods[0].payDate).toBe('2026-12-04')
    expect(periodFor('2026-11-15', w.periods, monthly(5, 2), { holidays: ['2026-12-04'] })!.payOn).toBe('2026-12-04')
    expect(periodHolding('2026-11-15', monthly(5, 2), { holidays: ['2026-12-04'] })!.payOn).toBe('2026-12-03')
  })

  it('a written twice-a-month pay day stays as written when a holiday is added on it later, and only a period not yet written moves', () => {
    const w = periodsToWrite(semi(), {}, '2027-01-15', [], { today: '2027-01-02' })
    if (!w.ok) throw new Error(w.message)
    expect(w.periods[0].payDate).toBe('2027-01-15')
    expect(periodFor('2027-01-10', w.periods, semi(), { holidays: ['2027-01-15'] })!.payOn).toBe('2027-01-15')
    expect(periodHolding('2027-01-10', semi(), { holidays: ['2027-01-15'] })!.payOn).toBe('2027-01-14')
  })

  it('every other week still starts its first stored period on Sunday Dec 27, 2026 and pays it Friday Jan 15, 2027', () => {
    const biweekly: PayRhythm = { ...DEFAULT_PAY_RHYTHM, payFirstPeriodStart: '2026-12-27' }
    const r = periodsToWrite(biweekly, {}, '2027-01-09', [], { today: '2026-12-20' })
    expect(r.ok && r.periods.map((p) => [p.periodStart, p.periodEnd, p.payDate, p.frequency])).toEqual([
      ['2026-12-27', '2027-01-09', '2027-01-15', 'BIWEEKLY'],
    ])
  })

  it('after a switch from every other week to once a month, the written two-week periods keep their pay days, a month overlapping them is refused, and the next whole month is written', () => {
    const old: StoredPeriod[] = [
      { periodStart: '2026-12-27', periodEnd: '2027-01-09', calcDate: '2027-01-13', payDate: '2027-01-15', frequency: 'BIWEEKLY' },
      { periodStart: '2027-01-10', periodEnd: '2027-01-23', calcDate: '2027-01-27', payDate: '2027-01-29', frequency: 'BIWEEKLY' },
    ]
    const jan = periodsToWrite(monthly(5, 2), {}, '2027-01-31', old, { today: '2027-01-20' })
    expect(jan.ok).toBe(false)
    if (!jan.ok) expect(jan.message).toBe(
      'The pay period Dec 27, 2026 to Jan 9, 2027 was written under a pay rhythm the company no longer uses. ' +
      'Its pay day stays as written. A period under the new rhythm is written only where it starts after this one ends.')
    const feb = periodsToWrite(monthly(5, 2), {}, '2027-02-28', old, { today: '2027-02-01' })
    expect(feb.ok && feb.periods.map((p) => [p.periodStart, p.periodEnd, p.payDate])).toEqual([['2027-02-01', '2027-02-28', '2027-03-05']])
    expect(storedHolding('2027-01-12', old)!.payDate).toBe('2027-01-29')
  })
})

/**
 * One definition of the once-a-month period (review, 2026-12-09). The
 * Payroll page runs the calendar month and pays it on the first pay day on
 * or after the month ends (record 95). A line's own pay days (the cycle
 * generator) ended each period on the pay day instead, so with the 5th a
 * run for November settled the pay day of Nov 5 and left Dec 4 open.
 */
describe('a line’s own pay days on a once-a-month firm', () => {
  const at = (k: string) => new Date(`${k}T00:00:00.000Z`)
  const key = (d: Date) => d.toISOString().slice(0, 10)
  const payDays = (r: PayRhythm, from: string, to: string) =>
    generatePayCycles(at(from), at(to), r).filter((c) => c.kind === 'SALARY_PAY')
  const asRows = (r: PayRhythm, from: string, to: string) =>
    payDays(r, from, to).map((c) => [key(c.periodStart), key(c.periodEnd), key(c.dueOn)])

  it('paid on the 5th, each pay day pays the calendar month before it, the same period and day the Payroll page gives', () => {
    const r = monthly(5, 2)
    expect(asRows(r, '2026-10-01', '2027-01-31')).toEqual([
      ['2026-10-01', '2026-10-31', '2026-11-05'],
      ['2026-11-01', '2026-11-30', '2026-12-04'],
      ['2026-12-01', '2026-12-31', '2027-01-05'],
      ['2027-01-01', '2027-01-31', '2027-02-05'],
    ])
    for (const [start, end, due] of asRows(r, '2026-10-01', '2027-01-31')) {
      expect(periodHolding(start, r)).toMatchObject({ start, end, payOn: due })
    }
  })

  it('a line that starts and ends inside a month is paid for its own days on that month’s pay day', () => {
    expect(asRows(monthly(5, 2), '2026-11-10', '2027-01-20')).toEqual([
      ['2026-11-10', '2026-11-30', '2026-12-04'],
      ['2026-12-01', '2026-12-31', '2027-01-05'],
      ['2027-01-01', '2027-01-20', '2027-02-05'],
    ])
  })

  it('a run for November settles the pay day November is paid on, and never the one before it', () => {
    const r = monthly(5, 2)
    const cycles = payDays(r, '2026-10-01', '2027-01-31').map((c, i) => ({ id: String(i), dueOn: c.dueOn, completedAt: null, periodEnd: c.periodEnd }))
    const periodOf = (x: Date) => { const p = periodHolding(key(x), r)!; return { start: at(p.start), end: at(p.end), label: '' } }
    const november = periodOf(at('2026-11-15'))
    expect(companyPayDaysToMark(cycles, november, periodOf, at('2026-10-01')).map((c) => key(c.dueOn))).toEqual(['2026-12-04'])
  })

  it('paid at month end, every pay day stays where it was: the month, paid on its last working day', () => {
    expect(asRows(monthly(28, 3), '2026-11-10', '2027-02-18')).toEqual([
      ['2026-11-10', '2026-11-30', '2026-11-30'],
      ['2026-12-01', '2026-12-31', '2026-12-31'],
      ['2027-01-01', '2027-01-31', '2027-01-29'],
      ['2027-02-01', '2027-02-18', '2027-02-26'],
    ])
  })

  it('twice a month, a line’s pay days are the company’s own periods and pay days', () => {
    for (const r of [semi(), semi([10, 25])]) {
      for (const [start, end, due] of asRows(r, '2026-12-26', '2027-03-25').slice(1, -1)) {
        expect(periodHolding(start, r)).toMatchObject({ start, end, payOn: due })
      }
    }
  })
})
