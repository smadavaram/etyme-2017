'use client'

import { useState } from 'react'
import { FilterChips } from '@/components/ui/filter-chips'
import { plainDate } from '@/lib/plain-date'
import { dayOfMomentFor, readerZone } from '@/lib/when'
import {
  ROWS_SHOWN, STATE_BADGE, TIMELINE_TYPES, dayShown, filtersOffered, rowsFor,
  type Timeline, type TimelineFilter, type TimelineRow,
} from '@/lib/placement-timeline'

/**
 * One contract's timeline, on the placement thread: every cycle under
 * its type — hours, pay, bill — with a badge saying where it stands and
 * a row of chips to read only what is late, what is to do or what was
 * done.
 *
 * It draws what the placement route sent and nothing else. A reader who
 * may not see pay was sent no pay rows, so the Pay heading is not drawn
 * for them at all: a heading over a dash would say there is something
 * there to be kept from them.
 */

/** A due date is a calendar day; the day a thing was done is a moment, read in the reader's zone. */
function dayWords(r: TimelineRow): string {
  const d = dayShown(r)
  return d.word === 'done'
    ? `done ${dayOfMomentFor(new Date(d.iso), readerZone())}`
    : `due ${plainDate(d.iso) ?? '—'}`
}

export function TimelineList({ timeline }: { timeline: Timeline }) {
  const [filter, setFilter] = useState<TimelineFilter>('ALL')
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const offered = filtersOffered(timeline.counts)
  // A filter whose rows have all gone (the page re-read after a cycle was
  // completed) falls back to everything rather than to an empty list.
  const shown: TimelineFilter = offered.some((f) => f.key === filter) ? filter : 'ALL'

  return (
    <div className="space-y-4" data-timeline>
      {offered.length > 0 && (
        <FilterChips
          label="Filter the timeline"
          options={offered.map((f) => ({ key: f.key, label: f.label, count: f.count, warn: f.warn }))}
          value={shown}
          onChange={setFilter}
        />
      )}
      {TIMELINE_TYPES.map(({ key, heading }) => {
        const all = timeline[key]
        if (all.length === 0) return null
        const rows = rowsFor(all, shown)
        const whole = open[key] || rows.length <= ROWS_SHOWN
        const drawn = whole ? rows : rows.slice(0, ROWS_SHOWN)
        return (
          <div key={key} data-timeline-type={key}>
            <div className="lbl mb-2">{heading}</div>
            {rows.length === 0 ? (
              <p className="text-[12px] text-etyme-faint">None.</p>
            ) : (
              <ul className="divide-y divide-etyme-rule">
                {drawn.map((r, i) => (
                  <li
                    key={`${r.kind}-${r.dueOn}-${i}`}
                    className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-1.5 text-[13px]"
                  >
                    <span className="text-etyme-ink">{r.label}</span>
                    <span className="flex items-baseline gap-2">
                      <span className="tabular-nums text-etyme-muted">{dayWords(r)}</span>
                      <span className={`chip ${STATE_BADGE[r.state].chip}`}>{STATE_BADGE[r.state].label}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {!whole && (
              <button
                type="button"
                className="mt-2 text-[12.5px] text-etyme-action underline-offset-2 hover:underline"
                onClick={() => setOpen((o) => ({ ...o, [key]: true }))}
              >
                Show all {rows.length}
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
