'use client'
import { useCallback, useEffect, useState } from 'react'
import { EMPTY_PROGRESS, markDone, markPart, mergeProgress, readProgress, setTick, storageKey, type LearnProgress, type LessonPart } from '@/lib/training/learn-progress'

/**
 * Progress for one track. A free course is open signed out (Sharath,
 * 2026-12-07: "if not login positive, a free course will continue to be
 * accessible. But if logged in, it will save history and log"): a visitor's
 * progress lives only in this browser tab's session and nothing is saved on
 * any record. A signed-in learner's is read from, and written to, her own
 * record. Lessons done signed out are kept at sign-in only on her yes.
 */
export function useProgress(tenant: string, track: string, lessonKeys: string[]) {
  const [progress, setProgress] = useState<LearnProgress>(EMPTY_PROGRESS)
  const [signedIn, setSignedIn] = useState(false)
  const [ready, setReady] = useState(false)
  /** How many lessons from this browser were kept on her record at sign-in (decision 168); null when none. */
  const [kept, setKept] = useState<number | null>(null)
  /** Lessons done signed out in this tab, offered to keep once she has signed in; null when there is nothing to offer. */
  const [offer, setOffer] = useState<{ count: number; local: LearnProgress; server: LearnProgress } | null>(null)

  useEffect(() => {
    let alive = true
    const local = readProgress(safeParse(sessionStorage.getItem(storageKey(tenant, track))))
    setProgress(local)
    fetch(`/api/learn/${tenant}/progress?track=${track}`, { credentials: 'same-origin' })
      .then(async (r) => {
        if (!alive) return
        if (r.ok) {
          const j = await r.json()
          setSignedIn(true)
          const server = readProgress(j.data.progress)
          setProgress(server)
          // Lessons she did signed out in this tab are offered, never kept silently: only her yes writes them.
          const merged = mergeProgress(server, local, lessonKeys)
          const gained = merged.done.length - server.done.length
          if (gained > 0) setOffer({ count: gained, local, server })
          else { try { sessionStorage.removeItem(storageKey(tenant, track)) } catch { /* private mode */ } }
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
      // Signed out: this tab only, for the visit. Nothing is written to any record.
      try { sessionStorage.setItem(storageKey(tenant, track), JSON.stringify(next)) } catch { /* private mode: progress lasts the page */ }
    }
  }, [signedIn, tenant, track])

  const forget = () => { try { sessionStorage.removeItem(storageKey(tenant, track)) } catch { /* private mode */ } }
  return {
    progress, signedIn, ready, kept, offer: offer?.count ?? null,
    /** Her yes: the lessons she did signed out join her record. */
    keep: () => {
      if (!offer) return
      const o = offer
      setOffer(null)
      fetch(`/api/learn/${tenant}/progress`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ track, merge: o.local }) })
        .then((m) => { if (m.ok) { forget(); setProgress(mergeProgress(o.server, o.local, lessonKeys)); setKept(o.count) } })
        .catch(() => {})
    },
    /** Her no: nothing is written, and the tab forgets them. */
    drop: () => { setOffer(null); forget() },
    /** One half of a lesson passed; returns the progress after it, so the screen can tell a lesson (and a chapter) just finished. */
    pass: (lessonKey: string, part: LessonPart): LearnProgress => { const next = markPart(progress, lessonKey, part, lessonKeys); if (next !== progress) save(next, { lessonKey, part }); return next },
    /** She marked the lesson done herself. */
    finish: (lessonKey: string): LearnProgress => { const next = markDone(progress, lessonKey, lessonKeys); if (next !== progress) save(next, { lessonKey }); return next },
    tick: (project: string, item: string, on: boolean) => save(setTick(progress, project, item, on), { tick: { project, item, on } }),
  }
}

function safeParse(s: string | null): unknown { try { return s ? JSON.parse(s) : null } catch { return null } }
