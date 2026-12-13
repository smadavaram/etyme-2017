'use client'

import { useCallback, useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { Lbl, Panel } from './panel-bits'
import { SubmitButton, FormMessage } from '@/components/ui/form'
import { ONLY_OWNER_OR_ADMIN } from './settings-says'

// ── Your non-solicit ─────────────────────────────────
//
// Sharath, 2026-12-13: each firm decides how long the non-solicit on its
// submissions lasts, 12 months by default, with a warning past 24 months.
// The rules are lib/non-solicit, through /api/settings/non-solicit.

interface Answers { months: number; minMonths: number; maxMonths: number; warning: string | null }

export function NonSolicitPanel({ canEdit }: { canEdit: boolean }) {
  const [saved, setSaved] = useState<Answers | null>(null)
  const [draft, setDraft] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const body = await readJson(await fetch('/api/settings/non-solicit'))
      setSaved(body.data)
      setDraft(String(body.data.months))
    } catch (e: any) {
      setErr(e?.message ?? 'Could not read the non-solicit length.')
    }
  }, [])
  useEffect(() => { void load() }, [load])

  if (!saved) return null
  const n = Number(draft)
  const warnNow = Number.isInteger(n) && n > 24
    ? `Some states will not enforce a non-solicit longer than 24 months. You can still keep ${n} months; check it with your lawyer for the states you work in.`
    : null

  return (
    <Panel
      title="How long your non-solicit lasts"
      subtitle="When you send a candidate to a firm that has no relationship with them, that firm accepts not to go around you for this long. Twelve months unless you change it."
    >
      <Lbl>Months</Lbl>
      <div className="flex gap-2 mt-2 items-center">
        <input
          type="number" min={saved.minMonths} max={saved.maxMonths} value={draft} disabled={!canEdit}
          onChange={(e) => { setDraft(e.target.value); setNote(null) }} aria-label="Months the non-solicit lasts"
          className="w-24 px-3 py-2 border border-etyme-rule rounded bg-etyme-raised text-sm"
        />
        {canEdit && (
          <SubmitButton
            type="button" pending={busy} disabled={draft === String(saved.months)} whyDisabled="Change the months first."
            onClick={async () => {
              setBusy(true); setErr(null)
              try {
                const body = await readJson(await fetch('/api/settings/non-solicit', {
                  method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ months: Number(draft) }),
                }))
                setSaved(body.data); setDraft(String(body.data.months)); setNote(body.data.message)
              } catch (e: any) {
                setErr(e?.message ?? 'Could not save the non-solicit length.')
              } finally { setBusy(false) }
            }}
          >
            Save
          </SubmitButton>
        )}
      </div>
      {warnNow && <p className="mt-2 text-[13px] text-etyme-attention">{warnNow}</p>}
      {!canEdit && <p className="mt-2 text-[13px] text-etyme-muted">{ONLY_OWNER_OR_ADMIN}</p>}
      {err && <FormMessage tone="error">{err}</FormMessage>}
      {note && <FormMessage tone="ok">{note}</FormMessage>}
    </Panel>
  )
}
