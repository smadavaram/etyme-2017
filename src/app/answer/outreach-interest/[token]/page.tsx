'use client'

import { readJson } from '@/lib/read-response'
import { TokenPageFrame } from '@/lib/public-site/token-page-frame'
import { CTA_PRIMARY } from '@/lib/public-site/grid'
import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'

/**
 * The page an "I'm interested" link opens (record 117). No account. One
 * button; opening the page changes nothing, because mail scanners open
 * links before people do. After the button the reader lands on the firm's
 * own page where it has one, and otherwise reads a plain thank-you.
 */
export default function InterestedPage() {
  const { token } = useParams<{ token: string }>()
  const [firm, setFirm] = useState<string | null>(null)
  const [closed, setClosed] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const body = await readJson(await fetch(`/api/answer/outreach-interest/${token}`))
        if (live) { setFirm(body.data.firm); if (body.data.already) setDone(`${body.data.firm} has been told and will reply to you by email.`) }
      } catch (err: any) { if (live) setClosed(err.message) }
    })()
    return () => { live = false }
  }, [token])

  async function press() {
    setBusy(true)
    try {
      const body = await readJson(await fetch(`/api/answer/outreach-interest/${token}`, { method: 'POST' }))
      if (body.data.landing) { window.location.assign(body.data.landing); return }
      setDone(body.data.says)
    } catch (err: any) { setClosed(err.message) } finally { setBusy(false) }
  }

  if (closed) return <TokenPageFrame heading={closed} />
  if (!firm) return <TokenPageFrame heading="Loading…" />
  if (done) return <TokenPageFrame heading="Thank you" lead={done} />
  return (
    <TokenPageFrame
      heading={`Tell ${firm} you are interested?`}
      lead={<>{firm} is told, and replies to you by email. Letters like this stop.</>}
    >
      <button type="button" onClick={press} disabled={busy} className={`${CTA_PRIMARY} disabled:opacity-50`}>{busy ? 'Saving…' : 'I’m interested'}</button>
    </TokenPageFrame>
  )
}
