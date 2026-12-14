'use client'

import { useRef, useState } from 'react'
import { CTA_PRIMARY } from '@/lib/public-site/grid'
import { APPLY_CURRENCIES, APPLY_FIELDS, APPLY_WORK_TYPES, ASK_ABOUT, BOARD_COPY } from '@/lib/public-site/board'

/**
 * The two small forms on a tenant page (record 157): Apply on a job, and
 * Ask about this consultant on a bench card. Each opens under its own
 * plain link, so a section keeps one filled button, and each writes to the
 * firm's record through its route. The yes to being put forward is never
 * given here: the bench letter asks for it (lib/public-site/join-bench).
 */

const INPUT =
  'mt-1.5 w-full rounded-lg border border-etyme-rule bg-etyme-raised px-4 py-2.5 text-[16px] text-etyme-ink focus:border-etyme-ink focus:outline-none'

function useSend(url: string) {
  const shownAt = useRef<number>(Date.now())
  const [busy, setBusy] = useState(false)
  const [says, setSays] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  async function send(body: Record<string, unknown>) {
    setBusy(true)
    setSays(null)
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, filledInMs: Date.now() - shownAt.current }),
      })
      const json = await res.json().catch(() => ({}) as any)
      if (!res.ok) return setSays(json?.error?.message ?? 'That did not send. Try again in a minute.')
      setSent(true)
      setSays(json?.data?.says ?? null)
    } catch {
      setSays('That did not send. The connection dropped. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return { busy, says, sent, send }
}

export function ApplyForm({ slug, firm, job }: { slug: string; firm: string; job: { id: string; title: string } }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [consent, setConsent] = useState(false)
  // What she may add (parity B8). Every one may be left blank.
  const [availableFrom, setAvailableFrom] = useState('')
  const [expectedRate, setExpectedRate] = useState('')
  const [currency, setCurrency] = useState<string>('USD')
  const [years, setYears] = useState('')
  const [workType, setWorkType] = useState('')
  const { busy, says, sent, send } = useSend(`/api/site/${encodeURIComponent(slug)}/apply`)
  if (sent) return <p className="mt-3 text-[15px] leading-relaxed text-etyme-ink" data-applied={job.id}>{says}</p>
  return (
    <details className="mt-3" data-apply={job.id}>
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-[15px] font-semibold underline underline-offset-4">
        {BOARD_COPY.apply}
      </summary>
      <form
        noValidate
        className="mt-3 max-w-md"
        onSubmit={(e) => {
          e.preventDefault()
          if (!consent) return
          send({
            requirementId: job.id,
            name,
            email,
            consent,
            [APPLY_FIELDS.availableFrom]: availableFrom,
            [APPLY_FIELDS.expectedRate]: expectedRate,
            [APPLY_FIELDS.currency]: currency,
            [APPLY_FIELDS.years]: years,
            [APPLY_FIELDS.workType]: workType,
          })
        }}
      >
        <label className="block text-[13px] text-etyme-muted" htmlFor={`apply-name-${job.id}`}>Your name</label>
        <input id={`apply-name-${job.id}`} className={INPUT} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        <label className="mt-3 block text-[13px] text-etyme-muted" htmlFor={`apply-email-${job.id}`}>Your email</label>
        <input id={`apply-email-${job.id}`} className={INPUT} inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <p className="mt-4 text-[13px] text-etyme-muted">The rest is optional.</p>
        <label className="mt-2 block text-[13px] text-etyme-muted" htmlFor={`apply-from-${job.id}`}>Available from</label>
        <input id={`apply-from-${job.id}`} type="date" className={INPUT} value={availableFrom} onChange={(e) => setAvailableFrom(e.target.value)} />
        <label className="mt-3 block text-[13px] text-etyme-muted" htmlFor={`apply-rate-${job.id}`}>Rate you expect, per hour</label>
        <div className="flex gap-2">
          <input id={`apply-rate-${job.id}`} inputMode="decimal" className={INPUT} value={expectedRate} onChange={(e) => setExpectedRate(e.target.value)} />
          <select aria-label="Currency" className={`${INPUT} max-w-[7rem]`} value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {APPLY_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <label className="mt-3 block text-[13px] text-etyme-muted" htmlFor={`apply-years-${job.id}`}>Years of experience</label>
        <input id={`apply-years-${job.id}`} inputMode="numeric" className={INPUT} value={years} onChange={(e) => setYears(e.target.value)} />
        <label className="mt-3 block text-[13px] text-etyme-muted" htmlFor={`apply-type-${job.id}`}>Work type</label>
        <select id={`apply-type-${job.id}`} className={INPUT} value={workType} onChange={(e) => setWorkType(e.target.value)}>
          <option value="">No preference given</option>
          {(Object.keys(APPLY_WORK_TYPES) as (keyof typeof APPLY_WORK_TYPES)[]).map((k) => <option key={k} value={k}>{APPLY_WORK_TYPES[k]}</option>)}
        </select>
        <label className="mt-3 flex items-start gap-2 text-[13px] text-etyme-ink">
          <input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>{BOARD_COPY.consent(firm, job.title)}</span>
        </label>
        {says && <p className="mt-3 text-[13px] text-etyme-attention">{says}</p>}
        <button type="submit" disabled={busy || !consent} className={`mt-4 ${CTA_PRIMARY} disabled:opacity-50`}>
          {busy ? 'Sending…' : `Apply for ${job.title}`}
        </button>
        {!consent && <p className="mt-2 text-[12px] text-etyme-muted">{BOARD_COPY.consentMissing}</p>}
      </form>
    </details>
  )
}

export function AskAboutForm({ slug, listingId, headline }: { slug: string; listingId: string; headline: string }) {
  const [email, setEmail] = useState('')
  const [asked, setAsked] = useState('')
  const { busy, says, sent, send } = useSend(`/api/site/${encodeURIComponent(slug)}/ask`)
  if (sent) return <p className="mt-3 text-[14px] leading-relaxed text-etyme-ink">{says}</p>
  return (
    <details className="mt-2" data-ask-about={listingId}>
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-[14px] font-semibold underline underline-offset-4">
        {ASK_ABOUT}
      </summary>
      <form
        noValidate
        className="mt-2 max-w-md"
        onSubmit={(e) => {
          e.preventDefault()
          send({ benchListingId: listingId, email, asked: asked || `About the ${headline}` })
        }}
      >
        <label className="block text-[13px] text-etyme-muted" htmlFor={`about-email-${listingId}`}>Your work email</label>
        <input id={`about-email-${listingId}`} className={INPUT} inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label className="mt-3 block text-[13px] text-etyme-muted" htmlFor={`about-asked-${listingId}`}>What you need</label>
        <textarea id={`about-asked-${listingId}`} rows={2} className={INPUT} value={asked} onChange={(e) => setAsked(e.target.value)} />
        {says && <p className="mt-3 text-[13px] text-etyme-attention">{says}</p>}
        <button type="submit" disabled={busy} className={`mt-4 ${CTA_PRIMARY} disabled:opacity-50`}>
          {busy ? 'Sending…' : 'Send'}
        </button>
      </form>
    </details>
  )
}
