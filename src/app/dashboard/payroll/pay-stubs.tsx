'use client'

import { useCallback, useEffect, useState } from 'react'
import { amount } from '@/lib/money-display'
import { plainDate } from '@/lib/plain-date'
import { Chip, IconAction } from '@/components/ui'

/** Said by the payroll page when a run releases the pay: the act that issues the stubs (docs/decisions/191). */
export const PAY_RELEASED = 'etyme:pay-released'

interface StubRow { id: string; personId: string; name: string; buyContractId: string; currency: string; hours: number; grossCents: number; issuedAt: string; bonus?: { label: string; reason: string } | null }
interface StubsView { period: { start: string; end: string; payOn: string } | null; periods: string[]; stubs: StubRow[]; totals: Record<string, number> }

/**
 * Pay stubs as issued for one written period, read from GET
 * /api/payroll/stubs. A stub is fixed once issued, so the row carries a
 * badge and no edit. The one act per row asks when final pay is due
 * (GET /api/payroll/final-pay), which gives a deadline only from a rule
 * confirmed with its source.
 */
export default function PayStubs() {
  const [view, setView] = useState<StubsView | null>(null)
  const [finalSaid, setFinalSaid] = useState<Record<string, string>>({})
  /** A final-pay answer that waits on how she left, per stub: the two answers are offered. */
  const [asksHow, setAsksHow] = useState<Record<string, boolean>>({})

  const load = useCallback((period?: string) => {
    fetch(`/api/payroll/stubs${period ? `?period=${period}` : ''}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => { if (b?.data) setView(b.data) })
      .catch(() => {})
  }, [])
  useEffect(() => { load() }, [load])
  // The stubs are written when the pay is released, so the section reads
  // again after the run (they are written a moment after it) and on return.
  useEffect(() => {
    const again = () => { load(); setTimeout(() => load(), 2500) }
    window.addEventListener(PAY_RELEASED, again)
    window.addEventListener('focus', again)
    return () => { window.removeEventListener(PAY_RELEASED, again); window.removeEventListener('focus', again) }
  }, [load])

  const askFinalPay = (s: StubRow, separation?: 'VOLUNTARY' | 'INVOLUNTARY') => {
    fetch(`/api/payroll/final-pay?buyContract=${encodeURIComponent(s.buyContractId)}&person=${encodeURIComponent(s.personId)}${separation ? `&separation=${separation}` : ''}`)
      .then((r) => r.json().catch(() => null))
      .then((b) => {
        const says = b?.data?.says ?? b?.error?.message ?? 'Final pay could not be read.'
        setFinalSaid((m) => ({ ...m, [s.id]: says }))
        setAsksHow((m) => ({ ...m, [s.id]: !separation && /resigned or was let go/.test(says) }))
      })
      .catch(() => {})
  }

  // No written period yet: nothing to show. A period picked
  // that holds no stubs keeps the section and its picker, and says so.
  if (!view || (view.periods.length === 0 && (!view.period || view.stubs.length === 0))) return null
  const totals = Object.entries(view.totals).map(([c, v]) => amount(v, c)).join(' · ')
  const picker = view.periods.length > 1 || (view.periods.length > 0 && view.stubs.length === 0)
  return (
    <section aria-label="Pay stubs" className="mb-6 rounded border border-etyme-rule bg-etyme-surface p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[13px] font-medium">
          {view.period
            ? <>Pay stubs · {plainDate(view.period.start)} to {plainDate(view.period.end)} · paid {plainDate(view.period.payOn)} · {view.stubs.length}{totals ? ` · ${totals}` : ''}</>
            : <>Pay stubs</>}
        </h2>
        {picker && (
          <select
            aria-label="Pay period"
            className="rounded border border-etyme-rule bg-white px-2 py-1 text-[12.5px]"
            value={view.period?.start ?? ''}
            onChange={(e) => load(e.target.value)}
          >
            {view.periods.map((p) => <option key={p} value={p}>{plainDate(p)}</option>)}
          </select>
        )}
      </div>
      {view.stubs.length === 0 ? (
        <p className="text-[12.5px] text-etyme-muted" data-no-stubs><Chip tone="passive">No stubs</Chip> No stub was issued for this period. Pick another period.</p>
      ) : (
      <table className="w-full text-[12.5px]">
        <thead>
          <tr className="text-left text-etyme-muted">
            <th className="py-1 font-normal">Person</th>
            <th className="py-1 text-right font-normal">Hours</th>
            <th className="py-1 text-right font-normal">Gross pay</th>
            <th className="py-1 font-normal">Status</th>
            <th className="py-1" />
          </tr>
        </thead>
        <tbody>
          {view.stubs.map((s) => (
            <tr key={s.id} className="border-t border-etyme-rule align-top">
              <td className="py-1">
                {s.name}
                {s.bonus && <span className="block text-etyme-muted" data-bonus-reason>{s.bonus.reason}</span>}
                {finalSaid[s.id] && <span role="status" className="block text-etyme-muted">{finalSaid[s.id]}</span>}
              </td>
              <td className="py-1 text-right tabular-nums">{s.hours.toFixed(2)}</td>
              <td className="py-1 text-right tabular-nums">{amount(s.grossCents, s.currency)}</td>
              <td className="py-1">
                <Chip tone="verified" title={`Issued ${plainDate(s.issuedAt.slice(0, 10))}`}>Issued</Chip>
                {s.bonus && <> <Chip tone="attention" title={s.bonus.label}>Bonus</Chip></>}
              </td>
              <td className="py-1 text-right">
                <IconAction icon="calendar" label="When is final pay due" onClick={() => askFinalPay(s)} />
                {asksHow[s.id] && <>
                  <IconAction icon="logout" label="She resigned" onClick={() => askFinalPay(s, 'VOLUNTARY')} />
                  <IconAction icon="block" label="She was let go" onClick={() => askFinalPay(s, 'INVOLUNTARY')} />
                </>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      )}
    </section>
  )
}
