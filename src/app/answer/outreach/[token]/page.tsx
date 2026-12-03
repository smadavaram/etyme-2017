'use client'

import { readJson } from '@/lib/read-response'
import { TokenPageFrame } from '@/lib/public-site/token-page-frame'
import { CTA_PRIMARY } from '@/lib/public-site/grid'
import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'

/**
 * The page an unsubscribe link opens (record 116). No account. One
 * button; opening the page changes nothing, because mail scanners open
 * links before people do.
 */
export default function UnsubscribePage() {
  const { token } = useParams<{ token: string }>()
  const [firm, setFirm] = useState<string | null>(null)
  const [closed, setClosed] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const body = await readJson(await fetch(`/api/answer/outreach/${token}`))
        if (live) { setFirm(body.data.firm); if (body.data.already) setDone(`${body.data.firm} will send you no more outreach.`) }
      } catch (err: any) { if (live) setClosed(err.message) }
    })()
    return () => { live = false }
  }, [token])

  async function press() {
    setBusy(true)
    try {
      const body = await readJson(await fetch(`/api/answer/outreach/${token}`, { method: 'POST' }))
      setDone(body.data.says)
    } catch (err: any) { setClosed(err.message) } finally { setBusy(false) }
  }

  if (closed) return <TokenPageFrame heading={closed} />
  if (!firm) return <TokenPageFrame heading="Loading…" />
  if (done) return <TokenPageFrame heading="Done" lead={done} />
  return (
    <TokenPageFrame
      heading={`Stop letters from ${firm}?`}
      lead={<>{firm} will send you no more outreach. Messages about work already agreed, such as timesheets and bills, still reach you.</>}
    >
      <button type="button" onClick={press} disabled={busy} className={`${CTA_PRIMARY} disabled:opacity-50`}>{busy ? "Saving…" : "Stop these letters"}</button>
    </TokenPageFrame>
  )
}
