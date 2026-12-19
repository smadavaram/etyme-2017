'use client'
import { useCallback, useEffect, useState } from 'react'

type Person = { personId: string; name: string; why: string }
type Track = { key: string; title: string; lessons: { key: string; title: string }[] }
type Row = { id: string; name: string; title: string; assignedOn: string; completedOn: string | null }

/**
 * Assign training to a named person (record 137 correction): a track, or
 * one lesson of it, to somebody on the firm's own record. Only people the
 * route will take are offered. No email is sent.
 */
export function AssignTraining({ tenant }: { tenant: string }) {
  const [data, setData] = useState<{ people: Person[]; tracks: Track[]; assignments: Row[] } | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const [form, setForm] = useState({ personId: '', trackKey: '', lessonKey: '' })
  const [said, setSaid] = useState<string | null>(null)
  const load = useCallback(async () => {
    const r = await fetch(`/api/learn/${tenant}/assignments?manage=1`)
    const j = await r.json().catch(() => null)
    if (r.ok) setData(j.data); else setRefused(j?.error?.message ?? 'You cannot assign training here.')
  }, [tenant])
  useEffect(() => { void load() }, [load])
  async function assign(e: React.FormEvent) {
    e.preventDefault()
    const r = await fetch(`/api/learn/${tenant}/assignments`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...form, lessonKey: form.lessonKey || null }) })
    const j = await r.json().catch(() => null)
    setSaid(r.ok ? j.data.says : j?.error?.message ?? 'That did not go through.')
    if (r.ok) { setForm({ personId: '', trackKey: '', lessonKey: '' }); await load() }
  }
  if (refused) return <p className="mb-8 text-sm" style={{ color: '#6B6862' }}>{refused}</p>
  if (!data) return null
  const track = data.tracks.find((t) => t.key === form.trackKey)
  return (
    <section className="mb-10" data-assign-training>
      <h2 className="mb-3 text-xl" style={{ fontFamily: 'Iowan Old Style, Palatino, Georgia, serif' }}>Assign training</h2>
      {data.people.length === 0 ? (
        <p className="text-sm" style={{ color: '#6B6862' }}>Nobody is on your record yet. Add your people or ask a consultant to list with you first.</p>
      ) : (
        <form onSubmit={assign} className="flex flex-wrap items-end gap-3">
          <label className="text-sm">Person<br />
            <select required value={form.personId} onChange={(e) => setForm({ ...form, personId: e.target.value })} className="rounded border border-etyme-rule px-2 py-1" name="personId">
              <option value="">Choose</option>
              {data.people.map((p) => <option key={p.personId} value={p.personId}>{p.name} ({p.why})</option>)}
            </select>
          </label>
          <label className="text-sm">Track<br />
            <select required value={form.trackKey} onChange={(e) => setForm({ ...form, trackKey: e.target.value, lessonKey: '' })} className="rounded border border-etyme-rule px-2 py-1" name="trackKey">
              <option value="">Choose</option>
              {data.tracks.map((t) => <option key={t.key} value={t.key}>{t.title}</option>)}
            </select>
          </label>
          <label className="text-sm">Lesson<br />
            <select value={form.lessonKey} onChange={(e) => setForm({ ...form, lessonKey: e.target.value })} className="rounded border border-etyme-rule px-2 py-1" name="lessonKey" disabled={!track}>
              <option value="">The whole track</option>
              {track?.lessons.map((l) => <option key={l.key} value={l.key}>{l.title}</option>)}
            </select>
          </label>
          <button type="submit" className="rounded px-4 py-1.5 text-white" style={{ background: '#5228FF' }}>Assign</button>
        </form>
      )}
      {said && <p className="mt-2 text-sm" data-assign-said>{said}</p>}
      {data.assignments.length > 0 && (
        <div className="overflow-scroll-x"><table className="mt-4 w-full text-sm tabular-nums" data-assignments>
          <thead><tr className="text-left" style={{ color: '#6B6862' }}><th className="py-1">Person</th><th>Training</th><th>Assigned</th><th>Finished</th></tr></thead>
          <tbody>
            {data.assignments.map((a) => (
              <tr key={a.id} className="border-t border-etyme-rule"><td className="py-1">{a.name}</td><td>{a.title}</td><td>{a.assignedOn}</td><td style={{ color: a.completedOn ? '#4F6F52' : undefined }}>{a.completedOn ?? 'Not yet'}</td></tr>
            ))}
          </tbody>
        </table></div>
      )}
    </section>
  )
}
