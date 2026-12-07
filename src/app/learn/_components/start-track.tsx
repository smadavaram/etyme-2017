'use client'

import { useRef, useState } from 'react'
import { COURSE_DOOR_ENDPOINT, CONSENT_LINE, GUARDIAN_LINE, DOOR_WORDS, START_WORDS } from '@/lib/public-site/course-door-page'
import { nextLessonKey, readProgress, storageKey } from '@/lib/training/learn-progress'

/**
 * Starting a track (decision 158, item 2). A browser that already holds a
 * place goes straight on, to the next lesson it has not finished. Any
 * other visitor gives an email first, with the yes ticked; the course
 * door's one lead route keeps it, and the same browser goes on into the
 * lesson with no second step. The reply is the same for every address.
 */
export function StartTrack({ tenant, track, lessonKeys, holder, placesLeft, kid }: {
  tenant: string; track: string; lessonKeys: string[]; holder: boolean; placesLeft: number; kid: boolean
}) {
  const [email, setEmail] = useState('')
  const [yes, setYes] = useState(false)
  const [guardian, setGuardian] = useState(false)
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<string | null>(null)
  const shown = useRef(Date.now())
  const trap = useRef<HTMLInputElement>(null)
  const first = `/learn/${tenant}/${track}/${lessonKeys[0]}`

  function go() {
    let key: string | null = lessonKeys[0]
    // The tab's own progress, where the lesson writes it signed out (use-progress: sessionStorage).
    try { key = nextLessonKey(readProgress(JSON.parse(sessionStorage.getItem(storageKey(tenant, track)) ?? 'null')), lessonKeys) ?? lessonKeys[0] } catch { /* no saved place */ }
    window.location.assign(`/learn/${tenant}/${track}/${key}`)
  }

  if (holder) {
    return (
      <div data-start-track="holder" data-first-lesson={first}>
        <button type="button" className="learn-run" onClick={go}>{START_WORDS.continue}</button>
      </div>
    )
  }

  async function send(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setSaid(null)
    try {
      const r = await fetch(COURSE_DOOR_ENDPOINT, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          startTrack: track, tenant, email, consent: yes, guardianEmail: kid && guardian,
          company_website: trap.current?.value ?? '', filledInMs: Date.now() - shown.current,
        }),
      })
      const j = (await r.json().catch(() => null)) as { data?: { says?: string; started?: boolean }; error?: { message?: string } } | null
      if (r.ok && j?.data?.started) { go(); return }
      setSaid(j?.data?.says ?? j?.error?.message ?? 'That did not go through. Nothing was saved. Try again in a minute.')
    } catch {
      setSaid('That did not go through. Nothing was saved. Try again in a minute.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="learn-start" data-start-track="ask" data-first-lesson={first} onSubmit={send} noValidate>
      <h2 className="text-lg font-semibold">{START_WORDS.heading}</h2>
      <p className="text-etyme-muted">{START_WORDS.lead}</p>
      <p className="text-sm text-etyme-muted tabular-nums" data-places-left={placesLeft}>{START_WORDS.placesLeft(placesLeft)}</p>
      <label className="block text-sm font-semibold" htmlFor="start-email">{kid ? DOOR_WORDS.guardianEmailLabel : DOOR_WORDS.emailLabel}</label>
      <input id="start-email" className="learn-input" type="email" autoComplete="email" inputMode="email" required
        value={email} onChange={(e) => setEmail(e.target.value)} />
      {kid && (
        <label className="learn-check">
          <input type="checkbox" checked={guardian} onChange={(e) => setGuardian(e.target.checked)} />
          <span>{GUARDIAN_LINE}</span>
        </label>
      )}
      <label className="learn-check">
        <input type="checkbox" checked={yes} onChange={(e) => setYes(e.target.checked)} />
        <span>{CONSENT_LINE}</span>
      </label>
      {/* A box only a script fills in. */}
      <input ref={trap} name="company_website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="learn-trap" />
      {said && <p className="text-etyme-attention" role="alert">{said}</p>}
      <button type="submit" className="learn-run" disabled={busy}>{busy ? 'Starting' : START_WORDS.send}</button>
    </form>
  )
}
