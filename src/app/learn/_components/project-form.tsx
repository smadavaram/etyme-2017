'use client'
import { useState } from 'react'
import type { Level, Track } from '@/lib/training/courses/types'
import { projectStepLock } from '@/lib/training/courses/lesson-ui'
import { MIN_ANSWER_WORDS, maySubmit, projectPassed, submissionSays, type SubmissionView } from '@/lib/training/grading'

/**
 * A level project, submitted for a grade (decision 168). One answer per
 * step; a step opens when its chapter is done (P-006, kept as pacing). An
 * agent drafts a grade and a person confirms it; until then it waits.
 */
export function ProjectForm({ tenant, track, level, done, sub, onSaved }: { tenant: string; track: Track; level: Level; done: readonly string[]; sub: SubmissionView | null; onSaved: () => void }) {
  const steps = level.project.checklist
  const [answers, setAnswers] = useState<Record<string, string>>(() => ({ ...(sub?.answers ?? {}) }))
  const [link, setLink] = useState(sub?.link ?? '')
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<{ says: string; field?: string } | null>(null)
  const [draftSays, setDraftSays] = useState<string | null>(null)
  const open = maySubmit(sub)
  const passed = projectPassed(sub)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setRefusal(null); setDraftSays(null)
    try {
      const r = await fetch(`/api/learn/${tenant}/projects`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ track: track.key, project: level.project.key, answers, link }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) { setRefusal({ says: j?.error?.message ?? 'That did not go through. Try again.', field: j?.error?.field }); return }
      setDraftSays(j.data.draftSays ?? null)
      onSaved()
    } finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit} data-project-form="" noValidate>
      <p className={`learn-prose mb-3 ${passed ? 'learn-ok' : ''}`} data-submission-status={sub?.status ?? 'NONE'} aria-live="polite">{submissionSays(sub)}</p>
      {sub?.agentFeedback && sub.status === 'AGENT_GRADED' && <p className="learn-prose text-etyme-muted mb-3" data-agent-feedback="">Draft notes: {sub.agentFeedback}</p>}
      {sub?.feedback && sub.status === 'CONFIRMED' && <p className="learn-prose mb-3" data-feedback="">Notes: {sub.feedback}</p>}
      <ol className="learn-project-steps space-y-4" data-project="steps">{steps.map((item, i) => {
        const lock = projectStepLock(track, level, i, done)
        const id = `step-${level.project.key}-${i}`
        return (
          <li key={item}>
            <label htmlFor={id} className="block font-medium"><span className="tabular-nums text-etyme-muted">{i + 1}. </span>{item}</label>
            {!lock.open
              ? <p className="text-sm text-etyme-muted mt-1" data-step-locked={lock.chapter}>{lock.says}</p>
              : <textarea id={id} name={`answer-${i}`} rows={4} disabled={!open} value={answers[String(i)] ?? ''}
                  onChange={(e) => setAnswers({ ...answers, [String(i)]: e.target.value })}
                  aria-invalid={refusal?.field === String(i) || undefined}
                  placeholder={`At least ${MIN_ANSWER_WORDS} words, from your own work.`}
                  className="learn-input mt-1 w-full" data-answer={i} />}
          </li>
        )
      })}</ol>
      <label htmlFor={`link-${level.project.key}`} className="block font-medium mt-4">A link to your work (optional)</label>
      <input id={`link-${level.project.key}`} name="link" type="url" disabled={!open} value={link} onChange={(e) => setLink(e.target.value)}
        aria-invalid={refusal?.field === 'link' || undefined} placeholder="https://" className="learn-input mt-1 w-full" />
      {refusal && <p role="alert" className="learn-no mt-3" data-refusal="">{refusal.says}</p>}
      {draftSays && <p className="text-sm text-etyme-muted mt-3" data-draft-says="">{draftSays}</p>}
      {open && <button type="submit" disabled={busy} className="learn-run mt-4" data-submit-project="">{busy ? 'Submitting…' : sub && sub.status !== 'DRAFT' ? 'Submit again' : 'Submit for a grade'}</button>}
    </form>
  )
}
