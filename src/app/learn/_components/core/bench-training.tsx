'use client'
import { useEffect, useState } from 'react'
import type { Proof } from '@/lib/training/proof'

let trainingOn: Promise<boolean> | null = null
/** One read per page: whether this seat may propose paths here (Training on, staff seat). */
function readTrainingOn(): Promise<boolean> {
  trainingOn ??= fetch('/api/learn/paths').then((r) => r.ok).catch(() => false)
  return trainingOn
}

/**
 * Training on a bench card (Pax, 2026-12-12, Trainings integration pieces
 * 3 and 4): the finished tracks she shows, a link to her full record, and
 * "Put on a path" for someone who said yes to the bench. A path is
 * proposed and waits for the mentor's yes (record 133). Someone asked and
 * not answered gets nothing here: the onboarding course is offered to her
 * on the invitation page itself.
 */
export function BenchTraining({ proof, personId, consent }: { proof: Proof | null; personId: string; consent?: string }) {
  const [on, setOn] = useState<boolean | null>(null)
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { let live = true; void readTrainingOn().then((v) => { if (live) setOn(v) }); return () => { live = false } }, [])

  async function put() {
    setBusy(true)
    const r = await fetch('/api/learn/paths', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ personId, mode: 'SYSTEM' }) }).catch(() => null)
    const body = r ? await r.json().catch(() => ({})) : {}
    setBusy(false)
    setSaid(r && r.ok ? { ok: true, text: 'Path proposed. It waits for the mentor.' } : { ok: false, text: body?.error?.message ?? 'No path was made.' })
  }

  const done = proof?.completions ?? []
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5" data-bench-training>
      {done.map((c) => <span key={`${c.title}${c.from}`} className="chip chip--verified text-[10px]" title={`Finished ${c.finished ?? ''} at ${c.from}`}>{c.title}</span>)}
      {proof && <a href="/dashboard/training" className="text-[11px] text-etyme-action-text underline">Training record</a>}
      {on && consent === 'GRANTED' && !said?.ok && (
        <button type="button" disabled={busy} onClick={() => void put()} className="text-[11px] text-etyme-action-text underline disabled:opacity-50">Put on a path</button>
      )}
      {said && <span role="status" className={`text-[11px] ${said.ok ? 'text-etyme-verified' : 'text-etyme-danger'}`}>{said.text}</span>}
    </span>
  )
}
