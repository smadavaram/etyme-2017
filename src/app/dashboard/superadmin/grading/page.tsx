'use client'

import { useCallback, useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { PageHead, Panel, LoadingState, RefusedState, ErrorState } from '@/components/ui'
import type { QueueItem } from '@/lib/training/grading'

/**
 * LearnAI projects waiting for a person's grade (decision 168). The agent's
 * draft is shown beside the work; only a person confirms a score or returns
 * it. Graded blind: the firm, never the learner's name.
 */
export default function GradingQueuePage() {
  const [items, setItems] = useState<QueueItem[] | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const load = useCallback(async () => {
    setErr(null)
    const res = await fetch('/api/superadmin/learn-grading', { cache: 'no-store' })
    if (res.status === 403) {
      const body = await res.json().catch(() => ({}))
      setRefused(body.error?.message ?? 'Grading is for Etyme’s staff only.')
      return
    }
    try { setItems((await readJson(res)).data.items) } catch (e: any) { setErr(e.message) }
  }, [])
  useEffect(() => { load() }, [load])

  if (refused) return <RefusedState says={refused} />
  if (err) return <ErrorState says={err} action={{ label: 'Try again', onClick: load }} />
  if (!items) return <LoadingState />

  return (
    <div className="space-y-6">
      <PageHead eyebrow="Superadmin" title={`Projects to grade · ${items.length}`} />
      {items.length === 0 && <Panel><p className="text-[14px] text-etyme-muted" data-queue-empty="">Nothing is waiting for a grade.</p></Panel>}
      {items.map((it) => <GradeCard key={it.id} item={it} onDone={load} />)}
    </div>
  )
}

function GradeCard({ item, onDone }: { item: QueueItem; onDone: () => void }) {
  const [score, setScore] = useState(item.agentScore === null ? '' : String(item.agentScore))
  const [feedback, setFeedback] = useState(item.agentFeedback ?? '')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)

  async function act(action: 'confirm' | 'return') {
    if (busy) return
    setBusy(true); setRefusal(null)
    try {
      const res = await fetch(`/api/superadmin/learn-grading/${item.id}`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(action === 'confirm' ? { action, score, feedback } : { action, reason }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setRefusal(j?.error?.message ?? 'That did not go through.'); return }
      onDone()
    } finally { setBusy(false) }
  }

  const draft = item.agentScore === null ? 'No draft' : `Draft ${item.agentScore}`
  return (
    <Panel title={`${item.trackTitle} · ${item.levelTitle} · ${item.projectTitle}`}
      subtitle={<span className="flex flex-wrap gap-2 text-[13px]" data-grade-card={item.id}>
        <span className="rounded bg-etyme-sunk px-2 py-0.5">{item.firm}</span>
        <span className={`rounded px-2 py-0.5 ${item.agentScore === null ? 'bg-etyme-sunk' : item.agentScore >= item.passMark ? 'bg-etyme-verified/15 text-etyme-verified' : 'bg-etyme-attention/15 text-etyme-attention'}`}>{draft}</span>
        <span className="rounded bg-etyme-sunk px-2 py-0.5 tabular-nums">Pass {item.passMark}</span>
        {item.attempts > 1 && <span className="rounded bg-etyme-sunk px-2 py-0.5">Attempt {item.attempts}</span>}
      </span>}>
      <ol className="space-y-3 text-[14px]">
        {item.steps.map((s, i) => (
          <li key={i}><p className="font-medium">{i + 1}. {s.step}</p><p className="whitespace-pre-wrap text-etyme-ink mt-1" data-answer={i}>{s.answer}</p></li>
        ))}
      </ol>
      {item.link && <p className="mt-3 text-[14px]">Link: <a className="underline" href={item.link} rel="noopener noreferrer" target="_blank">{item.link}</a></p>}
      {item.agentFeedback && <p className="mt-3 text-[13px] text-etyme-muted" data-agent-feedback="">Agent’s draft notes: {item.agentFeedback}</p>}
      <div className="mt-4 grid gap-3 sm:grid-cols-[120px_minmax(0,1fr)]">
        <label className="text-[13px] font-medium">Score
          <input type="number" min={0} max={100} inputMode="numeric" value={score} onChange={(e) => setScore(e.target.value)} name="score" className="mt-1 w-full rounded border border-etyme-rule bg-etyme-raised px-2 py-1.5 tabular-nums" />
        </label>
        <label className="text-[13px] font-medium">Notes for the learner
          <textarea rows={2} value={feedback} onChange={(e) => setFeedback(e.target.value)} name="feedback" className="mt-1 w-full rounded border border-etyme-rule bg-etyme-raised px-2 py-1.5" />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy} onClick={() => act('confirm')} className="btn-primary" data-confirm-grade={item.id}>Confirm grade</button>
        <input aria-label="What to change" value={reason} onChange={(e) => setReason(e.target.value)} name="reason" placeholder="What she should change" className="min-w-0 flex-1 rounded border border-etyme-rule bg-etyme-raised px-2 py-1.5 text-[14px]" />
        <button type="button" disabled={busy} onClick={() => act('return')} className="btn-secondary" data-return-grade={item.id}>Return</button>
      </div>
      {refusal && <p role="alert" className="mt-2 text-[13px] text-etyme-danger">{refusal}</p>}
    </Panel>
  )
}
