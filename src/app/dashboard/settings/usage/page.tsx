'use client'

import { useEffect, useState } from 'react'
import { usePageSection } from '@/components/page-section'
import { Chip, ErrorState, LoadingState, PageHead, RefusedState } from '@/components/ui'
import { readJson, isRefusal } from '@/lib/read-response'
import { bytesWords, costWords, monthOf, monthWords, type TenantUsage } from '@/lib/usage/tenant-usage'
import { BillingPanel } from '@/components/settings/billing-panel'
import type { BillingView } from '@/lib/money/pricing-flow'

/**
 * Settings → Usage (record 160): the firm's own work this month by kind,
 * and what it cost Etyme, read from the ledgers by GET /api/settings/usage.
 * The Owner's alone. A one-line heading with the total, then the table
 * (record 159: no paragraph above it). Nothing here is a price and nothing
 * is charged: the badge says "Not billed".
 */
export default function UsagePage() {
  const eyebrow = usePageSection('/dashboard/settings')
  const [month, setMonth] = useState(() => monthOf(new Date()))
  const [u, setU] = useState<TenantUsage | null>(null)
  const [b, setB] = useState<BillingView | null>(null)
  const [tick, setTick] = useState(0)
  const [refused, setRefused] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setU(null); setError(null)
    fetch(`/api/settings/usage?month=${month}`).then((res) => readJson<{ data: TenantUsage; billing?: BillingView }>(res))
      .then((r) => { setU(r.data); setB(r.billing ?? null) })
      .catch((e: unknown) => { if (isRefusal(e)) setRefused((e as Error).message); else setError((e as Error)?.message || 'Usage could not be read. Try again.') })
  }, [month, tick])

  if (refused) return <RefusedState says={refused} />
  return (
    <div className="space-y-4">
      <PageHead
        eyebrow={eyebrow}
        title={<>Usage · {monthWords(month)}{u ? ` · ${costWords(u.totalMicros)}` : ''}</>}
        actions={
          <div className="flex items-center gap-3">
            <Chip tone="passive">Not billed</Chip>
            {u && u.unpriced > 0 ? <Chip tone="attention" title="Calls with no price set are left out of the total.">{u.unpriced} unpriced</Chip> : null}
            <label className="sr-only" htmlFor="usage-month">Month</label>
            <input id="usage-month" type="month" value={month} max={monthOf(new Date())}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
              className="rounded-md border border-etyme-rule bg-etyme-raised px-2 py-1 text-[14px] text-etyme-ink" />
          </div>
        }
      />
      {error ? <ErrorState says={error} /> : !u ? <LoadingState /> : (
        <div className="overflow-x-auto rounded-lg border border-etyme-rule bg-etyme-raised">
          <table className="w-full text-[14px] text-etyme-ink tabular-nums">
            <thead>
              <tr className="border-b border-etyme-rule text-left text-[12px] text-etyme-muted">
                <th className="px-4 py-2 font-medium">Kind</th>
                <th className="px-4 py-2 text-right font-medium">Actions</th>
                <th className="hidden px-4 py-2 text-right font-medium sm:table-cell">Model units</th>
                <th className="px-4 py-2 text-right font-medium">Cost to Etyme</th>
              </tr>
            </thead>
            <tbody>
              {u.rows.map((r) => (
                <tr key={r.key} className="border-b border-etyme-rule last:border-0">
                  <td className="px-4 py-2">{r.label}{r.bytes != null && r.actions > 0 ? <span className="text-etyme-muted"> · {bytesWords(r.bytes)}</span> : null}</td>
                  <td className="px-4 py-2 text-right">{r.actions.toLocaleString('en-US')}</td>
                  <td className="hidden px-4 py-2 text-right sm:table-cell">{r.tokens == null ? '—' : r.tokens.toLocaleString('en-US')}</td>
                  <td className="px-4 py-2 text-right">
                    {r.costMicros == null ? <Chip tone="passive">Not recorded yet</Chip>
                      : r.unpriced > 0 && r.costMicros === 0 ? <Chip tone="attention">No price set</Chip>
                      : costWords(r.costMicros)}
                    {r.unpriced > 0 && r.costMicros !== 0 && r.costMicros != null ? <> <Chip tone="attention">{r.unpriced} no price set</Chip></> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {b && <BillingPanel b={b} part="usage" onChange={() => setTick((t) => t + 1)} />}
    </div>
  )
}
