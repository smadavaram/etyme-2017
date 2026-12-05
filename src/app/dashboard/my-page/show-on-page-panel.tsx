'use client'

import { useCallback, useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { Panel } from '@/components/ui'

/**
 * Per firm: her name, and separately her photo, on that firm's public
 * page (record 158). Each off by default; each her own yes, withdrawn
 * here at any time. Nothing else on Etyme can set either.
 */

interface Firm { listingId: string; firm: string; nameLabel: string; photoLabel: string; showName: boolean; showPhoto: boolean }
interface Data { photoUrl: string | null; firms: Firm[] }

const field =
  'w-full px-3 py-2 rounded border border-etyme-rule bg-etyme-raised text-[14px] text-etyme-ink ' +
  'placeholder:text-etyme-faint focus:outline-none focus:border-etyme-action'
const quiet = 'px-3 py-1.5 rounded text-[13px] font-medium border border-etyme-rule text-etyme-ink hover:bg-etyme-canvas disabled:opacity-40'

export function ShowOnPagePanel() {
  const [data, setData] = useState<Data | null>(null)
  const [photo, setPhoto] = useState('')
  const [said, setSaid] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const r = await fetch('/api/me/show-on-page')
    const j = await readJson(r)
    if (r.ok && j?.data) {
      setData(j.data)
      setPhoto(j.data.photoUrl ?? '')
    }
  }, [])
  useEffect(() => { void load() }, [load])

  const send = async (body: unknown) => {
    setBusy(true)
    setSaid(null)
    try {
      const r = await fetch('/api/me/show-on-page', {
        method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      })
      const j = await readJson(r).catch(() => null)
      setSaid(r.ok ? (j?.data?.message ?? 'Saved.') : (j?.error?.message ?? 'That did not save. Try again.'))
    } finally {
      setBusy(false)
    }
    await load()
  }

  if (!data || data.firms.length === 0) return null
  return (
    <Panel className="mb-5" title="Your name and photo on firms’ pages"
      subtitle="Each firm’s page shows your skills only. Your name or photo shows only where you say yes, and you can take it back here at any time.">
      <label className="block text-[13px] text-etyme-muted mb-1" htmlFor="photo-url">Your photo (an address starting https://)</label>
      <div className="flex gap-2 mb-4">
        <input id="photo-url" className={field} value={photo} onChange={(e) => setPhoto(e.target.value)} placeholder="https://" />
        <button className={quiet} disabled={busy} onClick={() => send({ photoUrl: photo.trim() || null })}>Save photo</button>
      </div>
      <div className="divide-y divide-etyme-rule">
        {data.firms.map((f) => (
          <div key={f.listingId} className="py-2 space-y-1">
            <label className="flex items-center gap-2 text-[14px]">
              <input type="checkbox" checked={f.showName} disabled={busy}
                onChange={(e) => send({ listingId: f.listingId, what: 'NAME', on: e.target.checked })} />
              {f.nameLabel}
            </label>
            <label className="flex items-center gap-2 text-[14px]">
              <input type="checkbox" checked={f.showPhoto} disabled={busy}
                onChange={(e) => send({ listingId: f.listingId, what: 'PHOTO', on: e.target.checked })} />
              {f.photoLabel}
            </label>
          </div>
        ))}
      </div>
      {said && <p className="text-[13px] text-etyme-muted mt-3" role="status">{said}</p>}
    </Panel>
  )
}
