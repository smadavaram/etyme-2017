'use client'

import { useEffect, useState } from 'react'
import { Chip, LoadingState, Panel } from '@/components/ui'
import { centsWords } from '@/lib/money/pricing-flow'

/**
 * The live switch per charge type (decision 169), off by default: no
 * payment link goes out until a person turns its type on, with a reason.
 * Below, the charges waiting: firm name, kind and amount (138).
 */
type Sw = { kind: string; label: string; live: boolean }
type Waiting = { id: string; firm: string; kind: string; amountCents: number; currency: string; status: string }
type View = { paymentKeySet: boolean; switches: Sw[]; waiting: Waiting[] }

export function BillingSwitchesPanel() {
  const [v, setV] = useState<View | null>(null)
  const [says, setSays] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    void fetch('/api/superadmin/billing').then(async (res) => {
      const body = await res.json().catch(() => ({}))
      if (!res.ok) setSays(body.error?.message ?? 'The switches did not load. Try again.')
      else setV(body.data)
    }).catch(() => setSays('The switches did not load. Try again.'))
  }, [tick])

  async function flip(s: Sw) {
    const reason = window.prompt(`Why switch ${s.label} ${s.live ? 'off' : 'on'}? Kept on the ledger.`)
    if (!reason) return
    const res = await fetch('/api/superadmin/billing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: s.kind, live: !s.live, reason }) })
    const body = await res.json().catch(() => ({}))
    setSays(res.ok ? body.data.says : body.error?.message ?? 'Not switched. Try again.')
    setTick((t) => t + 1)
  }

  return (
    <Panel title={<>Charges · switches {v ? <Chip tone={v.paymentKeySet ? 'verified' : 'attention'}>{v.paymentKeySet ? 'Payment key set' : 'No payment key: links not live'}</Chip> : null}</>}>
      {!v ? (says ? <p className="text-[13px]">{says}</p> : <LoadingState />) : (
        <div className="space-y-3" data-billing-switches>
          <ul className="grid gap-2 sm:grid-cols-2">
            {v.switches.map((s) => (
              <li key={s.kind} className="flex items-center justify-between rounded-md border border-etyme-rule px-3 py-2" data-switch={s.kind}>
                <span className="text-[14px]">{s.label}</span>
                <span className="flex items-center gap-2">
                  <Chip tone={s.live ? 'verified' : 'passive'}>{s.live ? 'On' : 'Off'}</Chip>
                  <button type="button" className="text-[13px] underline" onClick={() => flip(s)} data-approve={s.kind}>{s.live ? 'Switch off' : 'Approve'}</button>
                </span>
              </li>
            ))}
          </ul>
          {says && <p role="status" className="text-[13px]">{says}</p>}
          <div className="text-[13px] font-medium">Waiting · {v.waiting.length}</div>
          {v.waiting.length > 0 && (
            <div className="overflow-scroll-x"><table className="w-full text-[13px] tabular-nums"><tbody>{v.waiting.map((w) => (
              <tr key={w.id} className="border-t border-etyme-rule"><td className="py-1">{w.firm}</td><td className="py-1">{w.kind}</td><td className="py-1 text-right">{centsWords(w.amountCents, w.currency)}</td></tr>
            ))}</tbody></table></div>
          )}
        </div>
      )}
    </Panel>
  )
}
