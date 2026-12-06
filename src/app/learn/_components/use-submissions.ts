'use client'
import { useCallback, useEffect, useState } from 'react'
import type { SubmissionView } from '@/lib/training/grading'

/** Her project submissions on one track, read from her own record (decision 168). */
export function useSubmissions(tenant: string, track: string) {
  const [subs, setSubs] = useState<SubmissionView[]>([])
  const [loaded, setLoaded] = useState(false)
  const reload = useCallback(() => {
    fetch(`/api/learn/${tenant}/projects?track=${track}`, { credentials: 'same-origin', cache: 'no-store' })
      .then(async (r) => { if (r.ok) setSubs((await r.json()).data.submissions as SubmissionView[]) })
      .catch(() => {})
      .finally(() => setLoaded(true))
  }, [tenant, track])
  useEffect(() => { reload() }, [reload])
  return { subs, loaded, reload, of: (projectKey: string) => subs.find((s) => s.projectKey === projectKey) ?? null }
}
