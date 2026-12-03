'use client'

import { useState } from 'react'
import { TokenPageFrame } from '@/lib/public-site/token-page-frame'
import { CTA_PRIMARY, CTA_LINK } from '@/lib/public-site/grid'

/** The one-time link from the confirmation email: one press is the person's yes. */
export default function LinkAddressPage({ params }: { params: { token: string } }) {
  const [says, setSays] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  async function confirm() {
    setBusy(true)
    const r = await fetch('/api/account/sign-in-addresses/confirm', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: params.token }),
    })
    const j = await r.json().catch(() => ({}))
    setSays(j?.data?.says ?? j?.error?.message ?? 'That did not go through. Try again.')
    setDone(r.ok)
    setBusy(false)
  }

  return (
    <TokenPageFrame
      heading="Add this address to your sign-in"
      lead="Press the button to use this address as another way to sign in to your own Etyme record."
    >
      {says && <p role="status" className="text-[16px] text-etyme-ink">{says}</p>}
      {!done && (
        <button type="button" onClick={confirm} disabled={busy} className={`${says ? 'mt-7 ' : ''}${CTA_PRIMARY}`}>
          Yes, add this address
        </button>
      )}
      {done && <a href="/login" className={`mt-7 ${CTA_LINK} text-etyme-action-press`}>Go to sign in</a>}
    </TokenPageFrame>
  )
}
