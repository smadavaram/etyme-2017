'use client'

import { useState } from 'react'
import { Chip } from '@/components/ui'
import { readJson } from '@/lib/read-response'
import { centsWords, KIND_SAYS, LINK_STATE_SAYS, PRICING, type ChargeKind } from '@/lib/money/pricing-flow'
import type { BillingView } from '@/lib/money/pricing-flow'

/**
 * Decision 169 on the Owner's usage page: credits, seats today, the draws by
 * the model that served them, and every charge with its link. Short lines and
 * badges (159, 166); no paragraph above a table. A link is shown only once it
 * was issued; a charge waiting for Etyme says so and offers nothing to pay.
 */
type Charge = BillingView['charges'][number]
const TONE: Record<string, 'passive' | 'attention' | 'verified'> = { NOT_LIVE: 'passive', AWAITING_APPROVAL: 'attention', LINK_ISSUED: 'attention', PAID: 'verified', VOID: 'passive' }
const randomKey = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36)

export function BillingPanel({ b, onChange }: { b: BillingView; onChange: () => void }) {
  const [dollars, setDollars] = useState(String(PRICING.creditMinimumCents / 100))
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string; link?: string | null } | null>(null)
  const [busy, setBusy] = useState(false)

  async function buy() {
    setBusy(true); setMsg(null)
    try {
      const cents = Math.round(Number(dollars) * 100)
      const d = (await readJson(await fetch('/api/settings/billing/credits', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cents, key: randomKey() }) }))).data as { says: string; linkUrl: string | null }
      setMsg({ tone: 'ok', text: d.says, link: d.linkUrl })
      onChange()
    } catch (e) { setMsg({ tone: 'error', text: (e as Error).message }) } finally { setBusy(false) }
  }

  return (
    <section className="space-y-4" id="credits" aria-label="Charges and credits" data-billing>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-etyme-rule bg-etyme-raised p-4" data-credit-balance>
          <div className="text-[12px] text-etyme-muted">Credits left</div>
          <div className="text-[24px] font-semibold tabular-nums">{centsWords(b.balanceCents)}</div>
          {b.balanceCents <= 0 && <Chip tone="attention">Empty: agents on Etyme’s AI are stopped</Chip>}
        </div>
        <div className="rounded-lg border border-etyme-rule bg-etyme-raised p-4" data-credit-draws>
          <div className="text-[12px] text-etyme-muted">Drawn this month</div>
          <div className="text-[24px] font-semibold tabular-nums">{centsWords(b.drawsThisMonth.cents)}</div>
          <div className="text-[12px] text-etyme-muted">{b.drawsThisMonth.actions} actions · at cost until rates are published</div>
        </div>
        <div className="rounded-lg border border-etyme-rule bg-etyme-raised p-4" data-seats>
          <div className="text-[12px] text-etyme-muted">Team seats today</div>
          <div className="text-[24px] font-semibold tabular-nums">{b.seatsToday}</div>
          <div className="text-[12px] text-etyme-muted">{centsWords(PRICING.seatCentsPerMonth)} each a month after {PRICING.freeDays} free days · workers never</div>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-2 rounded-lg border border-etyme-rule bg-etyme-raised p-4">
        <label className="text-[13px] text-etyme-muted" htmlFor="credit-dollars">Buy credits ($)</label>
        <input id="credit-dollars" inputMode="decimal" value={dollars} onChange={(e) => setDollars(e.target.value)}
          className="w-28 rounded-md border border-etyme-rule bg-etyme-surface px-2 py-1 text-[14px] tabular-nums" />
        <button type="button" onClick={buy} disabled={busy} className="btn-primary" data-buy-credits>{busy ? 'Recording…' : 'Buy credits'}</button>
        <span className="text-[12px] text-etyme-muted">Minimum {centsWords(PRICING.creditMinimumCents)} · paid by link · no card kept</span>
        {msg && <p role="status" data-credit-msg className={`w-full text-[13px] ${msg.tone === 'error' ? 'text-etyme-danger' : 'text-etyme-ink'}`}>{msg.text}{msg.link && <> <a className="underline" href={msg.link} target="_blank" rel="noreferrer">Pay now</a></>}</p>}
      </div>

      {b.drawsThisMonth.byModel.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-etyme-rule bg-etyme-raised">
          <div className="px-4 py-2 text-[13px] font-medium">Draws by model · {b.drawsThisMonth.byModel.length}</div>
          <table className="w-full text-[14px] tabular-nums" data-draws-by-model>
            <tbody>{b.drawsThisMonth.byModel.map((m) => (
              <tr key={m.model} className="border-t border-etyme-rule"><td className="px-4 py-2">{m.model}</td><td className="px-4 py-2 text-right">{m.actions}</td><td className="px-4 py-2 text-right">{centsWords(m.cents)}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-etyme-rule bg-etyme-raised">
        <div className="px-4 py-2 text-[13px] font-medium">Charges · {b.charges.length}</div>
        {b.charges.length === 0 ? <div className="px-4 pb-3 text-[13px] text-etyme-muted" data-no-charges>No charges yet</div> : (
          <table className="w-full text-[14px] tabular-nums" data-charges>
            <thead><tr className="border-t border-etyme-rule text-left text-[12px] text-etyme-muted">
              <th className="px-4 py-2 font-medium">What</th><th className="px-4 py-2 text-right font-medium">Amount</th><th className="px-4 py-2 font-medium">Status</th><th className="px-4 py-2 font-medium"><span className="sr-only">Pay</span></th>
            </tr></thead>
            <tbody>{b.charges.map((c: Charge) => (
              <tr key={c.id} className="border-t border-etyme-rule" data-charge={c.status}>
                <td className="px-4 py-2">{KIND_SAYS[c.kind as ChargeKind] ?? c.kind}</td>
                <td className="px-4 py-2 text-right">{centsWords(c.amountCents, c.currency)}</td>
                <td className="px-4 py-2"><Chip tone={TONE[c.status] ?? 'passive'}>{LINK_STATE_SAYS[c.status as keyof typeof LINK_STATE_SAYS] ?? c.status}</Chip></td>
                <td className="px-4 py-2">{c.linkUrl ? <a className="underline" href={c.linkUrl} target="_blank" rel="noreferrer">Pay</a> : null}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </section>
  )
}
