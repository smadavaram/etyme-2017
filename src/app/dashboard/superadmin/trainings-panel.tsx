'use client'

import { useEffect, useState } from 'react'
import { LoadingState, Panel } from '@/components/ui'
import type { TrainingConsole } from '@/lib/training/console-counts'

/**
 * Trainings across firms (181 §6, ruling #3), from GET
 * /api/superadmin/learn-counts. Counts only: a firm's name and five
 * numbers, never a learner, an answer or a trainer's earnings. Read only.
 */
export function TrainingsPanel() {
  const [data, setData] = useState<TrainingConsole | null>(null)
  const [says, setSays] = useState<string | null>(null)
  useEffect(() => {
    void fetch('/api/superadmin/learn-counts').then(async (res) => {
      const body = await res.json().catch(() => ({}))
      if (!res.ok) setSays(body.error?.message ?? 'The counts did not load. Try again.')
      else setData(body.data)
    }).catch(() => setSays('The counts did not load. Try again.'))
  }, [])
  const cols = ['Courses', 'From another firm', 'Enrolled', 'Finished', 'Shown'] as const
  const cells = (r: TrainingConsole['total']) => [r.courses, r.fromAnotherFirm, r.enrolled, r.finished, r.shown]
  return (
    <Panel title="Trainings across firms" subtitle="Counts only. No learner names, answers or earnings. Read only.">
      {says ? <p className="text-[14px] text-etyme-danger">{says}</p> : !data ? <LoadingState compact /> : data.firms.length === 0 ? (
        <p className="text-[14px] text-etyme-muted">No firm runs a course yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[14px] text-etyme-ink tabular-nums" data-trainings-console>
            <thead>
              <tr className="border-b border-etyme-rule text-left text-[12px] text-etyme-muted">
                <th className="py-2 pr-4 font-medium">Firm</th>
                {cols.map((c) => <th key={c} className="py-2 pr-4 text-right font-medium last:pr-0">{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {data.firms.map((r) => (
                <tr key={r.firm} className="border-b border-etyme-rule">
                  <td className="py-2 pr-4">{r.firm}</td>
                  {cells(r).map((n, i) => <td key={cols[i]} className="py-2 pr-4 text-right last:pr-0">{n}</td>)}
                </tr>
              ))}
              <tr className="font-medium">
                <td className="py-2 pr-4">All firms</td>
                {cells(data.total).map((n, i) => <td key={cols[i]} className="py-2 pr-4 text-right last:pr-0">{n}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}
