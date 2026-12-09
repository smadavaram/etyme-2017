'use client'

import { useCallback, useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { Lbl, FormMessage } from '@/components/ui'
import { ExaminePaper, type ExamineRow } from '@/app/dashboard/documents/examine'
import { supplierPapersToCheck } from './papers-to-check'

type Row = ExamineRow & { status: string; subjectId: string; examinedAt?: string | null }

/**
 * Supplier papers to check: the certificate a supplier filed, and a
 * Check button that opens the same look Paperwork uses
 * (`POST /api/documents/:id/examine`). Draws nothing when nothing waits.
 */
export function SupplierPapersToCheck({ companyId }: { companyId: string | null }) {
  const [rows, setRows] = useState<Row[]>([])
  const [checking, setChecking] = useState<Row | null>(null)
  const [said, setSaid] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await fetch('/api/documents?view=instances')
    if (!res.ok) { setRows([]); return }
    const body = await readJson(res)
    setRows(supplierPapersToCheck((body?.data?.instances ?? []) as Row[], companyId))
  }, [companyId])

  useEffect(() => { load().catch(() => setRows([])) }, [load])

  if (rows.length === 0 && !said) return null
  return (
    <section className="panel space-y-2" aria-labelledby="supplier-papers-to-check">
      <h2 id="supplier-papers-to-check"><Lbl>Supplier papers to check · {rows.length}</Lbl></h2>
      {said && <FormMessage tone="ok">{said}</FormMessage>}
      <ul className="divide-y divide-etyme-rule">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13px]">
            <span className="text-etyme-ink">{r.template.name}</span>
            <span className="text-etyme-muted">{r.subject}</span>
            <button type="button" className="btn-secondary" onClick={() => setChecking(r)}>
              Check {r.template.name}
            </button>
          </li>
        ))}
      </ul>
      {checking && (
        <ExaminePaper
          row={checking}
          onClose={() => setChecking(null)}
          onDone={async (says) => { setChecking(null); setSaid(says); await load() }}
        />
      )}
    </section>
  )
}
