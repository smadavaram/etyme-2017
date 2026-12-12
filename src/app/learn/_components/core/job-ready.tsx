'use client'
import { useState } from 'react'
import { HelpTip } from '@/components/help-tip'

/**
 * "Get job-ready" (Pax, 2026-12-12, Trainings integration piece 2), drawn on
 * the learning site's page for one person, reached from a job's match by a
 * plain link (record 134). The job's skills she does not list, and one
 * button that proposes a path made from them. The path waits for its
 * mentor's yes (record 133).
 */
export function JobReady({ personId, job }: { personId: string; job: { id: string; title: string; gaps: string[] } }) {
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function propose() {
    setBusy(true)
    const r = await fetch('/api/learn/paths', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ personId, requirementId: job.id }) }).catch(() => null)
    const body = r ? await r.json().catch(() => ({})) : {}
    setBusy(false)
    setSaid(r && r.ok ? { ok: true, text: 'Path proposed. It waits for the mentor.' } : { ok: false, text: body?.error?.message ?? 'No path was made.' })
  }

  return (
    <section className="mt-6" data-job-ready>
      <h2 className="text-sm font-medium text-etyme-ink">{job.title} · missing {job.gaps.length}</h2>
      {job.gaps.length === 0 ? <p className="mt-1 text-[13px] text-etyme-muted">She lists every skill this job asks for.</p> : (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {job.gaps.map((g) => <span key={g} className="chip chip--attention text-[10px]">{g}</span>)}
          <button type="button" className="btn-secondary text-[12px] px-3 py-1.5 disabled:opacity-50" disabled={busy || !!said?.ok} onClick={() => void propose()}>Get job-ready</button>
          <HelpTip label="About job-ready paths">A path of lessons that teach the skills this job lists and she does not. You are named its mentor; it starts once you approve it in your mentor queue.</HelpTip>
          {said && <span role="status" className={`text-[12px] ${said.ok ? 'text-etyme-verified' : 'text-etyme-danger'}`}>{said.text}</span>}
        </div>
      )}
    </section>
  )
}
