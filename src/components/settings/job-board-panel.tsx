'use client'

import { useCallback, useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { FormMessage } from '@/components/ui/form'
import { Panel } from './panel-bits'

/**
 * "Jobs on our public page" (record 157). The Owner's own list: which jobs
 * show on the firm's public page, and pool roles drafted from a skill
 * family. A draft never shows until the Owner says yes here. Anybody else
 * reads no panel: the route refuses them in a sentence.
 */
type Area = { name: string; skills: string[]; evidence?: number; by?: 'RECORD' | 'OWNER' }
type Job = { id: string; title: string; skills: string[]; type: string; pool: boolean; onPage: boolean; drafted: boolean }

export function JobBoardPanel() {
  const [jobs, setJobs] = useState<Job[] | null>(null)
  const [family, setFamily] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; says: string } | null>(null)
  const [hidden, setHidden] = useState(false)
  const [areas, setAreas] = useState<{ shown: Area[]; named: Area[]; suggested: Area[] } | null>(null)
  // One line per area: "SAP Finance: SAP FICO, SAP CO". The Owner's own words.
  const [areaText, setAreaText] = useState('')

  const load = useCallback(async () => {
    try {
      const d = (await readJson(await fetch('/api/settings/job-board'))).data
      setJobs(d.jobs)
      setAreas({ shown: d.areas ?? [], named: d.named ?? [], suggested: d.suggested ?? [] })
      setAreaText((d.named ?? []).map((a: Area) => `${a.name}: ${a.skills.join(', ')}`).join('\n'))
    } catch {
      setHidden(true)
    }
  }, [])
  useEffect(() => { load() }, [load])

  async function call(method: 'POST' | 'PATCH' | 'PUT', body: Record<string, unknown>) {
    setBusy(true); setMsg(null)
    try {
      const r = await readJson(await fetch('/api/settings/job-board', {
        method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      }))
      setMsg({ ok: true, says: r.data.says })
      if (method === 'POST') setFamily('')
      await load()
    } catch (e: any) {
      setMsg({ ok: false, says: e.message })
    } finally {
      setBusy(false)
    }
  }

  if (hidden) return null
  return (
    <Panel title="Jobs on our public page" subtitle="A job shows on your public page only after you say yes. A pool role says you are building a pool for future work and names no client.">
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => { e.preventDefault(); call('POST', { skillFamily: family }) }}
      >
        <label className="min-w-0 flex-1 text-[13px] text-etyme-muted">
          Draft a pool role from a skill family
          <input
            value={family}
            onChange={(e) => setFamily(e.target.value)}
            placeholder="SAP FICO"
            className="mt-1 w-full rounded-[8px] border border-etyme-rule bg-etyme-raised px-3 py-2 text-[14px] text-etyme-ink"
          />
        </label>
        <button type="submit" disabled={busy || family.trim().length < 2} className="rounded-[8px] border border-etyme-rule bg-etyme-raised px-3 py-2 text-[13px] text-etyme-ink disabled:opacity-50">
          Draft it
        </button>
      </form>
      {areas && (
        <form
          className="mt-5"
          data-specialization-areas
          onSubmit={(e) => {
            e.preventDefault()
            const lines = areaText.split('\n').map((l) => l.trim()).filter(Boolean)
            call('PUT', {
              areas: lines.map((l) => {
                const [name, rest] = l.split(':')
                return { name: name.trim(), skills: (rest ?? '').split(',').map((x) => x.trim()).filter(Boolean) }
              }),
            })
          }}
        >
          <p className="text-[14px] text-etyme-ink">Your specialization areas</p>
          <p className="mt-1 text-[13px] text-etyme-muted">
            {areas.shown.length > 0
              ? `Your page groups jobs and consultants under: ${areas.shown.map((a) => a.name).join(', ')}.`
              : 'Your record does not show a specialization yet, so your page lists jobs and consultants without groups.'}
          </p>
          {areas.suggested.length > 0 && (
            <p className="mt-1 text-[13px] text-etyme-muted" data-suggested-areas>
              {'From your placements and bench: '}
              {areas.suggested.map((a) => `${a.name} (${a.evidence})`).join(', ')}.
            </p>
          )}
          <label className="mt-2 block text-[13px] text-etyme-muted">
            Name your areas in your own words, one per line, in the order your page shows them, for example “SAP Finance: SAP FICO, SAP CO”. Leave it empty to group by what your record shows.
            <textarea
              value={areaText}
              onChange={(e) => setAreaText(e.target.value)}
              rows={3}
              className="mt-1 w-full rounded-[8px] border border-etyme-rule bg-etyme-raised px-3 py-2 text-[14px] text-etyme-ink"
            />
          </label>
          <button type="submit" disabled={busy} className="mt-2 rounded-[8px] border border-etyme-rule bg-etyme-raised px-3 py-2 text-[13px] text-etyme-ink disabled:opacity-50">
            Save our areas
          </button>
        </form>
      )}
      {msg && <div className="mt-3"><FormMessage tone={msg.ok ? 'ok' : 'error'}>{msg.says}</FormMessage></div>}
      {!jobs && <p className="mt-4 text-[13px] text-etyme-muted">Opening your jobs…</p>}
      {jobs && jobs.length === 0 && <p className="mt-4 text-[13px] text-etyme-muted">No open jobs yet. Draft a pool role above, or open a job request.</p>}
      {jobs && jobs.length > 0 && (
        <ul className="mt-4 divide-y divide-etyme-rule">
          {jobs.map((j) => (
            <li key={j.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5" data-board-job={j.id}>
              <div className="min-w-0">
                <p className="text-[14px] text-etyme-ink">{j.title}</p>
                <p className="text-[12px] text-etyme-muted">
                  {[j.pool ? 'Pool role' : 'Job', j.type, j.onPage ? 'On your page' : j.drafted ? 'Drafted, waiting for your yes' : 'Not on your page'].join(' · ')}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => call('PATCH', { id: j.id, public: !j.onPage })}
                className="rounded-[8px] border border-etyme-rule bg-etyme-raised px-3 py-1.5 text-[13px] text-etyme-ink"
              >
                {j.onPage ? 'Take it off the page' : 'Yes, show it on our page'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
