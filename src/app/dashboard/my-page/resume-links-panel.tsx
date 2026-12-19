'use client'

import { useCallback, useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { Panel } from '@/components/ui'
import { ResumeLinkControls, type LinkView } from '@/app/dashboard/submissions/resume-link-controls'

/**
 * Decision 215, release 2: her résumé leaves only as a private link. Here
 * she sees each firm that holds one, until when, and takes it back.
 */
interface Row { id: string; role: string; submittedTo: string; resumeLink: LinkView | null }

export function ResumeLinksPanel() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const load = useCallback(async () => {
    try {
      const j = (await readJson(await fetch('/api/me/pipeline'))) as { data: { submissions: Row[] } }
      setRows(j.data.submissions.filter((r) => r.resumeLink))
    } catch { setRows(null) }
  }, [])
  useEffect(() => { void load() }, [load])

  if (!rows || rows.length === 0) return null
  return (
    <div data-resume-links>
      <Panel className="mb-5" title="Where your résumé is open">
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} data-resume-link-row={r.id}>
              <span className="text-[14px] text-etyme-ink">{r.submittedTo} · {r.role}</span>
              <ResumeLinkControls submissionId={r.id} link={r.resumeLink!} onMoved={load} />
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  )
}
