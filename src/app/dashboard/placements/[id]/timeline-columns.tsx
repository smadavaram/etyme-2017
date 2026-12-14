'use client'

import { useState } from 'react'
import { FilterChips } from '@/components/ui/filter-chips'
import { inScope, openingScope, scopeCounts, SCOPE_EMPTY, SCOPE_WORDS, COLUMN_ROWS, type TimelineScope } from '@/lib/timeline-scope'

type Due = { kind: string; label: string; dueOn: string; done: boolean; overdue: boolean }

/**
 * One contract's timeline (parity B11): the three words a person reads it
 * by, Hours, Pay and Bill, filtered to what is overdue, due in the next 90
 * days, or done. Opens on what is late when anything is.
 */
export function TimelineColumns({ timeline, day }: { timeline: { hours: Due[]; pay: Due[]; bill: Due[] }; day: (iso: string) => string }) {
  const now = new Date()
  const all = [...timeline.hours, ...timeline.pay, ...timeline.bill]
  const counts = scopeCounts(all, now)
  const [scope, setScope] = useState<TimelineScope>(() => openingScope(counts))
  const options = (['OVERDUE', 'SOON', 'DONE'] as const).map((k) => ({ key: k, label: SCOPE_WORDS[k], count: counts[k], warn: k === 'OVERDUE' }))

  return (
    <div data-timeline-scope={scope}>
      <div className="mb-3">
        <FilterChips<TimelineScope> label="Which cycles" options={options} value={scope} onChange={setScope} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {([['Hours', timeline.hours], ['Pay', timeline.pay], ['Bill', timeline.bill]] as const).map(([heading, rows]) => {
          const shown = inScope(rows, scope, now)
          return (
            <div key={heading}>
              <div className="lbl mb-2">{heading}</div>
              {shown.length === 0 ? (
                <p className="text-[12px] text-etyme-muted">{SCOPE_EMPTY[scope]}</p>
              ) : (
                <ul className="space-y-1">
                  {shown.slice(0, COLUMN_ROWS).map((r) => (
                    <li key={`${r.kind}-${r.dueOn}`} className="flex items-baseline justify-between gap-2 text-[13px]">
                      <span className={scope === 'OVERDUE' ? 'text-etyme-attention' : scope === 'DONE' ? 'text-etyme-muted' : 'text-etyme-ink'}>{r.label}</span>
                      <span className="tabular-nums text-etyme-muted">{day(r.dueOn)}</span>
                    </li>
                  ))}
                  {shown.length > COLUMN_ROWS && <li className="text-[12px] text-etyme-muted">{shown.length - COLUMN_ROWS} more</li>}
                </ul>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
