'use client'
import { useEffect, useState } from 'react'
import { HelpTip } from '@/components/help-tip'
import { jobGaps } from '@/lib/training/paths/for-skills'

/**
 * "Get job-ready" on a job's match (Pax, 2026-12-12, Trainings integration
 * piece 2): the job's skills this person does not list, and one button that
 * proposes a path made from them. The path waits for its mentor's yes
 * (record 133). Draws nothing while Training is off or the seat may not
 * develop the bench.
 */
export function JobReady({ requirementId, personId, jobSkills, herSkills }: { requirementId: string; personId: string; jobSkills: string[]; herSkills: string[] }) {
  const [may, setMay] = useState(false)
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const gaps = jobGaps(jobSkills, herSkills)

  useEffect(() => {
    let live = true
    void fetch(`/api/training/people/${encodeURIComponent(personId)}`).then(async (r) => {
      const d = r.ok ? (await r.json()).data : null
      if (live) setMay(!!d?.mayAssign)
    }).catch(() => {})
    return () => { live = false }
  }, [personId])

  if (!may || gaps.length === 0) return null

  async function propose() {
    setBusy(true)
    const r = await fetch('/api/learn/paths', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ personId, requirementId }) }).catch(() => null)
    const body = r ? await r.json().catch(() => ({})) : {}
    setBusy(false)
    setSaid(r && r.ok ? { ok: true, text: 'Path proposed. It waits for the mentor.' } : { ok: false, text: body?.error?.message ?? 'No path was made.' })
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2" data-job-ready>
      <span className="eyebrow">Missing · {gaps.length}</span>
      {gaps.map((g) => <span key={g} className="chip chip--attention text-[10px]">{g}</span>)}
      <button type="button" className="btn-secondary text-[12px] px-3 py-1.5 disabled:opacity-50" disabled={busy || !!said?.ok} onClick={() => void propose()}>Get job-ready</button>
      <HelpTip label="About job-ready paths">A path of lessons that teach the skills this job lists and she does not. You are named its mentor; it starts once you approve it in your mentor queue.</HelpTip>
      {said && <span role="status" className={`text-[12px] ${said.ok ? 'text-etyme-verified' : 'text-etyme-danger'}`}>{said.text}</span>}
    </div>
  )
}
