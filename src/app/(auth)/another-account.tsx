'use client'

import { useEffect, useState } from 'react'
import { getSession, signOut } from 'next-auth/react'
import {
  ANOTHER_ACCOUNT, signedInAsSays, switchAccount, forgetAccountInBrowser, SWITCH_ACCOUNT_ROUTE,
} from '@/lib/login-doors'

/**
 * "Use another account", for both screens (D-008): sign out through
 * NextAuth, clear every spelling of the session and the remembered seat,
 * ask the server again, and only then open the full sign-in form. When
 * the browser is still signed in, the sentence is returned to show.
 */
export function useSwitchAccount() {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  async function run() {
    if (busy) return
    setBusy(true); setFailed(null)
    const r = await switchAccount({
      signOut: () => signOut({ redirect: false }),
      clear: async () => (await fetch(SWITCH_ACCOUNT_ROUTE, { method: 'POST', cache: 'no-store' })).ok,
      whoIsSignedIn: async () => {
        const res = await fetch('/api/auth/session', { cache: 'no-store' })
        if (!res.ok) throw new Error('session not read')
        const s = await res.json()
        return s?.user?.email ?? null
      },
      forget: forgetAccountInBrowser,
    })
    if (r.ok) {
      // A full page load, so nothing the old session drew stays on screen.
      window.location.assign(r.next)
      return
    }
    setBusy(false)
    setFailed(r.says)
  }
  return { run, busy, failed }
}

/**
 * "You are signed in as sharath@gmail.com. Not you? Use another account"
 *
 * The founder, 2026-10-20: a browser already signed in to a personal Gmail
 * sent him into Etyme as that account, with no way to switch. This line
 * sits on the sign-in page and on the first screen after it (/setup). It
 * signs the person out and reopens the sign-in page, where Microsoft and
 * Google show their account chooser (lib/auth `ACCOUNT_CHOOSER`).
 *
 * Drawn only when somebody is signed in. One component, so both screens
 * say the same words.
 */
export function AnotherAccount({ email: known, className = '' }: { email?: string | null; className?: string }) {
  const [email, setEmail] = useState<string | null>(known ?? null)
  useEffect(() => {
    if (known) return
    let live = true
    getSession()
      .then((s) => { if (live) setEmail(s?.user?.email ?? null) })
      .catch(() => {})
    return () => { live = false }
  }, [known])

  const sw = useSwitchAccount()
  const says = signedInAsSays(email)
  if (!says) return null
  return (
    <p data-another-account className={`text-sm text-etyme-muted ${className}`}>
      {says}{' '}
      <button
        type="button"
        onClick={sw.run}
        disabled={sw.busy}
        className="text-etyme-action-press hover:underline"
      >
        {sw.busy ? 'Signing out…' : ANOTHER_ACCOUNT}
      </button>
      {sw.failed && <span role="alert" className="block mt-1 text-etyme-attention">{sw.failed}</span>}
    </p>
  )
}
