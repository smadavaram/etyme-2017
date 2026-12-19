'use client'

import { useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { HelpTip } from '@/components/help-tip'
import { US_STATES } from '@/lib/packets'
import { formatDay } from '@/lib/format-date'

/**
 * Their own home address, with its history (duet package 4).
 *
 * Only they write it. A move adds a new address from the day it took
 * effect; the old one stays, so an earlier week's payroll still reads the
 * state that was home then. Their employer's payroll file reads the state
 * only, never the street.
 */
type Addr = { id: string; street: string | null; street2: string | null; city: string | null; state: string | null; postalCode: string | null; country: string; effectiveFrom: string }

const day = (iso: string) => formatDay(iso.slice(0, 10))
const oneLine = (a: Addr) => [a.street, a.street2, a.city, [a.state, a.postalCode].filter(Boolean).join(' '), a.country !== 'US' ? a.country : null].filter(Boolean).join(', ')

export function YourHomeAddress() {
  const [current, setCurrent] = useState<Addr | null>(null)
  const [history, setHistory] = useState<Addr[]>([])
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ street: '', street2: '', city: '', state: '', postalCode: '', country: 'US', effectiveFrom: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)

  async function load() {
    try {
      const j = await readJson(await fetch('/api/me/home-address'))
      setCurrent(j.current ?? null)
      setHistory(j.history ?? [])
    } catch { /* the rest of the page stands without it */ }
  }
  useEffect(() => { void load() }, [])

  async function save() {
    setBusy(true); setError(null); setFlash(null)
    try {
      await readJson(await fetch('/api/me/home-address', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) }))
      setFlash('Saved. Your earlier address stays on record for earlier weeks.')
      setOpen(false)
      setForm({ street: '', street2: '', city: '', state: '', postalCode: '', country: 'US', effectiveFrom: '' })
      await load()
    } catch (e: any) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const field = 'w-full px-2 py-1.5 text-sm border border-etyme-rule rounded bg-white text-etyme-ink'
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })
  const earlier = history.filter((a) => a.id !== current?.id)

  return (
    <section className="mb-8" aria-labelledby="your-home-address" data-home-address="">
      <h2 id="your-home-address" className="mb-3 flex items-center gap-2 font-serif text-lg text-etyme-ink">
        Your home address
        <HelpTip label="About your home address">
          Payroll needs the state you live in for tax. Your employer&apos;s payroll file reads the state only, never your street. When you move, add the new address from the day you moved; the old one stays for earlier weeks.
        </HelpTip>
      </h2>
      <div className="bg-etyme-surface border border-etyme-rule rounded-lg p-4 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex-1 min-w-0 text-sm">
            {current ? (
              <>
                <div className="text-etyme-ink" data-home-current="">{oneLine(current)}</div>
                <div className="text-xs text-etyme-muted">Home since {day(current.effectiveFrom)}</div>
              </>
            ) : (
              <div className="text-etyme-muted">No home address yet.</div>
            )}
          </div>
          {!open && (
            <button onClick={() => setOpen(true)} className="w-full sm:w-auto px-4 py-2 border border-etyme-rule rounded text-sm text-etyme-ink hover:border-etyme-ink">
              {current ? 'I moved' : 'Add your address'}
            </button>
          )}
        </div>

        {open && (
          <div className="space-y-3 border-t border-etyme-rule pt-3">
            <label className="block text-xs text-etyme-muted"><span className="block mb-1">Street</span>
              <input value={form.street} onChange={set('street')} className={field} autoComplete="address-line1" /></label>
            <label className="block text-xs text-etyme-muted"><span className="block mb-1">Apartment or unit (optional)</span>
              <input value={form.street2} onChange={set('street2')} className={field} autoComplete="address-line2" /></label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block text-xs text-etyme-muted"><span className="block mb-1">City</span>
                <input value={form.city} onChange={set('city')} className={field} autoComplete="address-level2" /></label>
              <label className="block text-xs text-etyme-muted"><span className="block mb-1">State</span>
                {form.country.toUpperCase() === 'US' ? (
                  <select value={form.state} onChange={set('state')} className={field}>
                    <option value="">Pick a state</option>
                    {Object.entries(US_STATES).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                  </select>
                ) : (
                  <input value={form.state} onChange={set('state')} className={field} autoComplete="address-level1" />
                )}
              </label>
              <label className="block text-xs text-etyme-muted"><span className="block mb-1">Zip code</span>
                <input value={form.postalCode} onChange={set('postalCode')} className={`${field} tabular-nums`} autoComplete="postal-code" inputMode="numeric" /></label>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs text-etyme-muted"><span className="block mb-1">Country (two letters)</span>
                <input value={form.country} onChange={set('country')} maxLength={2} className={field} autoComplete="country" /></label>
              <label className="block text-xs text-etyme-muted"><span className="block mb-1">Home since</span>
                <input type="date" value={form.effectiveFrom} onChange={set('effectiveFrom')} className={`${field} tabular-nums`} /></label>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button onClick={() => { setOpen(false); setError(null) }} className="w-full sm:w-auto px-4 py-2 text-sm text-etyme-muted">Cancel</button>
              <button onClick={save} disabled={busy} className="w-full sm:w-auto px-4 py-2 bg-etyme-action text-white rounded text-sm font-medium hover:opacity-90 disabled:opacity-40">Save address</button>
            </div>
          </div>
        )}
        {error && <p className="text-sm text-etyme-attention">{error}</p>}
        {flash && <p className="text-sm text-etyme-verified">{flash}</p>}

        {earlier.length > 0 && (
          <details className="text-xs text-etyme-muted">
            <summary className="cursor-pointer">Earlier addresses ({earlier.length})</summary>
            <ul className="mt-2 space-y-1">
              {earlier.map((a) => <li key={a.id}>{oneLine(a)}, from {day(a.effectiveFrom)}</li>)}
            </ul>
          </details>
        )}
      </div>
    </section>
  )
}
