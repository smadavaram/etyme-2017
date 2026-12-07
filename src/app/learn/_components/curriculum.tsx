import type { Track } from '@/lib/training/courses/types'
import { lessonMinutes, chapterMinutes, levelMinutes, trackMinutes, aboutTime, THREE_HOUR_LEVELS, THREE_HOUR_LABEL, ADVANCED_LABEL, threeHourMinutes, advancedMinutes } from '@/lib/training/courses/duration'
import { SERIF } from '@/lib/public-site/grid'

/**
 * The whole course up front (decision 168, gap map row 2): levels, chapters
 * and lessons, each with its computed length, and the project per level.
 * Server-rendered, so a signed-out visitor sees all of it.
 */
export function Curriculum({ tenant, track }: { tenant: string; track: Track }) {
  // The 3-hour split is the AI course's alone (decision 168); the founder course shows its own total only.
  const split = track.key !== 'founder'
  const lessonCount = track.levels.reduce((n, lv) => n + lv.chapters.reduce((m, c) => m + c.lessons.length, 0), 0)
  return (
    <section data-curriculum={track.key} className="mt-8" aria-labelledby="curriculum-h">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="curriculum-h" className="text-[24px] font-semibold leading-tight" style={SERIF}>Course content</h2>
        <p className="font-mono text-[12.5px] tabular-nums text-etyme-muted" data-curriculum-total>
          {track.levels.length} levels · {lessonCount} lessons · {track.levels.length} projects · {aboutTime(trackMinutes(track))}
        </p>
      </div>
      {split && <div className="mt-3 flex flex-wrap gap-2 text-[13px]" data-three-hour-split>
        <span className="rounded-full bg-etyme-action px-3 py-1 font-semibold text-white" data-three-hour-minutes={threeHourMinutes(track)}>{THREE_HOUR_LABEL} · levels 1–{THREE_HOUR_LEVELS} · {aboutTime(threeHourMinutes(track))}</span>
        {track.levels.length > THREE_HOUR_LEVELS && (
          <span className="rounded-full border border-etyme-rule bg-etyme-raised px-3 py-1 text-etyme-muted" data-advanced-minutes={advancedMinutes(track)}>{ADVANCED_LABEL} · {aboutTime(advancedMinutes(track))}</span>
        )}
      </div>}
      <div className="mt-4 grid gap-3">
        {track.levels.map((lv, i) => (
          <details key={lv.key} open={i === 0} data-curriculum-level={lv.key}
            className="group min-w-0 rounded-xl border border-etyme-rule bg-etyme-raised shadow-sm">
            <summary className="flex min-w-0 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
              <span className="flex min-w-0 items-center gap-3">
                <span aria-hidden="true" className="grid h-7 w-7 place-items-center rounded-md bg-etyme-action text-[13px] font-semibold text-white group-open:bg-etyme-ink">{i + 1}</span>
                <span className="text-[16px] font-semibold">{lv.title}</span>
                {split && i >= THREE_HOUR_LEVELS && <span className="hidden rounded bg-etyme-sunk px-1.5 py-0.5 font-mono text-[10.5px] uppercase tracking-wider text-etyme-muted sm:inline" data-advanced-badge>{ADVANCED_LABEL}</span>}
              </span>
              <span className="shrink-0 whitespace-nowrap font-mono text-[12px] tabular-nums text-etyme-muted" data-level-minutes={levelMinutes(lv)}>{aboutTime(levelMinutes(lv))}</span>
            </summary>
            <div className="border-t border-etyme-rule px-4 pb-4 sm:px-5">
              {lv.chapters.map((c) => (
                <div key={c.key} className="mt-4" data-curriculum-chapter={c.key}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <h3 className="min-w-0 text-[14.5px] font-semibold">{c.title}</h3>
                    <span className="whitespace-nowrap font-mono text-[11.5px] tabular-nums text-etyme-faint" data-chapter-minutes={chapterMinutes(c)}>{c.lessons.length} lessons · {aboutTime(chapterMinutes(c))}</span>
                  </div>
                  <ol className="mt-1.5 divide-y divide-etyme-rule rounded-lg border border-etyme-rule">
                    {c.lessons.map((l) => (
                      <li key={l.key} data-curriculum-lesson={l.key} className="flex items-center justify-between gap-3 px-3 py-2 text-[14px]">
                        <a className="min-w-0 flex-1 hover:underline" href={`/learn/${tenant}/${track.key}/${l.key}`}>{l.title}</a>
                        <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-etyme-muted" data-lesson-minutes={lessonMinutes(l)}>{lessonMinutes(l)} min</span>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
              <div className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-etyme-sunk px-3 py-2.5 text-[14px]" data-curriculum-project={lv.project.key}>
                <span className="min-w-0"><span className="mr-2 rounded bg-etyme-raised px-1.5 py-0.5 font-mono text-[10.5px] uppercase tracking-wider text-etyme-muted">Project</span>{lv.project.title}</span>
                <span className="shrink-0 font-mono text-[11.5px] text-etyme-muted">{lv.project.checklist.length} steps</span>
              </div>
            </div>
          </details>
        ))}
      </div>
    </section>
  )
}
