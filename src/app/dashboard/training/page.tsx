'use client'

import { useEffect, useState } from 'react'
import { PageHead, RefusedState, LoadingState } from '@/components/ui'

/**
 * The door to Training (record 133). Every training screen lives on the
 * firm's learning micro-site; this address only sends the reader there
 * (to one person's record when the link names her),
 * and says in a sentence why where the seat or the plugin refuses it.
 */
/** A person's record from her profile, bench card or a job's match: ?person= and, from a job, &job= (Pax, 2026-12-12). */
function forward(search: string): string {
  const q = new URLSearchParams(search)
  const id = (k: string) => { const v = q.get(k); return v && /^[a-z0-9]{8,40}$/i.test(v) ? v : null }
  const person = id('person')
  if (!person) return ''
  const job = id('job')
  return `/people/${person}${job ? `?job=${job}` : ''}`
}

export default function TrainingDoor() {
  const [refused, setRefused] = useState<string | null>(null)
  useEffect(() => {
    fetch('/api/training').then(async (r) => {
      const body = await r.json().catch(() => ({}))
      if (r.ok && typeof body?.data?.learnPath === 'string') { window.location.replace(`${body.data.learnPath}/manage${forward(window.location.search)}`); return }
      setRefused(body?.error?.message ?? 'This page is not part of your seat.')
    }).catch(() => setRefused('Trainings could not be opened. Try again.'))
  }, [])
  return refused ? <><PageHead title="Trainings" /><RefusedState says={refused} /></> : <LoadingState says="Opening…" />
}
