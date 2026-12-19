'use client'

import { useState } from 'react'

export interface LinkView {
  state: 'OPEN' | 'TAKEN_BACK' | 'RAN_OUT'
  says: string
  mayTakeBack: boolean
  maySendAgain: boolean
}

/**
 * A sent résumé link and its two buttons (decision 215, release 2): Take
 * back closes it at once; Send again opens it for another seven days. The
 * route decides (`/api/submissions/:id/resume-link`); this draws only what
 * the row says it may.
 */
export function ResumeLinkControls({ submissionId, link, onMoved }: { submissionId: string; link: LinkView; onMoved: () => void }) {
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<{ text: string; ok: boolean } | null>(null)

  async function move(to: 'REVOKE' | 'RENEW') {
    setBusy(true)
    setSaid(null)
    const res = await fetch(`/api/submissions/${submissionId}/resume-link`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ move: to }),
    }).catch(() => null)
    const body = await res?.json().catch(() => null)
    setBusy(false)
    if (!res || !res.ok) {
      setSaid({ text: body?.error?.message ?? 'That did not go through. Try again.', ok: false })
      return
    }
    setSaid({ text: body?.says ?? 'Done.', ok: true })
    onMoved()
  }

  return (
    <div className="mt-1 max-w-xs text-[12px]" data-resume-link={link.state} onClick={(e) => e.stopPropagation()}>
      <p className="text-etyme-faint">{link.says}</p>
      <div className="mt-1 flex gap-2">
        {link.mayTakeBack && (
          <button type="button" disabled={busy} onClick={() => move('REVOKE')}
            className="rounded border border-etyme-rule px-2 py-0.5 text-etyme-ink disabled:opacity-50">
            Take back
          </button>
        )}
        {link.maySendAgain && (
          <button type="button" disabled={busy} onClick={() => move('RENEW')}
            className="rounded border border-etyme-action px-2 py-0.5 text-etyme-action disabled:opacity-50">
            Send again
          </button>
        )}
      </div>
      {said ? <p role={said.ok ? 'status' : 'alert'} className={`mt-1 ${said.ok ? 'text-etyme-verified' : 'text-etyme-attention'}`}>{said.text}</p> : null}
    </div>
  )
}
