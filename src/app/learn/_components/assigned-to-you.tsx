'use client'
import { useEffect, useState } from 'react'

type Item = { id: string; title: string; href: string; assignedOn: string; completedOn: string | null }

/**
 * "Assigned to you": the training her firm assigned to her by name
 * (record 137 correction). Drawn only where something is assigned. Each
 * item opens its lesson or track on this site; a finished one says so.
 */
export function AssignedToYou({ tenant }: { tenant: string }) {
  const [items, setItems] = useState<Item[] | null>(null)
  useEffect(() => {
    void fetch(`/api/learn/${tenant}/assignments`).then(async (r) => {
      if (!r.ok) return
      const d = (await r.json()).data
      // Live paths sit beside assignments: both are training named for her.
      const paths: Item[] = (d.paths ?? []).filter((p: any) => p.href).map((p: any) => ({ id: p.id, title: p.title, href: p.href, assignedOn: p.assignedOn ?? '', completedOn: p.completedOn }))
      setItems([...d.mine, ...paths])
    })
  }, [tenant])
  if (!items || items.length === 0) return null
  return (
    <section className="mb-8" data-assigned-to-you>
      <h2 className="mb-3 text-xl" style={{ fontFamily: 'Iowan Old Style, Palatino, Georgia, serif' }}>Assigned to you</h2>
      <ul className="divide-y divide-etyme-rule border-y border-etyme-rule">
        {items.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3" data-assignment={i.completedOn ? 'done' : 'open'}>
            <a href={`/learn/${tenant}/${i.href}`} style={{ color: 'var(--learn-accent)' }}>{i.title}</a>
            <span className="text-sm tabular-nums" style={{ color: i.completedOn ? '#4F6F52' : '#6B6862' }}>
              {i.completedOn ? `Finished ${i.completedOn}` : `Assigned ${i.assignedOn}`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
