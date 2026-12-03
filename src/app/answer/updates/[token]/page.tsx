'use client'

import { readJson } from '@/lib/read-response'
import { TokenPageFrame } from '@/lib/public-site/token-page-frame'
import { CTA_PRIMARY } from '@/lib/public-site/grid'
import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'

/**
 * The page a link in an update letter opens (record 117). No account. One
 * button; opening the page changes nothing, because mail scanners open
 * links before people do. The link either stops updates or gives the yes.
 */
export default function UpdatesLinkPage() {
  const { token } = useParams<{ token: string }>()
  const [purpose, setPurpose] = useState<'STOP' | 'YES' | null>(null)
  const [closed, setClosed] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const body = await readJson(await fetch(`/api/answer/updates/${token}`))
        if (!live) return
        setPurpose(body.data.purpose)
        if (body.data.already) setDone(body.data.purpose === 'STOP' ? 'No firm sends you updates.' : 'You already said yes to updates.')
      } catch (err: any) { if (live) setClosed(err.message) }
    })()
    return () => { live = false }
  }, [token])

  async function press() {
    setBusy(true)
    try {
      const body = await readJson(await fetch(`/api/answer/updates/${token}`, { method: 'POST' }))
      setDone(body.data.says)
    } catch (err: any) { setClosed(err.message) } finally { setBusy(false) }
  }

  if (closed) return <TokenPageFrame heading={closed} />
  if (!purpose) return <TokenPageFrame heading="Loading…" />
  if (done) return <TokenPageFrame heading="Done" lead={done} />
  if (purpose === 'STOP') return (
    <TokenPageFrame
      heading="Stop updates?"
      lead="No firm will send you updates until you say yes again. Messages about work already agreed, such as timesheets, still reach you."
    >
      <button type="button" onClick={press} disabled={busy} className={`${CTA_PRIMARY} disabled:opacity-50`}>{busy ? 'Saving…' : 'Stop updates'}</button>
    </TokenPageFrame>
  )
  return (
    <TokenPageFrame
      heading="Get updates?"
      lead="Firms that keep you on their list of candidates may write to you about work. Each letter has a link that stops them."
    >
      <button type="button" onClick={press} disabled={busy} className={`${CTA_PRIMARY} disabled:opacity-50`}>{busy ? 'Saving…' : 'Yes, send me updates'}</button>
    </TokenPageFrame>
  )
}
