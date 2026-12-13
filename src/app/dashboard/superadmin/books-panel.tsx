'use client'

import { useEffect, useState } from 'react'
import { Chip, ErrorState, LoadingState, Panel } from '@/components/ui'
import { readJson } from '@/lib/read-response'
import { centsWords } from '@/lib/money/pricing-flow'

type Line = { line: string; cents: number }
type Group = { lines: Line[]; totalCents: number }
type Rec = { provider: string; gatewayMicros: number; invoiceMicros: number | null; varianceBp: number | null; flagged: boolean }
type Books = {
  month: string; closed: { lockedAt: string } | null
  report: { revenue: Group; costs: Group; liabilities: Group; netCents: number }
  entries: { id: string }[]; reconciliation: Rec[]
  margin: { actionClass: string; completedActions: number; costMicros: number; costShareBp: number | null; flagged: boolean }[]
}

const money = (c: number) => (c < 0 ? `−${centsWords(-c)}` : centsWords(c))
const usd = (micros: number) => money(Math.round(micros / 10_000))
const thisMonth = () => new Date().toISOString().slice(0, 7)

/**
 * Etyme's own books (decision 177), Superadmin only: the month's revenue
 * ledger as a report, the close with its lock, AI cost reconciliation (over
 * 2% flagged) and the AI margin report. Partner payouts stay on Payroll's
 * affiliate payout run. Nothing here moves money.
 */
export function BooksPanel() {
  const [month, setMonth] = useState(thisMonth)
  const [b, setB] = useState<Books | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    setB(null); setErr(null)
    fetch(`/api/superadmin/platform-books?month=${month}`).then((r) => readJson<{ data: Books }>(r)).then((r) => setB(r.data)).catch((e: Error) => setErr(e.message))
  }, [month, tick])

  async function close() {
    setMsg(null)
    try {
      await readJson(await fetch('/api/superadmin/platform-books', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ act: 'CLOSE', month }) }))
      setMsg(`${month} is closed.`); setTick((t) => t + 1)
    } catch (e) { setMsg((e as Error).message) }
  }

  const group = (title: string, g: Group) => (
    <tr className="border-t border-etyme-rule"><td className="px-4 py-2 font-medium">{title}</td>
      <td className="px-4 py-2 text-etyme-muted">{g.lines.map((l) => `${l.line} ${money(l.cents)}`).join(' · ') || '—'}</td>
      <td className="whitespace-nowrap px-4 py-2 text-right">{money(g.totalCents)}</td></tr>
  )

  return (
    <Panel title="Etyme’s books" subtitle="The revenue ledger, the month close, AI cost reconciliation and the AI margin. Partner payouts are on Payroll.">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <label className="sr-only" htmlFor="books-month">Month</label>
        <input id="books-month" type="month" value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)}
          className="rounded-md border border-etyme-rule bg-etyme-raised px-2 py-1 text-[14px]" />
        {b?.closed ? <Chip tone="verified">Closed</Chip> : b && <button type="button" className="btn-secondary" onClick={close} data-close-month>Close {month}</button>}
        {msg && <span role="status" className="text-[13px]">{msg}</span>}
      </div>
      {err ? <ErrorState says={err} /> : !b ? <LoadingState /> : (
        <div className="space-y-3" data-books>
          <div className="overflow-scroll-x"><table className="w-full text-[14px] tabular-nums"><tbody>
            {group('Revenue', b.report.revenue)}
            {group('Costs', b.report.costs)}
            {group('Liabilities', b.report.liabilities)}
            <tr className="border-t border-etyme-rule"><td className="px-4 py-2 font-medium">Net</td><td /><td className="whitespace-nowrap px-4 py-2 text-right font-medium">{money(b.report.netCents)}</td></tr>
          </tbody></table></div>
          <div className="overflow-scroll-x"><table className="w-full text-[14px] tabular-nums" data-reconciliation>
            <thead><tr className="text-left text-[12px] text-etyme-muted"><th className="px-4 py-1 font-medium">AI provider · {b.reconciliation.length}</th><th className="px-4 py-1 text-right font-medium">Metered</th><th className="px-4 py-1 text-right font-medium">Invoice</th><th className="px-4 py-1 font-medium">Variance</th></tr></thead>
            <tbody>{b.reconciliation.map((r) => (
              <tr key={r.provider} className="border-t border-etyme-rule"><td className="px-4 py-2">{r.provider}</td><td className="px-4 py-2 text-right">{usd(r.gatewayMicros)}</td>
                <td className="px-4 py-2 text-right">{r.invoiceMicros == null ? '—' : usd(r.invoiceMicros)}</td>
                <td className="px-4 py-2">{r.varianceBp == null ? <Chip tone="passive">No invoice</Chip> : <Chip tone={r.flagged ? 'danger' : 'verified'}>{(r.varianceBp / 100).toFixed(2)}%</Chip>}</td></tr>
            ))}</tbody>
          </table></div>
          <div className="overflow-scroll-x"><table className="w-full text-[14px] tabular-nums" data-ai-margin>
            <thead><tr className="text-left text-[12px] text-etyme-muted"><th className="px-4 py-1 font-medium">AI margin by kind · {b.margin.length}</th><th className="px-4 py-1 text-right font-medium">Actions</th><th className="px-4 py-1 text-right font-medium">Cost</th><th className="px-4 py-1 font-medium">Cost share of list</th></tr></thead>
            <tbody>{b.margin.map((r) => (
              <tr key={r.actionClass} className="border-t border-etyme-rule"><td className="px-4 py-2">{r.actionClass}</td><td className="px-4 py-2 text-right">{r.completedActions}</td><td className="px-4 py-2 text-right">{usd(r.costMicros)}</td>
                <td className="px-4 py-2">{r.costShareBp == null ? '—' : <Chip tone={r.flagged ? 'danger' : 'verified'}>{(r.costShareBp / 100).toFixed(1)}%</Chip>}</td></tr>
            ))}</tbody>
          </table></div>
        </div>
      )}
    </Panel>
  )
}
