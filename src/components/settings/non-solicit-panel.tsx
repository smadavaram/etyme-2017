'use client'

import { useCallback, useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { Lbl, Panel } from './panel-bits'
import { SubmitButton, FormMessage } from '@/components/ui/form'
import { ONLY_OWNER_OR_ADMIN } from './settings-says'

// ── Your non-solicit ─────────────────────────────────
//
// Sharath, 2026-12-13: each firm decides how long the non-solicit on its
// submissions lasts, 12 months by default, with no upper limit and no end
// date allowed. Past 24 months, or with no end date, a note says, for
// information only, that some states limit how long they enforce one.
// The rules are lib/non-solicit, through /api/settings/non-solicit.

interface Answers { months: number | null; minMonths: number; warning: string | null; stateSuggestions?: { state: string; says: string }[] }

export function NonSolicitPanel({ canEdit }: { canEdit: boolean }) {
  const [saved, setSaved] = useState<Answers | null>(null)
  const [draft, setDraft] = useState('')
  const [noEnd, setNoEnd] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const body = await readJson(await fetch('/api/settings/non-solicit'))
      setSaved(body.data)
      setDraft(body.data.months === null ? '' : String(body.data.months))
      setNoEnd(body.data.months === null)
    } catch (e: any) {
      setErr(e?.message ?? 'Could not read the non-solicit length.')
    }
  }, [])
  useEffect(() => { void load() }, [load])

  if (!saved) return null
  const n = Number(draft)
  const asSet = noEnd ? 'has no end date' : Number.isInteger(n) && n > 24 ? `runs ${n} months` : null
  const warnNow = asSet
    ? `Your non-solicit ${asSet}, as you set it. For your information only: some states limit how long they will enforce a non-solicit, and a court there may hold a term past 24 months to a shorter one. Your lawyer can say which states that applies to.`
    : null
  const unchanged = noEnd ? saved.months === null : saved.months !== null && draft === String(saved.months)

  return (
    <Panel
      title="How long your non-solicit lasts"
      subtitle="When you send a candidate to a firm that has no relationship with them, that firm accepts not to go around you for this long. Twelve months unless you change it; set any length, or no end date."
    >
      <Lbl>Months</Lbl>
      <div className="flex gap-2 mt-2 items-center">
        <input
          type="number" min={saved.minMonths} value={draft} disabled={!canEdit || noEnd}
          onChange={(e) => { setDraft(e.target.value); setNote(null) }} aria-label="Months the non-solicit lasts"
          className="w-24 px-3 py-2 border border-etyme-rule rounded bg-etyme-raised text-sm"
        />
        <label className="flex items-center gap-1 text-[13px]">
          <input type="checkbox" checked={noEnd} disabled={!canEdit} onChange={(e) => { setNoEnd(e.target.checked); setNote(null) }} />
          No end date
        </label>
        {canEdit && (
          <SubmitButton
            type="button" pending={busy} disabled={unchanged} whyDisabled="Change the length first."
            onClick={async () => {
              setBusy(true); setErr(null)
              try {
                const body = await readJson(await fetch('/api/settings/non-solicit', {
                  method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ months: noEnd ? null : Number(draft) }),
                }))
                setSaved(body.data); setDraft(body.data.months === null ? '' : String(body.data.months)); setNoEnd(body.data.months === null); setNote(body.data.message)
              } catch (e: any) {
                setErr(e?.message ?? 'Could not save the non-solicit length.')
              } finally { setBusy(false) }
            }}
          >
            Save
          </SubmitButton>
        )}
      </div>
      {warnNow && <p className="mt-2 text-[13px] text-etyme-muted">{warnNow}</p>}
      {(saved.stateSuggestions ?? []).map((x) => <p key={x.state} className="mt-2 text-[13px] text-etyme-muted">{x.says}</p>)}
      {!canEdit && <p className="mt-2 text-[13px] text-etyme-muted">{ONLY_OWNER_OR_ADMIN}</p>}
      {err && <FormMessage tone="error">{err}</FormMessage>}
      {note && <FormMessage tone="ok">{note}</FormMessage>}
    </Panel>
  )
}
