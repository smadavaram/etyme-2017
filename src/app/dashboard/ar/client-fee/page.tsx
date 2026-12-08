'use client'

import { useEffect, useState } from 'react'
import { usePageSection } from '@/components/page-section'
import { Chip, EmptyState, ErrorState, LoadingState, PageHead, RefusedState } from '@/components/ui'
import { IconAction } from '@/components/ui/icon-action'
import { readJson, isRefusal } from '@/lib/read-response'
import { formatDay } from '@/lib/format-date'

type Row = { clientCompanyId: string; name: string; onEtyme: boolean; absorb: boolean; changedAt: string | null; reason: string | null }

/**
 * Who pays each client's 1% fee (decision 189, rule 2). The Owner's
 * setting, per client, every change ledgered with a reason. Status as
 * badges, actions as kit icons; no paragraph above the table.
 */
export default function ClientFeePage() {
  const eyebrow = usePageSection('/dashboard/ar')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [says, setSays] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    fetch('/api/settings/billing/absorb').then((r) => readJson<{ data: { clients: Row[] } }>(r)).then((r) => setRows(r.data.clients))
      .catch((e: unknown) => { if (isRefusal(e)) setRefused((e as Error).message); else setError((e as Error)?.message || 'The client fee setting could not be read. Try again.') })
  }, [tick])

  async function save(row: Row) {
    setSays(null); setFailed(null)
    try {
      const r = await fetch('/api/settings/billing/absorb', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clientCompanyId: row.clientCompanyId, absorb: !row.absorb, reason }) })
      const got = await readJson<{ data: { says: string } }>(r)
      setSays(got.data.says); setOpen(null); setReason(''); setTick((t) => t + 1)
    } catch (e) { setFailed((e as Error)?.message || 'Not saved. Try again.') }
  }

  if (refused) return <RefusedState says={refused} />
  const paying = rows?.filter((r) => r.absorb).length ?? 0
  return (
    <div className="mx-auto max-w-[1000px] space-y-4 px-4 py-6" data-client-fee>
      <PageHead eyebrow={eyebrow} title={<>Client fee{rows ? ` · ${rows.length} ${rows.length === 1 ? 'client' : 'clients'}` : ''}</>}
        actions={paying > 0 ? <Chip tone="attention">You pay {paying}</Chip> : undefined} />
      {says && <div className="text-[13px]" role="status" data-saved>{says}</div>}
      {failed && <div className="text-[13px] text-etyme-danger" role="alert" data-refused>{failed}</div>}
      {error ? <ErrorState says={error} /> : !rows ? <LoadingState /> : rows.length === 0 ? <EmptyState says="No clients on a contract yet" /> : (
        <div className="overflow-x-auto rounded-lg border border-etyme-rule bg-etyme-raised">
          <table className="w-full text-[14px]" data-client-fee-table>
            <thead><tr className="text-left text-[12px] text-etyme-muted">
              <th className="px-4 py-2 font-medium">Client</th><th className="px-4 py-2 font-medium">Who pays the 1%</th>
              <th className="hidden px-4 py-2 font-medium sm:table-cell">Changed</th><th className="px-4 py-2" />
            </tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.clientCompanyId} className="border-t border-etyme-rule align-top" data-client={r.name}>
                <td className="px-4 py-2">{r.name}</td>
                <td className="px-4 py-2">{!r.onEtyme && !r.absorb ? <Chip tone="passive" title="No client fee applies to a client not on Etyme">No fee</Chip>
                  : r.absorb ? <Chip tone="attention">You pay</Chip> : <Chip tone="verified">Client pays</Chip>}</td>
                <td className="hidden px-4 py-2 text-[13px] text-etyme-muted sm:table-cell" title={r.reason ?? undefined}>{r.changedAt ? formatDay(r.changedAt) : '—'}</td>
                <td className="px-4 py-2 text-right">
                  {open === r.clientCompanyId ? (
                    <span className="inline-flex items-center gap-1">
                      <input className="rounded border border-etyme-rule px-2 py-1 text-[13px]" placeholder="Reason (required)" aria-label="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} data-reason />
                      <IconAction icon="check" label={r.absorb ? 'Client pays its fee' : 'Pay this client’s fee'} onClick={() => save(r)} />
                      <IconAction icon="close" label="Cancel" tone="muted" onClick={() => { setOpen(null); setReason('') }} />
                    </span>
                  ) : (r.onEtyme || r.absorb) && (
                    <IconAction icon="swap" label={r.absorb ? 'Client pays its fee' : 'Pay this client’s fee'} onClick={() => { setOpen(r.clientCompanyId); setReason(''); setSays(null); setFailed(null) }} />
                  )}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  )
}
