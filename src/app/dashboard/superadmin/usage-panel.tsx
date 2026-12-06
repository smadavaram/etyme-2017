'use client'

import { useEffect, useState } from 'react'
import { Chip, LoadingState, Panel } from '@/components/ui'
import { costWords, monthOf, monthWords, type StaffUsageLine } from '@/lib/usage/tenant-usage'
import { dollars } from '@/components/settings/plan-words'

/**
 * Usage per firm (records 160, 138): what each firm's work cost Etyme this
 * month beside the subscription money recorded for it, from GET
 * /api/superadmin/usage. Totals only: a firm's name and five figures, never
 * a person or a record. Where no payment is recorded the cell says so.
 */
export function UsagePanel() {
  const [month, setMonth] = useState(() => monthOf(new Date()))
  const [rows, setRows] = useState<StaffUsageLine[] | null>(null)
  const [says, setSays] = useState<string | null>(null)
  useEffect(() => {
    setRows(null); setSays(null)
    void fetch(`/api/superadmin/usage?month=${month}`).then(async (res) => {
      const body = await res.json().catch(() => ({}))
      if (!res.ok) setSays(body.error?.message ?? 'The list did not load. Try again.')
      else setRows(body.data.rows)
    }).catch(() => setSays('The list did not load. Try again.'))
  }, [month])
  return (
    <Panel title={`Usage per firm · ${monthWords(month)}`}>
      <div className="mb-3 flex items-center gap-3">
        <Chip tone="passive">Not billed</Chip>
        <label className="sr-only" htmlFor="staff-usage-month">Month</label>
        <input id="staff-usage-month" type="month" value={month} max={monthOf(new Date())}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
          className="rounded-md border border-etyme-rule bg-etyme-raised px-2 py-1 text-[14px] text-etyme-ink" />
      </div>
      {says ? <p className="text-[14px] text-etyme-danger">{says}</p> : !rows ? <LoadingState compact /> : rows.length === 0 ? (
        <p className="text-[14px] text-etyme-muted">No firm caused a cost this month.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[14px] text-etyme-ink tabular-nums">
            <thead>
              <tr className="border-b border-etyme-rule text-left text-[12px] text-etyme-muted">
                <th className="py-2 pr-4 font-medium">Firm</th>
                <th className="py-2 pr-4 text-right font-medium">Model calls</th>
                <th className="py-2 pr-4 text-right font-medium">Emails sent</th>
                <th className="py-2 pr-4 text-right font-medium">Cost to Etyme</th>
                <th className="py-2 text-right font-medium">Money recorded</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.companyId} className="border-b border-etyme-rule last:border-0">
                  <td className="py-2 pr-4">{r.name}</td>
                  <td className="py-2 pr-4 text-right">{r.modelCalls}</td>
                  <td className="py-2 pr-4 text-right">{r.emailsSent}</td>
                  <td className="py-2 pr-4 text-right">
                    {costWords(r.costMicros)}{r.unpriced > 0 ? <> <Chip tone="attention">{r.unpriced} no price set</Chip></> : null}
                  </td>
                  <td className="py-2 text-right">{r.receivedCents == null ? <Chip tone="passive">Not recorded</Chip> : dollars(r.receivedCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}
