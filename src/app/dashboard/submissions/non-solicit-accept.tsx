'use client'

import { useState } from 'react'

/**
 * The receiving firm's click-accept of the non-solicit on a hop across
 * business layers (decision 215, release 2). Until it is accepted the
 * candidate reads masked and her résumé does not open. One tick, one press.
 */
export function NonSolicitAccept({ submissionId, terms, onAccepted }: { submissionId: string; terms: string; onAccepted: () => void }) {
  const [ticked, setTicked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function accept() {
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/submissions/${submissionId}/non-solicit`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ accept: true }),
    }).catch(() => null)
    setBusy(false)
    if (!res || !res.ok) {
      const body = await res?.json().catch(() => null)
      setError(body?.error?.message ?? 'That did not go through. Try again.')
      return
    }
    onAccepted()
  }

  return (
    <div className="mt-1 max-w-xs text-[12px] text-etyme-ink" onClick={(e) => e.stopPropagation()}>
      <p className="text-etyme-faint">{terms}</p>
      <label className="mt-1 flex items-center gap-1">
        <input type="checkbox" checked={ticked} onChange={(e) => setTicked(e.target.checked)} />
        I accept this for my firm
      </label>
      <button
        type="button"
        disabled={!ticked || busy}
        onClick={accept}
        className="mt-1 rounded border border-etyme-action px-2 py-0.5 text-etyme-action disabled:opacity-50"
      >
        {busy ? 'Accepting…' : 'Accept and see details'}
      </button>
      {error ? <p role="alert" className="mt-1 text-red-700">{error}</p> : null}
    </div>
  )
}
