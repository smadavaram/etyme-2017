'use client'

import { useCallback, useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { Panel } from '@/components/ui'
import { DocumentsPanel } from './documents-panel'
import { ONBOARDING_BADGE, PROFILE_FIELDS, type OnboardingState } from '@/lib/candidate-onboarding/onboarding-request'
import { RELOCATION_ANSWERS, SUGGESTED_FROM, WORK_TYPES, type ExperienceDraft } from '@/lib/candidate-onboarding/profile-entries'
import { readerZone } from '@/lib/when'
import { CertificateEditor, ExperienceEditor, type CertificateRow } from './profile-editors'

/**
 * Decision 211 addition 2 item 1: her side of a supplier's onboarding
 * request. She accepts here, then completes her profile. Her own session
 * only (/api/me/onboarding); no firm writes these fields for her.
 */

interface Profile {
  name: string; headline: string; phone: string; workAuth: string; location: string
  skills: string[]; education: string[]; certifications: CertificateRow[]; experience: ExperienceDraft[]
  timezone: string; relocation: string; workType: string; linkedinUrl: string
}
interface Data {
  state: OnboardingState; accepted?: boolean; askedBy: string | null; profile: Profile
  suggested?: { linkedinUrl: string | null }
  resume: { id: string; fileName: string } | null; resumeReadYes?: boolean; message?: string
}
type Key = (typeof PROFILE_FIELDS)[number]['key']
/** Her experience and certificates are rows; every other field is one line of text. */
type Form = Record<Exclude<Key, 'experience' | 'certifications'>, string> & { experience: ExperienceDraft[]; certifications: CertificateRow[] }
type Suggested = Partial<Record<'timezone' | 'linkedinUrl', string>>

const primary = 'px-3 py-1.5 rounded text-[13px] font-medium bg-etyme-action text-white hover:opacity-90 disabled:opacity-40'
const field =
  'w-full mt-1 px-3 py-2 rounded border border-etyme-rule bg-etyme-raised text-[14px] text-etyme-ink ' +
  'placeholder:text-etyme-muted focus:outline-none focus:border-etyme-action'

/** One line per entry for education; commas for skills; experience and certificates are rows of their own. */
const WIDE = new Set<Key>(['education', 'certifications', 'experience'])
const HINT: Partial<Record<Key, string>> = {
  skills: 'Java Developer, SQL',
  education: 'One per line',
  phone: '+1 555 0100',
  workAuth: 'US citizen, Green card, H-1B',
  timezone: 'America/Denver',
  linkedinUrl: 'linkedin.com/in/your-name',
}
/** The fields she answers by picking, with their answers. A blank pick is no answer. */
const PICK: Partial<Record<Key, readonly { key: string; label: string }[]>> = {
  relocation: RELOCATION_ANSWERS,
  workType: WORK_TYPES,
}

/** The time zone this device is set to, offered where she has saved none. */
const deviceZone = () => readerZone()

/** A field she has not filled takes its suggestion, and the form says where it came from. */
function suggestedFor(d: Data): Suggested {
  const out: Suggested = {}
  const zone = d.profile.timezone ? '' : deviceZone()
  if (zone) out.timezone = SUGGESTED_FROM.DEVICE
  if (!d.profile.linkedinUrl && d.suggested?.linkedinUrl) out.linkedinUrl = SUGGESTED_FROM.RESUME
  return out
}

function toForm(d: Data): Form {
  const p = d.profile
  return {
    name: p.name, headline: p.headline, phone: p.phone, workAuth: p.workAuth, location: p.location,
    skills: p.skills.join(', '), education: p.education.join('\n'),
    certifications: p.certifications, experience: p.experience,
    timezone: p.timezone || deviceZone(), relocation: p.relocation, workType: p.workType,
    linkedinUrl: p.linkedinUrl || d.suggested?.linkedinUrl || '',
  }
}

export function OnboardingPanel() {
  const [data, setData] = useState<Data | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [suggested, setSuggested] = useState<Suggested>({})
  const [said, setSaid] = useState<{ text: string; ok: boolean } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const j = (await readJson(await fetch('/api/me/onboarding'))) as { data: Data }
      setData(j.data)
      setForm(toForm(j.data))
      setSuggested(suggestedFor(j.data))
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
      setForm(toForm(j.data))
      setSuggested(suggestedFor(j.data))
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
          {PROFILE_FIELDS.map(({ key, label }) => {
            if (key === 'experience') {
              return (
                <div key={key} className="text-[12px] text-etyme-muted sm:col-span-2" data-profile-field={key}>
                  {label}
                  <ExperienceEditor rows={form.experience} disabled={busy} onChange={(experience) => setForm({ ...form, experience })} />
                </div>
              )
            }
            if (key === 'certifications') {
              return (
                <div key={key} className="text-[12px] text-etyme-muted sm:col-span-2" data-profile-field={key}>
                  {label}
                  <CertificateEditor rows={form.certifications} disabled={busy} onChange={(certifications) => setForm({ ...form, certifications })} />
                </div>
              )
            }
            const picks = PICK[key]
            const from = key === 'timezone' || key === 'linkedinUrl' ? suggested[key] : undefined
            const change = (value: string) => {
              setForm({ ...form, [key]: value })
              if (from) setSuggested({ ...suggested, [key]: undefined })
            }
            return (
              <label key={key} className={`text-[12px] text-etyme-muted ${WIDE.has(key) ? 'sm:col-span-2' : ''}`} data-profile-field={key}>
                {label}
                {picks ? (
                  <select aria-label={label} className={field} value={form[key]} onChange={(e) => change(e.target.value)}>
                    <option value="">Not answered</option>
                    {picks.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                  </select>
                ) : WIDE.has(key) ? (
                  <textarea aria-label={label} rows={3} className={field} value={form[key]} placeholder={HINT[key]}
                    onChange={(e) => change(e.target.value)} />
                ) : (
                  <input aria-label={label} className={field} value={form[key]} placeholder={HINT[key]}
                    type={key === 'phone' ? 'tel' : 'text'}
                    onChange={(e) => change(e.target.value)} />
                )}
                {from && <span className="block mt-1 text-etyme-faint" data-suggested-from={key}>{from}</span>}
              </label>
            )
          })}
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
