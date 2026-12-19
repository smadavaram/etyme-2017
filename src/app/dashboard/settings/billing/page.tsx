'use client'

import { useEffect, useState } from 'react'
import { usePageSection } from '@/components/page-section'
import { Chip, ErrorState, IconAction, LoadingState, PageHead, RefusedState } from '@/components/ui'
import { readJson, isRefusal } from '@/lib/read-response'
import { PlanPanel } from '@/components/settings/plan-panel'
import { BillingPanel } from '@/components/settings/billing-panel'
import { AbsorbPanel } from '@/components/settings/absorb-panel'
import { LifetimePanel } from '@/components/settings/lifetime-panel'
import { centsWords, type BillingView } from '@/lib/money/pricing-flow'
import { formatDay } from '@/lib/format-date'
import { invoiceToPay } from '@/lib/money/billing-status'
import type { FirmStatement, StatementBadge } from '@/lib/money/etyme-statement'

type Line = { id: string; description: string; amountCents: number }
type Note = { id: string; number: string; reason: string; amountCents: number; issuedAt: string }
type Inv = { id: string; number: string; periodStart: string; status: 'ISSUED' | 'REPORTED' | 'PAID'; totalCents: number; dueAt: string; paidAt: string | null; payLinkUrl?: string | null; lines: Line[]; creditNotes: Note[] }
type Stmt = FirmStatement
type Data = { billing: BillingView; invoices: Inv[]; statements: Stmt[]; mayBuy: boolean; taxNote: string; refundRule: string | null }

/** A statement's badge as a chip tone: paid is verified, owed is attention. */
const BADGE_TONE: Record<StatementBadge, 'verified' | 'attention' | 'passive'> = {
  Paid: 'verified',
  'Credited in full': 'verified',
  Due: 'attention',
  'Reported, waiting for Etyme': 'passive',
}

const day = (s: string) => formatDay(s)

/**
 * Settings → Plan & billing (decision 177): what Etyme bills this firm.
 * Each invoice read as its statement (B3): amount due, a badge, the lines
 * behind an eye icon, credits and the net; pay links as an icon; the credits balance and
 * packages, flow fees and charges. Read by the Owner and Finance; an Admin
 * never sees money. Nothing here charges a card: every charge is a link.
 */
export default function PlanAndBillingPage() {
  const eyebrow = usePageSection('/dashboard/settings')
  const [d, setD] = useState<Data | null>(null)
  const [tick, setTick] = useState(0)
  const [refused, setRefused] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [openRow, setOpenRow] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/settings/billing').then((res) => readJson<{ data: Data }>(res)).then((r) => setD(r.data))
      .catch((e: unknown) => { if (isRefusal(e)) setRefused((e as Error).message); else setError((e as Error)?.message || 'Billing could not be read. Try again.') })
  }, [tick])

  if (refused) return <RefusedState says={refused} />
  const amountDueOf = (st?: Stmt) => (st?.ok ? st.amountDueCents : null)
  const open = d?.invoices.filter((i, n) => invoiceToPay(i.status, amountDueOf(d.statements?.[n]))) ?? []
  return (
    <div className="space-y-4" data-plan-billing>
      <PageHead eyebrow={eyebrow} title={<>Plan &amp; billing{d ? ` · ${d.invoices.length} invoices` : ''}</>}
        actions={<div className="flex gap-2"><Chip tone="passive">USD</Chip>{open.length > 0 && <Chip tone="attention">{open.length} to pay</Chip>}</div>} />
      {d?.mayBuy !== false && <PlanPanel />}
      <LifetimePanel />
      {error ? <ErrorState says={error} /> : !d ? <LoadingState /> : (
        <>
          <div className="overflow-x-auto rounded-lg border border-etyme-rule bg-etyme-raised" data-statements>
            <div className="px-4 py-2 text-[13px] font-medium">Statements · {d.invoices.length}</div>
            {d.invoices.length === 0 ? <div className="px-4 pb-3 text-[13px] text-etyme-muted" data-no-invoices>No invoices yet</div> : (
              <table className="w-full text-[14px] tabular-nums" data-invoices>
                <thead><tr className="border-t border-etyme-rule text-left text-[12px] text-etyme-muted">
                  <th className="px-4 py-2 font-medium">Invoice</th><th className="hidden px-4 py-2 font-medium sm:table-cell">Month</th>
                  <th className="hidden px-4 py-2 font-medium sm:table-cell">Due</th>
                  <th className="hidden px-4 py-2 text-right font-medium sm:table-cell">Total</th>
                  <th className="hidden px-4 py-2 text-right font-medium sm:table-cell">Credited</th>
                  <th className="px-4 py-2 text-right font-medium">Amount due</th>
                  <th className="px-4 py-2 font-medium">Status</th><th className="px-2 py-2"><span className="sr-only">Actions</span></th>
                </tr></thead>
                {d.invoices.map((i, n) => {
                  const st = d.statements?.[n]
                  const shown = openRow === i.id
                  return (
                    <tbody key={i.id} data-invoice={i.number}>
                      <tr className="border-t border-etyme-rule align-top">
                        <td className="whitespace-nowrap px-4 py-2">{i.number}</td>
                        <td className="hidden px-4 py-2 sm:table-cell">{st?.ok && st.month ? st.month : '—'}</td>
                        <td className="hidden px-4 py-2 sm:table-cell">{day(i.dueAt)}</td>
                        <td className="hidden px-4 py-2 text-right sm:table-cell">{centsWords(i.totalCents)}</td>
                        <td className="hidden px-4 py-2 text-right sm:table-cell">{st?.ok && st.creditedCents > 0 ? `−${centsWords(st.creditedCents)}` : '—'}</td>
                        <td className="px-4 py-2 text-right" data-amount-due>{st?.ok ? centsWords(st.amountDueCents) : '—'}</td>
                        <td className="px-4 py-2">{!st ? <Chip>Not read</Chip>
                          : st.ok ? <Chip tone={BADGE_TONE[st.badge]}>{st.badge}</Chip>
                          : <Chip tone="danger" title={st.says}>Cannot show</Chip>}</td>
                        <td className="whitespace-nowrap px-2 py-1">
                          {st?.ok && <IconAction icon={shown ? 'chevron-up' : 'eye'} label={shown ? 'Hide statement lines' : 'Show statement lines'} tone="muted" onClick={() => setOpenRow(shown ? null : i.id)} />}
                          {i.payLinkUrl && <IconAction icon="payment" label="Pay invoice" href={i.payLinkUrl} />}
                        </td>
                      </tr>
                      {shown && st?.ok && (
                        <tr className="bg-etyme-surface" data-statement-lines={i.number}>
                          <td colSpan={8} className="px-4 py-2">
                            <table className="w-full text-[13px] tabular-nums">
                              <tbody>
                                {st.lines.map((l, k) => (
                                  <tr key={k} className="border-t border-etyme-rule first:border-t-0">
                                    <td className="py-1 pr-2">{l.label}{l.lateFor && <> <Chip tone="attention">Late · {l.lateFor}</Chip></>}</td>
                                    <td className="hidden py-1 pr-2 text-etyme-muted sm:table-cell">{l.description}</td>
                                    <td className="py-1 text-right">{centsWords(l.amountCents)}</td>
                                  </tr>
                                ))}
                                {st.credits.map((c) => (
                                  <tr key={c.number} className="border-t border-etyme-rule" data-credit-note={c.number}>
                                    <td className="py-1 pr-2"><Chip tone="verified">Credit · {c.number}</Chip></td>
                                    <td className="hidden py-1 pr-2 text-etyme-muted sm:table-cell">{c.reason}</td>
                                    <td className="py-1 text-right">−{centsWords(c.amountCents)}</td>
                                  </tr>
                                ))}
                                <tr className="border-t border-etyme-rule font-medium">
                                  <td className="py-1 pr-2">Net</td><td className="hidden sm:table-cell" />
                                  <td className="py-1 text-right">{centsWords(st.netCents)}</td>
                                </tr>
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  )
                })}
              </table>
            )}
            <div className="border-t border-etyme-rule px-4 py-2 text-[12px] text-etyme-muted">{d.taxNote}{d.refundRule ? ` · ${d.refundRule}` : ''}</div>
          </div>
          <BillingPanel b={d.billing} part="billing" onChange={() => setTick((t) => t + 1)} />
          {d.mayBuy && <AbsorbPanel />}
        </>
      )}
    </div>
  )
}
