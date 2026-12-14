'use client'

import { useCallback, useEffect, useState } from 'react'
import { Panel } from '@/components/ui'
import { Field, FormMessage, Input, SubmitButton } from '@/components/ui/form'
import { readJson } from '@/lib/read-response'
import { formatDay } from '@/lib/format-date'

type Plan = { tierKey: string; maxSeats: number; seatsInUse: number; grantedAt: string; says: string }
type View = { plan: Plan | null; mayRedeem: boolean }

/**
 * A lifetime plan bought on AppSumo, on Settings → Plan & billing (Pax,
 * 2026-12-13). A firm that has one sees its tier and seats in use. The firm's
 * Owner, with no plan yet, sees where to enter the code. Anyone else with no
 * plan sees nothing. No free days are said here: they are a direct-sale term.
 */
export function LifetimePanel() {
  const [view, setView] = useState<View | null>(null)
  const [code, setCode] = useState('')
  const [partner, setPartner] = useState('')
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const [refused, setRefused] = useState<string | null>(null)

  const load = useCallback(() => {
    fetch('/api/settings/billing/lifetime').then((r) => readJson<{ data: View }>(r)).then((r) => setView(r.data)).catch(() => setView(null))
  }, [])
  useEffect(load, [load])

  if (!view || (!view.plan && !view.mayRedeem)) return null

  async function redeem(e: React.FormEvent) {
    e.preventDefault()
    setSaved(null); setRefused(null); setPending(true)
    try {
      const r = await readJson<{ data: { says: string } }>(await fetch('/api/settings/billing/lifetime', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, partnerCode: partner }),
      }))
      setSaved(r.data.says); setCode(''); setPartner(''); load()
    } catch (err) { setRefused((err as Error).message) } finally { setPending(false) }
  }

  if (view.plan) {
    const p = view.plan
    return (
      <Panel title="Your lifetime plan" subtitle={p.says}>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-[14px] text-etyme-ink tabular-nums" data-lifetime-plan={p.tierKey}>
          <dt className="text-etyme-muted">Team seats in use</dt><dd data-lifetime-seats>{p.seatsInUse} of {p.maxSeats}</dd>
          <dt className="text-etyme-muted">Since</dt><dd>{formatDay(p.grantedAt)}</dd>
        </dl>
        {saved && <div className="mt-2" data-saved><FormMessage tone="ok">{saved}</FormMessage></div>}
      </Panel>
    )
  }

  return (
    <Panel title="Redeem an AppSumo code" subtitle="Bought Etyme on AppSumo? Enter your code here once, and your firm gets its lifetime plan.">
      <form onSubmit={redeem} className="grid gap-3 sm:grid-cols-2" data-lifetime-redeem>
        <Field label="Your AppSumo code">
          <Input value={code} onChange={(e) => setCode(e.target.value)} maxLength={80} autoComplete="off" spellCheck={false} />
        </Field>
        <Field label="Partner code (if a partner sent you)" help="Leave it blank if nobody referred you.">
          <Input value={partner} onChange={(e) => setPartner(e.target.value)} maxLength={80} autoComplete="off" spellCheck={false} />
        </Field>
        <div className="sm:col-span-2">
          <SubmitButton pending={pending} disabled={!code.trim()} whyDisabled="Enter your code first.">Redeem code</SubmitButton>
        </div>
      </form>
      {refused && <div className="mt-2" data-refused><FormMessage tone="error">{refused}</FormMessage></div>}
    </Panel>
  )
}
