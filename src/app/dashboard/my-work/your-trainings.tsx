'use client'
import { useEffect, useState } from 'react'

type Site = { firm: string; slug: string; href: string; assigned: number; paths: number; inProgress: number; finished: number }

/**
 * "Your trainings" on her own dashboard (Pax, 2026-12-12, the learner
 * loop): one row per firm learning site she can open, with what is open
 * for her. Each is a plain link out to the learning site, made from the
 * registry (record 134), and opens it on the same sign-in. Draws nothing
 * where she has none.
 */
export function YourTrainings() {
  const [sites, setSites] = useState<Site[] | null>(null)
  useEffect(() => {
    let live = true
    void fetch('/api/me/trainings').then(async (r) => { const d = r.ok ? (await r.json()).data : null; if (live) setSites(d?.sites ?? []) }).catch(() => {})
    return () => { live = false }
  }, [])
  if (!sites || sites.length === 0) return null
  const open = sites.reduce((n, s) => n + s.assigned + s.paths, 0)
  return (
    <section className="mb-8" data-your-trainings>
      <h2 className="font-serif text-lg text-etyme-ink mb-3">Your trainings{open ? ` · ${open} assigned` : ''}</h2>
      <div className="bg-etyme-surface border border-etyme-rule rounded-lg divide-y divide-etyme-rule">
        {sites.map((s) => (
          <div key={s.slug} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <a href={s.href} className="text-etyme-action-text underline">{s.firm}</a>
            <span className="text-[12px] text-etyme-muted tabular-nums">
              {[s.assigned ? `${s.assigned} assigned` : null, s.paths ? `${s.paths} on a path` : null, s.inProgress ? `${s.inProgress} in progress` : null, s.finished ? `${s.finished} finished` : null].filter(Boolean).join(' · ') || 'Open'}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}
