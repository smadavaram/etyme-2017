'use client'
import { useCallback, useEffect, useState } from 'react'
import { HelpTip } from '@/components/help-tip'
import { Chip, type ChipTone } from '@/components/ui'

type Row = { kind: string; title: string; state: string; badge: string; on: string | null; from: string; href: string | null }
type Data = { rows: Row[]; heading: string; learnSlug: string; mayAssign: boolean; tracks: { key: string; title: string }[] }

const TONE: Record<string, ChipTone> = { FINISHED: 'verified', IN_PROGRESS: 'action', ASSIGNED: 'attention', WAITING: 'attention', DROPPED: 'passive' }

/**
 * Her training on the firm's record, on her profile (Pax, 2026-12-12,
 * Trainings integration piece 1): one heading with the counts, the rows,
 * and "Assign training" for whoever may assign. Draws nothing where the
 * read is refused (the plugin is off, or the seat does not read the bench).
 */
export function CandidateTraining({ personId }: { personId: string }) {
  const [data, setData] = useState<Data | null>(null)
  const [track, setTrack] = useState('')
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const r = await fetch(`/api/training/people/${encodeURIComponent(personId)}`).catch(() => null)
    setData(r && r.ok ? (await r.json()).data : null)
  }, [personId])
  useEffect(() => { void load() }, [load])

  if (!data) return null

  async function assign() {
    if (!data || !track) return
    setBusy(true)
    const r = await fetch(`/api/learn/${data.learnSlug}/assignments`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ personId, trackKey: track }) }).catch(() => null)
    const body = r ? await r.json().catch(() => ({})) : {}
    setBusy(false)
    if (r && r.ok) { setSaid({ ok: true, text: 'Assigned.' }); setTrack(''); await load() }
    else setSaid({ ok: false, text: body?.error?.message ?? 'Could not assign that.' })
  }

  return (
    <div data-candidate-training>
      <div className="mb-2 flex items-center gap-2">
        <p className="eyebrow">{data.heading}</p>
        <HelpTip label="About training on her record">
          What this firm assigned her, the courses and paths she is on here, certificates issued here, and courses she finished anywhere and chose to show.
        </HelpTip>
      </div>
      {data.rows.length > 0 && (
        <table className="w-full text-sm">
          <tbody>
            {data.rows.map((r, i) => (
              <tr key={i} className="border-t border-etyme-rule" data-training-row={r.kind}>
                <td className="py-1.5 pr-2">{r.href ? <a href={r.href} className="text-etyme-action-text underline">{r.title}</a> : r.title}{r.kind === 'SHOWN' ? <span className="text-etyme-muted"> · {r.from}</span> : null}</td>
                <td className="py-1.5 pr-2"><Chip tone={TONE[r.state] ?? 'passive'}>{r.badge}</Chip></td>
                <td className="py-1.5 text-right tabular-nums text-etyme-muted">{r.on ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {data.mayAssign && data.tracks.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <select aria-label="Track to assign" value={track} onChange={(e) => setTrack(e.target.value)} className="rounded border border-etyme-rule px-2 py-1 text-sm">
            <option value="">Choose a track</option>
            {data.tracks.map((t) => <option key={t.key} value={t.key}>{t.title}</option>)}
          </select>
          <button type="button" disabled={!track || busy} onClick={() => void assign()} className="btn-secondary text-[13px] disabled:opacity-50">Assign training</button>
          {said && <span role="status" className={`text-sm ${said.ok ? 'text-etyme-verified' : 'text-etyme-danger'}`}>{said.text}</span>}
        </div>
      )}
    </div>
  )
}
