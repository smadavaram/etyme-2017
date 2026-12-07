'use client'

import { useEffect, useState } from 'react'
import { usePageSection } from '@/components/page-section'
import { Chip, ErrorState, LoadingState, PageHead, RefusedState } from '@/components/ui'
import { readJson, isRefusal } from '@/lib/read-response'
import { PlanPanel } from '@/components/settings/plan-panel'
import { BillingPanel } from '@/components/settings/billing-panel'
import { centsWords, type BillingView } from '@/lib/money/pricing-flow'
import { formatDay } from '@/lib/format-date'

type Line = { id: string; description: string; amountCents: number }
type Note = { id: string; number: string; reason: string; amountCents: number; issuedAt: string }
type Inv = { id: string; number: string; periodStart: string; status: 'ISSUED' | 'PAID'; totalCents: number; dueAt: string; paidAt: string | null; payLinkUrl?: string | null; lines: Line[]; creditNotes: Note[] }
type Data = { billing: BillingView; invoices: Inv[]; mayBuy: boolean; taxNote: string; refundRule: string }

const day = (s: string) => formatDay(s)

/**
 * Settings → Plan & billing (decision 177): what Etyme bills this firm.
 * Invoices with their credit notes and pay links, the credits balance and
 * packages, flow fees and charges. Read by the Owner and Finance; an Admin
 * never sees money. Nothing here charges a card: every charge is a link.
 */
export default function PlanAndBillingPage() {
  const eyebrow = usePageSection('/dashboard/settings')
  const [d, setD] = useState<Data | null>(null)
  const [tick, setTick] = useState(0)
  const [refused, setRefused] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/settings/billing').then((res) => readJson<{ data: Data }>(res)).then((r) => setD(r.data))
      .catch((e: unknown) => { if (isRefusal(e)) setRefused((e as Error).message); else setError((e as Error)?.message || 'Billing could not be read. Try again.') })
  }, [tick])

  if (refused) return <RefusedState says={refused} />
  const open = d?.invoices.filter((i) => i.status === 'ISSUED') ?? []
  return (
    <div className="space-y-4" data-plan-billing>
      <PageHead eyebrow={eyebrow} title={<>Plan &amp; billing{d ? ` · ${d.invoices.length} invoices` : ''}</>}
        actions={<div className="flex gap-2"><Chip tone="passive">USD</Chip>{open.length > 0 && <Chip tone="attention">{open.length} to pay</Chip>}</div>} />
      {d?.mayBuy !== false && <PlanPanel />}
      {error ? <ErrorState says={error} /> : !d ? <LoadingState /> : (
        <>
          <div className="overflow-x-auto rounded-lg border border-etyme-rule bg-etyme-raised">
            <div className="px-4 py-2 text-[13px] font-medium">Invoices · {d.invoices.length}</div>
            {d.invoices.length === 0 ? <div className="px-4 pb-3 text-[13px] text-etyme-muted" data-no-invoices>No invoices yet</div> : (
              <table className="w-full text-[14px] tabular-nums" data-invoices>
                <thead><tr className="border-t border-etyme-rule text-left text-[12px] text-etyme-muted">
                  <th className="px-4 py-2 font-medium">Invoice</th><th className="hidden px-4 py-2 font-medium sm:table-cell">Due</th>
                  <th className="px-4 py-2 text-right font-medium">Total</th><th className="px-4 py-2 font-medium">Status</th>
                </tr></thead>
                <tbody>{d.invoices.map((i) => (
                  <tr key={i.id} className="border-t border-etyme-rule align-top" data-invoice={i.number}>
                    <td className="px-4 py-2"><span className="whitespace-nowrap">{i.number}</span>
                      {i.creditNotes.map((c) => <div key={c.id} className="text-[12px] text-etyme-muted" data-credit-note={c.number}>{c.number} · −{centsWords(c.amountCents)} · {c.reason}</div>)}
                    </td>
                    <td className="hidden px-4 py-2 sm:table-cell">{day(i.dueAt)}</td>
                    <td className="px-4 py-2 text-right">{centsWords(i.totalCents)}</td>
                    <td className="px-4 py-2">{i.status === 'PAID' ? <Chip tone="verified">Paid</Chip>
                      : i.payLinkUrl ? <a className="underline" href={i.payLinkUrl} target="_blank" rel="noreferrer">Pay</a> : <Chip tone="attention">Due</Chip>}</td>
                  </tr>
                ))}</tbody>
              </table>
            )}
            <div className="border-t border-etyme-rule px-4 py-2 text-[12px] text-etyme-muted">{d.taxNote} · {d.refundRule}</div>
          </div>
          <BillingPanel b={d.billing} part="billing" onChange={() => setTick((t) => t + 1)} />
        </>
      )}
    </div>
  )
}
