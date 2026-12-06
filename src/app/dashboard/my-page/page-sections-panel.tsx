'use client'

import { useCallback, useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { Panel } from '@/components/ui'

/**
 * Decision 170, the resume portal: each section of her own page is hers to
 * show or keep private, one switch each, private by default. Sharing is a
 * link she copies herself; nothing here sends it anywhere.
 */

interface Section { section: string; label: string; on: boolean }
interface Data { url: string | null; on: boolean; sections: Section[] }

const quiet = 'px-3 py-1.5 rounded text-[13px] font-medium border border-etyme-rule text-etyme-ink hover:bg-etyme-canvas disabled:opacity-40'

export function PageSectionsPanel() {
  const [data, setData] = useState<Data | null>(null)
  const [said, setSaid] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const r = await fetch('/api/me/page-sections')
    const j = await readJson(r)
    if (r.ok && j?.data) setData(j.data as Data)
  }, [])
  useEffect(() => { void load() }, [load])

  async function flip(section: string, on: boolean) {
    setBusy(true)
    setSaid(null)
    try {
      const r = await fetch('/api/me/page-sections', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ section, on }),
      })
      const j = await readJson(r)
      if (r.ok && j?.data) {
        setData(j.data as Data)
        setSaid((j.data as { message?: string }).message ?? 'Saved.')
      } else setSaid(j?.error?.message ?? 'That did not save.')
    } finally {
      setBusy(false)
    }
  }

  async function share() {
    if (!data?.url) return
    const full = `${window.location.origin}${data.url}`
    try {
      await navigator.clipboard.writeText(full)
      setSaid(`Link copied: ${full}`)
    } catch {
      setSaid(`Your link: ${full}`)
    }
  }

  if (!data) return null
  return (
    <div data-page-sections><Panel title="What your page shows">
      <ul className="divide-y divide-etyme-rule">
        {data.sections.map((s) => (
          <li key={s.section} className="flex items-center justify-between gap-4 py-2.5" data-section-row={s.section}>
            <span className="text-[14px] text-etyme-ink">
              {s.label}
              <span className={`ml-2 text-[12px] ${s.on ? 'text-etyme-verified' : 'text-etyme-muted'}`}>{s.on ? 'Shown' : 'Private'}</span>
            </span>
            <button type="button" className={quiet} disabled={busy} data-flip={s.section} onClick={() => void flip(s.section, !s.on)}>
              {s.on ? 'Make private' : 'Show on my page'}
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-center gap-3">
        {data.url && data.on
          ? <button type="button" className={quiet} data-share onClick={() => void share()}>Copy my page link</button>
          : <span className="text-[13px] text-etyme-muted">Turn your page on above to share it.</span>}
      </div>
      {said && <p role="status" className="mt-2 text-[13px] text-etyme-ink" data-sections-said>{said}</p>}
    </Panel></div>
  )
}
