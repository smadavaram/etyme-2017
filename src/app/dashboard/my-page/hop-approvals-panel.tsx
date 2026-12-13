'use client'

import { formatDay } from '@/lib/format-date'
import { useCallback, useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { Panel } from '@/components/ui'

/**
 * Decision 215, release 2: she approves each upward hop, one named next
 * firm and one job, with an expiry. A firm asks; only her tap here answers.
 */

type State = 'ASKED' | 'APPROVED' | 'DECLINED' | 'EXPIRED'
interface Ask { id: string; state: State; line: string; expiresAt: string | null; sent: boolean }

const primary = 'px-3 py-1.5 rounded text-[13px] font-medium bg-etyme-action text-white hover:opacity-90 disabled:opacity-40'
const quiet = 'px-3 py-1.5 rounded text-[13px] font-medium border border-etyme-rule text-etyme-ink hover:bg-etyme-canvas disabled:opacity-40'
const BADGE: Record<State, { label: string; chip: string }> = {
  ASKED: { label: 'Waiting on you', chip: 'chip--attention' },
  APPROVED: { label: 'Approved', chip: 'chip--verified' },
  DECLINED: { label: 'Declined', chip: 'chip--passive' },
  EXPIRED: { label: 'Ran out', chip: 'chip--passive' },
}

export function HopApprovalsPanel() {
  const [asks, setAsks] = useState<Ask[] | null>(null)
  const [said, setSaid] = useState<{ text: string; ok: boolean } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const j = (await readJson(await fetch('/api/me/hop-approvals'))) as { data: Ask[] }
      setAsks(j.data)
    } catch { setAsks(null) }
  }, [])
  useEffect(() => { void load() }, [load])

  async function answer(id: string, yes: boolean) {
    setBusy(id)
    setSaid(null)
    try {
      const j = (await readJson(await fetch(`/api/me/hop-approvals/${id}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ yes }),
      }))) as { data: { message: string } }
      setSaid({ text: j.data.message, ok: true })
      await load()
    } catch (err: any) {
      setSaid({ text: err.message, ok: false })
    } finally {
      setBusy(null)
    }
  }

  if (!asks || asks.length === 0) return null
  return (
    <div data-hop-approvals>
      <Panel className="mb-5" title="Where firms ask to send you">
        <ul className="space-y-3">
          {asks.map((a) => {
            const b = BADGE[a.state]
            return (
              <li key={a.id} data-hop={a.id} className="flex flex-wrap items-center gap-3">
                <span className="text-[14px] text-etyme-ink">{a.line}</span>
                <span className={`chip ${b.chip}`} data-hop-state={a.state}>{a.sent ? 'Sent' : b.label}</span>
                {a.state === 'APPROVED' && a.expiresAt && !a.sent && (
                  <span className="text-[12px] text-etyme-faint">until {formatDay(a.expiresAt)}</span>
                )}
                {!a.sent && a.state !== 'APPROVED' && (
                  <button type="button" className={primary} disabled={busy === a.id} onClick={() => answer(a.id, true)}>Approve</button>
                )}
                {!a.sent && a.state !== 'DECLINED' && (
                  <button type="button" className={quiet} disabled={busy === a.id} onClick={() => answer(a.id, false)}>Decline</button>
                )}
              </li>
            )
          })}
        </ul>
        {said && <p role="status" className={`mt-3 text-[13px] ${said.ok ? 'text-etyme-verified' : 'text-etyme-attention'}`}>{said.text}</p>}
      </Panel>
    </div>
  )
}
