'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { signIn } from 'next-auth/react'
import { doorHeading } from '../door-frame'

/** Hands the ticket the server set to NextAuth's directory door, once. */
export function FinishDirectorySignIn({ next }: { next: string }) {
  const router = useRouter()
  const ran = useRef(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  useEffect(() => {
    if (ran.current) return
    ran.current = true
    const to = next.startsWith('/') && !next.startsWith('//') ? next : '/setup'
    signIn('directory-oidc', { redirect: false }).then((res) => {
      if (res?.ok && !res.error) router.replace(to as any)
      else setRefusal(res?.error && res.error !== 'CredentialsSignin' ? res.error : 'This sign-in was already used, or ran out. Start again from the sign-in page.')
    })
  }, [next, router])
  if (!refusal) return <p className="text-sm text-etyme-muted">Signing you in through your company&rsquo;s directory…</p>
  return (
    <>
      <h1 className={`${doorHeading} mb-3`}>This sign-in did not go through</h1>
      <p role="alert" className="text-sm text-etyme-attention"><svg aria-hidden="true" data-status-icon="attention" viewBox="0 0 12 12" className="mr-1 inline h-3 w-3 -translate-y-px" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M6 1.8 10.6 10H1.4z" /><path d="M6 5v2.2M6 8.6v.1" /></svg>{refusal}</p>
      <p className="text-sm mt-6"><a href="/login" className="text-etyme-action-press hover:underline">Back to sign in</a></p>
    </>
  )
}
