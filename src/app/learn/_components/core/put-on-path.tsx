'use client'
import { useState } from 'react'

/**
 * "Put on a path" for someone on the firm's record (Pax, 2026-12-12, piece
 * 3), on the learning site's page for one person. The path is made from her
 * record and proposed; it waits for the mentor's yes (record 133).
 */
export function PutOnPath({ personId }: { personId: string }) {
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  async function put() {
    setBusy(true)
    const r = await fetch('/api/learn/paths', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ personId, mode: 'SYSTEM' }) }).catch(() => null)
    const body = r ? await r.json().catch(() => ({})) : {}
    setBusy(false)
    setSaid(r && r.ok ? { ok: true, text: 'Path proposed. It waits for the mentor.' } : { ok: false, text: body?.error?.message ?? 'No path was made.' })
  }
  return (
    <span className="inline-flex items-center gap-2" data-put-on-path>
      <button type="button" disabled={busy || !!said?.ok} onClick={() => void put()} className="btn-secondary text-[12px] px-3 py-1.5 disabled:opacity-50">Put on a path</button>
      {said && <span role="status" className={`text-[12px] ${said.ok ? 'text-etyme-verified' : 'text-etyme-danger'}`}>{said.text}</span>}
    </span>
  )
}
