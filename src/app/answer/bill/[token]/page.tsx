'use client'

import { readJson } from '@/lib/read-response'
import { TokenPageFrame } from '@/lib/public-site/token-page-frame'
import { TYPE } from '@/lib/public-site/grid'
import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import type { BillPageView } from '@/lib/notify/bill-letter'
import { PAY_TO_BEING_CONFIRMED } from '@/lib/money/pay-to-words'

/**
 * A bill, opened from the email that carried it, with no account.
 *
 * Tapin's first day (2026-10-19): a supplier whose client is not on Etyme
 * sent a bill and nothing reached the client. Now the person the supplier
 * recorded there is emailed a link to this page. It shows the bill and
 * nothing else: each line with the rate on this bill, the period, the
 * total, when it is due, the signed weeks it is built from and where to
 * pay. Never a rate from any firm below the one that sent it.
 *
 * For a payer on Etyme, one more line: record it there.
 */
export default function BillPage() {
  const { token } = useParams<{ token: string }>()
  const [view, setView] = useState<BillPageView | null>(null)
  const [closed, setClosed] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const body = await readJson(await fetch(`/api/answer/bill/${token}`))
        if (live) setView(body.data)
      } catch (err: any) {
        if (live) setClosed(err.message)
      }
    })()
    return () => { live = false }
  }, [token])

  if (closed) return <TokenPageFrame heading="This link is closed" lead={closed} />
  if (!view) return <TokenPageFrame heading="Loading the invoice…" />
  return (
    <TokenPageFrame
      heading={`${view.number} · ${view.total}, due ${view.due}`}
      lead={<>{view.period}. {view.status}. {view.builtFrom}</>}
      primary={view.recordOnEtyme ? { t: 'Record on Etyme', href: view.recordOnEtyme } : undefined}
    >
      <div className="space-y-6">
        <p className={`${TYPE.eyebrow} text-etyme-faint`}>Bill from {view.supplierName} to {view.clientName}</p>

        <section className="panel space-y-2">
          <p className="stat-label">The lines</p>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] tabular-nums">
              <thead>
                <tr className="text-left text-etyme-muted">
                  <th className="py-2 pr-3 font-normal">Person</th>
                  <th className="py-2 pr-3 font-normal">Week</th>
                  <th className="py-2 pr-3 text-right font-normal">Hours</th>
                  <th className="py-2 pr-3 text-right font-normal">Rate</th>
                  <th className="py-2 text-right font-normal">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-etyme-rule">
                {view.lines.map((l, i) => (
                  <tr key={i}>
                    <td className="py-2 pr-3">{l.person ?? '—'}</td>
                    <td className="py-2 pr-3">{l.what}</td>
                    <td className="py-2 pr-3 text-right">{l.hours ?? '—'}</td>
                    <td className="py-2 pr-3 text-right">{l.rate ?? '—'}</td>
                    <td className="py-2 text-right">{l.amount}</td>
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td className="py-2 pr-3" colSpan={4}>Total</td>
                  <td className="py-2 text-right">{view.total}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {view.weeks.length > 0 && (
          <section className="panel space-y-2">
            <p className="stat-label">The signed weeks it is built from</p>
            <ul className="divide-y divide-etyme-rule">
              {view.weeks.map((w, i) => (
                <li key={i} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-[13px]">
                  <span>{w.person}, {w.week}, {w.hours} h</span>
                  <span className="text-etyme-muted">{w.signed}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="panel space-y-2">
          <p className="stat-label">Where to pay</p>
          {view.remit ? (
            <p className="text-[14px] leading-relaxed">
              {view.remit.method} to {view.remit.payTo}
              {view.remit.bank ? `, ${view.remit.bank}` : ''}
              {view.remit.account ? `, account ${view.remit.account}` : ''}.
              {' '}Ask {view.supplierName} for the full details if you do not have them on file.
            </p>
          ) : view.remitConfirming ? (
            <p className="text-[14px] leading-relaxed">
              {PAY_TO_BEING_CONFIRMED} Ask {view.supplierName} before you pay.
            </p>
          ) : (
            <p className="text-[14px] leading-relaxed">
              {view.supplierName} has not recorded where to pay. Ask them for their payment details.
            </p>
          )}
        </section>

        {view.recordOnEtyme && (
          <p className="text-[14px] leading-relaxed">
            {view.clientName} is on Etyme. Sign in to record the payment against this invoice.
          </p>
        )}

        <p className="text-[12px] text-etyme-muted">
          Read-only. No account needed. This link works until {view.expiresOn}.
        </p>
      </div>
    </TokenPageFrame>
  )
}
