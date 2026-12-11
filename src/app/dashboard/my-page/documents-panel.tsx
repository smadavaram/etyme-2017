'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { readJson } from '@/lib/read-response'
import { Panel } from '@/components/ui'
import { CONSENT_FIELDS, I9_STATUSES, SECTION1_FIELDS, type Section1Key } from '@/lib/candidate-onboarding/her-documents'

/**
 * Decision 211 onboarding: her documents. I-9 Section 1 (hers, never the
 * employer's Section 2), background-check consent, and a link to upload a
 * paper. Each posts to her own route (/api/me/onboarding/documents).
 */

interface Doc { done: boolean; on: string | null; badge: string }
interface Data { i9: Doc; consent: Doc; message?: string }

const primary = 'px-3 py-1.5 rounded text-[13px] font-medium bg-etyme-action text-white hover:opacity-90 disabled:opacity-40'
const field =
  'w-full mt-1 px-3 py-2 rounded border border-etyme-rule bg-etyme-raised text-[14px] text-etyme-ink ' +
  'placeholder:text-etyme-faint focus:outline-none focus:border-etyme-action'
const label = (k: string, list: readonly { key: string; label: string }[]) => list.find((f) => f.key === k)!.label

type S1 = Record<Exclude<Section1Key, 'attest'>, string> & { attest: boolean }
const EMPTY: S1 = { lastName: '', firstName: '', otherLastNames: '', address: '', city: '', state: '', zip: '', status: '', uscisNumber: '', workUntil: '', signature: '', attest: false }

export function DocumentsPanel() {
  const [data, setData] = useState<Data | null>(null)
  const [s1, setS1] = useState<S1>(EMPTY)
  const [consent, setConsent] = useState({ signature: '', consent: false })
  const [said, setSaid] = useState<{ text: string; ok: boolean } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try { setData(((await readJson(await fetch('/api/me/onboarding/documents'))) as { data: Data }).data) } catch { setData(null) }
  }, [])
  useEffect(() => { void load() }, [load])

  async function send(body: unknown) {
    setBusy(true)
    setSaid(null)
    try {
      const j = (await readJson(await fetch('/api/me/onboarding/documents', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      }))) as { data: Data }
      setData(j.data)
      setSaid({ text: j.data.message ?? 'Saved.', ok: true })
    } catch (err: any) {
      setSaid({ text: err.message, ok: false })
    } finally {
      setBusy(false)
    }
  }

  if (!data) return null
  const chip = (d: Doc) => `chip ${d.done ? 'chip--verified' : 'chip--attention'}`
  const needsNumber = s1.status === 'PERMANENT_RESIDENT' || s1.status === 'AUTHORIZED_ALIEN'
  const text = (k: Exclude<Section1Key, 'attest' | 'status'>, opts: { hint?: string; type?: string } = {}) => (
    <label key={k} className="text-[12px] text-etyme-muted">
      {label(k, SECTION1_FIELDS)}
      <input aria-label={label(k, SECTION1_FIELDS)} className={field} value={s1[k]} placeholder={opts.hint} type={opts.type ?? 'text'}
        onChange={(e) => setS1({ ...s1, [k]: e.target.value })} />
    </label>
  )

  return (
    <Panel className="mb-5" title="Your documents">
      <div className="flex flex-wrap gap-2" data-her-documents>
        <span className={chip(data.i9)} data-doc="i9">{data.i9.badge}</span>
        <span className={chip(data.consent)} data-doc="consent">{data.consent.badge}</span>
      </div>

      <details className="mt-4" open={!data.i9.done}>
        <summary className="text-[14px] font-medium text-etyme-ink cursor-pointer">I-9 Section 1{data.i9.on ? ` · submitted ${data.i9.on}` : ''}</summary>
        <form className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3"
          onSubmit={(e) => { e.preventDefault(); void send({ kind: 'I9_SECTION1', ...s1 }) }}>
          {text('lastName')}
          {text('firstName')}
          {text('otherLastNames', { hint: 'N/A if none' })}
          {text('address')}
          {text('city')}
          {text('state', { hint: 'TX' })}
          {text('zip', { hint: '75201' })}
          <label className="text-[12px] text-etyme-muted sm:col-span-2">
            {label('status', SECTION1_FIELDS)}
            <select aria-label={label('status', SECTION1_FIELDS)} className={field} value={s1.status} onChange={(e) => setS1({ ...s1, status: e.target.value })}>
              <option value="">Choose one</option>
              {I9_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </label>
          {needsNumber && text('uscisNumber')}
          {s1.status === 'AUTHORIZED_ALIEN' && text('workUntil', { hint: 'YYYY-MM-DD or N/A' })}
          {text('signature')}
          <label className="text-[13px] text-etyme-ink sm:col-span-2 flex items-start gap-2">
            <input type="checkbox" aria-label={label('attest', SECTION1_FIELDS)} checked={s1.attest} onChange={(e) => setS1({ ...s1, attest: e.target.checked })} />
            {label('attest', SECTION1_FIELDS)}
          </label>
          <div className="sm:col-span-2"><button type="submit" className={primary} disabled={busy}>Submit Section 1</button></div>
        </form>
      </details>

      <details className="mt-4" open={!data.consent.done}>
        <summary className="text-[14px] font-medium text-etyme-ink cursor-pointer">Background-check consent{data.consent.on ? ` · given ${data.consent.on}` : ''}</summary>
        <form className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3"
          onSubmit={(e) => { e.preventDefault(); void send({ kind: 'BGC_CONSENT', ...consent }) }}>
          <label className="text-[12px] text-etyme-muted">
            {label('signature', CONSENT_FIELDS)}
            <input aria-label={label('signature', CONSENT_FIELDS)} className={field} value={consent.signature}
              onChange={(e) => setConsent({ ...consent, signature: e.target.value })} />
          </label>
          <label className="text-[13px] text-etyme-ink sm:col-span-2 flex items-start gap-2">
            <input type="checkbox" aria-label={label('consent', CONSENT_FIELDS)} checked={consent.consent} onChange={(e) => setConsent({ ...consent, consent: e.target.checked })} />
            {label('consent', CONSENT_FIELDS)}
          </label>
          <div className="sm:col-span-2"><button type="submit" className={primary} disabled={busy}>Give consent</button></div>
        </form>
      </details>

      <p className="mt-4 text-[13px]">
        <Link href="/dashboard/my-work/paperwork" className="text-etyme-action-text underline">Upload a paper</Link>
      </p>
      {said && <p role="status" className={`mt-2 text-[13px] ${said.ok ? 'text-etyme-verified' : 'text-etyme-attention'}`}>{said.text}</p>}
    </Panel>
  )
}
