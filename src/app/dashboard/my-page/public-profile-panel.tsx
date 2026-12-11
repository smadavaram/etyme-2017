'use client'

import { useCallback, useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { Panel } from '@/components/ui'

/**
 * Decision 211 addition 3, read with decision 170: her public profile link.
 * A firm may ask; only her one tap here turns it on, and she can turn it off.
 * It shows name, title, skills, experience, education and certifications,
 * never her rate, phone, email or work authorization.
 */

type State = 'PUBLIC' | 'ASKED' | 'PRIVATE'
interface Data { state: State; url: string | null; askedBy: string | null; message?: string }

const primary = 'px-3 py-1.5 rounded text-[13px] font-medium bg-etyme-action text-white hover:opacity-90 disabled:opacity-40'
const quiet = 'px-3 py-1.5 rounded text-[13px] font-medium border border-etyme-rule text-etyme-ink hover:bg-etyme-canvas disabled:opacity-40'
const BADGE: Record<State, { label: string; chip: string }> = {
  PUBLIC: { label: 'Public', chip: 'chip--verified' },
  ASKED: { label: 'Asked', chip: 'chip--attention' },
  PRIVATE: { label: 'Private', chip: 'chip--passive' },
}

export function PublicProfilePanel() {
  const [data, setData] = useState<Data | null>(null)
  const [said, setSaid] = useState<{ text: string; ok: boolean } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const j = (await readJson(await fetch('/api/me/public-profile'))) as { data: Data }
      setData(j.data)
    } catch { setData(null) }
  }, [])
  useEffect(() => { void load() }, [load])

  async function answer(yes: boolean) {
    setBusy(true)
    setSaid(null)
    try {
      const j = (await readJson(await fetch('/api/me/public-profile', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ yes }),
      }))) as { data: Data }
      setData(j.data)
      setSaid({ text: j.data.message ?? 'Saved.', ok: true })
    } catch (err: any) {
      setSaid({ text: err.message, ok: false })
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    if (!data?.url) return
    const full = `${window.location.origin}${data.url}`
    try { await navigator.clipboard.writeText(full); setSaid({ text: 'Link copied.', ok: true }) }
    catch { setSaid({ text: full, ok: true }) }
  }

  if (!data) return null
  const b = BADGE[data.state]
  return (
    <div data-public-profile>
      <Panel className="mb-5" title="Public profile link"
        subtitle={data.state === 'ASKED' && data.askedBy ? `${data.askedBy} asks to share your profile by link.` : undefined}>
        <span className={`chip ${b.chip}`} data-public-profile-state={data.state}>{b.label}</span>
        {data.state === 'PUBLIC' && data.url ? (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <a href={data.url} target="_blank" rel="noreferrer" className="text-[14px] text-etyme-action-text underline">{data.url}</a>
            <button type="button" className={quiet} onClick={copy}>Copy link</button>
            <button type="button" className={quiet} disabled={busy} onClick={() => answer(false)}>Make it private</button>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" className={primary} disabled={busy} onClick={() => answer(true)}>Make my profile public</button>
            {data.state === 'ASKED' && <button type="button" className={quiet} disabled={busy} onClick={() => answer(false)}>Not now</button>}
          </div>
        )}
        <p className="text-[12px] text-etyme-faint mt-3">Name, title, skills, experience, education, certifications. Never your rate, phone, email or work authorization.</p>
        {said && <p role="status" className={`mt-2 text-[13px] ${said.ok ? 'text-etyme-verified' : 'text-etyme-attention'}`}>{said.text}</p>}
      </Panel>
    </div>
  )
}
