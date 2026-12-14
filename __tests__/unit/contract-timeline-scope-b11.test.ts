import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { scopeOf, inScope, scopeCounts, openingScope, SOON_DAYS } from '@/lib/timeline-scope'

// Parity B11: one contract's cycles, by overdue, the next 90 days, and done.
const now = new Date('2026-12-14T12:00:00Z')
const r = (dueOn: string, done = false, overdue = false) => ({ dueOn: `${dueOn}T00:00:00.000Z`, done, overdue })

describe('the timeline scopes', () => {
  it('a done cycle is done, a late one overdue, one inside 90 days to do, one past 90 days in no scope', () => {
    expect(scopeOf(r('2026-12-01', true), now)).toBe('DONE')
    expect(scopeOf(r('2026-12-10', false, true), now)).toBe('OVERDUE')
    expect(scopeOf(r('2026-12-10'), now)).toBe('OVERDUE')
    expect(scopeOf(r('2027-03-01'), now)).toBe('SOON')
    expect(scopeOf(r('2027-06-01'), now)).toBeNull()
    expect(SOON_DAYS).toBe(90)
  })

  it('overdue and to-do read oldest first; done reads newest first', () => {
    const rows = [r('2026-12-12', false, true), r('2026-11-30', false, true), r('2026-10-01', true), r('2026-11-01', true)]
    expect(inScope(rows, 'OVERDUE', now).map((x) => x.dueOn.slice(0, 10))).toEqual(['2026-11-30', '2026-12-12'])
    expect(inScope(rows, 'DONE', now).map((x) => x.dueOn.slice(0, 10))).toEqual(['2026-11-01', '2026-10-01'])
  })

  it('opens on what is late when anything is, else on what comes next', () => {
    expect(openingScope(scopeCounts([r('2026-12-10', false, true), r('2027-01-05')], now))).toBe('OVERDUE')
    expect(openingScope(scopeCounts([r('2027-01-05'), r('2026-01-05', true)], now))).toBe('SOON')
    expect(scopeCounts([r('2026-12-10', false, true), r('2027-01-05'), r('2026-01-05', true), r('2028-01-01')], now)).toEqual({ OVERDUE: 1, SOON: 1, DONE: 1 })
  })
})

describe('the placement page draws the scoped timeline', () => {
  it('What is due uses the scoped columns, with the three words kept', () => {
    const page = readFileSync('src/app/dashboard/placements/[id]/page.tsx', 'utf8')
    expect(page).toContain('<TimelineColumns timeline={p.timeline} day={day} />')
    const cols = readFileSync('src/app/dashboard/placements/[id]/timeline-columns.tsx', 'utf8')
    expect(cols).toContain("[['Hours', timeline.hours], ['Pay', timeline.pay], ['Bill', timeline.bill]]")
    expect(cols).toContain('FilterChips')
  })
})
