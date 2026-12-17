'use client'

import { useEffect, useState } from 'react'
import { getCsrfToken } from 'next-auth/react'
import { PageHead, Panel, Field, Input, SubmitButton, FormMessage, LoadingState } from '@/components/ui'
import { readJson } from '@/lib/read-response'
import { MIN_PASSWORD } from '@/lib/password-words'
import { passwordLineLabel, PASSWORD_HREF } from '@/components/shell/password-line'
import { JoinAsks } from '@/components/shell/join-ask'

/**
 * Set a password, or change it, from the account menu (fault 5,
 * 2026-11-12). One column, the person's own account only: a person who
 * came in with Google, or was seated by Etyme's staff, sets a password
 * here with no email; a person who has one gives it to change it.
 *
 * The rules are lib/password-door `setOwnPassword`, behind
 * PUT /api/auth/password/reset. A change hands back a sealed ticket that
 * goes straight to NextAuth's update, so this session stays signed in
 * while every other one ends. Nothing is asked in a browser prompt.
 */
/**
 * NextAuth's session update, the request its `update()` makes: the jwt
 * callback's update trigger reads the ticket and reads the version again
 * on the server (lib/auth).
 */
async function carryThisSessionOver(refresh: string): Promise<void> {
  const csrfToken = await getCsrfToken()
  await fetch('/api/auth/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ csrfToken, data: { refresh } }),
  })
}

/**
 * Another address to sign in with (Pax, 2026-11-28). The person asks from
 * their own session; a link goes to the new address and following it is
 * their yes (lib/identity/linked-address). Never a merge by look-alike.
 */
function OtherAddress() {
  const [email, setEmail] = useState('')
  const [pending, setPending] = useState(false)
  const [said, setSaid] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  async function ask(e: React.FormEvent) {
    e.preventDefault()
    setPending(true)
    try {
      const res = await fetch('/api/account/sign-in-addresses', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }),
      })
      const j = await res.json().catch(() => ({}))
      setSaid(res.ok ? { tone: 'ok', text: j.data.says } : { tone: 'error', text: j?.error?.message ?? 'That did not go through. Try again.' })
      if (res.ok) setEmail('')
    } finally {
      setPending(false)
    }
  }
  return (
    <Panel>
      <form className="flex flex-col gap-4" onSubmit={ask}>
        <Field label="Another address you sign in with" help="For example your work Microsoft address. Signing in with it opens this same record, not a new one.">
          <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full" />
        </Field>
        {said && <FormMessage tone={said.tone}>{said.text}</FormMessage>}
        <SubmitButton pending={pending} className="w-full sm:w-auto">Send the confirmation link</SubmitButton>
      </form>
    </Panel>
  )
}

export default function PasswordPage() {
  const [state, setState] = useState<{ hasPassword: boolean; allowed: boolean; says: string | null } | null>(null)
  const [readSays, setReadSays] = useState<string | null>(null)
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [pending, setPending] = useState(false)
  const [said, setSaid] = useState<{ tone: 'ok' | 'error'; text: string; field?: string } | null>(null)

  async function read() {
    try {
      const j = await readJson(await fetch(PASSWORD_HREF.api, { cache: 'no-store' }))
      setState(j.data)
    } catch (e: any) {
      setReadSays(e.message)
    }
  }
  useEffect(() => { void read() }, [])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaid(null)
    if (password !== again) {
      setSaid({ tone: 'error', text: 'The two new passwords are not the same. Type it again.', field: 'again' })
      return
    }
    setPending(true)
    try {
      const res = await fetch(PASSWORD_HREF.api, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, current: state?.hasPassword ? current : undefined }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) {
        setSaid({ tone: 'error', text: j?.error?.message ?? 'That did not save. Try again.', field: j?.error?.field })
        return
      }
      // A change raised the session version: carry this session over at once.
      if (j.data?.refresh) await carryThisSessionOver(j.data.refresh)
      setSaid({ tone: 'ok', text: j.data.says })
      setCurrent(''); setPassword(''); setAgain('')
      await read()
    } finally {
      setPending(false)
    }
  }

  const title = state ? passwordLineLabel(state.hasPassword) : 'Your password'
  return (
    <div className="mx-auto max-w-xl">
      <PageHead
        title={title}
        subtitle="A password of your own lets you sign in with your email even when Google or Microsoft cannot."
      />
      {/* A company's question about a second record (2026-12-16). Drawn only while one waits. */}
      <JoinAsks />
      <Panel>
        {readSays ? (
          <FormMessage tone="error">{readSays}</FormMessage>
        ) : state === null ? (
          <LoadingState />
        ) : !state.allowed ? (
          <p className="text-[14px] leading-relaxed text-etyme-ink">{state.says}</p>
        ) : (
          <form className="flex flex-col gap-4" onSubmit={save}>
            {state.hasPassword && (
              <Field label="Current password" error={said?.field === 'current' ? said.text : undefined}>
                <Input type="password" autoComplete="current-password" required value={current}
                  onChange={(e) => setCurrent(e.target.value)} className="w-full" />
              </Field>
            )}
            <Field label="New password" help={`At least ${MIN_PASSWORD} characters. Not your email address.`}
              error={said?.field === 'password' ? said.text : undefined}>
              <Input type="password" autoComplete="new-password" required value={password}
                onChange={(e) => setPassword(e.target.value)} className="w-full" />
            </Field>
            <Field label="New password again" error={said?.field === 'again' ? said.text : undefined}>
              <Input type="password" autoComplete="new-password" required value={again}
                onChange={(e) => setAgain(e.target.value)} className="w-full" />
            </Field>
            {said && !said.field && <FormMessage tone={said.tone}>{said.text}</FormMessage>}
            {!state.hasPassword && (
              <p className="text-[12px] leading-relaxed text-etyme-muted">
                Needs a sign-in in the last 15 minutes. If refused, sign out, sign in again, and return.
              </p>
            )}
            <SubmitButton pending={pending} className="w-full sm:w-auto">
              {state.hasPassword ? 'Change password' : 'Set password'}
            </SubmitButton>
          </form>
        )}
      </Panel>
      <div className="mt-6"><OtherAddress /></div>
    </div>
  )
}
