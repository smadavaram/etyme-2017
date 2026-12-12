'use client'

import { useEffect, useState } from 'react'

import { Field, Input, SubmitButton } from '@/components/ui/form'
import { sendOnRefusalSays } from './send-on-words'
import { EMAIL_TO_CLIENT, whyNotSendYet } from './client-email-words'

/**
 * Email a candidate to a client that is not on Etyme (duet package 2).
 * Opens on the route's draft, so the person reads the email exactly as it
 * will go before pressing Send; Send is the one yes. Her yes to being put
 * forward and whether mail can leave are the route's to say, and its
 * sentence is shown. The client gets a private link, never a file.
 */
export function ClientEmailDialog({ submissionId, candidate, onDone, onCancel }: {
  submissionId: string
  candidate: string
  onDone: (said: string) => void
  onCancel: () => void
}) {
  const [draft, setDraft] = useState<{ subject: string; text: string; mailCanLeave: boolean; message: string | null } | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [working, setWorking] = useState(false)

  useEffect(() => {
    let live = true
    fetch(`/api/submissions/${submissionId}/client-email`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'draft' }),
    })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}) as any)
        if (!live) return
        if (!res.ok || !body?.data) { setRefusal(sendOnRefusalSays(body) ?? 'The draft could not be read.'); return }
        setDraft(body.data)
      })
      .catch(() => { if (live) setRefusal('Network error. Please try again.') })
    return () => { live = false }
  }, [submissionId])

  async function send() {
    setWorking(true); setRefusal(null)
    try {
      const res = await fetch(`/api/submissions/${submissionId}/client-email`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', email }),
      })
      const body = await res.json().catch(() => ({}) as any)
      if (res.ok && body?.data) { onDone(body.data.message ?? `${candidate} was emailed to the client.`); return }
      setRefusal(sendOnRefusalSays(body) ?? 'That was not sent.')
    } catch {
      setRefusal('Network error. Please try again.')
    } finally {
      setWorking(false)
    }
  }

  const why = whyNotSendYet({ drafted: draft !== null, mailCanLeave: draft?.mailCanLeave ?? false, says: draft?.message ?? null, email })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onClick={onCancel}>
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg p-6 mx-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <h3 className="headline-serif text-[18px] text-etyme-ink mb-4">{EMAIL_TO_CLIENT}: {candidate}</h3>
        <div className="space-y-3">
          {draft && (
            <>
              <Field label="Their email">
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="hiring.manager@company.example" />
              </Field>
              <Field label="The email">
                <div className="rounded-md border border-etyme-rule bg-etyme-canvas p-3 text-[12px] text-etyme-ink">
                  <p className="font-medium mb-2">{draft.subject}</p>
                  <p className="whitespace-pre-wrap">{draft.text}</p>
                </div>
              </Field>
            </>
          )}
          {refusal && <div className="px-4 py-3 rounded-lg bg-etyme-danger-wash border border-etyme-danger-line" role="alert"><p className="text-sm text-etyme-ink">{refusal}</p></div>}
          <div className="flex gap-2 pt-2">
            <button type="button" className="btn-secondary flex-1" onClick={onCancel}>Close</button>
            {draft && (
              <SubmitButton pending={working} pendingLabel="Sending…" disabled={why !== null} whyDisabled={why} type="button" className="flex-1" onClick={send}>Send</SubmitButton>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
