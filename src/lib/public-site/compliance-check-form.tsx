'use client'
import { useEffect, useRef, useState } from 'react'
import { CAPTURE } from './home-page-words'
import { COMPLIANCE_CHECK_ENDPOINT } from './compliance-check'

// Decision 213: the form's send reads as a button, drawn in outline so the page keeps one filled ask.
const OUTLINE = 'inline-flex min-h-11 items-center justify-center rounded-full border border-etyme-ink px-6 py-2.5 text-[15px] font-semibold text-etyme-ink hover:bg-etyme-sunk disabled:opacity-50'

/**
 * The compliance check's email box (decision 156): secondary and plain,
 * with no filled button, so "Start free" stays the page's only one. The
 * answer the route gives is the sentence shown; it fades in once, 200ms
 * ease-out, and not at all under reduced motion.
 */
export function ComplianceCheckForm() {
  // Round-4 audit item 4: timed from the first focus on the email box, never page load.
  const started = useRef<number | null>(null)
  const [email, setEmail] = useState('')
  const [yes, setYes] = useState(false)
  const [said, setSaid] = useState<{ ok: boolean; t: string } | null>(null)
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!said) return
    setShown(false)
    const id = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(id)
  }, [said])

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!email.trim()) { setSaid({ ok: false, t: 'Type your email address.' }); return }
    setBusy(true)
    const hp = (e.currentTarget.elements.namedItem('company_website') as HTMLInputElement | null)?.value ?? ''
    try {
      const r = await fetch(COMPLIANCE_CHECK_ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, consent: yes, company_website: hp, filledInMs: started.current === null ? undefined : Date.now() - started.current }),
      })
      const j = await r.json().catch(() => null)
      setSaid(r.ok ? { ok: true, t: j?.data?.says ?? '' } : { ok: false, t: j?.error?.message ?? 'That did not send. Nothing was saved. Try again.' })
    } catch {
      setSaid({ ok: false, t: 'That did not send. Nothing was saved. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  if (said?.ok) {
    return <p role="status" className={`mt-6 max-w-[720px] text-[16.5px] font-semibold opacity-0 motion-safe:transition-opacity motion-safe:duration-200 motion-safe:ease-out motion-reduce:opacity-100 ${shown ? 'opacity-100' : ''}`}>{said.t}</p>
  }
  return (
    <form onSubmit={send} noValidate className="mt-6 grid max-w-[560px] gap-3" data-compliance-check="">
      <label className="grid gap-1 text-[15px] font-semibold">
        {CAPTURE.emailLabel}
        <input type="email" required onFocus={() => { if (started.current === null) started.current = Date.now() }} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
          className="min-h-11 rounded-xl border border-etyme-rule bg-etyme-raised px-4 text-[16px] font-normal" />
      </label>
      <input type="text" name="company_website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <label className="flex items-start gap-3 text-[15px]">
        <input type="checkbox" checked={yes} onChange={(e) => setYes(e.target.checked)} className="mt-1 h-6 w-6 flex-none" />
        <span>{CAPTURE.consent}</span>
      </label>
      <div><button type="submit" disabled={busy} className={OUTLINE}>{CAPTURE.send}</button></div>
      {said && !said.ok && <p role="alert" className="text-[15px] text-etyme-danger">{said.t}</p>}
      <p className="text-[14px] text-etyme-muted">{CAPTURE.later}</p>
    </form>
  )
}
