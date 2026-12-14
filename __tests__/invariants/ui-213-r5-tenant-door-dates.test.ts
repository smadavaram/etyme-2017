import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { foldRepeats, feedRows, feedSaysMany, recordSinceOf, type FeedItem } from '@/lib/public-site/board'

// Decision 213, round-5 defect: tenant door dates and repeat rows. Tecwyn's
// page said "on the record since November 26, 2026" above six identical
// "A placement started" rows going back to April 2025.
const row = (id: string, on: string, says = 'A placement started'): FeedItem =>
  ({ kind: 'PLACEMENT_MADE', says, on, source: { type: 'SellContract', id } })

describe('repeat rows fold into one line', () => {
  const six = ['2026-10-13', '2026-09-13', '2026-08-14', '2026-05-26', '2026-05-16', '2025-04-28'].map((d, i) => row(`c${i}`, d))
  it('six identical starts read as one line with the count and the span', () => {
    const f = foldRepeats(six)
    expect(f).toHaveLength(1)
    expect(f[0]).toMatchObject({ count: 6, on: '2026-10-13', since: '2025-04-28', source: { id: 'c0' } })
    expect(feedSaysMany('PLACEMENT_MADE', f[0].says, 6)).toBe('6 placements started')
  })
  it('the updates count still counts every row', () => {
    expect(feedRows(foldRepeats(six))).toBe(6)
  })
  it('lines that differ, or are not next to each other, stay apart', () => {
    const f = foldRepeats([row('a', '2026-10-01', 'A placement started: SAP FICO'), row('b', '2026-09-01'), row('c', '2026-08-01', 'A placement started: SAP FICO')])
    expect(f.map((x) => x.count ?? 1)).toEqual([1, 1, 1])
  })
  it('a named role keeps its name in the plural', () => {
    expect(feedSaysMany('PLACEMENT_MADE', 'A placement started: SAP FICO', 2)).toBe('2 placements started: SAP FICO')
    expect(feedSaysMany('JOB_POSTED', 'Job posted: ABAP lead', 3)).toBe('3 jobs posted: ABAP lead')
  })
  it('the page draws the folded words and the span', () => {
    const s = readFileSync('src/app/site/[slug]/site-view.tsx', 'utf8')
    expect(s).toContain('feedSaysMany(f.kind, f.says, f.count ?? 1)')
    expect(s).toContain('`${formatDayLong(f.since)} to ${formatDayLong(f.on)}`')
  })
})

describe('the record date is never after the work it lists', () => {
  it('a placement older than the page moves the date back to it', () => {
    expect(recordSinceOf(new Date('2026-11-26T00:00:00Z'), [new Date('2025-04-28T00:00:00Z'), null])).toBe('2025-04-28')
  })
  it('with no older work, the date is the page going live', () => {
    expect(recordSinceOf(new Date('2026-11-26T00:00:00Z'), [new Date('2026-12-01T00:00:00Z')])).toBe('2026-11-26')
  })
  it('the proof strip and the footer read the record date', () => {
    expect(readFileSync('src/lib/public-site/door.ts', 'utf8')).toContain("value: site.recordSince ?? site.liveSince, label: 'on the record since'")
    expect(readFileSync('src/app/site/[slug]/door-view.tsx', 'utf8')).toContain('on the record since {formatDayLong(site.recordSince ?? site.liveSince)}')
  })
})
