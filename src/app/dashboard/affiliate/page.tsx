'use client'

import { useEffect, useState } from 'react'
import { Chip, ErrorState, LoadingState, PageHead } from '@/components/ui'
import { centsWords } from '@/lib/money/pricing-flow'
import { AFFILIATE_TERMS } from '@/lib/money/affiliate-commission'

/**
 * Your affiliate earnings (decision 169): the firms you referred, by name,
 * what each earned you, and your statements. Referral track (decision 176): 30% of the profit a firm makes Etyme
 * for its first 24 months, then 15% while active; paid out at $50 or more, after a
 * person approves the payout. Never a firm's contractors, rates or margin.
 */
type View = {
  affiliate: { name: string; code: string; status: string }
  referrals: { tenantName: string; activatedAt: string; monthFromActivation: number | null; earnedCents: number }[]
  statements: { month: string; netCents: number }[]
  totalEarnedCents: number
}

export default function AffiliatePage() {
  const [v, setV] = useState<View | null | undefined>(undefined)
  const [says, setSays] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    void fetch('/api/affiliate/me').then(async (res) => {
      const body = await res.json().catch(() => ({}))
      if (!res.ok) setError(body.error?.message ?? 'Your earnings did not load. Try again.')
      else { setV(body.data); setSays(body.says ?? null) }
    }).catch(() => setError('Your earnings did not load. Try again.'))
  }, [])
  if (error) return <ErrorState says={error} />
  if (v === undefined) return <LoadingState />
  if (v === null) return <div className="space-y-3"><PageHead eyebrow="You" title="Affiliate earnings" /><p className="text-[14px]">{says}</p></div>
  return (
    <div className="space-y-4" data-affiliate>
      <PageHead eyebrow="You" title={<>Affiliate earnings · {centsWords(v.totalEarnedCents)}</>} actions={<Chip tone="passive">Code {v.affiliate.code}</Chip>} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-etyme-rule bg-etyme-raised p-4"><div className="text-[12px] text-etyme-muted">Months 1–{AFFILIATE_TERMS.firstYearMonths} · of profit</div><div className="text-[22px] font-semibold">{AFFILIATE_TERMS.firstYearBp / 100}%</div></div>
        <div className="rounded-lg border border-etyme-rule bg-etyme-raised p-4"><div className="text-[12px] text-etyme-muted">After that</div><div className="text-[22px] font-semibold">{AFFILIATE_TERMS.afterBp / 100}%</div></div>
        <div className="rounded-lg border border-etyme-rule bg-etyme-raised p-4"><div className="text-[12px] text-etyme-muted">Paid out from</div><div className="text-[22px] font-semibold">$50</div></div>
      </div>
      <div className="overflow-x-auto rounded-lg border border-etyme-rule bg-etyme-raised">
        <div className="px-4 py-2 text-[13px] font-medium">Firms you referred · {v.referrals.length}</div>
        {v.referrals.length === 0 ? <div className="px-4 pb-3 text-[13px] text-etyme-muted">None yet</div> : (
          <table className="w-full text-[14px] tabular-nums" data-referrals><tbody>{v.referrals.map((r) => (
            <tr key={r.tenantName + r.activatedAt} className="border-t border-etyme-rule">
              <td className="px-4 py-2">{r.tenantName}</td>
              <td className="px-4 py-2">{r.monthFromActivation ? <Chip tone="passive">Month {r.monthFromActivation}</Chip> : null}</td>
              <td className="px-4 py-2 text-right">{centsWords(r.earnedCents)}</td>
            </tr>
          ))}</tbody></table>
        )}
      </div>
    </div>
  )
}
