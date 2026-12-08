'use client'

import { useState } from 'react'
import { IconAction } from '@/components/ui/icon-action'
import { CREDIT_REASONS, CREDIT_REASON_LABEL } from '@/lib/ar-ageing'
import { VOIDABLE, voidBody } from '@/lib/money/bill-void'

/**
 * Void a raised or sent bill nobody has paid: one icon, labeled on hover,
 * then the reason and an optional note. The route refuses in a sentence
 * and the sentence is shown where it was typed (`/api/invoices/:id/void`).
 */
export function VoidBill({ invoiceId, number, status, onVoided }: {
  invoiceId: string
  number: string
  status: string
  onVoided: (says: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [reasonCode, setReasonCode] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<string | null>(null)

  if (!VOIDABLE.includes(status.toUpperCase())) return null

  async function send() {
    setBusy(true)
    setSaid(null)
    const res = await fetch(`/api/invoices/${invoiceId}/void`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(voidBody(reasonCode, note)),
    })
    const j = await res.json().catch(() => ({}) as any)
    setBusy(false)
    if (!res.ok) { setSaid(j?.error?.message ?? 'The bill was not voided.'); return }
    setOpen(false)
    onVoided(j?.data?.message ?? `Bill ${number} is void.`)
  }

  if (!open) return <IconAction icon="block" label="Void bill" tone="danger" onClick={() => setOpen(true)} />

  return (
    <div className="mb-6 max-w-[560px] rounded-lg border border-etyme-rule bg-etyme-surface p-4">
      <label htmlFor="void-reason" className="block text-sm font-medium text-etyme-ink">Void bill {number}</label>
      <select id="void-reason" value={reasonCode} onChange={(e) => setReasonCode(e.target.value)}
        className="mt-2 w-full rounded border border-etyme-rule bg-white px-2 py-1.5 text-sm">
        <option value="">Why?</option>
        {CREDIT_REASONS.map((c) => <option key={c} value={c}>{CREDIT_REASON_LABEL[c]}</option>)}
      </select>
      <textarea id="void-note" aria-label="Note" rows={2} value={note} onChange={(e) => setNote(e.target.value)}
        placeholder={reasonCode === 'OTHER_SAY_WHY' ? 'Say what, in a sentence' : 'Note (optional)'}
        className="mt-2 w-full rounded border border-etyme-rule bg-white px-2 py-1.5 text-sm" />
      {said && <p role="alert" className="mt-2 text-sm text-etyme-attention">{said}</p>}
      <div className="mt-3 flex gap-2">
        <button onClick={send} disabled={busy || !reasonCode}
          className="px-4 py-2 bg-etyme-action text-white rounded text-sm font-medium hover:opacity-90 disabled:opacity-50">
          {busy ? 'Voiding…' : 'Void and credit in full'}
        </button>
        <button onClick={() => setOpen(false)} className="px-4 py-2 text-sm text-etyme-muted">Cancel</button>
      </div>
    </div>
  )
}
