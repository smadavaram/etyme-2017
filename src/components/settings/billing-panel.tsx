'use client'

import { useState } from 'react'
import { Chip } from '@/components/ui'
import { readJson } from '@/lib/read-response'
import { centsWords, KIND_SAYS, LINK_STATE_SAYS, PACKAGES, PRICING, seatTierWords, type ChargeKind, type PackageKey, type CapBar } from '@/lib/money/pricing-flow'
import type { BillingView } from '@/lib/money/pricing-flow'

/**
 * Decision 175 on the Owner's usage page: credits and the packages that buy
 * them, each person's day and week against their AI caps, seats today, the
 * flow fees by split, and every charge with its link. Short lines and badges
 * (159, 166); no paragraph above a table. A link is shown only once it was
 * issued; a charge waiting for Etyme says so and offers nothing to pay.
 */
type Charge = BillingView['charges'][number]
const TONE: Record<string, 'passive' | 'attention' | 'verified'> = { NOT_LIVE: 'passive', AWAITING_APPROVAL: 'attention', LINK_ISSUED: 'attention', ON_STATEMENT: 'attention', PAID: 'verified', VOID: 'passive' }
const randomKey = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36)
const n = (v: number) => v.toLocaleString('en-US')

function Bar({ b, label }: { b: CapBar; label: string }) {
  return (
    <div className="min-w-[140px]" data-cap-bar={label}>
      <div className="flex justify-between text-[12px] text-etyme-muted"><span>{label}</span><span className="tabular-nums">{n(b.used)} / {n(b.limit)}</span></div>
      <div className="mt-1 h-2 rounded bg-etyme-sunk" role="progressbar" aria-valuemin={0} aria-valuemax={b.limit} aria-valuenow={b.used} aria-label={`${label}: ${b.used} of ${b.limit} credits`}>
        <div className={`h-2 rounded ${b.alert ? 'bg-etyme-attention' : 'bg-etyme-action'}`} style={{ width: `${b.shareBp / 100}%` }} />
      </div>
    </div>
  )
}

export function BillingPanel({ b, onChange, part }: { b: BillingView; onChange: () => void; part?: 'billing' | 'usage' }) {
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string; link?: string | null } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  async function buy(packageKey: PackageKey) {
    setBusy(packageKey); setMsg(null)
    try {
      const d = (await readJson(await fetch('/api/settings/billing/credits', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ packageKey, key: randomKey() }) }))).data as { says: string; linkUrl: string | null }
      setMsg({ tone: 'ok', text: d.says, link: d.linkUrl })
      onChange()
    } catch (e) { setMsg({ tone: 'error', text: (e as Error).message }) } finally { setBusy(null) }
  }

  async function lift(personId: string) {
    setBusy(personId); setMsg(null)
    try {
      const d = (await readJson(await fetch('/api/settings/billing/caps', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ act: 'LIFT', personId }) }))).data as { says: string }
      setMsg({ tone: 'ok', text: d.says })
      onChange()
    } catch (e) { setMsg({ tone: 'error', text: (e as Error).message }) } finally { setBusy(null) }
  }

  return (
    <section className="space-y-4" id="credits" aria-label="Charges and credits" data-billing>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-etyme-rule bg-etyme-raised p-4" data-credit-balance>
          <div className="text-[12px] text-etyme-muted">Credits left</div>
          <div className="text-[24px] font-semibold tabular-nums">{n(b.balanceCredits)}</div>
          {b.balanceCredits <= 0 && <Chip tone="attention">Empty: agents on Etyme’s AI are stopped</Chip>}
          {b.caps.trial && <Chip tone="passive">Trial: 25 a day, 100 a week</Chip>}
        </div>
        <div className="rounded-lg border border-etyme-rule bg-etyme-raised p-4" data-credit-draws>
          <div className="text-[12px] text-etyme-muted">Drawn this month</div>
          <div className="text-[24px] font-semibold tabular-nums">{n(b.drawsThisMonth.credits)}</div>
          <div className="text-[12px] text-etyme-muted">{b.drawsThisMonth.actions} finished actions · Quick 1 · Work 4 · Deep 16</div>
        </div>
        <div className="rounded-lg border border-etyme-rule bg-etyme-raised p-4" data-seats>
          <div className="text-[12px] text-etyme-muted">Team seats today</div>
          <div className="text-[24px] font-semibold tabular-nums">{b.seatsToday}</div>
          <div className="text-[12px] text-etyme-muted">{b.lifetime
            ? <>Lifetime plan · up to {b.lifetime.maxSeats} team seats · workers never</>
            : <>{seatTierWords(b.seatsToday)} after {PRICING.freeDays} free days · workers never</>}</div>
        </div>
      </div>

      {part !== 'usage' && (<>
      <div className="rounded-lg border border-etyme-rule bg-etyme-raised p-4" data-packages>
        <div className="text-[13px] font-medium">Buy a package · paid by link · no card kept · credits never expire</div>
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.keys(PACKAGES) as PackageKey[]).map((k) => (
            <button key={k} type="button" onClick={() => buy(k)} disabled={busy !== null} className={k === 'GROWTH' ? 'btn-primary' : 'btn-secondary'} data-buy-package={k}>
              {busy === k ? 'Recording…' : `${PACKAGES[k].name} · ${n(PACKAGES[k].credits)} for ${centsWords(PACKAGES[k].cents)}`}
            </button>
          ))}
        </div>
        {msg && <p role="status" data-credit-msg className={`mt-2 text-[13px] ${msg.tone === 'error' ? 'text-etyme-danger' : 'text-etyme-ink'}`}>{msg.text}{msg.link && <> <a className="underline" href={msg.link} target="_blank" rel="noreferrer">Pay now</a></>}</p>}
      </div>
      </>)}

      {part !== 'billing' && (<>
      <div className="overflow-x-auto rounded-lg border border-etyme-rule bg-etyme-raised" data-caps>
        <div className="flex flex-wrap items-center gap-3 px-4 py-2">
          <span className="text-[13px] font-medium">AI limits today · {b.caps.people.length}</span>
          <Bar b={b.caps.tenantDay} label="Firm today" />
          <span className="text-[12px] text-etyme-muted">Resets at midnight · weeks from Monday · {b.caps.tz}</span>
        </div>
        {b.caps.people.length > 0 && (
          <table className="w-full text-[14px]" data-cap-people>
            <tbody>{b.caps.people.map((p) => (
              <tr key={p.personId} className="border-t border-etyme-rule" data-cap-person={p.personId}>
                <td className="px-4 py-2">{p.name}</td>
                <td className="px-4 py-2"><Bar b={p.day} label="Today" /></td>
                <td className="px-4 py-2"><Bar b={p.week} label="This week" /></td>
                <td className="px-4 py-2 text-right">{p.liftedToday
                  ? <Chip tone="verified">Lifted today</Chip>
                  : <button type="button" className="btn-secondary" disabled={busy !== null} onClick={() => lift(p.personId)} data-lift={p.personId}>Lift for today</button>}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      </>)}

      {part !== 'usage' && (<>
      {b.flowByRate.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-etyme-rule bg-etyme-raised">
          <div className="px-4 py-2 text-[13px] font-medium">Flow fees by split · {b.flowByRate.length}</div>
          <table className="w-full text-[14px] tabular-nums" data-flow-by-rate>
            <tbody>{b.flowByRate.map((f) => (
              <tr key={`${f.kind}-${f.rateBp}`} className="border-t border-etyme-rule">
                <td className="px-4 py-2">{KIND_SAYS[f.kind as ChargeKind] ?? f.kind}</td>
                <td className="px-4 py-2">{f.rateBp / 100}%</td>
                <td className="px-4 py-2 text-right">{f.count}</td>
                <td className="px-4 py-2 text-right">{centsWords(f.cents)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      </>)}

      {part !== 'billing' && (<>
      {b.drawsThisMonth.byClass.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-etyme-rule bg-etyme-raised">
          <div className="px-4 py-2 text-[13px] font-medium">Draws by kind of action · {b.drawsThisMonth.byClass.length}</div>
          <table className="w-full text-[14px] tabular-nums" data-draws-by-class>
            <tbody>{b.drawsThisMonth.byClass.map((c) => (
              <tr key={c.actionClass} className="border-t border-etyme-rule"><td className="px-4 py-2">{c.actionClass}</td><td className="px-4 py-2 text-right">{c.actions}</td><td className="px-4 py-2 text-right">{n(c.credits)} credits</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}

      {b.drawsThisMonth.byModel.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-etyme-rule bg-etyme-raised">
          <div className="px-4 py-2 text-[13px] font-medium">Draws by model · {b.drawsThisMonth.byModel.length}</div>
          <table className="w-full text-[14px] tabular-nums" data-draws-by-model>
            <tbody>{b.drawsThisMonth.byModel.map((m) => (
              <tr key={m.model} className="border-t border-etyme-rule"><td className="px-4 py-2">{m.model}</td><td className="px-4 py-2 text-right">{m.actions}</td><td className="px-4 py-2 text-right">{n(m.credits)} credits</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}

      </>)}
      {part !== 'usage' && (<>
      <div className="overflow-x-auto rounded-lg border border-etyme-rule bg-etyme-raised">
        <div className="px-4 py-2 text-[13px] font-medium">Charges · {b.charges.length}</div>
        {b.charges.length === 0 ? <div className="px-4 pb-3 text-[13px] text-etyme-muted" data-no-charges>No charges yet</div> : (
          <table className="w-full text-[14px] tabular-nums" data-charges>
            <thead><tr className="border-t border-etyme-rule text-left text-[12px] text-etyme-muted">
              <th className="px-4 py-2 font-medium">What</th><th className="px-4 py-2 text-right font-medium">Amount</th><th className="px-4 py-2 font-medium">Status</th><th className="px-4 py-2 font-medium"><span className="sr-only">Pay</span></th>
            </tr></thead>
            <tbody>{b.charges.map((c: Charge) => (
              <tr key={c.id} className="border-t border-etyme-rule" data-charge={c.status}>
                <td className="px-4 py-2">{KIND_SAYS[c.kind as ChargeKind] ?? c.kind}{c.rateBp ? ` · ${c.rateBp / 100}%` : ''}</td>
                <td className="px-4 py-2 text-right">{centsWords(c.amountCents, c.currency)}</td>
                <td className="px-4 py-2"><Chip tone={TONE[c.status] ?? 'passive'}>{LINK_STATE_SAYS[c.status as keyof typeof LINK_STATE_SAYS] ?? c.status}</Chip></td>
                <td className="px-4 py-2">{c.linkUrl ? <a className="underline" href={c.linkUrl} target="_blank" rel="noreferrer">Pay</a> : null}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      </>)}
    </section>
  )
}
