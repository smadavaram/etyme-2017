/**
 * One contract's timeline, by scope (parity B11, legacy audit item 11).
 *
 * The 2017 screen let a person see a contract's cycles as overdue, to do
 * in the next three months, or done. The placement page kept the three
 * words (Hours, Pay, Bill) and showed only the next four of each and a
 * count of what was done, so nobody could read the overdue list or the
 * done list on one contract. This is the scope the page filters by. Pure:
 * the page and the tests read the same rule.
 */

export type TimelineScope = 'OVERDUE' | 'SOON' | 'DONE'
export const SOON_DAYS = 90
const DAY_MS = 86_400_000

export interface DueRow { dueOn: string; done: boolean; overdue: boolean }

/** Which scope a cycle sits in; null when it is due later than 90 days out. */
export function scopeOf(r: DueRow, now: Date): TimelineScope | null {
  if (r.done) return 'DONE'
  if (r.overdue || new Date(r.dueOn).getTime() < now.getTime()) return 'OVERDUE'
  return new Date(r.dueOn).getTime() <= now.getTime() + SOON_DAYS * DAY_MS ? 'SOON' : null
}

/** The rows in one scope: overdue and to-do by due date, oldest first; done, newest first. */
export function inScope<T extends DueRow>(rows: readonly T[], scope: TimelineScope, now: Date): T[] {
  const picked = rows.filter((r) => scopeOf(r, now) === scope)
  return picked.sort((a, b) => (scope === 'DONE' ? b.dueOn.localeCompare(a.dueOn) : a.dueOn.localeCompare(b.dueOn)))
}

export function scopeCounts(rows: readonly DueRow[], now: Date): Record<TimelineScope, number> {
  const n: Record<TimelineScope, number> = { OVERDUE: 0, SOON: 0, DONE: 0 }
  for (const r of rows) {
    const s = scopeOf(r, now)
    if (s) n[s] += 1
  }
  return n
}

/** The scope the page opens on: what is late, if anything is; else what comes next. */
export function openingScope(counts: Record<TimelineScope, number>): TimelineScope {
  return counts.OVERDUE > 0 ? 'OVERDUE' : 'SOON'
}

export const SCOPE_WORDS: Record<TimelineScope, string> = { OVERDUE: 'Overdue', SOON: 'Next 90 days', DONE: 'Done' }

/** What an empty column says in each scope. */
export const SCOPE_EMPTY: Record<TimelineScope, string> = { OVERDUE: 'Nothing late', SOON: 'Nothing due', DONE: 'Nothing done yet' }

/** How many rows a column shows before "N more". */
export const COLUMN_ROWS = 8
