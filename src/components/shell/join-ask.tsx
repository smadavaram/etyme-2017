'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { signOutEverywhere } from '@/components/shell/sign-out'
import { Panel, FormMessage } from '@/components/ui'

/** Where the question is asked, and the route that holds it. */
export const JOIN_ASK_HREF = { page: '/dashboard/settings/password', api: '/api/account/record-joins' } as const

interface Ask { id: string; company: string; otherName: string; askedOn: string }

async function readAsks(): Promise<Ask[]> {
  const res = await fetch(JOIN_ASK_HREF.api, { cache: 'no-store' })
  if (!res.ok) return []
  const j = await res.json().catch(() => null)
  return Array.isArray(j?.data?.asks) ? j.data.asks : []
}

/**
 * "Is this record also you?" (owner, 2026-12-16). A company said a second
 * record is this person, and a record somebody signs in to is joined only
 * on that person's own yes. The person is shown the company that asked
 * and the other record's name, and nothing else of it. Drawn only while a
 * question waits.
 */
export function JoinAsks() {
  const [asks, setAsks] = useState<Ask[] | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [said, setSaid] = useState<{ tone: 'ok' | 'error'; text: string; signInAgain?: boolean } | null>(null)

  useEffect(() => {
    let live = true
    readAsks().then((a) => { if (live) setAsks(a) }).catch(() => { if (live) setAsks([]) })
    return () => { live = false }
  }, [])

  async function answer(ask: Ask, yes: boolean) {
    setPending(ask.id)
    setSaid(null)
    try {
      const res = await fetch(JOIN_ASK_HREF.api, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ askId: ask.id, yes }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) {
        setSaid({ tone: 'error', text: j?.error?.message ?? 'That did not go through. Try again.' })
        return
      }
      setSaid({ tone: 'ok', text: j.data.says, signInAgain: Boolean(j.data.signInAgain) })
      setAsks((list) => (list ?? []).filter((a) => a.id !== ask.id))
    } finally {
      setPending(null)
    }
  }

  if (!said && (!asks || asks.length === 0)) return null
  return (
    <div className="mb-6">
      <Panel>
        <div className="flex flex-col gap-4">
          {(asks ?? []).map((ask) => (
            <div key={ask.id} className="flex flex-col gap-3">
              <p className="text-[15px] font-semibold text-etyme-ink">Is this record also you?</p>
              <p className="text-[14px] leading-relaxed text-etyme-ink">
                {ask.company} says a second record, under the name {ask.otherName}, is also you.
              </p>
              <p className="text-[12px] leading-relaxed text-etyme-muted">
                Yes joins the two into one record that you sign in to. No keeps them apart.
              </p>
              <p className="text-[12px] leading-relaxed text-etyme-muted">
                Asked on {ask.askedOn}. A join made by mistake can be split again by {ask.company}.
              </p>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => answer(ask, true)} disabled={pending !== null} className="btn-primary">
                  Yes, that is me too
                </button>
                <button onClick={() => answer(ask, false)} disabled={pending !== null} className="btn-secondary">
                  No, that is not me
                </button>
              </div>
            </div>
          ))}
          {said && <FormMessage tone={said.tone}>{said.text}</FormMessage>}
          {said?.signInAgain && (
            <div>
              <button onClick={() => void signOutEverywhere()} className="btn-secondary">
                Sign in again
              </button>
            </div>
          )}
        </div>
      </Panel>
    </div>
  )
}

/**
 * The account menu's line for a waiting question. The account page is
 * otherwise found under the password line, which is not drawn for every
 * person, so the question has a line of its own. Drawn only while one
 * waits.
 */
export function JoinAskLine({ onPicked, roomy = false }: {
  /** Called before the page changes, so the menu that holds the line can close. */
  onPicked?: () => void
  /** The phone sheet's thumb-sized row. */
  roomy?: boolean
}) {
  const [waiting, setWaiting] = useState(false)
  useEffect(() => {
    let live = true
    readAsks().then((a) => { if (live) setWaiting(a.length > 0) }).catch(() => { if (live) setWaiting(false) })
    return () => { live = false }
  }, [])
  if (!waiting) return null
  return (
    <Link
      href={JOIN_ASK_HREF.page}
      onClick={() => onPicked?.()}
      className={`block w-full text-left px-4 ${roomy ? 'py-3' : 'py-2.5'} text-[13px] text-etyme-ink
                  hover:bg-etyme-surface focus-visible:bg-etyme-surface transition-colors border-b border-etyme-rule`}
    >
      Is a second record also you?
    </Link>
  )
}
