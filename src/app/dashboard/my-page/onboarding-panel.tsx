'use client'

import { useCallback, useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { Panel } from '@/components/ui'
import { DocumentsPanel } from './documents-panel'
import { ONBOARDING_BADGE, PROFILE_FIELDS, type OnboardingState } from '@/lib/candidate-onboarding/onboarding-request'

/**
 * Decision 211 addition 2 item 1: her side of a supplier's onboarding
 * request. She accepts here, then completes her profile. Her own session
 * only (/api/me/onboarding); no firm writes these fields for her.
 */

interface Profile {
  name: string; headline: string; phone: string; workAuth: string; location: string
  skills: string[]; education: string[]; certifications: string[]; experience: string[]
}
interface Data { state: OnboardingState; accepted?: boolean; askedBy: string | null; profile: Profile; resume: { id: string; fileName: string } | null; resumeReadYes?: boolean; message?: string }
type Form = Record<(typeof PROFILE_FIELDS)[number]['key'], string>

const primary = 'px-3 py-1.5 rounded text-[13px] font-medium bg-etyme-action text-white hover:opacity-90 disabled:opacity-40'
const field =
  'w-full mt-1 px-3 py-2 rounded border border-etyme-rule bg-etyme-raised text-[14px] text-etyme-ink ' +
  'placeholder:text-etyme-faint focus:outline-none focus:border-etyme-action'

/** One line per entry in the three list fields; commas for skills. */
const MULTI = new Set(['education', 'certifications', 'experience'])
const HINT: Partial<Record<keyof Form, string>> = {
  skills: 'Java Developer, SQL',
  education: 'One per line',
  certifications: 'One per line',
  experience: 'One role per line',
  phone: '+1 555 0100',
  workAuth: 'US citizen, Green card, H-1B',
}

function toForm(p: Profile): Form {
  return {
    name: p.name, headline: p.headline, phone: p.phone, workAuth: p.workAuth, location: p.location,
    skills: p.skills.join(', '), education: p.education.join('\n'),
    certifications: p.certifications.join('\n'), experience: p.experience.join('\n'),
  }
}

export function OnboardingPanel() {
  const [data, setData] = useState<Data | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [said, setSaid] = useState<{ text: string; ok: boolean } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const j = (await readJson(await fetch('/api/me/onboarding'))) as { data: Data }
      setData(j.data)
      setForm(toForm(j.data.profile))
    } catch { setData(null) }
  }, [])
  useEffect(() => { void load() }, [load])

  async function call(method: 'POST' | 'PATCH', body: unknown) {
    setBusy(true)
    setSaid(null)
    try {
      const j = (await readJson(await fetch('/api/me/onboarding', {
        method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      }))) as { data: Data }
      setData(j.data)
      setForm(toForm(j.data.profile))
      setSaid({ text: j.data.message ?? 'Saved.', ok: true })
    } catch (err: any) {
      setSaid({ text: err.message, ok: false })
    } finally {
      setBusy(false)
    }
  }

  async function upload(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setSaid(null)
    try {
      const fd = new FormData()
      fd.set('file', file)
      await readJson(await fetch('/api/me/resumes', { method: 'POST', body: fd }))
      setSaid({ text: `Résumé ${file.name} uploaded.`, ok: true })
      await load()
    } catch (err: any) {
      setSaid({ text: err.message, ok: false })
    } finally {
      setBusy(false)
    }
  }

  if (!data || !form) return null
  const b = ONBOARDING_BADGE[data.state]
  return (
    <div data-onboarding>
      {data.state === 'ASKED' && (
        <Panel className="mb-5" title="Onboarding" subtitle={data.askedBy ? `${data.askedBy} asks you to complete your onboarding.` : undefined}>
          <span className={`chip ${b.chip}`} data-onboarding-state={data.state}>{b.label}</span>
          <div className="mt-3">
            <button type="button" className={primary} disabled={busy} onClick={() => call('POST', { accept: true })}>Accept</button>
          </div>
        </Panel>
      )}
      <Panel className="mb-5" title="Your profile">
        {data.state === 'ACCEPTED' && <span className={`chip ${b.chip}`} data-onboarding-state={data.state}>{b.label}</span>}
        <form
          className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3"
          onSubmit={(e) => { e.preventDefault(); void call('PATCH', form) }}
        >
          {PROFILE_FIELDS.map(({ key, label }) => (
            <label key={key} className={`text-[12px] text-etyme-muted ${MULTI.has(key) ? 'sm:col-span-2' : ''}`}>
              {label}
              {MULTI.has(key) ? (
                <textarea aria-label={label} rows={3} className={field} value={form[key]} placeholder={HINT[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
              ) : (
                <input aria-label={label} className={field} value={form[key]} placeholder={HINT[key]}
                  type={key === 'phone' ? 'tel' : 'text'}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
              )}
            </label>
          ))}
          <label className="text-[12px] text-etyme-muted sm:col-span-2">
            Résumé
            <input aria-label="Résumé" type="file" accept=".pdf,.doc,.docx,.txt" className="block mt-1 text-[13px]" disabled={busy}
              onChange={(e) => upload(e.target.files?.[0])} />
            <span className="block mt-1 text-etyme-faint">{data.resume ? `On file: ${data.resume.fileName}` : 'None on file'}</span>
          </label>
          <div className="text-[12px] text-etyme-muted sm:col-span-2 flex flex-wrap items-center gap-2" data-resume-read-yes>
            <span>AI reads my résumé into my profile</span>
            <span className={`chip ${data.resumeReadYes ? 'chip--verified' : 'chip--passive'}`}>{data.resumeReadYes ? 'Yes' : 'Off'}</span>
            <button type="button" className="text-etyme-action-text underline disabled:opacity-40" disabled={busy}
              onClick={() => call('POST', { resumeReadYes: !data.resumeReadYes })}>
              {data.resumeReadYes ? 'Turn off' : 'Say yes'}
            </button>
          </div>
          <div className="sm:col-span-2">
            <button type="submit" className={primary} disabled={busy}>Save profile</button>
          </div>
        </form>
        {said && <p role="status" className={`mt-2 text-[13px] ${said.ok ? 'text-etyme-verified' : 'text-etyme-attention'}`}>{said.text}</p>}
      </Panel>
      {data.accepted && <DocumentsPanel />}
    </div>
  )
}
