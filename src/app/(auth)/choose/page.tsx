'use client'

import { useEffect, useMemo, useState } from 'react'
import { DoorFrame, doorHeading, doorButton } from '../door-frame'
import { chooserFor, tenantFromLink, type ChooserLine } from '@/lib/one-login'
import { FirmMark, useSeatBrands } from '@/components/shell/firm-mark'
import { putOnHat } from '@/components/session-provider'
import { roleWords } from '@/lib/access-grant'
import { SUPERADMIN_HREF } from '@/components/shell/superadmin-line'
import { markDoorLanding } from '@/components/shell/view-switch'

/**
 * After sign-in: which company to open (decision 161).
 *
 * A person with seats at two or more companies is asked, each company by
 * its logo and name, and "You" where she is a worker. One seat goes
 * straight in through /setup, as before. Arriving from a firm's own
 * address lists that firm first and preselects it; nothing is opened
 * until she presses Open (record 78: a sign-in opens no seat it did not
 * choose). Opening goes through the account menu's own switch
 * (`putOnHat`), so both doors open a firm the same way. A staff address
 * is offered the Superadmin page beneath (record 138).
 */
export default function ChoosePage() {
  const { seats, staff, loaded, signedIn } = useSeatBrands()
  const [from, setFrom] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [opening, setOpening] = useState(false)

  useEffect(() => { setFrom(tenantFromLink(new URLSearchParams(window.location.search).get('from'))) }, [])
  // The landing after this door is the door's (213 r4 item 7).
  useEffect(() => { markDoorLanding() }, [])

  const chooser = useMemo(() => (loaded ? chooserFor(seats, from, roleWords) : null), [loaded, seats, from])

  useEffect(() => {
    if (!loaded) return
    if (!signedIn) { window.location.replace('/login'); return }
    if (chooser && !chooser.ask && !staff) window.location.replace('/setup')
  }, [loaded, signedIn, chooser, staff])

  const lines: ChooserLine[] = chooser?.ask ? chooser.lines : chooser?.open ? [chooser.open] : []
  const chosen = picked ?? (chooser?.ask ? chooser.preselected ?? lines[0]?.contextId : lines[0]?.contextId) ?? null

  function open() {
    const line = lines.find((l) => l.contextId === chosen)
    if (!line || opening) return
    setOpening(true)
    const firmSeats = lines.filter((l) => l.hat === 'firm').length
    void putOnHat({ hat: line.hat, contextId: line.contextId, label: line.name, current: false }, firmSeats, null)
  }

  return (
    <DoorFrame>
      <h1 className={`${doorHeading} mb-6`}>Which company?</h1>
      {lines.length > 0 && (
        <>
          <div role="radiogroup" aria-label="Your companies" className="space-y-2 mb-6">
            {lines.map((l) => {
              const on = l.contextId === chosen
              return (
                <button key={l.contextId} type="button" role="radio" aria-checked={on} data-choose={l.hat}
                  onClick={() => setPicked(l.contextId)}
                  className={`w-full flex items-center gap-3 rounded-lg border px-3.5 py-3 text-left transition-colors
                    ${on ? 'border-etyme-action bg-etyme-action-wash' : 'border-etyme-rule bg-etyme-raised hover:bg-etyme-surface'}`}>
                  <FirmMark name={l.name} logoUrl={l.logoUrl} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-etyme-ink [overflow-wrap:anywhere]">{l.name}</span>
                    <span className="block text-xs text-etyme-muted">{l.role ?? 'Your own work'}</span>
                  </span>
                  {on && <span aria-hidden="true" className="text-etyme-action">✓</span>}
                </button>
              )
            })}
          </div>
          <button type="button" data-door="open" onClick={open} disabled={opening} className={doorButton}>
            {opening ? 'Opening…' : 'Open'}
          </button>
        </>
      )}
      {staff && (
        <p className="mt-5 text-sm">
          <a href={SUPERADMIN_HREF} data-door="superadmin" className="text-etyme-action-press hover:underline">Superadmin</a>
        </p>
      )}
    </DoorFrame>
  )
}
