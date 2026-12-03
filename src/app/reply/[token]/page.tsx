'use client'

import { readJson } from '@/lib/read-response'

import { useEffect, useState } from 'react'
import { TokenPageFrame } from '@/lib/public-site/token-page-frame'
import { CTA_PRIMARY, TYPE } from '@/lib/public-site/grid'

/**
 * The page a consultant lands on from an email.
 *
 * No sign-in, no account, no navigation into the rest of the system. They
 * are answering one question they were asked, they have about fifteen
 * seconds of goodwill, and every step between those two facts loses some
 * of it.
 *
 * The button is here rather than in the link because email security
 * scanners open every link in a message before the person does, and one
 * of these answers switches somebody's messages off permanently.
 */

interface Ask {
  name: string
  vendor: string | null
  question: string
  answer: string
  stopped: boolean
}

export default function ReplyPage({ params }: { params: { token: string } }) {
  const { token } = params
  const [ask, setAsk] = useState<Ask | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)

  useEffect(() => {
    fetch(`/api/reply/${token}`)
      .then(async (res) => {
        const body = await readJson(res)
        setAsk(body.data)
      })
      .catch((e: any) => setError(e.message))
  }, [token])

  async function confirm() {
    setBusy(true)
    try {
      const res = await fetch(`/api/reply/${token}`, { method: 'POST' })
      const body = await readJson(res)
      setDone(body.data.said)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (error) return (
    <TokenPageFrame heading={error} lead="Nothing has been changed. Replying to the email works just as well." />
  )
  if (!ask) return <TokenPageFrame heading="Loading…" />
  if (done) return <TokenPageFrame heading="Thank you" lead={done} />
  return (
    <TokenPageFrame
      heading={ask.question}
      lead={<>{ask.name}, you chose <span className="text-etyme-ink">“{ask.answer}”</span>. Nothing is recorded until you confirm below.</>}
    >
      <p className={`${TYPE.eyebrow} text-etyme-faint`}>
        {ask.vendor ?? 'Your agency'}
      </p>

      {ask.stopped && (
        <p className="mb-5 text-[16px] text-etyme-attention">
          You have already asked us to stop, and we have. Confirming
          again changes nothing.
        </p>
      )}

      <button
        type="button"
        onClick={confirm}
        disabled={busy}
        className={`${CTA_PRIMARY} disabled:opacity-50`}
      >
        {busy ? 'Saving…' : ask.answer}
      </button>

      <p className="mt-4 text-[14px] text-etyme-faint">
        Sent by {ask.vendor ?? 'your agency'}. No password and no
        account — this link only answers this one question.
      </p>
    </TokenPageFrame>
  )
}
