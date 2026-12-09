import { describe, it, expect } from 'vitest'
import { serviceSlices } from '@/lib/money/service-period'
import { closeMonth, reopenMonth, monthEndOf } from '@/lib/money/posting-periods'
import { bookedOn } from '@/lib/money/acceptance-journal'

const week = { '2026-11-29': 0, '2026-11-30': 8, '2026-12-01': 8, '2026-12-02': 8, '2026-12-03': 8, '2026-12-04': 8, '2026-12-05': 0 }
const d = (s: string) => new Date(`${s}T00:00:00Z`)

describe('billing by service period (decisions 198 and 205 item 3)', () => {
  it('a December bill takes 32 hours of the week of 29 November as its own period line and the Nov 30 day as a prior-month line when November was already sent', () => {
    const s = serviceSlices({ days: week, periodStart: d('2026-12-01'), periodEnd: d('2026-12-05'), billed: [] , unsentMonthsBefore: [] })
    expect(s).toEqual([
      { start: '2026-11-30', end: '2026-11-30', hours: 8, priorMonth: true },
      { start: '2026-12-01', end: '2026-12-05', hours: 32, priorMonth: false },
    ])
  })
  it('a day whose month still has an unsent bill is left for that bill, not carried forward', () => {
    const s = serviceSlices({ days: week, periodStart: d('2026-12-01'), periodEnd: d('2026-12-05'), billed: [], unsentMonthsBefore: ['2026-11'] })
    expect(s).toEqual([{ start: '2026-12-01', end: '2026-12-05', hours: 32, priorMonth: false }])
  })
  it('a day already billed on a sent bill is never billed again', () => {
    const s = serviceSlices({ days: week, periodStart: d('2026-12-01'), periodEnd: d('2026-12-05'), billed: [{ start: '2026-11-30', end: '2026-11-30' }], unsentMonthsBefore: [] })
    expect(s.map((x) => x.hours)).toEqual([32])
  })
  it('accepted days after the bill period end wait for the next bill', () => {
    const s = serviceSlices({ days: week, periodStart: d('2026-12-01'), periodEnd: d('2026-12-02'), billed: [{ start: '2026-11-30', end: '2026-11-30' }], unsentMonthsBefore: [] })
    expect(s).toEqual([{ start: '2026-12-01', end: '2026-12-02', hours: 16, priorMonth: false }])
  })
  it('the lines of one week never total more than the week', () => {
    const a = serviceSlices({ days: week, periodStart: d('2026-11-01'), periodEnd: d('2026-11-30'), billed: [], unsentMonthsBefore: [] })
    const b = serviceSlices({ days: week, periodStart: d('2026-12-01'), periodEnd: d('2026-12-31'), billed: a, unsentMonthsBefore: [] })
    expect([...a, ...b].reduce((n, x) => n + x.hours, 0)).toBe(40)
  })
})

describe('posting periods (decision 205 item 4)', () => {
  it('a posting dated in a closed month books on the first day of the first open month', () => {
    expect(bookedOn(d('2026-11-30'), d('2026-11-30')).toISOString().slice(0, 10)).toBe('2026-12-01')
  })
  it('a posting dated in an open month keeps the day worked', () => {
    expect(bookedOn(d('2026-12-02'), d('2026-11-30')).toISOString().slice(0, 10)).toBe('2026-12-02')
  })
  it('closing a month closes the books through its last day', () => {
    const r = closeMonth(null, '2026-11')
    expect(r.ok && r.closedThrough?.toISOString().slice(0, 10)).toBe('2026-11-30')
  })
  it('a month already closed cannot be closed again', () => {
    const r = closeMonth(d('2026-11-30'), '2026-10')
    expect(r.ok).toBe(false)
  })
  it('closing a month in the future is refused in a sentence', () => {
    const r = closeMonth(null, '2099-01', d('2026-12-09'))
    expect(!r.ok && r.says).toMatch(/has not ended/)
  })
  it('reopening opens the last closed month and needs a reason', () => {
    expect(reopenMonth(d('2026-11-30'), '').ok).toBe(false)
    const r = reopenMonth(d('2026-11-30'), 'late supplier invoice')
    expect(r.ok && r.closedThrough?.toISOString().slice(0, 10)).toBe('2026-10-31')
  })
  it('reopening books that were never closed is refused', () => {
    expect(reopenMonth(null, 'x').ok).toBe(false)
  })
  it('the month end of any day is the last day of its month', () => {
    expect(monthEndOf(d('2026-02-10')).toISOString().slice(0, 10)).toBe('2026-02-28')
  })
})
