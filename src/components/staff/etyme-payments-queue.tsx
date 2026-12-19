'use client'

import { useCallback, useEffect, useState } from 'react'
import { Chip, EmptyState, ErrorState, IconAction, LoadingState, PageHead, Panel } from '@/components/ui'
import { readJson } from '@/lib/read-response'
import { centsWords } from '@/lib/money/pricing-flow'
import { formatDay } from '@/lib/format-date'

type Head = { id: string; number: string; firm: string; totalCents: number; currency: string; kind: string }
type Reported = Head & { reportReference: string | null; reportedAt: string | null; reportedByPersonId: string | null }
type Paid = Head & { paidAt: string | null; confirmedByPersonId: string | null }
type Refund = { id: string; status: 'REQUESTED' | 'APPROVED' | 'REFUSED'; amountCents: number; reason: string; at: string; requestedByPersonId: string; approvedByPersonId: string | null; invoice: (Head & { confirmedByPersonId?: string | null }) | null }
type Queue = { reported: Reported[]; paid: Paid[]; refunds: Refund[]; me: string }

const input = 'rounded-md border border-etyme-rule bg-etyme-raised px-2 py-1 text-[13px]'
const day = (s: string | null) => (s ? formatDay(new Date(s)) : '—')
const TONE = { REQUESTED: 'attention', APPROVED: 'verified', REFUSED: 'danger' } as const
const WORD = { REQUESTED: 'Waiting', APPROVED: 'Approved', REFUSED: 'Refused' } as const

/**
 * Etyme staff: payments firms reported on Etyme's invoices, confirmed
 * against the bank's proof or refused, and refunds asked for by one person
 * and decided by another (decision 189 rule 6). An approval is a credit note
 * against the original invoice; a month invoice's approval waits on a ruling.
 * Nothing here moves money. Drawn on its own page and on the Superadmin
 * page, where the staff walks open it (`embedded` drops the page heading).
 */
export function EtymePaymentsQueue({ embedded = false }: { embedded?: boolean }) {
  const [q, setQ] = useState<Queue | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [text, setText] = useState<Record<string, string>>({})
  const val = (k: string) => text[k] ?? ''
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setText((t) => ({ ...t, [k]: e.target.value }))

  const load = useCallback(() => {
    fetch('/api/billing/staff-payments').then((r) => readJson<{ data: Queue }>(r)).then((r) => setQ(r.data)).catch((e: Error) => setErr(e.message))
  }, [])
  useEffect(load, [load])

  async function act(body: Record<string, unknown>, done: string) {
    setMsg(null); setFailed(null)
    try {
      await readJson(await fetch('/api/billing/staff-payments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }))
      setMsg(done); load()
    } catch (e) { setFailed((e as Error).message) }
  }

  if (err) return <ErrorState says={err} />
  if (!q) return <LoadingState />
  const waiting = q.refunds.filter((r) => r.status === 'REQUESTED')
  const decided = q.refunds.filter((r) => r.status !== 'REQUESTED')
  const waitingOn = (invoiceId: string) => waiting.filter((r) => r.invoice?.id === invoiceId).length
  const refundRow = (r: Refund, actions: boolean) => (
    <tr key={r.id} className="border-t border-etyme-rule" data-refund-row={r.id}>
      <td className="px-3 py-2">{r.invoice?.number ?? '—'}</td><td className="px-3 py-2">{r.invoice?.firm ?? '—'}</td>
      <td className="px-3 py-2 text-right">{centsWords(r.amountCents)}</td><td className="px-3 py-2">{r.reason}</td>
      <td className="px-3 py-2"><Chip tone={TONE[r.status]}>{WORD[r.status]}</Chip></td>
      <td className="whitespace-nowrap px-3 py-2">
        {!actions ? null
          : r.invoice == null ? <Chip tone="danger">Invoice missing</Chip>
          : r.requestedByPersonId === q.me ? <Chip tone="passive">You asked</Chip>
          : r.invoice.confirmedByPersonId === q.me ? <Chip tone="passive">You recorded this payment</Chip>
          : <>
            {r.invoice.kind === 'SERVICE'
              ? <IconAction icon="check" label="Approve refund" onClick={() => void act({ act: 'APPROVE_REFUND', refundId: r.id }, `Refund approved. A credit note against ${r.invoice!.number} is issued.`)} />
              : <Chip tone="passive" title="A month invoice’s refund also moves the partner’s share and the paid-through month, which is not ruled yet.">Approval waits on a ruling</Chip>}
            <IconAction icon="close" tone="danger" label="Refuse refund" onClick={() => void act({ act: 'REFUSE_REFUND', refundId: r.id }, 'Refund refused.')} />
          </>}
      </td>
    </tr>
  )
  const none = (cols: number, says: string) => <tr><td colSpan={cols} className="px-3 py-3"><EmptyState says={says} /></td></tr>

  return (
    <div className="space-y-4" data-etyme-payments>
      {embedded ? <h2 className="text-[15px] font-medium">Payments to Etyme</h2> : <PageHead title="Payments to Etyme" />}
      {msg && <p role="status" className="text-[13px]" data-saved>{msg}</p>}
      {failed && <p role="alert" className="text-[13px] text-etyme-danger" data-refused>{failed}</p>}

      <Panel title={`Reported payments · ${q.reported.length}`}>
        <div className="overflow-scroll-x"><table className="w-full text-[14px] tabular-nums" data-reported>
          <thead><tr className="text-left text-[12px] text-etyme-muted"><th className="px-3 py-1 font-medium">Invoice</th><th className="px-3 py-1 font-medium">Firm</th><th className="px-3 py-1 text-right font-medium">Amount</th><th className="px-3 py-1 font-medium">Their reference</th><th className="px-3 py-1 font-medium">Bank proof</th><th className="px-3 py-1 font-medium">Reason to refuse</th><th className="px-3 py-1" /></tr></thead>
          <tbody>{q.reported.length === 0 && none(7, 'No payment reported')}{q.reported.map((x) => {
            const mine = x.reportedByPersonId === q.me
            return (
              <tr key={x.id} className="border-t border-etyme-rule" data-reported-row={x.number}>
                <td className="px-3 py-2">{x.number}</td><td className="px-3 py-2">{x.firm}</td>
                <td className="px-3 py-2 text-right">{centsWords(x.totalCents)}</td>
                <td className="px-3 py-2">{x.reportReference ?? '—'} <span className="text-etyme-muted">{day(x.reportedAt)}</span></td>
                <td className="px-3 py-2"><input aria-label={`Bank proof for ${x.number}`} className={input} value={val(`p-${x.id}`)} onChange={set(`p-${x.id}`)} /></td>
                <td className="px-3 py-2"><input aria-label={`Reason to refuse the report on ${x.number}`} className={input} value={val(`n-${x.id}`)} onChange={set(`n-${x.id}`)} /></td>
                <td className="whitespace-nowrap px-3 py-2">
                  {mine ? <Chip tone="passive">You reported it</Chip> : <>
                    <IconAction icon="check" label={`Confirm ${x.number} against the bank’s proof`} onClick={() => void act({ act: 'CONFIRM', invoiceId: x.id, bankProof: val(`p-${x.id}`), seen: 'REPORTED' }, `${x.number} is paid.`)} />
                    <IconAction icon="close" tone="danger" label={`Refuse the report on ${x.number}`} onClick={() => void act({ act: 'REFUSE_REPORT', invoiceId: x.id, reason: val(`n-${x.id}`) }, `The report on ${x.number} is refused.`)} />
                  </>}
                </td>
              </tr>
            )
          })}</tbody>
        </table></div>
      </Panel>

      <Panel title={`Refunds waiting · ${waiting.length}`}>
        <div className="overflow-scroll-x"><table className="w-full text-[14px] tabular-nums" data-refunds>
          <thead><tr className="text-left text-[12px] text-etyme-muted"><th className="px-3 py-1 font-medium">Invoice</th><th className="px-3 py-1 font-medium">Firm</th><th className="px-3 py-1 text-right font-medium">Refund</th><th className="px-3 py-1 font-medium">Reason</th><th className="px-3 py-1 font-medium">Status</th><th className="px-3 py-1" /></tr></thead>
          <tbody>{waiting.length === 0 && none(6, 'No refund waiting')}{waiting.map((r) => refundRow(r, true))}</tbody>
        </table></div>
      </Panel>

      {decided.length > 0 && (
        <Panel title={`Refunds decided · ${decided.length}`}>
          <div className="overflow-scroll-x"><table className="w-full text-[14px] tabular-nums" data-refunds-decided>
            <thead><tr className="text-left text-[12px] text-etyme-muted"><th className="px-3 py-1 font-medium">Invoice</th><th className="px-3 py-1 font-medium">Firm</th><th className="px-3 py-1 text-right font-medium">Refund</th><th className="px-3 py-1 font-medium">Reason</th><th className="px-3 py-1 font-medium">Status</th><th className="px-3 py-1" /></tr></thead>
            <tbody>{decided.map((r) => refundRow(r, false))}</tbody>
          </table></div>
        </Panel>
      )}

      <Panel title={`Paid invoices · ${q.paid.length}`}>
        <div className="overflow-scroll-x"><table className="w-full text-[14px] tabular-nums" data-paid>
          <thead><tr className="text-left text-[12px] text-etyme-muted"><th className="px-3 py-1 font-medium">Invoice</th><th className="px-3 py-1 font-medium">Firm</th><th className="px-3 py-1 text-right font-medium">Paid</th><th className="px-3 py-1 font-medium">Refund ($)</th><th className="px-3 py-1 font-medium">Reason</th><th className="px-3 py-1" /></tr></thead>
          <tbody>{q.paid.length === 0 && none(6, 'No paid invoice')}{q.paid.map((x) => (
            <tr key={x.id} className="border-t border-etyme-rule" data-paid-row={x.number}>
              <td className="px-3 py-2">{x.number}</td><td className="px-3 py-2">{x.firm}</td>
              <td className="px-3 py-2 text-right">{centsWords(x.totalCents)} <span className="text-etyme-muted">{day(x.paidAt)}</span></td>
              <td className="px-3 py-2"><input aria-label={`Refund amount for ${x.number}`} inputMode="decimal" className={`${input} w-24`} value={val(`a-${x.id}`)} onChange={set(`a-${x.id}`)} /></td>
              <td className="px-3 py-2"><input aria-label={`Refund reason for ${x.number}`} className={input} value={val(`r-${x.id}`)} onChange={set(`r-${x.id}`)} /></td>
              <td className="whitespace-nowrap px-3 py-2">{waitingOn(x.id) > 0 && <Chip tone="attention">Refund waiting</Chip>} <IconAction icon="refresh" label={`Ask for a refund of ${x.number}`} onClick={() => {
                const cents = /^\d+(\.\d{1,2})?$/.test(val(`a-${x.id}`).trim()) ? Math.round(Number(val(`a-${x.id}`)) * 100) : NaN
                void act({ act: 'REQUEST_REFUND', invoiceId: x.id, amountCents: cents, reason: val(`r-${x.id}`) }, 'Refund asked for. Another person approves it.')
              }} /></td>
            </tr>
          ))}</tbody>
        </table></div>
      </Panel>
    </div>
  )
}
