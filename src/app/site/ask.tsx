'use client'

import { CTA_PRIMARY } from '@/lib/public-site/grid'
import { useRef, useState } from 'react'
import { problems, ASK_COPY } from '@/lib/public-site/leads'
import { firmAskProblems, firmAskThanks, FIRM_ASK_COPY, SUPPLIER_ASK_COPY } from '@/lib/public-site/firm-page'

/**
 * The ask box.
 *
 * ── What it is not ───────────────────────────────────────────────────
 *
 * It is not a mailing list and it is not the front of a sequence.
 * Nothing automatic follows it, which is why the copy can say a person
 * reads it — a promise that costs us something is the only kind worth
 * making on a landing page.
 *
 * ── Two things it does that most of these do not ─────────────────────
 *
 * It quotes back what was typed rather than saying "invalid email". The
 * Add consultant form taught that lesson the hard way: a surname went
 * into an email field, the browser refused silently inside a modal, and
 * the person could not see why nothing happened. Here the check runs in
 * our own code and the message shows the person their own text, because
 * half the time the mistake is obvious the moment they see it.
 *
 * And the guard against scripts is a field nobody sees plus a clock,
 * rather than a rate limit on an IP address. An office of forty people
 * shares one address; refusing it refuses thirty-nine who did nothing.
 *
 * ── Why it lives in app/site ─────────────────────────────────────────
 *
 * `src/lib/domains.ts` gives the market domain `app/page` and `app/site`
 * and nothing between them, and a file with no owner fails the ownership
 * invariant on the commit that adds it. This is also where the generated
 * company sites will use it from, which is the source value
 * GENERATED_SITE is reserved for.
 *
 * ── On a firm's own page ─────────────────────────────────────────────
 *
 * Given a `firm`, the box speaks for that firm and posts to the firm's
 * page (`/api/site/:slug/ask`), which lands the question in the firm's
 * own Ask Etyme. It never reaches Etyme's lead list: a firm's client is
 * the firm's (the Tapin walk, 2026-10-29).
 */

type State = 'idle' | 'sending' | 'sent'

export function Ask({
  source = 'HOME_PAGE',
  firm,
  asSupplier = false,
}: {
  source?: 'HOME_PAGE' | 'GENERATED_SITE'
  /** Decision 213: on a client's supplier portal the reader is a supplier, so the form asks what it supplies. */
  asSupplier?: boolean
  /** The firm whose page this is; its question goes to the firm, never to us. */
  firm?: { slug: string; name: string }
}) {
  const copy = firm
    ? { ...ASK_COPY, ...FIRM_ASK_COPY, ...(asSupplier ? SUPPLIER_ASK_COPY : {}), emailHint: null, askHint: null, after: null }
    : { ...ASK_COPY }
  // When the form appeared. A submission that beats a human typing speed
  // never rendered this page.
  const shownAt = useRef<number>(Date.now())

  const [email, setEmail] = useState('')
  const [asked, setAsked] = useState('')
  const [name, setName] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [honeypot, setHoneypot] = useState('')

  const [state, setState] = useState<State>('idle')
  const [says, setSays] = useState<string | null>(null)

  async function send(e: React.FormEvent) {
    e.preventDefault()
    setSays(null)

    // Checked here as well as on the server, so somebody sees the
    // problem without a round trip — and in our words, with their text
    // in them.
    const found = firm
      ? firmAskProblems({ email, name, companyName, asked })
      : problems({ email, name, companyName, source, asked })
    if (found.length > 0) {
      setSays(found[0].says)
      return
    }

    setState('sending')
    try {
      const res = await fetch(firm ? `/api/site/${encodeURIComponent(firm.slug)}/ask` : '/api/market/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email, asked, name, companyName, source,
          company_website: honeypot,
          filledInMs: Date.now() - shownAt.current,
        }),
      })
      // A safe parse rather than readJson: this branch needs the
      // error object itself (the sender sees their own words back), and readJson throws an
      // Error, which would lose it. An empty body must still
      // not produce a parser error on screen.
      const json = await res.json().catch(() => ({}) as any)
      if (!res.ok) {
        setState('idle')
        setSays(json?.error?.message ?? (firm ? FIRM_ASK_COPY.failed : 'That did not send. Try again, or write to us directly.'))
        return
      }
      setState('sent')
      setSays(json?.data?.says ?? (firm ? firmAskThanks(firm.name) : ASK_COPY.thanks))
    } catch {
      setState('idle')
      setSays('That did not send — the connection dropped somewhere. Try again.')
    }
  }

  if (state === 'sent') {
    return (
      <div className="rounded-xl border border-etyme-rule bg-etyme-raised p-6">
        <p className="text-[17px] leading-relaxed text-etyme-ink">{says ?? ASK_COPY.thanks}</p>
        {copy.after && <p className="mt-3 text-[15px] leading-relaxed text-etyme-muted">{copy.after}</p>}
      </div>
    )
  }

  return (
    <form onSubmit={send} noValidate className="max-w-xl">
      {/* A field a person never sees and a script fills in because it is
          there. Hidden from the page and from a screen reader, and taken
          out of the tab order — a honeypot a blind person can reach is a
          honeypot that refuses a blind person. */}
      <div className="absolute left-[-9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
        <label htmlFor="company_website">Company website</label>
        <input
          id="company_website"
          name="company_website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      <label htmlFor="ask-email" className="stat-label block">
        {copy.emailLabel}
      </label>
      <input
        id="ask-email"
        type="text"
        inputMode="email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@company.example"
        className="mt-2 w-full rounded-lg border border-etyme-rule bg-etyme-raised px-4 py-3
                   text-[16px] text-etyme-ink placeholder:text-etyme-muted
                   focus:border-etyme-ink focus:outline-none"
      />
      {copy.emailHint && <p className="mt-1.5 text-[13px] text-etyme-muted">{copy.emailHint}</p>}

      <label htmlFor="ask-what" className="stat-label mt-6 block">
        {copy.askLabel}
      </label>
      <textarea
        id="ask-what"
        rows={3}
        value={asked}
        onChange={(e) => setAsked(e.target.value)}
        placeholder={copy.askPlaceholder}
        className="mt-2 w-full rounded-lg border border-etyme-rule bg-etyme-raised px-4 py-3
                   text-[16px] leading-relaxed text-etyme-ink placeholder:text-etyme-muted
                   focus:border-etyme-ink focus:outline-none"
      />
      {copy.askHint && <p className="mt-1.5 text-[13px] text-etyme-muted">{copy.askHint}</p>}

      {/* Stacked at every width. Two boxes side by side on a phone read
          as first name and last name, which is how a surname ended up in
          an email field on another screen. */}
      {/* Decision 213: every field carries a visible label, in the same style as the two above. */}
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div>
        <label htmlFor="ask-name" className="stat-label block">{copy.namePlaceholder}</label>
        <input
          id="ask-name"
          type="text"
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-2 w-full rounded-lg border border-etyme-rule bg-etyme-raised px-4 py-3
                     text-[16px] text-etyme-ink placeholder:text-etyme-muted
                     focus:border-etyme-ink focus:outline-none"
        />
        </div>
        <div>
        <label htmlFor="ask-company" className="stat-label block">{copy.companyPlaceholder}</label>
        <input
          id="ask-company"
          type="text"
          autoComplete="organization"
          value={companyName}
          onChange={(e) => setCompanyName(e.target.value)}
          className="mt-2 w-full rounded-lg border border-etyme-rule bg-etyme-raised px-4 py-3
                     text-[16px] text-etyme-ink placeholder:text-etyme-muted
                     focus:border-etyme-ink focus:outline-none"
        />
        </div>
      </div>

      {says && (
        <p role="alert" className="mt-5 text-[15px] leading-relaxed"
           style={{ color: 'var(--color-attention)' }}>
          {says}
        </p>
      )}

      <button
        type="submit"
        disabled={state === 'sending'}
        className={`mt-6 ${CTA_PRIMARY} transition-opacity disabled:opacity-50`}
      >
        {state === 'sending' ? copy.sending : copy.button}
      </button>
    </form>
  )
}
