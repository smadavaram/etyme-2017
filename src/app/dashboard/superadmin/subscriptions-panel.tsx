'use client'

import { useCallback, useEffect, useState } from 'react'
import { Panel, LoadingState } from '@/components/ui'
import { Field, Input, SubmitButton, FormMessage } from '@/components/ui/form'
import {
  RECORD_PAYMENT_FIELDS, EMPTY_PAYMENT, receiptPayload, formFieldOf, dollars, paidThroughSays, statementHref,
  type PaymentForm, type SubscriptionRow,
} from '@/components/settings/plan-words'

/**
 * Subscriptions (records 126, 127, 138): each paying firm's name,
 * paid-through day and amount due, from GET /api/superadmin/subscriptions,
 * with a link to its statement document. The form records a payment that
 * arrived outside Etyme through POST /api/payroll/subscription-receipts,
 * which refuses without a reason. Nothing here moves money.
 */
export function SubscriptionsPanel() {
  const [rows, setRows] = useState<SubscriptionRow[] | null>(null)
  const [form, setForm] = useState<PaymentForm>(EMPTY_PAYMENT)
  const [said, setSaid] = useState<{ tone: 'ok' | 'error'; text: string; field?: string } | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    const res = await fetch('/api/superadmin/subscriptions')
    const body = await res.json().catch(() => ({}))
    if (!res.ok) { setSaid({ tone: 'error', text: body.error?.message ?? 'The list did not load. Try again.' }); return }
    setRows(body.data)
  }, [])
  useEffect(() => { void load() }, [load])

  async function record(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setSaid(null)
    const res = await fetch('/api/payroll/subscription-receipts', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(receiptPayload(form)),
    })
    const body = await res.json().catch(() => ({}))
    setSaving(false)
    if (!res.ok) {
      setSaid({ tone: 'error', text: body.error?.message ?? 'The payment was not recorded. Try again.', field: formFieldOf(body.error?.field) })
      return
    }
    const firm = rows?.find((r) => r.companyId === form.tenantCompanyId)?.firm ?? 'The firm'
    setSaid({ tone: 'ok', text: `Recorded. ${firm} is paid through ${typeof body.data?.paidThrough === 'string' ? body.data.paidThrough : form.periodEnd}.` })
    setForm(EMPTY_PAYMENT)
    await load()
  }

  const cell = 'border-b border-etyme-rule px-3 py-2 text-left align-top'
  return (
    <Panel title="Subscriptions" subtitle="Each firm’s name, paid-through day and amount due this month. Nothing else of the firm’s is read.">
      {!rows ? <LoadingState /> : rows.length === 0 ? (
        <p className="text-[13px] text-etyme-muted">No firm is on a paid plan yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[14px] text-etyme-ink tabular-nums">
            <thead className="text-etyme-muted">
              <tr><th className={cell}>Firm</th><th className={cell}>Paid through</th><th className={cell}>Due this month</th><th className={cell}>Statement</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.companyId}>
                  <td className={cell}>{r.firm}</td>
                  <td className={cell}>{paidThroughSays(r.paidThrough)}</td>
                  <td className={cell}>{dollars(r.dueMonthlyCents)}</td>
                  <td className={cell}>
                    <a href={statementHref(r.companyId)} target="_blank" rel="noreferrer" className="text-etyme-action-press underline">Open statement</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h3 className="mt-6 mb-3 font-serif text-[17px] text-etyme-ink">Record a payment</h3>
      <form onSubmit={record} className="space-y-4 max-w-md">
        {RECORD_PAYMENT_FIELDS.map((f) => (
          <Field key={f.key} label={f.label} error={said?.tone === 'error' && said.field === f.key ? said.text : undefined}>
            {f.key === 'tenantCompanyId' ? (
              <select
                aria-label={f.label}
                value={form.tenantCompanyId}
                onChange={(e) => setForm({ ...form, tenantCompanyId: e.target.value })}
                className="w-full rounded border border-etyme-rule bg-white px-3 py-2 text-[14px] text-etyme-ink"
              >
                <option value="">Choose a firm</option>
                {(rows ?? []).map((r) => <option key={r.companyId} value={r.companyId}>{r.firm}</option>)}
              </select>
            ) : (
              <Input
                type={f.key === 'periodStart' || f.key === 'periodEnd' || f.key === 'paidOn' ? 'date' : 'text'}
                inputMode={f.key === 'contractor' || f.key === 'platformFee' ? 'decimal' : undefined}
                value={form[f.key]}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              />
            )}
          </Field>
        ))}
        {said && (said.tone === 'ok' || !said.field) && <FormMessage tone={said.tone}>{said.text}</FormMessage>}
        <SubmitButton tone="secondary" pending={saving} pendingLabel="Recording…">Record the payment</SubmitButton>
      </form>
    </Panel>
  )
}
