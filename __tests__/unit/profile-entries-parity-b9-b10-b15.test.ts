import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  CERTIFICATE_FIELDS, EXPERIENCE_FIELDS, MOST_ENTRIES, PROOF_BADGE, RELOCATION_ANSWERS, SUGGESTED_FROM, WORK_TYPES,
  certificateDrafts, certificateProof, experienceDrafts, linkedinInText,
  readCertificates, readExperience, readLinkedin, readRelocation, readTimezone, readWorkType,
} from '@/lib/candidate-onboarding/profile-entries'
import { PROFILE_FIELDS, profileBody } from '@/lib/candidate-onboarding/onboarding-request'

const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const TODAY = '2026-12-13'
const entries = (r: any) => (r.ok ? r.entries : r)

describe('parity B9: an experience entry carries its employer, its months and what she did', () => {
  it('the job title is kept as she typed it, with stray spaces closed up', () => {
    expect(entries(readExperience([{ title: '  Data   Engineer ' }], TODAY))).toEqual([{ title: 'Data Engineer' }])
  })
  it('the employer is kept beside the title', () => {
    expect(entries(readExperience([{ title: 'Data Engineer', company: 'Harbor Mills' }], TODAY))).toEqual([{ title: 'Data Engineer', company: 'Harbor Mills' }])
  })
  it('the start month is kept as a month, or as a year alone', () => {
    expect(entries(readExperience([{ title: 'Data Engineer', from: '2019-04' }], TODAY))[0].from).toBe('2019-04')
    expect(entries(readExperience([{ title: 'Data Engineer', from: '2019' }], TODAY))[0].from).toBe('2019')
  })
  it('the end month is kept, and a blank end means a role she is still in', () => {
    expect(entries(readExperience([{ title: 'Data Engineer', from: '2019-04', to: '2023-11' }], TODAY))[0].to).toBe('2023-11')
    expect(entries(readExperience([{ title: 'Data Engineer', from: '2019-04', to: '' }], TODAY))[0]).not.toHaveProperty('to')
  })
  it('what she did is kept with its line breaks', () => {
    const r = entries(readExperience([{ title: 'Data Engineer', description: 'Built the nightly load.\nCut its run time in half.' }], TODAY))
    expect(r[0].description).toBe('Built the nightly load.\nCut its run time in half.')
  })
  it('a row with something typed and no job title is refused in a sentence naming the row', () => {
    const r = readExperience([{ title: 'Analyst' }, { company: 'Harbor Mills' }], TODAY)
    expect(r).toMatchObject({ ok: false, row: 1, part: 'title', says: 'Role 2 needs its job title.' })
  })
  it('a start that is not a month is refused, and so is a year nobody worked in', () => {
    expect(readExperience([{ title: 'Analyst', from: 'April 2019' }], TODAY)).toMatchObject({ ok: false, part: 'from' })
    expect(readExperience([{ title: 'Analyst', from: '1920' }], TODAY)).toMatchObject({ ok: false, part: 'from' })
    expect(readExperience([{ title: 'Analyst', from: '2031-01' }], TODAY)).toMatchObject({ ok: false, part: 'from' })
  })
  it('a role that ends before it starts is refused, and a year alone covers its whole year', () => {
    expect(readExperience([{ title: 'Analyst', from: '2023-05', to: '2022-01' }], TODAY)).toMatchObject({ ok: false, part: 'to', says: 'Analyst ends before it starts. Check the two months.' })
    expect(readExperience([{ title: 'Analyst', from: '2023-05', to: '2023' }], TODAY).ok).toBe(true)
  })
  it('what she did is refused past 1,000 characters', () => {
    expect(readExperience([{ title: 'Analyst', description: 'x'.repeat(1001) }], TODAY)).toMatchObject({ ok: false, part: 'description' })
  })
  it('a row with nothing typed is dropped, never saved as an empty role', () => {
    expect(entries(readExperience([{ title: '', company: '', from: '', to: '', description: '' }, { title: 'Analyst' }], TODAY))).toEqual([{ title: 'Analyst' }])
  })
  it('a line typed the old way is still read, as a role holding its title alone', () => {
    expect(entries(readExperience('Data Engineer at a bank\nAnalyst', TODAY))).toEqual([{ title: 'Data Engineer at a bank' }, { title: 'Analyst' }])
  })
  it(`more than ${MOST_ENTRIES} roles are refused`, () => {
    expect(readExperience(Array.from({ length: MOST_ENTRIES + 1 }, (_, i) => ({ title: `Role ${i}` })), TODAY).ok).toBe(false)
  })
  it('what is stored comes back to her form with every field present, blank where she typed nothing', () => {
    expect(experienceDrafts([{ title: 'Analyst', from: '2020' }, { company: 'No title' }, 'junk'])).toEqual([
      { title: 'Analyst', company: '', from: '2020', to: '', description: '' },
    ])
  })
})

describe('parity B15: an outside certificate carries its issuer and its two dates, and says whether proof is on file', () => {
  it('the certificate name is kept', () => {
    expect(entries(readCertificates([{ name: 'Cloud Architect, Professional' }], TODAY))).toEqual([{ name: 'Cloud Architect, Professional' }])
  })
  it('who issued it is kept', () => {
    expect(entries(readCertificates([{ name: 'Cloud Architect', issuer: 'Northbend Institute' }], TODAY))[0].issuer).toBe('Northbend Institute')
  })
  it('the day it was issued is kept, and its year is read off that day', () => {
    expect(entries(readCertificates([{ name: 'Cloud Architect', issued: '2024-03-09' }], TODAY))[0]).toMatchObject({ issued: '2024-03-09', year: 2024 })
  })
  it('the day it expires is kept', () => {
    expect(entries(readCertificates([{ name: 'Cloud Architect', issued: '2024-03-09', expires: '2027-03-09' }], TODAY))[0].expires).toBe('2027-03-09')
  })
  it('a certificate with something typed and no name is refused', () => {
    expect(readCertificates([{ issuer: 'Northbend Institute' }], TODAY)).toMatchObject({ ok: false, part: 'name', says: 'Certificate 1 needs its name.' })
  })
  it('a day that is not on the calendar is refused', () => {
    expect(readCertificates([{ name: 'Cloud Architect', issued: '2024-02-30' }], TODAY)).toMatchObject({ ok: false, part: 'issued' })
    expect(readCertificates([{ name: 'Cloud Architect', expires: 'next year' }], TODAY)).toMatchObject({ ok: false, part: 'expires' })
  })
  it('a certificate cannot be issued on a day that has not come', () => {
    expect(readCertificates([{ name: 'Cloud Architect', issued: '2026-12-14' }], TODAY)).toMatchObject({ ok: false, part: 'issued' })
    expect(readCertificates([{ name: 'Cloud Architect', issued: TODAY }], TODAY).ok).toBe(true)
  })
  it('a certificate that expires before it was issued is refused', () => {
    expect(readCertificates([{ name: 'Cloud Architect', issued: '2024-03-09', expires: '2023-03-09' }], TODAY)).toMatchObject({ ok: false, part: 'expires' })
  })
  it('a line typed the old way is still read, as a certificate holding its name alone', () => {
    expect(entries(readCertificates('Cloud Architect\nProject Lead', TODAY))).toEqual([{ name: 'Cloud Architect' }, { name: 'Project Lead' }])
  })
  it('what is stored comes back to her form with every field present', () => {
    expect(certificateDrafts([{ name: 'Cloud Architect', issuer: 'Northbend Institute', year: 2024 }])).toEqual([
      { name: 'Cloud Architect', issuer: 'Northbend Institute', issued: '', expires: '' },
    ])
  })
  it('typing a certificate proves nothing: with no paper from its issuer it reads self-reported', () => {
    expect(certificateProof({ issuer: 'Northbend Institute' }, [])).toBe('NONE')
    expect(certificateProof({ issuer: 'Northbend Institute' }, [{ issuer: 'Another Body', status: 'CLEAR' }])).toBe('NONE')
    expect(certificateProof({ issuer: '' }, [{ issuer: null, status: 'CLEAR' }])).toBe('NONE')
  })
  it('a paper on file from its issuer reads arrived, not examined, until somebody examines it', () => {
    expect(certificateProof({ issuer: 'northbend institute ' }, [{ issuer: 'Northbend Institute', status: 'PENDING' }])).toBe('NOT_EXAMINED')
    expect(certificateProof({ issuer: 'Northbend Institute' }, [{ issuer: 'Northbend Institute', status: 'CLEAR' }])).toBe('EXAMINED')
  })
  it('no badge says verified for a certificate nobody examined', () => {
    expect(PROOF_BADGE.NONE.label).toMatch(/Self-reported/)
    expect(PROOF_BADGE.NOT_EXAMINED.label).toMatch(/not examined/)
    expect(`${PROOF_BADGE.NONE.label} ${PROOF_BADGE.NOT_EXAMINED.label}`).not.toMatch(/verified/i)
  })
})

describe('parity B10: her time zone, relocation, work type and LinkedIn', () => {
  it('a time zone the system knows is kept, and a blank clears it', () => {
    expect(readTimezone('America/Denver')).toEqual({ ok: true, value: 'America/Denver' })
    expect(readTimezone('')).toEqual({ ok: true, value: null })
  })
  it('a time zone nobody knows is refused in a sentence that shows an example', () => {
    const r = readTimezone('Mountain-ish')
    expect(r.ok).toBe(false)
    expect(!r.ok && r.says).toMatch(/America\/New_York/)
  })
  it('open to relocation is yes, no, or no answer', () => {
    expect(readRelocation('yes')).toEqual({ ok: true, value: true })
    expect(readRelocation('no')).toEqual({ ok: true, value: false })
    expect(readRelocation('')).toEqual({ ok: true, value: null })
    expect(readRelocation('maybe').ok).toBe(false)
    expect(RELOCATION_ANSWERS.map((a) => a.key)).toEqual(['yes', 'no'])
  })
  it('work type is on site, hybrid or remote, and nothing else', () => {
    for (const w of WORK_TYPES) expect(readWorkType(w.key.toLowerCase())).toEqual({ ok: true, value: w.key })
    expect(readWorkType('')).toEqual({ ok: true, value: null })
    expect(readWorkType('anywhere').ok).toBe(false)
  })
  it('her LinkedIn address is kept as https, without anything after her name', () => {
    expect(readLinkedin('linkedin.com/in/priya-rao?utm=x')).toEqual({ ok: true, value: 'https://www.linkedin.com/in/priya-rao' })
    expect(readLinkedin('http://uk.linkedin.com/in/priya-rao/detail')).toEqual({ ok: true, value: 'https://www.linkedin.com/in/priya-rao' })
    expect(readLinkedin('')).toEqual({ ok: true, value: null })
  })
  it('an address at another site, or one that only looks like it, is refused', () => {
    expect(readLinkedin('https://example.com/in/priya-rao').ok).toBe(false)
    expect(readLinkedin('https://linkedin.com.example.com/in/priya-rao').ok).toBe(false)
    expect(readLinkedin('https://someone@linkedin.com/in/priya-rao').ok).toBe(false)
    expect(readLinkedin('linkedin.com/company/harbor-mills').ok).toBe(false)
  })
  it('a LinkedIn address written in her résumé is offered as a suggestion, and none is made up', () => {
    expect(linkedinInText('Priya Rao · www.linkedin.com/in/priya-rao · Austin')).toBe('https://www.linkedin.com/in/priya-rao')
    expect(linkedinInText('Priya Rao · Austin')).toBeNull()
    expect(linkedinInText(null)).toBeNull()
  })
  it('a suggested value says where it came from and that it is not saved yet', () => {
    expect(SUGGESTED_FROM.DEVICE).toMatch(/Not saved until you press Save profile/)
    expect(SUGGESTED_FROM.RESUME).toMatch(/résumé.*Not saved until you press Save profile/)
  })
})

describe('her profile route reads the new fields through the one reader', () => {
  it('experience sent as rows is saved as rows', () => {
    const r = profileBody({ experience: [{ title: 'Analyst', company: 'Harbor Mills', from: '2020-01', to: '2022-06', description: 'Ran the month-end close.' }] }, TODAY) as any
    expect(r.data.experience).toEqual([{ title: 'Analyst', company: 'Harbor Mills', from: '2020-01', to: '2022-06', description: 'Ran the month-end close.' }])
  })
  it('a wrong experience row is refused under the experience field', () => {
    expect(profileBody({ experience: [{ company: 'Harbor Mills' }] }, TODAY)).toMatchObject({ ok: false, field: 'experience' })
  })
  it('certificates sent as rows are saved as rows, and a wrong one is refused under certifications', () => {
    const r = profileBody({ certifications: [{ name: 'Cloud Architect', issuer: 'Northbend Institute', issued: '2024-03-09' }] }, TODAY) as any
    expect(r.data.certifications).toEqual([{ name: 'Cloud Architect', issuer: 'Northbend Institute', issued: '2024-03-09', year: 2024 }])
    expect(profileBody({ certifications: [{ name: 'Cloud Architect', issued: '2099-01-01' }] }, TODAY)).toMatchObject({ ok: false, field: 'certifications' })
  })
  it('her time zone, relocation, work type and LinkedIn are each saved, and each wrong one is refused under its own field', () => {
    const r = profileBody({ timezone: 'America/Denver', relocation: 'yes', workType: 'REMOTE', linkedinUrl: 'linkedin.com/in/priya-rao' }, TODAY) as any
    expect(r.data).toMatchObject({ timezone: 'America/Denver', relocation: true, workType: 'REMOTE', linkedinUrl: 'https://www.linkedin.com/in/priya-rao' })
    expect(profileBody({ timezone: 'Nowhere/Land' }, TODAY)).toMatchObject({ ok: false, field: 'timezone' })
    expect(profileBody({ relocation: 'maybe' }, TODAY)).toMatchObject({ ok: false, field: 'relocation' })
    expect(profileBody({ workType: 'anywhere' }, TODAY)).toMatchObject({ ok: false, field: 'workType' })
    expect(profileBody({ linkedinUrl: 'https://example.com/me' }, TODAY)).toMatchObject({ ok: false, field: 'linkedinUrl' })
  })
})

describe('every question her route asks about a role or a certificate, her screen has a field for', () => {
  const editors = src('src/app/dashboard/my-page/profile-editors.tsx')
  const panel = src('src/app/dashboard/my-page/onboarding-panel.tsx')
  const rules = src('src/lib/candidate-onboarding/profile-entries.ts')
  const route = src('src/app/api/me/onboarding/route.ts')

  for (const f of EXPERIENCE_FIELDS) {
    it(`the reader reads a role’s ${f.key} and the screen draws the field labeled ${f.label}`, () => {
      expect(rules).toContain(`r.${f.key})`)
      expect(editors).toMatch(/EXPERIENCE_FIELDS\.map/)
    })
  }
  for (const f of CERTIFICATE_FIELDS) {
    it(`the reader reads a certificate’s ${f.key} and the screen draws the field labeled ${f.label}`, () => {
      expect(rules).toContain(`r.${f.key})`)
      expect(editors).toMatch(/CERTIFICATE_FIELDS\.map/)
    })
  }
  it('her screen draws the two editors where the profile fields name experience and certifications', () => {
    expect(PROFILE_FIELDS.map((f) => f.key)).toEqual(expect.arrayContaining(['experience', 'certifications', 'timezone', 'relocation', 'workType', 'linkedinUrl']))
    expect(panel).toContain('<ExperienceEditor rows={form.experience}')
    expect(panel).toContain('<CertificateEditor rows={form.certifications}')
  })
  it('relocation and work type are picked from the answers the reader accepts', () => {
    expect(panel).toContain('relocation: RELOCATION_ANSWERS')
    expect(panel).toContain('workType: WORK_TYPES')
  })
  it('a suggested time zone or LinkedIn address is labeled with its source and is saved only by her own Save', () => {
    expect(panel).toContain('SUGGESTED_FROM.DEVICE')
    expect(panel).toContain('SUGGESTED_FROM.RESUME')
    expect(panel).toContain('data-suggested-from={key}')
    // The route suggests, and writes LinkedIn only from what she sent.
    expect(route).toContain('suggested: { linkedinUrl:')
    expect(route).toMatch(/'linkedinUrl'\] as const\) if \(k in d\)/)
  })
  it('a certificate’s badge comes from the one badge table, and the proof link goes to her own paperwork', () => {
    expect(editors).toContain('PROOF_BADGE[row.proof].label')
    expect(editors).toContain('href="/dashboard/my-work/paperwork"')
  })
  it('her route writes the four new answers and reads her own certification papers for the badge', () => {
    for (const col of ['openToRelocation', 'workType', 'linkedinUrl', 'timezone']) expect(route, col).toContain(col)
    expect(route).toContain("type: 'CERTIFICATION'")
  })
})
