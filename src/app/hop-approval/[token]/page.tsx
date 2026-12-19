'use client'

import { useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { TokenPageFrame } from '@/lib/public-site/token-page-frame'
import { CTA_PRIMARY } from '@/lib/public-site/grid'

/**
 * Her link to approve one hop, with no sign-in (decision 215, release 2).
 * Opening it does nothing; the two buttons answer. Declining is as easy
 * as approving.
 */

interface Ask {
  line: string
  state: 'ASKED' | 'APPROVED' | 'DECLINED' | 'EXPIRED' | 'SENT'
  yesDays: number
}

export default function HopApprovalPage({ params }: { params: { token: string } }) {
  const { token } = params
  const [ask, setAsk] = useState<Ask | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetch(`/api/hop-approval/${token}`)
      .then(readJson)
      .then((j) => (j?.data ? setAsk(j.data) : setError(j?.error?.message ?? 'This link does not work.')))
      .catch(() => setError('This link does not work.'))
  }, [token])

  const answer = async (yes: boolean) => {
    setBusy(true)
    try {
      const j = await readJson(
        await fetch(`/api/hop-approval/${token}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ yes }),
        })
      )
      if (j?.data) setDone(j.data.message)
      else setError(j?.error?.message ?? 'That did not go through. Nothing was changed.')
    } finally {
      setBusy(false)
    }
  }

  if (error) return <TokenPageFrame heading={error} lead="Nothing has been changed." />
  if (done) return <TokenPageFrame heading={done} />
  if (!ask) return <TokenPageFrame heading="Loading…" />
  if (ask.state === 'SENT') return <TokenPageFrame heading="Already sent" lead={`${ask.line} Your yes was used.`} />
  return (
    <TokenPageFrame heading="May they send you on?" lead={ask.line}>
      <p className="mt-2 max-w-[46ch] text-[14px] text-etyme-muted" data-testid="hop-yes-means">
        Nothing is sent until you say yes. A yes lasts {ask.yesDays} days and covers this one firm and this one job.
      </p>
      {ask.state === 'DECLINED' && <p className="mt-2 text-[14px] text-etyme-muted">You said no. You can change it here.</p>}
      {ask.state === 'APPROVED' && <p className="mt-2 text-[14px] text-etyme-muted">You said yes. You can change it here.</p>}
      <div className="mt-5 flex gap-3">
        <button type="button" disabled={busy} onClick={() => answer(true)} className={`${CTA_PRIMARY} disabled:opacity-50`}>
          Approve
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => answer(false)}
          className="rounded-md border border-etyme-rule px-4 py-2 text-[15px] text-etyme-ink disabled:opacity-50"
        >
          Decline
        </button>
      </div>
    </TokenPageFrame>
  )
}
