'use client'

import Link from 'next/link'
import {
  CERTIFICATE_FIELDS, EXPERIENCE_FIELDS, PROOF_BADGE, blankCertificate, blankExperience,
  type CertificateDraft, type ExperienceDraft, type ProofState,
} from '@/lib/candidate-onboarding/profile-entries'

/**
 * Her experience and her outside certificates, one entry per row, each
 * with its own fields (legacy parity B9 and B15). The fields are drawn
 * from the lists her route reads (`profile-entries`), so a field the
 * route asks for is a field here.
 */

const input =
  'w-full mt-1 px-3 py-2 rounded border border-etyme-rule bg-etyme-raised text-[14px] text-etyme-ink ' +
  'placeholder:text-etyme-muted focus:outline-none focus:border-etyme-action'
const plain = 'text-[13px] text-etyme-action-text underline disabled:opacity-40'

const EXPERIENCE_HINT: Partial<Record<keyof ExperienceDraft, string>> = { title: 'Data Engineer', description: 'Two or three lines on the work and the tools' }
const CERTIFICATE_HINT: Partial<Record<keyof CertificateDraft, string>> = { name: 'Cloud Architect, Professional', issuer: 'The body that issued it' }

export function ExperienceEditor({ rows, onChange, disabled }: { rows: ExperienceDraft[]; onChange: (rows: ExperienceDraft[]) => void; disabled?: boolean }) {
  const set = (i: number, key: keyof ExperienceDraft, value: string) => onChange(rows.map((r, n) => (n === i ? { ...r, [key]: value } : r)))
  return (
    <div data-experience-editor>
      {rows.map((row, i) => (
        <fieldset key={i} className="mt-2 rounded border border-etyme-rule p-3 grid grid-cols-1 sm:grid-cols-2 gap-3" data-experience-row={i}>
          <legend className="px-1 text-[12px] text-etyme-muted">Role {i + 1}</legend>
          {EXPERIENCE_FIELDS.map(({ key, label }) => (
            <label key={key} className={`text-[12px] text-etyme-muted ${key === 'description' ? 'sm:col-span-2' : ''}`}>
              {label}
              {key === 'description' ? (
                <textarea aria-label={`${label}, role ${i + 1}`} rows={3} className={input} value={row[key]} placeholder={EXPERIENCE_HINT[key]}
                  onChange={(e) => set(i, key, e.target.value)} />
              ) : (
                <input aria-label={`${label}, role ${i + 1}`} className={input} value={row[key]} placeholder={EXPERIENCE_HINT[key]}
                  type={key === 'from' || key === 'to' ? 'month' : 'text'}
                  onChange={(e) => set(i, key, e.target.value)} />
              )}
            </label>
          ))}
          <div className="sm:col-span-2">
            <button type="button" className={plain} disabled={disabled} onClick={() => onChange(rows.filter((_, n) => n !== i))}>Remove role {i + 1}</button>
          </div>
        </fieldset>
      ))}
      <button type="button" className={`${plain} mt-2`} disabled={disabled} onClick={() => onChange([...rows, blankExperience()])}>Add a role</button>
    </div>
  )
}

/** A certificate row on her screen: what she typed, and whether its proof is on file. */
export type CertificateRow = CertificateDraft & { proof?: ProofState }

export function CertificateEditor({ rows, onChange, disabled }: { rows: CertificateRow[]; onChange: (rows: CertificateRow[]) => void; disabled?: boolean }) {
  // A changed issuer may no longer be the issuer its paper names, so the badge goes until she saves.
  const set = (i: number, key: keyof CertificateDraft, value: string) =>
    onChange(rows.map((r, n) => (n === i ? { ...r, [key]: value, ...(key === 'issuer' ? { proof: undefined } : {}) } : r)))
  return (
    <div data-certificate-editor>
      {rows.map((row, i) => (
        <fieldset key={i} className="mt-2 rounded border border-etyme-rule p-3 grid grid-cols-1 sm:grid-cols-2 gap-3" data-certificate-row={i}>
          <legend className="px-1 text-[12px] text-etyme-muted">Certificate {i + 1}</legend>
          {CERTIFICATE_FIELDS.map(({ key, label }) => (
            <label key={key} className="text-[12px] text-etyme-muted">
              {label}
              <input aria-label={`${label}, certificate ${i + 1}`} className={input} value={row[key]} placeholder={CERTIFICATE_HINT[key]}
                type={key === 'issued' || key === 'expires' ? 'date' : 'text'}
                onChange={(e) => set(i, key, e.target.value)} />
            </label>
          ))}
          <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
            {row.proof && <span className={`chip ${PROOF_BADGE[row.proof].chip}`} data-certificate-proof={row.proof}>{PROOF_BADGE[row.proof].label}</span>}
            {row.proof === 'NONE' && <Link className={plain} href="/dashboard/my-work/paperwork">Put its proof on file</Link>}
            <button type="button" className={plain} disabled={disabled} onClick={() => onChange(rows.filter((_, n) => n !== i))}>Remove certificate {i + 1}</button>
          </div>
        </fieldset>
      ))}
      <button type="button" className={`${plain} mt-2`} disabled={disabled} onClick={() => onChange([...rows, blankCertificate()])}>Add a certificate</button>
    </div>
  )
}
