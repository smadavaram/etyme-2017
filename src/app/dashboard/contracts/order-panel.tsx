'use client'

import { formatDay } from '@/lib/format-date'
import { useCallback, useEffect, useState } from 'react'
import { Field, FormMessage, Input, Select, SubmitButton, Textarea } from '@/components/ui/form'
import { IconAction } from '@/components/ui/icon-action'
import { ORDER_FORM_FIELDS, REPLACE_FORM_FIELDS, replaceDrawn, fieldsDrawn, saysOnForm } from './order-form'
import { RHYTHM_CHOICES } from '@/lib/money/order-terms'
import { amount } from '@/lib/money-display'

/**
 * The order on one line, on the contract screen (decision 191): the sales
 * order on a sell line, our purchase order on a buy line. Badges for what
 * it holds; one + icon, its label on hover, to add one where the line has
 * none. Every refusal is the route's own sentence.
 */

interface Read {
  on: { id: string; number: string; short: string; status?: string } | null
  plan: string[]
  add: { label: string; short: string; choices: { id: string; number: string }[] } | null
  says?: string
  charges?: { id: string; description: string; amountMinor: number; currency: string; chargeOn: string; state: string }[]
  mayCharge?: boolean
  /** A rate or terms change moves this contract to a new order (decision 213). */
  mayReplace?: boolean
  /** Open orders between the same two firms, for a new order the other firm already raised. */
  replaceChoices?: { id: string; number: string }[]
  /** Every order this contract has run on, the current one first (decision 213). */
  lineage?: { id: string; number: string; short: string; startDate: string; state: 'Current' | 'Closed'; replacedBy: string | null; endedBy?: string | null }[]
}


// The rhythms the one terms door reads (termsFor), so the screen never saves one it would refuse.
// One time is a sales order's plan only: a purchase order pays on a rhythm.
const RHYTHMS: (readonly [string, string])[] = [['', 'As agreed'], ...RHYTHM_CHOICES]
const rhythmsFor = (side: 'sell' | 'buy') => (side === 'sell' ? RHYTHMS : RHYTHMS.filter(([v]) => v !== 'ONE_TIME'))

export function OrderPanel({ contractId, side }: { contractId: string; side: 'sell' | 'buy' }) {
  const [read, setRead] = useState<Read | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState<Record<string, string>>({})
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<{ message: string; field?: string } | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [charging, setCharging] = useState(false)
  const [replacing, setReplacing] = useState(false)

  const load = useCallback(async () => {
    const res = await fetch(`/api/contracts/${contractId}/order?side=${side}`)
    const body = await res.json().catch(() => null)
    if (!res.ok) { setRefused(body?.error?.message ?? 'This order could not be read.'); return }
    setRead(body.data)
  }, [contractId, side])
  useEffect(() => { void load() }, [load])

  const set = (k: string) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [k]: e.target.value }))

  async function save(e: React.FormEvent, addCharge = false, replace = false) {
    e.preventDefault()
    setPending(true); setError(null)
    const body: Record<string, unknown> = addCharge ? { addCharge: true } : replace ? { replace: true } : {}
    for (const f of ORDER_FORM_FIELDS) if (values[f]) body[f] = f === 'amount' || f === 'paymentTerms' ? Number(values[f]) : values[f]
    if (replace) {
      for (const f of REPLACE_FORM_FIELDS) if (values[f]) body[f] = values[f]
      // The rate door reads cents; the form reads the currency.
      if (values.change === 'RATE' && values.rate) body.rate = Math.round(Number(values.rate) * 100)
      else delete body.rate
      if (values.workOrderId) {
        // A picked order: the order's own fields are its issuer's.
        for (const f of ['number', 'sellerNumber', 'amount', 'endDate', 'billFrequency', 'paymentTerms', 'termsDifferReason']) delete body[f]
      }
    }
    const res = await fetch(`/api/contracts/${contractId}/order?side=${side}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    const out = await res.json().catch(() => null)
    setPending(false)
    if (!res.ok) { setError({ message: out?.error?.message ?? 'The order was not saved.', field: out?.error?.field }); return }
    setDone(out.data.message); setOpen(false); setCharging(false); setReplacing(false); setValues({}); void load()
  }

  if (refused) return <p className="text-[12px] text-etyme-faint">{refused}</p>
  if (!read) return null
  const err = (f: string) => (error?.field === f ? error.message : undefined)
  const picking = Boolean(values.workOrderId)
  const drawn = (form: 'order' | 'charge') =>
    fieldsDrawn({ side, form, hasChoices: (read.add?.choices.length ?? 0) > 0, picking, oneTime: values.billFrequency === 'ONE_TIME' })

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        {read.on ? (
          <>
            <a href={`/dashboard/purchase-orders#order-${read.on.id}`} className="chip chip--verified font-mono underline">{read.on.short} {read.on.number}</a>
            {read.plan.map((p) => <span key={p} className="chip">{p}</span>)}
            {read.mayCharge && <IconAction icon="plus" label="Add a one-time charge" onClick={() => setCharging((o) => !o)} />}
            {read.mayReplace && <IconAction icon="edit" label="Rate or terms changed: new order" onClick={() => { setReplacing((o) => !o); setValues((v) => ({ change: 'RATE', ...v })) }} />}
          </>
        ) : read.add ? (
          <>
            <span className="chip chip--attention">No {read.add.short}</span>
            <IconAction icon="plus" label={read.add.label} onClick={() => setOpen((o) => !o)} />
          </>
        ) : (
          <span className="chip">No order</span>
        )}
      </div>
      {read.charges && read.charges.length > 0 && (
        <ul className="space-y-1">
          {read.charges.map((c) => (
            <li key={c.id} className="flex items-center gap-2 flex-wrap text-[12px]">
              <span className="font-mono tabular-nums">{amount(c.amountMinor, c.currency)}</span>
              <span>{c.description}</span>
              <span className={c.state === 'Billed' ? 'chip chip--verified' : 'chip'}>{c.state}</span>
            </li>
          ))}
        </ul>
      )}
      {read.lineage && read.lineage.length > 0 && (
        <div data-testid="order-lineage">
          <p className="stat-label">{side === 'sell' ? 'Sales orders' : 'Purchase orders'} on this contract · {read.lineage.length}</p>
          <ul className="mt-1 space-y-1">
            {read.lineage.map((o) => (
              <li key={o.id} className="flex items-center gap-2 flex-wrap text-[12px]">
                {/* Each order opens on its own page (decision 213), its date in words. */}
                <a href={`/dashboard/purchase-orders#order-${o.id}`} className="font-mono text-etyme-action underline"><span className="chip mr-1">{o.short}</span> {o.number}</a>
                <span className="text-etyme-muted tabular-nums">from {o.startDate ? formatDay(o.startDate) : '—'}</span>
                <span className={o.state === 'Current' ? 'chip chip--verified' : 'chip'}>{o.state}</span>
                {o.replacedBy && <span className="text-etyme-muted">replaced by {o.short} {o.replacedBy}{o.endedBy ? ` · ${o.endedBy.toLowerCase()}` : ''}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {!read.on && !read.add && read.says && <p className="text-[12px] text-etyme-faint">{read.says}</p>}
      {charging && read.on && (
        <form onSubmit={(e) => save(e, true)} className="space-y-3 bg-etyme-canvas rounded-lg p-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Field label="Charge amount" error={err('chargeAmount')}>
                  <Input type="number" min="0.01" step="0.01" value={values.chargeAmount ?? ''} onChange={set('chargeAmount')} required />
                </Field>
                <Field label="Charge on" error={err('chargeOn')}>
                  <Input type="date" value={values.chargeOn ?? ''} onChange={set('chargeOn')} required />
                </Field>
                <Field label="What it is for" error={err('chargeDescription')}>
                  <Input value={values.chargeDescription ?? ''} onChange={set('chargeDescription')} required />
                </Field>
              </div>
          {error && !error.field && <FormMessage tone="error">{error.message}</FormMessage>}
          {/* A refusal naming a field this form does not draw is shown here too, never silent. */}
          {error && error.field && saysOnForm(error.field, drawn('charge')) && <FormMessage tone="error">{error.message}</FormMessage>}
          <SubmitButton pending={pending}>Add charge</SubmitButton>
        </form>
      )}
      {replacing && read.on && (
        <form onSubmit={(e) => save(e, false, true)} className="space-y-3 bg-etyme-canvas rounded-lg p-3" data-testid="replace-order">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Field label="What changed" error={err('change')}>
              <Select value={values.change ?? 'RATE'} onChange={set('change')}>
                <option value="RATE">The rate</option>
                <option value="TERMS">The terms</option>
              </Select>
            </Field>
            {(values.change ?? 'RATE') === 'RATE' && (
              <Field label={side === 'sell' ? 'New bill rate' : 'New pay rate'} error={err('rate')}>
                <Input type="number" min="0" step="0.01" value={values.rate ?? ''} onChange={set('rate')} required />
              </Field>
            )}
          </div>
          {(read.replaceChoices?.length ?? 0) > 0 && (
            <Field label={`Pick the new ${read.on.short}`} error={err('workOrderId')}>
              <Select value={values.workOrderId ?? ''} onChange={set('workOrderId')}>
                <option value="">New {read.on.short}</option>
                {read.replaceChoices!.map((c) => <option key={c.id} value={c.id}>{c.number}</option>)}
              </Select>
            </Field>
          )}
          {!values.workOrderId && (
            <>
          <Field label={side === 'sell' ? 'New customer PO number' : 'New PO number'} error={err('number')}>
            <Input value={values.number ?? ''} onChange={set('number')} required />
          </Field>
          {side === 'sell' && (
            <Field label="Our new SO number" error={err('sellerNumber')}>
              <Input value={values.sellerNumber ?? ''} onChange={set('sellerNumber')} />
            </Field>
          )}
          <Field label="Authorized amount" error={err('amount')}>
            <Input type="number" min="1" step="0.01" value={values.amount ?? ''} onChange={set('amount')} required />
          </Field>
            </>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Field label="New order starts" error={err('startDate')}>
              <Input type="date" value={values.startDate ?? ''} onChange={set('startDate')} required />
            </Field>
            {!values.workOrderId && (
              <Field label="Ends" error={err('endDate')}>
                <Input type="date" value={values.endDate ?? ''} onChange={set('endDate')} />
              </Field>
            )}
          </div>
          {!values.workOrderId && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Field label={side === 'sell' ? 'Bill every' : 'Pay every'} error={err('billFrequency')}>
              <Select value={values.billFrequency ?? ''} onChange={set('billFrequency')}>
                {rhythmsFor(side).filter(([v]) => v !== 'ONE_TIME').map(([v, w]) => <option key={v} value={v}>{w}</option>)}
              </Select>
            </Field>
            <Field label="Net days" error={err('paymentTerms')}>
              <Input type="number" min="0" value={values.paymentTerms ?? ''} onChange={set('paymentTerms')} />
            </Field>
          </div>
          )}
          <Field label="Why" error={err('reason')}>
            <Textarea rows={2} value={values.reason ?? ''} onChange={set('reason')} required />
          </Field>
          {!values.workOrderId && (
            <Field label="Why it differs from the agreement" error={err('termsDifferReason')}>
              <Textarea rows={2} value={values.termsDifferReason ?? ''} onChange={set('termsDifferReason')} />
            </Field>
          )}
          {error && saysOnForm(error.field, replaceDrawn(side, Boolean(values.workOrderId), (read.replaceChoices?.length ?? 0) > 0)) && <FormMessage tone="error">{error.message}</FormMessage>}
          <SubmitButton pending={pending}>Save new {read.on.short}</SubmitButton>
        </form>
      )}
      {done && <FormMessage tone="ok">{done}</FormMessage>}
      {open && read.add && (
        <form onSubmit={save} className="space-y-3 bg-etyme-canvas rounded-lg p-3">
          {read.add.choices.length > 0 && (
            <Field label={`Pick an open ${read.add.short}`} error={err('workOrderId')}>
              <Select value={values.workOrderId ?? ''} onChange={set('workOrderId')}>
                <option value="">New {read.add.short}</option>
                {read.add.choices.map((c) => <option key={c.id} value={c.id}>{c.number}</option>)}
              </Select>
            </Field>
          )}
          {!picking && (
            <>
              <Field label={side === 'sell' ? 'Customer’s PO number' : 'PO number'} error={err('number')}>
                <Input value={values.number ?? ''} onChange={set('number')} required />
              </Field>
              {side === 'sell' && (
                <Field label="Our SO number" error={err('sellerNumber')}>
                  <Input value={values.sellerNumber ?? ''} onChange={set('sellerNumber')} />
                </Field>
              )}
              <Field label="Authorized amount" error={err('amount')}>
                <Input type="number" min="1" step="0.01" value={values.amount ?? ''} onChange={set('amount')} required />
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Field label="Starts" error={err('startDate')}>
                  <Input type="date" value={values.startDate ?? ''} onChange={set('startDate')} />
                </Field>
                <Field label="Ends" error={err('endDate')}>
                  <Input type="date" value={values.endDate ?? ''} onChange={set('endDate')} />
                </Field>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Field label={side === 'sell' ? 'Bill every' : 'Pay every'} error={err('billFrequency')}>
                  <Select value={values.billFrequency ?? ''} onChange={set('billFrequency')}>
                    {rhythmsFor(side).map(([v, w]) => <option key={v} value={v}>{w}</option>)}
                  </Select>
                </Field>
                <Field label="Net days" error={err('paymentTerms')}>
                  <Input type="number" min="0" value={values.paymentTerms ?? ''} onChange={set('paymentTerms')} />
                </Field>
              </div>
              {values.billFrequency === 'ONE_TIME' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Field label="Charge amount" error={err('chargeAmount')}>
                  <Input type="number" min="0.01" step="0.01" value={values.chargeAmount ?? ''} onChange={set('chargeAmount')} required />
                </Field>
                <Field label="Charge on" error={err('chargeOn')}>
                  <Input type="date" value={values.chargeOn ?? ''} onChange={set('chargeOn')} required />
                </Field>
                <Field label="What it is for" error={err('chargeDescription')}>
                  <Input value={values.chargeDescription ?? ''} onChange={set('chargeDescription')} required />
                </Field>
              </div>
              )}
              <Field label="Why it differs from the agreement" error={err('termsDifferReason')}>
                <Textarea rows={2} value={values.termsDifferReason ?? ''} onChange={set('termsDifferReason')} />
              </Field>
            </>
          )}
          {error && !error.field && <FormMessage tone="error">{error.message}</FormMessage>}
          {/* A refusal naming a field this form does not draw is shown here too, never silent. */}
          {error && error.field && saysOnForm(error.field, drawn('order')) && <FormMessage tone="error">{error.message}</FormMessage>}
          <SubmitButton pending={pending}>Save {read.add.short}</SubmitButton>
        </form>
      )}
    </div>
  )
}
