'use client'
import { useState } from 'react'
import { lessonSignInHref } from '@/lib/one-login'

/** At completion: her own yes, never a seat or a record before it. A visitor is offered to sign in to keep her result. */
/**
 * The end of a course on a firm's learning site. Signing in keeps the firm
 * and the page (`lessonSignInHref`), so the learner comes back here to ask
 * this firm, never to a generic sign-up that loses it (Sharath, 2026-12-15).
 */
export function JoinPanel({ tenant, firm, signedIn, back }: { tenant: string; firm: string; signedIn: boolean; back?: string }) {
  const [says, setSays] = useState<string | null>(null)
  async function ask() {
    const r = await fetch(`/api/learn/${tenant}/join`, { method: 'POST' })
    const j = await r.json().catch(() => null)
    setSays(r.ok ? j.data.says : j?.error?.message ?? 'That did not go through.')
  }
  return (
    <div className="learn-example mt-6">
      <h2 className="text-lg font-semibold">You finished the track</h2>
      {signedIn ? (
        <>
          <p className="mt-1">Would you like {firm} to ask you onto its bench? Nothing happens until you answer its ask yourself.</p>
          {says ? <p className="mt-2 learn-ok learn-fade">{says}</p> : <button className="learn-run mt-3" onClick={ask}>Yes, ask me</button>}
        </>
      ) : (
        <p className="mt-1">Sign in to ask {firm} to consider you. <a className="underline" data-join-sign-in href={lessonSignInHref(tenant, back ?? `/learn/${tenant}`)}>Sign in</a></p>
      )}
    </div>
  )
}
