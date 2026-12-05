'use client'
import { percentDone } from '@/lib/training/learn-progress'
import { useProgress } from './use-progress'

/** A track's progress on its own page (decision 158, item 8): the same reader the lesson sidebar uses, on every track. */
export function TrackProgress({ tenant, track, lessonKeys }: { tenant: string; track: string; lessonKeys: string[] }) {
  const { progress } = useProgress(tenant, track, lessonKeys)
  const pct = percentDone(progress, lessonKeys)
  const done = lessonKeys.filter((k) => progress.done.includes(k)).length
  return (
    <div className="mt-4 max-w-[520px]" data-furniture="progress">
      <div className="learn-bar" role="progressbar" aria-label="Lessons done" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${pct}%` }} /></div>
      <p className="text-sm tabular-nums text-etyme-muted mt-1">{done} of {lessonKeys.length} lessons done · {pct}%</p>
    </div>
  )
}
