'use client'

import { useState } from 'react'
import { Field, FormMessage, Input, Select, SubmitButton } from '@/components/ui/form'
import { START_FACT_FIELDS, startFactBody, type StartFactKind } from './start-facts-form'

const TITLE: Record<StartFactKind, string> = {
  I9_SECTIONS: 'Record the I-9 sections',
  BGC_DECISION: 'HR decides on the background check',
  EXPERIENCE: 'Record verified experience',
}

/**
 * Decision 207: one small form per thing the start waits on, drawn under
 * the Activate sentence. It posts `startFactBody` (the one the field
 * contract fills in) and shows the route's own sentence; on a save the
 * page reads the start again.
 */
export function StartFactsPanel({ contractId, forms, onSaved }: { contractId: string; forms: StartFactKind[]; onSaved: () => void }) {
  return <>{forms.map((k) => <OneForm key={k} contractId={contractId} kind={k} onSaved={onSaved} />)}</>
}

function OneForm({ contractId, kind, onSaved }: { contractId: string; kind: StartFactKind; onSaved: () => void }) {
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const fields = START_FACT_FIELDS[kind]
  const missing = fields.some((f) => !f.optional && !(typed[f.key] ?? '').trim())

  async function save() {
    setBusy(true)
    try {
      const res = await fetch(`/api/contracts/${contractId}/start-facts`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(startFactBody(kind, typed)),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) { setSaid({ tone: 'error', text: body.error?.message ?? 'It was not saved. Try again.' }); return }
      setSaid({ tone: 'ok', text: body.data.message })
      onSaved()
    } catch {
      setSaid({ tone: 'error', text: 'It was not saved. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="border-t border-etyme-rule pt-3 space-y-2">
      <p className="text-[13px] font-medium text-etyme-ink">{TITLE[kind]}</p>
      {fields.map((f) => (
        <Field key={f.key} label={f.optional ? `${f.label} (optional)` : f.label}>
          {f.kind === 'choice' ? (
            <Select value={typed[f.key] ?? ''} onChange={(e) => setTyped({ ...typed, [f.key]: e.target.value })}>
              <option value="">Choose…</option>
              {f.choices!.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </Select>
          ) : (
            <Input type={f.kind} min={f.kind === 'number' ? 0 : undefined} step={f.kind === 'number' ? 1 : undefined}
              value={typed[f.key] ?? ''} onChange={(e) => setTyped({ ...typed, [f.key]: e.target.value })} />
          )}
        </Field>
      ))}
      {said && <FormMessage tone={said.tone}>{said.text}</FormMessage>}
      <SubmitButton type="button" tone="secondary" onClick={save} pending={busy} pendingLabel="Saving…" disabled={missing}
        whyDisabled={missing ? 'Fill in the fields above first.' : undefined}>
        Save
      </SubmitButton>
    </div>
  )
}
