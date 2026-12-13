import { categoryOf, labelOf, type CycleReader } from '@/lib/cycle-kinds'

/**
 * One contract's timeline: every cycle by type, and where each one
 * stands — overdue, to do or done.
 *
 * ── Why this exists ──────────────────────────────────────────────────
 *
 * The placement thread already said what is due next, in three columns
 * with the done ones only counted. The 2017 system had a whole screen
 * for it — a grid filtered by nineteen internal state names — and the
 * rebuild rightly did not copy the grid. What it lost with the grid was
 * the three questions the grid answered: what is late, what is still to
 * do, and what was done and when. A reader with fifty-three pay days
 * behind a contract saw "53 done" and could not open one.
 *
 * So the thread keeps its station and the station gets the three
 * answers. Still three words for the type — hours, pay, bill — and
 * still never the engine's kind names.
 *
 * ── What this is not ─────────────────────────────────────────────────
 *
 * Not a second reader of the cycles. The placement route reads them,
 * once, and decides which side's rows this reader may have: buy-side
 * rows are the supplier's cost and are passed here only for a supplier
 * who may see pay. This file takes whatever rows it is handed and
 * arranges them; it never decides who sees what.
 */

export type TimelineType = 'HOURS' | 'PAY' | 'BILL'
export type TimelineState = 'OVERDUE' | 'TODO' | 'DONE'

/** One cycle as the route read it. */
export interface CycleRow {
  kind: string
  dueOn: Date
  completedAt: Date | null
}

/** One cycle as a person reads it. */
export interface TimelineRow {
  kind: string
  /** In words, for this reader. Never the kind's own name. */
  label: string
  dueOn: string
  done: boolean
  overdue: boolean
  state: TimelineState
  /** The moment it was done, or null where it is not. */
  doneOn: string | null
}

export type Tally = Record<TimelineState, number>

export interface Timeline {
  hours: TimelineRow[]
  pay: TimelineRow[]
  bill: TimelineRow[]
  /** The next thing anybody has to do on this placement. */
  next: TimelineRow | null
  /** How many of each state across the three types. */
  counts: Tally
}

/** The three types in the order the station draws them, with the word each is headed by. */
export const TIMELINE_TYPES: ReadonlyArray<{ key: 'hours' | 'pay' | 'bill'; type: TimelineType; heading: string }> = [
  { key: 'hours', type: 'HOURS', heading: 'Hours' },
  { key: 'pay', type: 'PAY', heading: 'Pay' },
  { key: 'bill', type: 'BILL', heading: 'Bill' },
]

/** The badge beside a row: its word and the chip it is drawn in. */
export const STATE_BADGE: Record<TimelineState, { label: string; chip: string }> = {
  OVERDUE: { label: 'Overdue', chip: 'chip--attention' },
  TODO: { label: 'To do', chip: 'chip--passive' },
  DONE: { label: 'Done', chip: 'chip--verified' },
}

/** What the filter above the list offers, in order. ALL is every row. */
export type TimelineFilter = 'ALL' | TimelineState
export const TIMELINE_FILTERS: ReadonlyArray<{ key: TimelineFilter; label: string; warn?: boolean }> = [
  { key: 'ALL', label: 'All' },
  { key: 'OVERDUE', label: 'Overdue', warn: true },
  { key: 'TODO', label: 'To do' },
  { key: 'DONE', label: 'Done' },
]

/**
 * Overdue is a day that has passed with the cycle not done. A cycle due
 * later today is still to do: the comparison is the moment, the same
 * one the route made before this file existed, so no row changes state
 * by moving here.
 */
export function stateOf(c: CycleRow, now: Date): TimelineState {
  if (c.completedAt !== null) return 'DONE'
  return c.dueOn < now ? 'OVERDUE' : 'TODO'
}

export function timelineRow(c: CycleRow, reader: CycleReader, now: Date): TimelineRow {
  const state = stateOf(c, now)
  return {
    kind: c.kind,
    label: labelOf(c.kind, reader),
    dueOn: c.dueOn.toISOString(),
    done: state === 'DONE',
    overdue: state === 'OVERDUE',
    state,
    doneOn: c.completedAt ? c.completedAt.toISOString() : null,
  }
}

const tally = (rows: TimelineRow[]): Tally => ({
  OVERDUE: rows.filter((r) => r.state === 'OVERDUE').length,
  TODO: rows.filter((r) => r.state === 'TODO').length,
  DONE: rows.filter((r) => r.state === 'DONE').length,
})

/**
 * The timeline of the rows handed in. `cycles` is every row this reader
 * may have, both sides already decided by the caller.
 *
 * A row whose kind belongs to none of the three types is in none of the
 * three lists and in none of the counts — a count the reader cannot open
 * is a number with nothing behind it — but it can still be `next`, as it
 * could before: something is due, and the sentence says so.
 */
export function placementTimeline(cycles: CycleRow[], reader: CycleReader, now: Date): Timeline {
  const all = cycles
    .map((c) => timelineRow(c, reader, now))
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
  const of = (type: TimelineType) => all.filter((r) => categoryOf(r.kind) === type)
  const hours = of('HOURS')
  const pay = of('PAY')
  const bill = of('BILL')
  return {
    hours,
    pay,
    bill,
    next: all.find((r) => !r.done) ?? null,
    counts: tally([...hours, ...pay, ...bill]),
  }
}

/**
 * The rows of one type under one filter, in the order a person reads
 * them: what is late first, oldest first; then what is to do, soonest
 * first; then what was done, most recent first.
 */
export function rowsFor(rows: TimelineRow[], filter: TimelineFilter): TimelineRow[] {
  const by = (s: TimelineState) => rows.filter((r) => r.state === s)
  const late = by('OVERDUE').sort((a, b) => a.dueOn.localeCompare(b.dueOn))
  const todo = by('TODO').sort((a, b) => a.dueOn.localeCompare(b.dueOn))
  const done = by('DONE').sort((a, b) => (b.doneOn ?? b.dueOn).localeCompare(a.doneOn ?? a.dueOn))
  if (filter === 'OVERDUE') return late
  if (filter === 'TODO') return todo
  if (filter === 'DONE') return done
  return [...late, ...todo, ...done]
}

/** How many rows of one type show before the reader asks for the rest. */
export const ROWS_SHOWN = 6

/**
 * The filters worth offering: All, and each state that has a row behind
 * it. A chip with nothing behind it is not offered (components/ui/
 * filter-chips). With one state only, the row is All and that state,
 * which say the same thing, so there is nothing to choose and no row.
 */
export function filtersOffered(counts: Tally): Array<{ key: TimelineFilter; label: string; warn?: boolean; count: number }> {
  const total = counts.OVERDUE + counts.TODO + counts.DONE
  const states = TIMELINE_FILTERS.filter((f) => f.key !== 'ALL' && counts[f.key] > 0)
  if (states.length < 2) return []
  return TIMELINE_FILTERS
    .filter((f) => f.key === 'ALL' || counts[f.key] > 0)
    .map((f) => ({ ...f, count: f.key === 'ALL' ? total : counts[f.key] }))
}

/** The day a row shows beside its badge: the day it was done, or the day it is due. */
export function dayShown(r: TimelineRow): { word: 'done' | 'due'; iso: string } {
  return r.state === 'DONE' && r.doneOn ? { word: 'done', iso: r.doneOn } : { word: 'due', iso: r.dueOn }
}

/** The one line under the station's title: how many are late, and what is next. */
export function timelineSays(t: Timeline, nextLine: string | null): string {
  const late = t.counts.OVERDUE
  const lateSays = late === 0 ? null : late === 1 ? '1 overdue.' : `${late} overdue.`
  if (!t.next) return 'Nothing outstanding on this placement.'
  return [lateSays, nextLine].filter(Boolean).join(' ')
}
