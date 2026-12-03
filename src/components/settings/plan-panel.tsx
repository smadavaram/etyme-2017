'use client'

import { useEffect, useState } from 'react'
import { Panel } from '@/components/ui'
import { HOW_TO_PAY, dollars, paidThroughSays, type OwnPlan } from './plan-words'

/**
 * Your Etyme plan (records 126, 127), for the firm's Owner only: the
 * paid-through day, what is due this month, the statement document and
 * how to pay outside Etyme. GET /api/settings/plan answers null for any
 * other seat, and then nothing is drawn.
 */
export function PlanPanel() {
  const [plan, setPlan] = useState<OwnPlan | null>(null)
  useEffect(() => {
    void fetch('/api/settings/plan').then((r) => r.json()).then((b) => setPlan(b?.data ?? null)).catch(() => setPlan(null))
  }, [])
  if (!plan) return null
  return (
    <Panel title="Your Etyme plan" subtitle={plan.says}>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-[14px] text-etyme-ink tabular-nums">
        <dt className="text-etyme-muted">Paid through</dt><dd>{paidThroughSays(plan.paidThrough)}</dd>
        <dt className="text-etyme-muted">Due this month</dt><dd>{dollars(plan.dueMonthlyCents)}</dd>
      </dl>
      <p className="mt-3 text-[13px] text-etyme-muted">{HOW_TO_PAY}</p>
      <a href={plan.statementHref} target="_blank" rel="noreferrer" className="mt-3 inline-block text-[14px] text-etyme-action-press underline">
        Open your statement
      </a>
    </Panel>
  )
}
