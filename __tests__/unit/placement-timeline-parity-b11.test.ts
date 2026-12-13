import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  ROWS_SHOWN, STATE_BADGE, TIMELINE_FILTERS, TIMELINE_TYPES,
  dayShown, filtersOffered, placementTimeline, rowsFor, stateOf, timelineRow, timelineSays,
  type CycleRow,
} from '@/lib/placement-timeline'

/**
 * Legacy parity B11: one contract's timeline — cycles by type, and
 * overdue, to do and done — on the placement's own "What is due"
 * station. The rules are lib/placement-timeline's; the station draws
 * what the placement route sent.
 */
const NOW = new Date('2026-12-13T15:00:00Z')
const at = (iso: string) => new Date(iso)
const cycle = (kind: string, dueOn: string, completedAt: string | null = null): CycleRow => ({
  kind, dueOn: at(dueOn), completedAt: completedAt ? at(completedAt) : null,
})

const ROWS: CycleRow[] = [
  cycle('TIMESHEET_SUBMIT', '2026-12-04T00:00:00Z', '2026-12-05T17:30:00Z'),
  cycle('TIMESHEET_SUBMIT', '2026-12-11T00:00:00Z'),
  cycle('TIMESHEET_SUBMIT', '2026-12-18T00:00:00Z'),
  cycle('TIMESHEET_APPROVE', '2026-12-07T00:00:00Z', '2026-12-07T09:00:00Z'),
  cycle('INVOICE_GENERATE', '2026-12-01T00:00:00Z', '2026-12-01T12:00:00Z'),
  cycle('INVOICE_GENERATE', '2026-12-16T00:00:00Z'),
  cycle('SALARY_PAY', '2026-12-12T00:00:00Z'),
  cycle('SALARY_PAY', '2026-12-26T00:00:00Z'),
  cycle('VENDOR_BILL_GENERATE', '2026-11-30T00:00:00Z', '2026-11-30T10:00:00Z'),
]

describe('where one cycle stands', () => {
  it('a cycle somebody completed is done, whatever its due day', () => {
    expect(stateOf(cycle('SALARY_PAY', '2026-12-26T00:00:00Z', '2026-12-10T00:00:00Z'), NOW)).toBe('DONE')
    expect(stateOf(cycle('SALARY_PAY', '2026-11-01T00:00:00Z', '2026-12-10T00:00:00Z'), NOW)).toBe('DONE')
  })

  it('a cycle not completed whose due moment has passed is overdue', () => {
    expect(stateOf(cycle('SALARY_PAY', '2026-12-12T00:00:00Z'), NOW)).toBe('OVERDUE')
  })

  it('a cycle not completed and due later, even later today, is to do', () => {
    expect(stateOf(cycle('SALARY_PAY', '2026-12-13T23:00:00Z'), NOW)).toBe('TODO')
    expect(stateOf(cycle('SALARY_PAY', '2026-12-26T00:00:00Z'), NOW)).toBe('TODO')
  })

  it('a row carries its state and the two older flags, and the three never disagree', () => {
    for (const c of ROWS) {
      const r = timelineRow(c, null, NOW)
      expect(r.done).toBe(r.state === 'DONE')
      expect(r.overdue).toBe(r.state === 'OVERDUE')
      expect(r.doneOn === null).toBe(r.state !== 'DONE')
    }
  })

  it('a row is labeled in words for its reader, never as the kind’s own name', () => {
    expect(timelineRow(cycle('INVOICE_GENERATE', '2026-12-16T00:00:00Z'), 'SUPPLIER', NOW).label).toBe('Bill to raise')
    expect(timelineRow(cycle('INVOICE_GENERATE', '2026-12-16T00:00:00Z'), 'PAYER', NOW).label).toBe('Invoice receipt expected')
    for (const c of ROWS) expect(timelineRow(c, null, NOW).label).not.toMatch(/_|^[A-Z ]+$/)
  })
})

describe('one contract’s timeline', () => {
  const t = placementTimeline(ROWS, null, NOW)

  it('every cycle is under one of three types: hours, pay or bill', () => {
    expect(t.hours.map((r) => r.kind)).toEqual(['TIMESHEET_SUBMIT', 'TIMESHEET_APPROVE', 'TIMESHEET_SUBMIT', 'TIMESHEET_SUBMIT'])
    expect(t.pay.map((r) => r.kind)).toEqual(['VENDOR_BILL_GENERATE', 'SALARY_PAY', 'SALARY_PAY'])
    expect(t.bill.map((r) => r.kind)).toEqual(['INVOICE_GENERATE', 'INVOICE_GENERATE'])
    expect(t.hours.length + t.pay.length + t.bill.length).toBe(ROWS.length)
  })

  it('each type is in due-day order, earliest first', () => {
    for (const list of [t.hours, t.pay, t.bill]) {
      expect(list.map((r) => r.dueOn)).toEqual([...list.map((r) => r.dueOn)].sort())
    }
  })

  it('the counts are how many are overdue, to do and done across the three types', () => {
    expect(t.counts).toEqual({ OVERDUE: 2, TODO: 3, DONE: 4 })
  })

  it('the next thing is the earliest cycle not yet done, an overdue one before a later one', () => {
    expect(t.next?.kind).toBe('TIMESHEET_SUBMIT')
    expect(t.next?.dueOn).toBe('2026-12-11T00:00:00.000Z')
    expect(t.next?.state).toBe('OVERDUE')
  })

  it('with everything done there is no next thing', () => {
    const done = placementTimeline([cycle('SALARY_PAY', '2026-12-12T00:00:00Z', '2026-12-12T08:00:00Z')], null, NOW)
    expect(done.next).toBeNull()
    expect(done.counts).toEqual({ OVERDUE: 0, TODO: 0, DONE: 1 })
  })

  it('with no cycles handed in every list is empty and nothing is counted', () => {
    const none = placementTimeline([], null, NOW)
    expect([none.hours, none.pay, none.bill, none.next]).toEqual([[], [], [], null])
    expect(none.counts).toEqual({ OVERDUE: 0, TODO: 0, DONE: 0 })
  })

  it('a kind from an older version that is none of the three types is in no list and no count, and can still be next', () => {
    const old = placementTimeline([cycle('VISA_EXPIRY', '2026-12-20T00:00:00Z')], null, NOW)
    expect(old.hours.length + old.pay.length + old.bill.length).toBe(0)
    expect(old.counts).toEqual({ OVERDUE: 0, TODO: 0, DONE: 0 })
    expect(old.next?.label).toBe('visa expiry')
  })

  it('it arranges only the rows it is handed: with no pay rows handed in, pay is empty', () => {
    const sellOnly = placementTimeline(ROWS.filter((c) => !['SALARY_PAY', 'VENDOR_BILL_GENERATE'].includes(c.kind)), 'PAYER', NOW)
    expect(sellOnly.pay).toEqual([])
    expect(sellOnly.counts).toEqual({ OVERDUE: 1, TODO: 2, DONE: 3 })
  })
})

describe('the rows of one type under a filter', () => {
  const t = placementTimeline(ROWS, null, NOW)

  it('All reads overdue first, then to do, then done', () => {
    expect(rowsFor(t.hours, 'ALL').map((r) => r.state)).toEqual(['OVERDUE', 'TODO', 'DONE', 'DONE'])
  })

  it('done rows read most recently done first', () => {
    expect(rowsFor(t.hours, 'DONE').map((r) => r.doneOn)).toEqual(['2026-12-07T09:00:00.000Z', '2026-12-05T17:30:00.000Z'])
  })

  it('overdue rows read oldest first and to-do rows soonest first', () => {
    const many = placementTimeline([
      cycle('SALARY_PAY', '2026-12-12T00:00:00Z'), cycle('SALARY_PAY', '2026-11-28T00:00:00Z'),
      cycle('SALARY_PAY', '2027-01-09T00:00:00Z'), cycle('SALARY_PAY', '2026-12-26T00:00:00Z'),
    ], null, NOW)
    expect(rowsFor(many.pay, 'OVERDUE').map((r) => r.dueOn.slice(0, 10))).toEqual(['2026-11-28', '2026-12-12'])
    expect(rowsFor(many.pay, 'TODO').map((r) => r.dueOn.slice(0, 10))).toEqual(['2026-12-26', '2027-01-09'])
  })

  it('each of the three state filters keeps only its own rows, and All keeps every row', () => {
    for (const list of [t.hours, t.pay, t.bill]) {
      expect(rowsFor(list, 'ALL').length).toBe(list.length)
      for (const s of ['OVERDUE', 'TODO', 'DONE'] as const) {
        expect(rowsFor(list, s).every((r) => r.state === s)).toBe(true)
        expect(rowsFor(list, s).length).toBe(list.filter((r) => r.state === s).length)
      }
    }
  })
})

describe('the filter chips offered', () => {
  it('All and each state that has a row, each with its count, in the order All, Overdue, To do, Done', () => {
    expect(filtersOffered({ OVERDUE: 2, TODO: 3, DONE: 4 }).map((f) => [f.key, f.label, f.count])).toEqual([
      ['ALL', 'All', 9], ['OVERDUE', 'Overdue', 2], ['TODO', 'To do', 3], ['DONE', 'Done', 4],
    ])
  })

  it('a state with no row behind it is not offered', () => {
    expect(filtersOffered({ OVERDUE: 0, TODO: 3, DONE: 4 }).map((f) => f.key)).toEqual(['ALL', 'TODO', 'DONE'])
  })

  it('with rows in one state only there is nothing to choose, so no chips', () => {
    expect(filtersOffered({ OVERDUE: 0, TODO: 5, DONE: 0 })).toEqual([])
    expect(filtersOffered({ OVERDUE: 0, TODO: 0, DONE: 0 })).toEqual([])
  })

  it('the Overdue chip is the one drawn as a warning', () => {
    expect(TIMELINE_FILTERS.filter((f) => f.warn).map((f) => f.key)).toEqual(['OVERDUE'])
  })
})

describe('what a row says', () => {
  it('a done row shows the day it was done and an open row the day it is due', () => {
    const done = timelineRow(cycle('SALARY_PAY', '2026-12-12T00:00:00Z', '2026-12-11T16:00:00Z'), null, NOW)
    expect(dayShown(done)).toEqual({ word: 'done', iso: '2026-12-11T16:00:00.000Z' })
    const open = timelineRow(cycle('SALARY_PAY', '2026-12-26T00:00:00Z'), null, NOW)
    expect(dayShown(open)).toEqual({ word: 'due', iso: '2026-12-26T00:00:00.000Z' })
  })

  it('the three badges read Overdue, To do and Done, each in its own chip', () => {
    expect(STATE_BADGE.OVERDUE).toEqual({ label: 'Overdue', chip: 'chip--attention' })
    expect(STATE_BADGE.TODO).toEqual({ label: 'To do', chip: 'chip--passive' })
    expect(STATE_BADGE.DONE).toEqual({ label: 'Done', chip: 'chip--verified' })
  })

  it('the three types are headed Hours, Pay and Bill, in that order', () => {
    expect(TIMELINE_TYPES.map((t) => [t.key, t.heading])).toEqual([['hours', 'Hours'], ['pay', 'Pay'], ['bill', 'Bill']])
  })

  it('the line under the title counts what is overdue before it names the next thing', () => {
    const t = placementTimeline(ROWS, null, NOW)
    expect(timelineSays(t, 'Next: hours due, Dec 11, 2026.')).toBe('2 overdue. Next: hours due, Dec 11, 2026.')
    const one = placementTimeline([cycle('SALARY_PAY', '2026-12-12T00:00:00Z')], null, NOW)
    expect(timelineSays(one, 'Next: pay day, Dec 12, 2026.')).toBe('1 overdue. Next: pay day, Dec 12, 2026.')
  })

  it('with nothing overdue the line is the next thing alone, and with nothing open it says so', () => {
    const ahead = placementTimeline([cycle('SALARY_PAY', '2026-12-26T00:00:00Z')], null, NOW)
    expect(timelineSays(ahead, 'Next: pay day, Dec 26, 2026.')).toBe('Next: pay day, Dec 26, 2026.')
    const done = placementTimeline([cycle('SALARY_PAY', '2026-12-12T00:00:00Z', '2026-12-12T08:00:00Z')], null, NOW)
    expect(timelineSays(done, null)).toBe('Nothing outstanding on this placement.')
  })
})

describe('the station and the route it reads', () => {
  const LIST = readFileSync('src/app/dashboard/placements/[id]/timeline-list.tsx', 'utf8')
  const PAGE = readFileSync('src/app/dashboard/placements/[id]/page.tsx', 'utf8')
  const ROUTE = readFileSync('src/app/api/placements/[id]/route.ts', 'utf8')
  const RULES = readFileSync('src/lib/placement-timeline.ts', 'utf8')

  it('the route builds the timeline through the one arranger and sends it whole', () => {
    expect(ROUTE).toContain("import { placementTimeline } from '@/lib/placement-timeline'")
    expect(ROUTE).toContain('const timeline = placementTimeline([...sellDue, ...buyDue], side, now)')
    expect(ROUTE).not.toMatch(/categoryOf|labelOf/)
  })

  it('the route still hands pay rows over only for a supplier who may see pay', () => {
    expect(ROUTE).toContain('const buyDue = isSupplier && seePay && ourBuy ? (ourBuy.buyCycles ?? []) : []')
  })

  it('the page’s timeline is the arranger’s own type, so a field the route sends is a field the station can read', () => {
    expect(PAGE).toContain("import { timelineSays, type Timeline } from '@/lib/placement-timeline'")
    expect(PAGE).toMatch(/\n  timeline: Timeline\n/)
    expect(PAGE).toContain('<TimelineList timeline={p.timeline} />')
  })

  it('the timeline stays a station on the placement page and is not a screen of its own', () => {
    expect(PAGE).toMatch(/<Station\s+n=\{8\}\s+title="What is due"/)
    expect(LIST).not.toMatch(/fetch\(|\/api\//)
  })

  it('the list draws every type from the one list of types, and no heading for a type with no rows', () => {
    expect(LIST).toContain('TIMELINE_TYPES.map(({ key, heading }) =>')
    expect(LIST).toContain('if (all.length === 0) return null')
    expect(LIST).toContain('<div className="lbl mb-2">{heading}</div>')
  })

  it('every row draws its label, its day and its state badge', () => {
    expect(LIST).toContain('{r.label}')
    expect(LIST).toContain('{dayWords(r)}')
    expect(LIST).toContain('<span className={`chip ${STATE_BADGE[r.state].chip}`}>{STATE_BADGE[r.state].label}</span>')
  })

  it('the filter is the shared chips, fed by the offered filters with their counts', () => {
    expect(LIST).toContain("import { FilterChips } from '@/components/ui/filter-chips'")
    expect(LIST).toContain('options={offered.map((f) => ({ key: f.key, label: f.label, count: f.count, warn: f.warn }))}')
    expect(LIST).toContain('const rows = rowsFor(all, shown)')
  })

  it(`a type shows ${ROWS_SHOWN} rows until the reader asks for all of them, and the button says how many`, () => {
    expect(ROWS_SHOWN).toBe(6)
    expect(LIST).toContain('rows.slice(0, ROWS_SHOWN)')
    expect(LIST).toContain('Show all {rows.length}')
  })

  it('a type with rows but none under the pressed filter says None rather than drawing nothing', () => {
    expect(LIST).toMatch(/rows\.length === 0 \? \(\s*<p className="text-\[12px\] text-etyme-faint">None\.<\/p>/)
  })

  it('a due day is read as a calendar day and a done moment in the reader’s zone, both through the shared formatters', () => {
    expect(LIST).toContain("import { plainDate } from '@/lib/plain-date'")
    expect(LIST).toContain("import { dayOfMomentFor, readerZone } from '@/lib/when'")
    expect(LIST).not.toMatch(/toLocale(Date)?String|Intl\.DateTimeFormat/)
  })

  it('on a phone each row wraps inside its own line and no fixed columns are drawn', () => {
    expect(LIST).toContain('flex flex-wrap items-baseline justify-between')
    expect(LIST).not.toMatch(/grid-cols-/)
  })

  it('nothing a person reads on the station is a kind’s own name or a state’s own name', () => {
    for (const src of [LIST, RULES]) {
      const read = [...src.matchAll(/(?:label|heading): '([^']+)'/g)].map((m) => m[1])
      for (const w of read) expect(w, w).not.toMatch(/_|^[A-Z]{2,}$/)
    }
    expect(LIST).not.toMatch(/>\s*\{r\.(kind|state)\}\s*</)
  })
})
