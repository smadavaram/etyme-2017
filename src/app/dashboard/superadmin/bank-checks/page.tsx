'use client'

import { useCallback, useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { PageHead, Panel, LoadingState, RefusedState, ErrorState } from '@/components/ui'

/** The old bank checks report, for Etyme's staff only. Read only. */
interface Report {
  says: string
  held: number
}

export default function BankCheckReportPage() {
  const [data, setData] = useState<Report | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const load = useCallback(async () => {
    setErr(null)
    const res = await fetch('/api/superadmin/bank-checks')
    if (res.status === 403) {
      const body = await res.json().catch(() => ({}))
      setRefused(body.error?.message ?? "This report is for Etyme's staff only.")
      return
    }
    try {
      setData((await readJson(res)).data)
    } catch (e: any) {
      setErr(e.message)
    }
  }, [])
  useEffect(() => { load() }, [load])

  if (refused) return <RefusedState says={refused} />
  if (err) return <ErrorState says={err} action={{ label: 'Try again', onClick: load }} />
  if (!data) return <LoadingState />

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Superadmin"
        title="Old bank checks"
        subtitle="Read only. Nothing here changes any record."
      />
      <Panel title="The count" subtitle={data.says}>
        <p className="text-[14px] text-etyme-ink">
          {data.held} suppliers held once the per-customer bank rule goes on, until each customer checks again.
        </p>
      </Panel>
      <Panel title="Which suppliers">
        <p className="text-[14px] text-etyme-muted">
          Counts only. Each firm sees its own held suppliers in Payables.
        </p>
      </Panel>
    </div>
  )
}
