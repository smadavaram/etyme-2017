'use client'

import { useCallback, useEffect, useState } from 'react'
import { Chip, Panel } from '@/components/ui'
import { Field, FormMessage, Input, Select, SubmitButton } from '@/components/ui/form'
import { readJson, isRefusal } from '@/lib/read-response'
import { formatDay } from '@/lib/format-date'

type Row = { clientCompanyId: string; name: string; onEtyme: boolean; absorb: boolean; changedAt: string | null; reason: string | null }

/** The two answers to "who pays this client's fee", as the Owner reads them. */
export const WHO_PAYS = { US: 'We pay it', CLIENT: 'The client pays it' } as const

/**
 * Decision 189, rule 2, on Settings → Plan & billing: the Owner chooses,
 * client by client, whether the firm pays that client's 1% flow fee itself.
 * Every change keeps its reason on the record (ClientFeeAbsorbChange). Only
 * the Owner sees this panel: for any other seat the route refuses, and the
 * panel draws nothing rather than a refusal on a page they may read.
 */
export function AbsorbPanel() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [hidden, setHidden] = useState(false)
  const [client, setClient] = useState('')
  const [who, setWho] = useState<'' | keyof typeof WHO_PAYS>('')
  const [reason, setReason] = useState('')
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const [refused, setRefused] = useState<string | null>(null)

  const load = useCallback(() => {
    fetch('/api/settings/billing/absorb').then((r) => readJson<{ data: { clients: Row[] } }>(r)).then((r) => setRows(r.data.clients))
      .catch((e: unknown) => { if (isRefusal(e)) setHidden(true); else setRefused((e as Error)?.message || 'The client fee setting could not be read. Try again.') })
  }, [])
  useEffect(load, [load])

  if (hidden) return null

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaved(null); setRefused(null); setPending(true)
    try {
      const r = await readJson<{ data: { says: string } }>(await fetch('/api/settings/billing/absorb', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientCompanyId: client, absorb: who === '' ? null : who === 'US', reason }),
      }))
      setSaved(r.data.says); setReason(''); load()
    } catch (err) { setRefused((err as Error).message) } finally { setPending(false) }
  }

  return (
    <Panel title="Who pays each client’s fee" subtitle="The 1% flow fee on a client’s payments. The client pays it unless you choose to pay it yourself.">
      <div data-absorb>
        {!rows ? <p className="text-[13px] text-etyme-muted">Reading your clients…</p>
          : rows.length === 0 ? <p className="text-[13px] text-etyme-muted" data-no-clients>No client you bill on a contract yet</p>
          : (
            <div className="overflow-scroll-x"><table className="w-full text-[14px]" data-absorb-clients>
              <thead><tr className="text-left text-[12px] text-etyme-muted"><th className="py-1 pr-3 font-medium">Client</th><th className="py-1 pr-3 font-medium">Who pays</th><th className="hidden py-1 pr-3 font-medium sm:table-cell">Last change</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.clientCompanyId} className="border-t border-etyme-rule align-top" data-absorb-row={r.name}>
                  <td className="py-2 pr-3">{r.name}{!r.onEtyme && <> <Chip tone="passive">Not on Etyme · no fee</Chip></>}</td>
                  <td className="py-2 pr-3"><Chip tone={r.absorb ? 'attention' : 'passive'}>{r.absorb ? 'You pay' : 'Client pays'}</Chip></td>
                  <td className="hidden py-2 pr-3 text-[13px] text-etyme-muted sm:table-cell">{r.changedAt ? `${formatDay(r.changedAt)} · ${r.reason ?? ''}` : '—'}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        {rows && rows.length > 0 && (
          <form onSubmit={save} className="mt-3 grid gap-3 sm:grid-cols-3" data-absorb-form>
            <Field label="Client">
              <Select value={client} onChange={(e) => setClient(e.target.value)}>
                <option value="">Choose a client</option>
                {rows.map((r) => <option key={r.clientCompanyId} value={r.clientCompanyId}>{r.name}</option>)}
              </Select>
            </Field>
            <Field label="Who pays the fee">
              <Select value={who} onChange={(e) => setWho(e.target.value as typeof who)}>
                <option value="">Choose</option>
                <option value="US">{WHO_PAYS.US}</option>
                <option value="CLIENT">{WHO_PAYS.CLIENT}</option>
              </Select>
            </Field>
            <Field label="Reason for the change" help="Kept on the record with your name and the day.">
              <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
            </Field>
            <div className="sm:col-span-3">
              <SubmitButton pending={pending} disabled={!client || !who} whyDisabled="Choose the client and who pays.">Save who pays</SubmitButton>
            </div>
          </form>
        )}
        {saved && <div className="mt-2" data-saved><FormMessage tone="ok">{saved}</FormMessage></div>}
        {refused && <FormMessage tone="error">{refused}</FormMessage>}
      </div>
    </Panel>
  )
}
