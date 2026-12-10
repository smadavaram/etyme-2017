import { describe, it, expect } from 'vitest'
import { freeWeekInOneMonth, type TakenWeek } from '../../prisma/seed-weeks'

/**
 * The seed's signed weeks and open week are placed relative to today
 * (prisma/seed.ts). A week is free only where none of the person's weeks
 * covers it, by its period or by a day it holds hours on: the seed's
 * PERIOD anomaly moves one of Anita's weeks two months back and keeps its
 * days, so a check on the period alone billed those days twice.
 */
const D = (s: string) => new Date(`${s}T00:00:00Z`)
const iso = (d: Date) => d.toISOString().slice(0, 10)
const week = (r: { sunday: Date; saturday: Date } | null) => r && `${iso(r.sunday)}..${iso(r.saturday)}`

describe('the seed picks a free week inside one month, on any day of the month', () => {
  for (const [today, want] of [
    ['2027-01-01', '2026-12-20..2026-12-26'],
    ['2027-01-15', '2027-01-03..2027-01-09'],
    ['2026-12-31', '2026-12-20..2026-12-26'],
    ['2026-12-10', '2026-11-22..2026-11-28'],
  ] as const) {
    it(`on ${today} it picks the latest week that is over and sits inside one month (${want})`, () => {
      expect(week(freeWeekInOneMonth(D(today), []))).toBe(want)
    })
  }

  it('a week whose days another week already holds hours on is never picked, even where that week’s period was moved elsewhere', () => {
    const anomaly: TakenWeek = {
      periodStart: D('2026-09-25'), periodEnd: D('2026-10-08'),
      days: { '2026-11-26': 4, '2026-11-27': 4, '2026-11-30': 4 },
    }
    const r = freeWeekInOneMonth(D('2026-12-10'), [anomaly])
    expect(week(r)).toBe('2026-11-15..2026-11-21')
  })

  it('a week whose period overlaps another week is never picked', () => {
    const r = freeWeekInOneMonth(D('2026-12-10'), [{ periodStart: D('2026-11-25'), periodEnd: D('2026-12-08'), days: {} }])
    expect(week(r)).toBe('2026-11-15..2026-11-21')
  })
})
