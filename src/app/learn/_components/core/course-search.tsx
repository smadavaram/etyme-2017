'use client'
import { useState } from 'react'
import { HelpTip } from '@/components/help-tip'

type Found = { id: string; title: string; firm: string; firmSlug: string; scope: 'OWN' | 'NAMED' | 'DIRECTORY'; free: boolean; startPath: string | null; enrolled: string | null }

const SCOPE_WORD = { OWN: 'Your firm', NAMED: 'Named firms', DIRECTORY: 'Full directory' } as const

/**
 * Trainings search (Pax, 2026-12-12): own firm, named firms, or the full
 * directory, free and paid side by side. A learner joins or starts a
 * course; a firm adopts another firm's course for its own people. A paid
 * course is marked Paid, and nothing is charged.
 */
export function CourseSearch({ mode, tenant }: { mode: 'learner' | 'firm'; tenant: string }) {
  const [q, setQ] = useState('')
  const [scope, setScope] = useState<'OWN' | 'NAMED' | 'DIRECTORY'>('DIRECTORY')
  const [firms, setFirms] = useState('')
  const [found, setFound] = useState<Found[] | null>(null)
  const [said, setSaid] = useState<{ id: string; ok: boolean; text: string } | null>(null)
  const [err, setErr] = useState<string | null>(null)

  async function search(e?: React.FormEvent) {
    e?.preventDefault(); setErr(null)
    const sp = new URLSearchParams({ q, scope: scope.toLowerCase(), ...(scope === 'NAMED' ? { firms } : {}) })
    const r = await fetch(`/api/learn/search?${sp}`).catch(() => null)
    const body = r ? await r.json().catch(() => ({})) : {}
    if (r && r.ok) setFound(body.data.found); else { setFound(null); setErr(body?.error?.message ?? 'Search could not run.') }
  }

  async function act(f: Found) {
    const url = mode === 'firm' ? '/api/learn/adopt' : '/api/learn/enroll'
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ courseId: f.id }) }).catch(() => null)
    const body = r ? await r.json().catch(() => ({})) : {}
    if (!r || !r.ok) { setSaid({ id: f.id, ok: false, text: body?.error?.message ?? 'That did not go through.' }); return }
    if (mode === 'learner' && body.data.startPath && !body.data.paid) { window.location.assign(body.data.startPath); return }
    setSaid({ id: f.id, ok: true, text: mode === 'firm' ? 'Adopted. Assign it from Courses.' : body.data.says })
    await search()
  }

  return (
    <section id="search" className="mb-8" data-course-search={mode}>
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-xl" style={{ fontFamily: 'Iowan Old Style, Palatino, Georgia, serif' }}>Find trainings{found ? ` · ${found.length}` : ''}</h2>
        <HelpTip label="About finding trainings">Your firm’s courses, the published courses of firms you name, or every published course. A paid course is marked Paid. Choosing one records your choice; nothing is charged.</HelpTip>
      </div>
      <form onSubmit={(e) => void search(e)} className="flex flex-wrap items-center gap-2">
        <input aria-label="Search trainings" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search trainings" className="rounded border border-etyme-rule px-2 py-1 text-sm" />
        <select aria-label="Where to search" value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} className="rounded border border-etyme-rule px-2 py-1 text-sm">
          {(['OWN', 'NAMED', 'DIRECTORY'] as const).map((s) => <option key={s} value={s}>{SCOPE_WORD[s]}</option>)}
        </select>
        {scope === 'NAMED' && <input aria-label="Firms to search" value={firms} onChange={(e) => setFirms(e.target.value)} placeholder="firm-a, firm-b" className="rounded border border-etyme-rule px-2 py-1 text-sm" />}
        <button type="submit" className="btn-secondary text-[13px]">Search</button>
      </form>
      {err && <p role="status" className="mt-2 text-sm text-etyme-danger">{err}</p>}
      {found && found.length > 0 && (
        <div className="overflow-scroll-x"><table className="mt-3 w-full text-sm">
          <tbody>
            {found.map((f) => {
              const ours = f.scope === 'OWN' && f.firmSlug === tenant
              const button = mode === 'firm' ? (ours ? null : 'Adopt') : f.enrolled ? (f.startPath ? 'Continue' : null) : 'Join'
              return (
                <tr key={f.id} className="border-t border-etyme-rule" data-found={f.scope}>
                  <td className="py-1.5 pr-2">{f.title}<span className="text-etyme-muted"> · {f.firm}</span></td>
                  <td className="py-1.5 pr-2"><span className={`chip ${f.free ? 'chip--verified' : 'chip--attention'} text-[12px]`}>{f.free ? 'Free' : 'Paid'}</span></td>
                  <td className="py-1.5 pr-2 text-etyme-muted">{SCOPE_WORD[f.scope]}</td>
                  <td className="py-1.5 text-right">
                    {button === 'Continue' && f.startPath ? <a href={f.startPath} className="text-etyme-action-text underline">Continue</a>
                      : button ? <button type="button" onClick={() => void act(f)} className="text-etyme-action-text underline">{button}</button> : null}
                    {said?.id === f.id && <span role="status" className={`ml-2 text-[12px] ${said.ok ? 'text-etyme-verified' : 'text-etyme-danger'}`}>{said.text}</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table></div>
      )}
      {found && found.length === 0 && <p className="mt-2 text-sm text-etyme-muted">No training matches.</p>}
    </section>
  )
}
