'use client'

import { useState } from 'react'
import { readJson } from '@/lib/read-response'

/**
 * The Owner's internal staff switch on a Candidates row (D-004). Draw it
 * only for the Owner; the route refuses everybody else in a sentence. It
 * sends what POST /api/settings/bench/internal-staff asks: the person and
 * the choice.
 */

export const INTERNAL_STAFF_ROUTE = '/api/settings/bench/internal-staff'

export async function setInternalStaff(personId: string, internal: boolean | null): Promise<{ ok: boolean; text: string }> {
  try {
    const j = await readJson<{ data: { message: string } }>(
      await fetch(INTERNAL_STAFF_ROUTE, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ personId, internal }),
      })
    )
    return { ok: true, text: j.data.message }
  } catch (e: any) {
    return { ok: false, text: e.message }
  }
}

export function InternalStaffSwitch({
  personId, internal, onChanged,
}: {
  personId: string
  /** Whether the row reads as internal staff today. */
  internal: boolean
  onChanged: (said: { ok: boolean; text: string }) => void
}) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      className="text-[11px] text-etyme-action hover:underline disabled:opacity-50"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        onChanged(await setInternalStaff(personId, !internal))
        setBusy(false)
      }}
    >
      {busy ? 'Saving…' : internal ? 'Not internal staff' : 'Mark internal staff'}
    </button>
  )
}
