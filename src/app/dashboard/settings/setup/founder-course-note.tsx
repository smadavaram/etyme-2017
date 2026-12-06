'use client'

import { useEffect, useState } from 'react'
import { FOUNDER_COURSE } from '@/lib/training/founder-workbook'

/**
 * Decision 171, course and setup both ways: an owner setting up a new
 * business is pointed to the founder course. Finish or skip; setup is never
 * blocked, and the note goes once the workbook is applied or skipped.
 */
export function FounderCourseNote() {
  const [state, setState] = useState<'hidden' | 'show'>('hidden')
  useEffect(() => {
    fetch('/api/founder', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j?.data && !j.data.appliedAt && !j.data.skippedAt) setState('show') })
      .catch(() => {})
  }, [])
  if (state === 'hidden') return null
  return (
    <div data-founder-note className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-box border border-etyme-action-line bg-etyme-action-wash px-4 py-3 text-[14px]">
      <span><b>Starting a new business?</b> {FOUNDER_COURSE.title}: your answers set up this firm’s portal.</span>
      <span className="flex gap-4">
        <a className="font-semibold text-etyme-action-press underline-offset-2 hover:underline" href="/dashboard/founder">Open the workbook</a>
        <button type="button" className="text-etyme-muted underline" onClick={() => { void fetch('/api/founder', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ act: 'skip' }) }); setState('hidden') }}>Skip</button>
      </span>
    </div>
  )
}
