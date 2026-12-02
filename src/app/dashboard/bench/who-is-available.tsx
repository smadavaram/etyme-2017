'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { Route } from 'next'
import { readJson } from '@/lib/read-response'
import { WHO_GETS_IT, OUTREACH_OFF_SAYS, OUTREACH_SWITCH_HREF, benchAsk, keptLine, raisedSays, whoIsAvailableShows, type WhoGetsIt } from './who-is-available-rules'

/**
 * "Send who is available" on Our bench (D-005 a). The letter is drafted on
 * the server from today's bench; this shows it, lets the person choose
 * customers or suppliers, previews who gets it, and raises one card for a
 * yes. It never says a letter went: nothing leaves before that yes.
 * Its buttons are outlined, so the page keeps one filled button.
 */

interface Draft { onBench: number; shown: number; kept: number; says: string | null; subject: string | null; body: string | null }
interface Preview { to: { contactId: string; name: string; companyName: string }[]; held: { companyName: string; says: string }[] }

const URL = '/api/outreach/bench-batches'

export function WhoIsAvailable({ permissions, companyKind, pluginsOn }: { permissions: readonly string[]; companyKind: string | null | undefined; pluginsOn: readonly string[] | null | undefined }) {
  const shows = whoIsAvailableShows({ permissions, companyKind, pluginsOn })
  if (shows === 'NONE') return null
  if (shows === 'SWITCHED_OFF') {
    return (
      <section className="mb-6 rounded-lg border border-etyme-rule bg-etyme-surface p-4">
        <h3 className="text-[15px] font-semibold mb-1">Who is available</h3>
        <p className="text-[13px] text-etyme-muted">{OUTREACH_OFF_SAYS} <Link className="underline" href={OUTREACH_SWITCH_HREF as Route}>Open Settings, Company</Link></p>
      </section>
    )
  }
  return <Control />
}

function Control() {
  const [draft, setDraft] = useState<Draft | null>(null)
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [audience, setAudience] = useState<WhoGetsIt>('ALL_CUSTOMERS')
  const [preview, setPreview] = useState<Preview | null>(null)
  const [said, setSaid] = useState<{ text: string; ok: boolean } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetch(URL).then((r) => readJson<{ data: Draft }>(r)).then((j) => { setDraft(j.data); setSubject(j.data.subject ?? ''); setBody(j.data.body ?? '') })
      .catch((e: Error) => setSaid({ text: e.message, ok: false }))
  }, [])

  const ask = () => benchAsk(audience, { subject, body }, { subject: draft?.subject ?? null, body: draft?.body ?? null })

  async function look() {
    setBusy(true); setSaid(null)
    try {
      const q = new URLSearchParams({ audience })
      const j = await readJson<{ data: Preview }>(await fetch(`${URL}?${q}`))
      setPreview(j.data)
    } catch (e) { setSaid({ text: (e as Error).message, ok: false }) } finally { setBusy(false) }
  }

  async function raise() {
    setBusy(true); setSaid(null)
    try {
      const j = await readJson<{ data: { id: string; contacts: number; held: number } }>(await fetch(URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ask()) }))
      setSaid({ text: raisedSays(j.data), ok: true }); setPreview(null)
    } catch (e) { setSaid({ text: (e as Error).message, ok: false }) } finally { setBusy(false) }
  }

  const writable = draft && !draft.says && draft.subject && draft.body
  return (
    <section className="mb-6 rounded-lg border border-etyme-rule bg-etyme-surface p-4">
      <h3 className="text-[15px] font-semibold mb-1">Send who is available</h3>
      {!draft && !said && <p className="text-[13px] text-etyme-muted">Reading your bench…</p>}
      {draft && <p className="text-[13px] text-etyme-muted mb-3">{keptLine(draft)}</p>}
      {writable && (
        <>
          <label className="block text-[12px] text-etyme-muted">Subject
            <input className="input mt-1 w-full" value={subject} onChange={(e) => { setSubject(e.target.value); setPreview(null) }} />
          </label>
          <label className="block text-[12px] text-etyme-muted mt-2">Letter
            <textarea className="input mt-1 w-full" rows={8} value={body} onChange={(e) => { setBody(e.target.value); setPreview(null) }} />
          </label>
          <fieldset className="mt-3">
            <legend className="text-[12px] text-etyme-muted">Who gets it</legend>
            {WHO_GETS_IT.map((w) => (
              <label key={w.value} className="mr-4 text-[13px]">
                <input type="radio" name="who-gets-it" value={w.value} checked={audience === w.value} onChange={() => { setAudience(w.value); setPreview(null) }} /> {w.label}
              </label>
            ))}
          </fieldset>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn-secondary disabled:opacity-50" disabled={busy} onClick={look}>See who gets it</button>
            {preview && <button type="button" className="btn-secondary disabled:opacity-50" disabled={busy || preview.to.length === 0} onClick={raise}>Ask for a yes</button>}
          </div>
          {preview && (
            <div className="mt-3 text-[13px]">
              <p>{preview.to.length === 0 ? 'Nobody is left to write to; each company held is listed below with the reason.' : `Gets it: ${preview.to.map((t) => `${t.name} at ${t.companyName}`).join(', ')}.`}</p>
              {preview.held.length > 0 && <ul className="mt-1 text-etyme-muted">{preview.held.map((h) => <li key={h.companyName}>{h.companyName}: {h.says}</li>)}</ul>}
            </div>
          )}
        </>
      )}
      {said && <p className={`mt-3 text-[13px] ${said.ok ? '' : 'text-etyme-danger'}`}>{said.text}</p>}
    </section>
  )
}
