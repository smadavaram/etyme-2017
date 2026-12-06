'use client'
import { useCallback, useEffect, useState } from 'react'
import { EMPTY_PROGRESS, markDone, markPart, mergeProgress, readProgress, setTick, storageKey, type LearnProgress, type LessonPart } from '@/lib/training/learn-progress'

/**
 * Progress for one track. A visitor's lives in this browser only. A
 * signed-in worker's is read from, and written to, her own record. The
 * server says which she is: it refuses a visitor, and a visitor's page
 * then writes nothing anywhere.
 */
export function useProgress(tenant: string, track: string, lessonKeys: string[]) {
  const [progress, setProgress] = useState<LearnProgress>(EMPTY_PROGRESS)
  const [signedIn, setSignedIn] = useState(false)
  const [ready, setReady] = useState(false)
  /** How many lessons from this browser were kept on her record at sign-in (decision 168); null when none. */
  const [kept, setKept] = useState<number | null>(null)

  useEffect(() => {
    let alive = true
    const local = readProgress(safeParse(localStorage.getItem(storageKey(tenant, track))))
    setProgress(local)
    fetch(`/api/learn/${tenant}/progress?track=${track}`, { credentials: 'same-origin' })
      .then(async (r) => {
        if (!alive) return
        if (r.ok) {
          const j = await r.json()
          setSignedIn(true)
          const server = readProgress(j.data.progress)
          // Lessons she finished in this browser before signing in are kept on her record, never lost silently.
          const merged = mergeProgress(server, local, lessonKeys)
          const gained = merged.done.length - server.done.length
          setProgress(merged)
          if (merged !== server && (gained > 0 || JSON.stringify(merged.parts) !== JSON.stringify(server.parts))) {
            fetch(`/api/learn/${tenant}/progress`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ track, merge: local }) })
              .then((m) => { if (m.ok) { try { localStorage.removeItem(storageKey(tenant, track)) } catch { /* private mode */ } if (gained > 0) setKept(gained) } })
              .catch(() => {})
          } else if (local.done.length > 0) {
            try { localStorage.removeItem(storageKey(tenant, track)) } catch { /* private mode */ }
          }
        }
      })
      .catch(() => {})
      .finally(() => alive && setReady(true))
    return () => { alive = false }
    // lessonKeys is the track's fixed list; tenant and track decide it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant, track])

  const save = useCallback((next: LearnProgress, body: Record<string, unknown>) => {
    setProgress(next)
    if (signedIn) {
      fetch(`/api/learn/${tenant}/progress`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ track, ...body }) }).catch(() => {})
    } else {
      try { localStorage.setItem(storageKey(tenant, track), JSON.stringify(next)) } catch { /* private mode: progress lasts the visit */ }
    }
  }, [signedIn, tenant, track])

  return {
    progress, signedIn, ready, kept,
    /** One half of a lesson passed; returns the progress after it, so the screen can tell a lesson (and a chapter) just finished. */
    pass: (lessonKey: string, part: LessonPart): LearnProgress => { const next = markPart(progress, lessonKey, part, lessonKeys); if (next !== progress) save(next, { lessonKey, part }); return next },
    /** She marked the lesson done herself. */
    finish: (lessonKey: string): LearnProgress => { const next = markDone(progress, lessonKey, lessonKeys); if (next !== progress) save(next, { lessonKey }); return next },
    tick: (project: string, item: string, on: boolean) => save(setTick(progress, project, item, on), { tick: { project, item, on } }),
  }
}

function safeParse(s: string | null): unknown { try { return s ? JSON.parse(s) : null } catch { return null } }
