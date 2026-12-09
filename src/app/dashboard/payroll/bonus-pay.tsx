'use client'

import { useState } from 'react'
import { IconAction } from '@/components/ui/icon-action'
import { Field, FormMessage, Input, SubmitButton, Textarea } from '@/components/ui/form'
import { bonusBody } from '@/lib/money/bonus-form'

/**
 * A one-off bonus on a Payroll row (T6), through the off-cycle door with
 * the reason BONUS. One icon, its label on hover; the form asks the
 * amount, the pay day and the reason in a sentence. Every refusal is the
 * route's own sentence, under the field it names.
 */
export function BonusPay({ row, onPaid }: {
  row: { sellContractId: string; personId: string; personName: string; currency: string; periodStart: string }
  onPaid: () => void
}) {
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState<Record<string, string>>({})
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<{ message: string; field?: string } | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const set = (k: string) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [k]: e.target.value }))
  const err = (f: string) => (error?.field === f ? error.message : undefined)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const b = bonusBody(row, { amount: values.amountCents, payOn: values.payOn, note: values.note })
    if (!b.ok) { setError({ message: b.says, field: b.field }); return }
    setPending(true)
    const res = await fetch('/api/payroll/off-cycle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b.body) })
    const out = await res.json().catch(() => null)
    setPending(false)
    if (!res.ok) {
      // The route names "reason" for its BONUS refusals: the reason sentence is the note box.
      const f = out?.error?.field === 'reason' ? 'note' : out?.error?.field
      setError({ message: out?.error?.message ?? 'The bonus was not recorded.', field: f }); return
    }
    setDone(out?.data?.note ?? 'Bonus recorded.'); setOpen(false); setValues({}); onPaid()
  }

  return (
    <span className="inline-block text-left">
      <IconAction icon="plus" label={`Pay ${row.personName} a bonus`} onClick={() => setOpen((o) => !o)} />
      {done && <FormMessage tone="ok">{done}</FormMessage>}
      {open && (
        <form onSubmit={save} className="mt-2 w-[260px] space-y-2 rounded-lg bg-etyme-canvas p-3">
          <Field label={`Bonus (${row.currency})`} error={err('amountCents')}>
            <Input type="number" min="0.01" step="0.01" value={values.amountCents ?? ''} onChange={set('amountCents')} required />
          </Field>
          <Field label="Paid on" error={err('payOn')}>
            <Input type="date" value={values.payOn ?? ''} onChange={set('payOn')} required />
          </Field>
          <Field label="Reason, in a sentence" error={err('note')}>
            <Textarea rows={2} value={values.note ?? ''} onChange={set('note')} required />
          </Field>
          {error && !error.field && <FormMessage tone="error">{error.message}</FormMessage>}
          <SubmitButton pending={pending}>Record bonus</SubmitButton>
        </form>
      )}
    </span>
  )
}
